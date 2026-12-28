import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { networkInterfaces } from "node:os";
import { extname, join, normalize, resolve, sep } from "node:path";
import { WebSocketServer } from "ws";
import { LIMITS } from "../shared/protocol";
import { Database } from "./db";
import { AddressLimiter } from "./limits";
import { RoomError, Rooms } from "./rooms";
import { cleanName, normaliseCode, parseCreate, parseMessage } from "./validate";

export interface Options {
  port: number;
  host: string;
  dbPath: string;
  clientDir: string;
  publicUrl: string | null;
  trustProxy: boolean;
  timeScale: number;
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png",
  ".webmanifest": "application/manifest+json", ".json": "application/json",
};
const SECURITY = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy":
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'",
};

/** Addresses on this machine that phones on the same wifi can reach, most likely first. */
export function lanAddresses(): string[] {
  const score = (ip: string) => (ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : 2);
  return Object.entries(networkInterfaces())
    .filter(([name]) => !/^(docker|br-|veth|vmnet|vbox|utun|tun|tap)/i.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254."))
    .map((a) => a.address).sort((a, b) => score(a) - score(b));
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...SECURITY });
  res.end(JSON.stringify(body));
}
const fail = (res: ServerResponse, status: number, error: string, message: string) => json(res, status, { error, message });

async function readJson(req: IncomingMessage): Promise<unknown> {
  let size = 0;
  const parts: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > 2048) return null;
    parts.push(chunk as Buffer);
  }
  try { return JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { return null; }
}

export function startApp(options: Options) {
  const db = new Database(options.dbPath);
  const rooms = new Rooms(db, options.timeScale);
  rooms.parse = parseMessage;
  const creating = new AddressLimiter(20, 0.2);
  const joining = new AddressLimiter(150, 3);
  // 64 phones behind one office address each need three calls to get in, all in the same minute.
  const looking = new AddressLimiter(600, 20);
  const root = resolve(options.clientDir);

  const addressOf = (req: IncomingMessage) => {
    const forwarded = options.trustProxy ? String(req.headers["x-forwarded-for"] ?? "").split(",").at(-1)?.trim() : "";
    return forwarded || req.socket.remoteAddress || "unknown";
  };

  async function api(req: IncomingMessage, res: ServerResponse, path: string) {
    const ip = addressOf(req);
    if (path === "/api/health" && req.method === "GET") return json(res, 200, { ok: true, ...rooms.stats });
    if (path === "/api/info" && req.method === "GET") {
      const { port } = server.address() as { port: number };
      return json(res, 200, { publicUrl: options.publicUrl, lan: lanAddresses().map((a) => `http://${a}:${port}`) });
    }
    if (path === "/api/rooms" && req.method === "POST") {
      if (!creating.take(ip)) return fail(res, 429, "slow_down", "Too many new rooms. Try again in a minute.");
      const body = parseCreate(await readJson(req));
      if (!body) return fail(res, 400, "bad_request", "Those room settings are not valid.");
      const name = body.nickname === undefined ? null : cleanName(body.nickname);
      if (body.nickname !== undefined && !name) return fail(res, 400, "name", "Please choose a different nickname.");
      return json(res, 201, rooms.create(body, name));
    }
    const match = path.match(/^\/api\/rooms\/([^/]{1,12})(\/join)?$/);
    if (match) {
      if (!looking.take(ip)) return fail(res, 429, "slow_down", "Too many tries. Wait a moment.");
      const code = normaliseCode(match[1]!);
      const missing = () => fail(res, 404, "unknown", "No room has that code. Check it and try again.");
      if (!code) return missing();
      if (!match[2] && req.method === "GET") {
        const peek = rooms.peek(code);
        return peek ? json(res, 200, peek) : missing();
      }
      if (match[2] && req.method === "POST") {
        if (!joining.take(ip)) return fail(res, 429, "slow_down", "A lot of people are joining. Try again in a moment.");
        const body = (await readJson(req)) as { nickname?: unknown; avatar?: unknown } | null;
        const name = cleanName(body?.nickname);
        if (!name) return fail(res, 400, "name", "Please choose a different nickname.");
        const n = Number(body?.avatar);
        const joined = rooms.join(code, name, Number.isInteger(n) && n >= 0 && n < LIMITS.avatars ? n : 0);
        return joined ? json(res, 201, joined) : missing();
      }
    }
    return fail(res, 404, "unknown", "Nothing here.");
  }

  function asset(req: IncomingMessage, res: ServerResponse, path: string) {
    if (req.method !== "GET" && req.method !== "HEAD") return fail(res, 405, "bad_request", "Not allowed.");
    let file = normalize(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) return fail(res, 404, "unknown", "Nothing here.");
    if (!existsSync(file) || !statSync(file).isFile()) {
      if (extname(path)) return fail(res, 404, "unknown", "Nothing here.");
      file = join(root, "index.html");
      if (!existsSync(file)) return fail(res, 503, "not_built", "Run \"npm run build\" first.");
    }
    res.writeHead(200, {
      "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
      "Cache-Control": path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
      ...SECURITY,
    });
    if (req.method === "HEAD") return res.end();
    createReadStream(file).on("error", () => res.destroy()).pipe(res);
  }

  const server = createServer((req, res) => {
    let path: string;
    try { path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname); }
    catch { return fail(res, 400, "bad_request", "Bad address."); }
    if (!path.startsWith("/api/")) return asset(req, res, path);
    api(req, res, path).catch((error: unknown) => {
      if (error instanceof RoomError) return fail(res, 409, error.code, error.message);
      console.error(error);
      if (!res.headersSent) fail(res, 500, "server", "Something broke on our side. Try again.");
    });
  });

  const sockets = new WebSocketServer({ noServer: true, maxPayload: LIMITS.message * 4, perMessageDeflate: false });
  server.on("upgrade", (req, socket, head) => {
    const path = new URL(req.url ?? "/", "http://x").pathname;
    const code = normaliseCode(path.match(/^\/api\/rooms\/([^/]+)\/ws$/)?.[1] ?? "");
    // Browsers always send Origin. Refuse pages from other sites.
    const { origin } = req.headers;
    const sameSite = !origin || options.publicUrl === origin || origin.split("//")[1] === (req.headers["x-forwarded-host"] ?? req.headers.host);
    if (!code || !sameSite || !looking.take(addressOf(req))) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    sockets.handleUpgrade(req, socket, head, (ws) => rooms.connect(code, ws));
  });

  const sweeper = setInterval(() => { rooms.sweep(); creating.sweep(); joining.sweep(); looking.sweep(); }, 5 * 60_000);
  sweeper.unref();

  return new Promise<{ port: number; close: () => Promise<void> }>((ready, reject) => {
    server.once("error", reject);
    server.listen(options.port, options.host, () => {
      ready({
        port: (server.address() as { port: number }).port,
        close: () => new Promise((done) => {
          clearInterval(sweeper);
          rooms.shutdown();
          sockets.close();
          server.close(() => { db.close(); done(); });
          server.closeAllConnections();
        }),
      });
    });
  });
}
