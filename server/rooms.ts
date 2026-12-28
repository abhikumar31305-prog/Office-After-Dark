import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { WebSocket } from "ws";
import { Game, type ActionError, type Actor } from "../engine/game";
import { timing, type Timing } from "../engine/timing";
import type { Snapshot } from "../engine/types";
import { viewFor } from "../engine/view";
import {
  LIMITS, type ClientMessage, type CreateRoomRequest, type CreateRoomResponse, type JoinResponse,
  type RoomPeek, type ServerMessage, type View,
} from "../shared/protocol";
import type { Database } from "./db";
import { Bucket } from "./limits";
import { CODE_ALPHABET } from "./validate";

const ERRORS: Record<ActionError | "name", string> = {
  not_allowed: "Only the host can do that.",
  wrong_phase: "Too late for that. The game has moved on.",
  already_locked: "Your answer is already locked in.",
  bad_target: "That choice is not available.",
  need_players: "Not enough players yet.",
  room_full: "This room is full.",
  closed: "This game has already started. You can still watch it.",
  nothing_to_lock: "Pick an answer first.",
  name: "Please choose a different nickname.",
};
export class RoomError extends Error {
  constructor(readonly code: keyof typeof ERRORS) { super(ERRORS[code]); }
}

const secureRandom = () => randomInt(0, 2 ** 47) / 2 ** 47;
const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");
const secret = () => randomBytes(24).toString("base64url");
const matches = (given: string, storedHash: string) => timingSafeEqual(Buffer.from(hash(given)), Buffer.from(storedHash));

const HOUR = 3_600_000;
const FLUSH_MS = 40;
const MAX_SOCKETS = 160;

interface Client {
  ws: WebSocket;
  actor: Actor | null;
  /** The last JSON sent for each section of the view, so only changed sections go out. */
  sent: Map<keyof View, string>;
  bucket: Bucket;
  alive: boolean;
}

/** One live room: its rules engine, its sockets and its single wake-up timer. */
class Room {
  readonly clients = new Set<Client>();
  private wake: NodeJS.Timeout | null = null;
  private flushing: NodeJS.Timeout | null = null;

  constructor(readonly game: Game, private readonly db: Database, private readonly clock: Timing) { this.schedule(); }

  get code() { return this.game.s.room.code; }

  /** Every change goes through here: catch up with the clock, apply, save, reschedule, tell everyone. */
  change<T>(work: (now: number) => T): T {
    const now = Date.now();
    const out = this.db.transaction(() => {
      this.game.tick(now);
      const result = work(now);
      this.game.tick(now);
      return result;
    });
    this.schedule();
    this.flushing ??= setTimeout(() => { this.flushing = null; this.flush(); }, FLUSH_MS);
    return out;
  }

  private schedule() {
    if (this.wake) clearTimeout(this.wake);
    const at = this.game.nextWake();
    this.wake = at === null ? null : setTimeout(() => this.change(() => undefined), Math.max(15, at - Date.now()));
  }

  flush() { for (const c of this.clients) this.sendView(c); }

  sendView(c: Client) {
    const view = viewFor(this.game, c.actor?.as === "player" ? c.actor.id : null, Date.now(), this.clock.handover);
    const full = c.sent.size === 0;
    const set: Partial<View> = {};
    for (const key of Object.keys(view) as (keyof View)[]) {
      const json = JSON.stringify(view[key]);
      if (c.sent.get(key) === json) continue;
      c.sent.set(key, json);
      Object.assign(set, { [key]: view[key] });
    }
    if (Object.keys(set).length) send(c.ws, { t: "patch", set, full });
  }

  stop() {
    if (this.wake) clearTimeout(this.wake);
    if (this.flushing) clearTimeout(this.flushing);
  }
}

export function send(ws: WebSocket, message: ServerMessage) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
}
function bye(ws: WebSocket, code: Extract<ServerMessage, { t: "bye" }>["code"], message: string) {
  send(ws, { t: "bye", code, message });
  ws.close(4000, code);
}

export class Rooms {
  private readonly live = new Map<string, Room>();
  private readonly clock: Timing;
  private readonly beat: NodeJS.Timeout;

  constructor(private readonly db: Database, scale = 1, heartbeatMs = 12_000) {
    this.clock = timing(scale);
    this.beat = setInterval(() => this.heartbeat(), heartbeatMs);
    this.beat.unref();
  }

  get stats() { return { rooms: this.live.size, sockets: [...this.live.values()].reduce((n, r) => n + r.clients.size, 0) }; }

  private open(snapshot: Snapshot): Room {
    const { code } = snapshot.room;
    const room = new Room(new Game(snapshot, this.db.storeFor(code), this.clock, secureRandom), this.db, this.clock);
    this.live.set(code, room);
    return room;
  }

  get(code: string): Room | null {
    const found = this.live.get(code);
    if (found) return found;
    const now = Date.now();
    const saved = this.db.load(code, now);
    if (!saved) return null;
    // After a server restart, give people time to reconnect before the clock runs out on them.
    if (saved.room.endsAt !== null && saved.room.paused === null) saved.room.endsAt = Math.max(saved.room.endsAt, now + 20_000);
    return this.open(saved);
  }

  create(req: CreateRoomRequest, name: string | null): CreateRoomResponse {
    const now = Date.now();
    let code: string;
    do code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
    while (this.live.has(code) || this.db.exists(code));
    const hostToken = secret();
    const plays = req.nickname !== undefined;
    const room = this.open({
      room: {
        code, config: req.config, phase: "lobby", gameNo: 1, startedAt: now, endsAt: null, paused: null,
        roundIndex: -1, createdAt: now, activeAt: now, hostIsScreen: !plays, hostTokenHash: hash(hostToken),
        hostOnline: false, hostOfflineSince: now, usedScenarios: [],
      },
      players: [], teams: [], rounds: [], votes: [], boards: [], scores: [],
    });
    this.db.storeFor(code).room(room.game.s.room);
    const playerToken = plays ? this.addPlayer(room, name!, req.avatar ?? 0, true).token : null;
    return { code, hostToken, playerToken };
  }

  private addPlayer(room: Room, name: string, avatar: number, isHost = false): JoinResponse {
    const id = randomBytes(6).toString("base64url");
    const key = secret();
    room.change((now) => room.game.join({ id, name, avatar, tokenHash: hash(key), isHost }, now));
    return { playerId: id, token: `${id}.${key}` };
  }

  join(code: string, name: string, avatar: number): JoinResponse | null {
    const room = this.get(code);
    if (!room) return null;
    const problem = room.game.joinError();
    if (problem) throw new RoomError(problem);
    return this.addPlayer(room, name, avatar);
  }

  peek(code: string): RoomPeek | null {
    const g = this.get(code)?.game;
    if (!g) return null;
    const { config, phase } = g.s.room;
    return { code, kind: config.kind, phase, players: g.s.players.length, max: LIMITS[config.kind].max, joinable: g.joinError() === null };
  }

  connect(code: string, ws: WebSocket) {
    const room = this.get(code);
    if (!room) return bye(ws, "unknown", "That room does not exist, or it has closed.");
    if (room.clients.size >= MAX_SOCKETS) return bye(ws, "closed", "Too many screens are connected to this room.");
    const client: Client = { ws, actor: null, sent: new Map(), bucket: new Bucket(25, 8), alive: true };
    let greeted = false;
    const helloBy = setTimeout(() => { if (!greeted) ws.close(4001, "no hello"); }, 8_000);

    ws.on("pong", () => { client.alive = true; });
    ws.on("error", () => ws.terminate());
    ws.on("close", () => {
      clearTimeout(helloBy);
      // Already detached: replaced by a newer tab, kicked, or the server is shutting down.
      if (!room.clients.delete(client)) return;
      const { actor } = client;
      if (actor && !this.connected(room, actor)) room.change((now) => room.game.setOnline(actor, false, now));
    });
    ws.on("message", (data, binary) => {
      client.alive = true;
      if (!client.bucket.take()) return send(ws, { t: "error", code: "slow_down", message: "Slow down a little." });
      const message = binary ? null : this.parse(String(data));
      if (!message) return send(ws, { t: "error", code: "bad_message", message: "That message was not understood." });
      if (message.t === "time") return send(ws, { t: "time", at: message.at, now: Date.now() });
      if (message.t === "hello") {
        if (greeted) return;
        greeted = true;
        return this.greet(room, client, message);
      }
      if (greeted) this.act(room, client, message);
    });
  }
  parse: (raw: string) => ClientMessage | null = () => null;

  private connected(room: Room, actor: Actor) {
    return [...room.clients].some((c) => c.actor?.as === actor.as &&
      (actor.as === "host" || (c.actor as { id: string }).id === actor.id));
  }

  private greet(room: Room, client: Client, hello: Extract<ClientMessage, { t: "hello" }>) {
    if (hello.as === "player") {
      const [id = "", key = ""] = (hello.token ?? "").split(".");
      const player = room.game.player(id);
      if (!player || !matches(key, player.tokenHash)) return bye(client.ws, "unknown", "You are not in this room any more. Join again.");
      for (const c of room.clients) {
        if (c.actor?.as === "player" && c.actor.id === id) {
          room.clients.delete(c);
          bye(c.ws, "replaced", "You opened the game somewhere else.");
        }
      }
      client.actor = { as: "player", id };
    } else if (hello.as === "host") {
      if (!hello.token || !matches(hello.token, room.game.s.room.hostTokenHash)) {
        return bye(client.ws, "unknown", "This screen is not the host of that room.");
      }
      client.actor = { as: "host" };
    }
    room.clients.add(client);
    if (client.actor) room.change((now) => room.game.setOnline(client.actor!, true, now));
    room.sendView(client);
  }

  private act(room: Room, client: Client, message: Exclude<ClientMessage, { t: "hello" | "time" }>) {
    const { actor } = client;
    if (!actor) return send(client.ws, { t: "error", code: "not_allowed", message: "This screen can only watch." });
    let problem: ActionError | null;
    switch (message.t) {
      case "ready": case "avatar": case "pick": case "flag": case "move": case "lock":
        problem = actor.as === "player" ? room.change((now) => room.game.playerAction(actor.id, message, now)) : "not_allowed";
        break;
      default:
        problem = room.change((now) => room.game.hostAction(actor, message, now));
        if (!problem && message.t === "kick") {
          for (const c of [...room.clients]) {
            if (c.actor?.as === "player" && c.actor.id === message.playerId) {
              room.clients.delete(c);
              bye(c.ws, "kicked", "The host removed you from this room.");
            }
          }
        }
    }
    if (problem) send(client.ws, { t: "error", code: problem, message: ERRORS[problem] });
  }

  private heartbeat() {
    for (const room of this.live.values()) {
      for (const c of room.clients) {
        if (!c.alive) { c.ws.terminate(); continue; }
        c.alive = false;
        c.ws.ping();
      }
    }
  }

  /** Forgets rooms nobody has touched: lobbies after 2 hours, everything after 24. */
  sweep(now = Date.now()) {
    for (const [code, room] of this.live) {
      if (room.clients.size) { room.game.s.room.activeAt = now; continue; }
      const idle = now - room.game.s.room.activeAt;
      if (idle > (room.game.s.room.phase === "lobby" ? 2 : 24) * HOUR) this.db.remove(code);
      else if (idle < 10 * 60_000) continue;
      room.stop();
      this.live.delete(code);
    }
    for (const code of this.db.staleRooms(now - 24 * HOUR)) if (!this.live.has(code)) this.db.remove(code);
  }

  shutdown() {
    clearInterval(this.beat);
    for (const room of this.live.values()) {
      room.stop();
      const open = [...room.clients];
      room.clients.clear();
      for (const c of open) c.ws.close(1012, "restarting");
    }
    this.live.clear();
  }
}
