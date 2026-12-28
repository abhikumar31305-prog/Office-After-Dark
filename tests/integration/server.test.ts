import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { startApp } from "../../server/app";
import { Database } from "../../server/db";
import type { ClientMessage, CreateRoomResponse, JoinResponse, ServerMessage, View } from "../../shared/protocol";

const dir = mkdtempSync(join(tmpdir(), "office-"));
const options = {
  port: 0, host: "127.0.0.1", dbPath: join(dir, "test.db"), clientDir: join(dir, "none"),
  publicUrl: null, trustProxy: true, timeScale: 1,
};
let app: Awaited<ReturnType<typeof startApp>>;
beforeAll(async () => { app = await startApp(options); });
afterAll(async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); });

const api = async <T,>(path: string, body?: unknown, ip = "1.1.1.1") => {
  const res = await fetch(`http://127.0.0.1:${app.port}${path}`, {
    method: body === undefined ? "GET" : "POST", headers: { "x-forwarded-for": ip },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json()) as T };
};

/** A phone, reduced to its socket. */
class Phone {
  view = {} as View;
  log: ServerMessage[] = [];
  raw = "";
  private constructor(readonly ws: WebSocket) {
    ws.on("message", (d) => {
      const m = JSON.parse(String(d)) as ServerMessage;
      this.raw += String(d);
      this.log.push(m);
      if (m.t === "patch") Object.assign(this.view, m.set);
    });
  }
  static async open(code: string, hello: Omit<Extract<ClientMessage, { t: "hello" }>, "t">) {
    const ws = new WebSocket(`ws://127.0.0.1:${app.port}/api/rooms/${code}/ws`);
    const phone = new Phone(ws);
    await new Promise((ok, no) => { ws.once("open", ok); ws.once("error", no); });
    phone.send({ t: "hello", ...hello });
    return phone;
  }
  send(m: ClientMessage) { this.ws.send(JSON.stringify(m)); }
  async until(test: (v: View) => unknown, what = test.toString()) {
    for (let i = 0; i < 400; i++) {
      if (this.view.room && test(this.view)) return this.view;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error(`Timed out waiting for ${what}`);
  }
  async saw(test: (m: ServerMessage) => unknown) {
    for (let i = 0; i < 300; i++) {
      const hit = this.log.find(test);
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error(`Never saw ${test}`);
  }
}

const quick = { kind: "quick", format: "crews", modes: ["incident"], rounds: 3 };
async function room(names: string[], config: object = quick) {
  const { body: made } = await api<CreateRoomResponse>("/api/rooms", { config, nickname: names[0] });
  const tokens = [made.playerToken!];
  for (const nickname of names.slice(1)) tokens.push((await api<JoinResponse>(`/api/rooms/${made.code}/join`, { nickname })).body.token);
  const phones = await Promise.all(tokens.map((token) => Phone.open(made.code, { as: "player", token })));
  await phones[0]!.until((v) => v.players.filter((p) => p.online).length === names.length);
  return { code: made.code, tokens, phones, host: phones[0]! };
}

describe("rooms over HTTP", () => {
  it("creates, finds and joins a room", async () => {
    const made = await api<CreateRoomResponse>("/api/rooms", { config: quick, nickname: "Asha" });
    expect(made.status).toBe(201);
    expect(made.body.code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    const lower = await api<{ players: number }>(`/api/rooms/${made.body.code.toLowerCase()}`);
    expect(lower.body.players).toBe(1);
    expect((await api(`/api/rooms/${made.body.code}/join`, { nickname: "Ben" })).status).toBe(201);
  });
  it("rejects bad input with a clear status", async () => {
    expect((await api("/api/rooms/ZZZZZZ")).status).toBe(404);
    expect((await api("/api/rooms/nope!!")).status).toBe(404);
    expect((await api("/api/rooms", { config: { ...quick, rounds: 99 } })).status).toBe(400);
    expect((await api("/api/rooms", { config: { ...quick, kind: "tournament", format: "solo", rounds: 5 } })).status).toBe(400);
    const { body } = await api<CreateRoomResponse>("/api/rooms", { config: quick });
    for (const nickname of ["", "   ", "\u200b\u200b", "!!!", 7, null, "x".repeat(500)]) {
      expect((await api(`/api/rooms/${body.code}/join`, { nickname })).status, String(nickname)).toBe(400);
    }
  });
  it("stops at 12 quick players and 64 tournament players", async () => {
    for (const [config, max] of [[quick, 12], [{ ...quick, kind: "tournament", rounds: 5 }, 64]] as const) {
      const { body } = await api<CreateRoomResponse>("/api/rooms", { config });
      const codes = await Promise.all(Array.from({ length: max + 2 }, (_, i) =>
        api(`/api/rooms/${body.code}/join`, { nickname: `P${i}` }).then((r) => r.status)));
      expect(codes.filter((c) => c === 201)).toHaveLength(max);
      expect(codes.filter((c) => c === 409)).toHaveLength(2);
    }
  });
  it("limits how fast one address can open rooms", async () => {
    const codes = [];
    for (let i = 0; i < 25; i++) codes.push((await api("/api/rooms", { config: quick }, "9.9.9.9")).status);
    expect(codes.filter((c) => c === 429).length).toBeGreaterThanOrEqual(4);
  });
});

describe("rooms over sockets", () => {
  it("shows one player's action to the others straight away", async () => {
    const { phones, host } = await room(["Asha", "Ben", "Chen"]);
    phones[1]!.send({ t: "ready", on: true });
    await host.until((v) => v.players.find((p) => p.name === "Ben")!.ready);
    host.send({ t: "start" });
    await phones[2]!.until((v) => v.room.phase === "seating");
    for (const phase of ["briefing", "discussion", "decision"]) {
      host.send({ t: "next" });
      await Promise.all(phones.map((p) => p.until((v) => v.room.phase === phase)));
    }
    phones[1]!.send({ t: "pick", choice: 2 });
    const me = phones[1]!.view.me!.id;
    for (const p of [host, phones[2]!]) await p.until((v) => v.crew!.votes.find((x) => x.playerId === me)!.choice === 2);
    expect(new Set(phones.map((p) => p.view.room.endsAt)).size).toBe(1);
  });

  it("never puts someone else's evidence on the wire before the reveal", async () => {
    const { code, phones, host } = await room(["A1", "B2", "C3", "D4"]);
    const tv = await Phone.open(code, { as: "tv" });
    host.send({ t: "start" });
    for (const phase of ["briefing", "discussion", "decision"]) { host.send({ t: "next" }); await tv.until((v) => v.room.phase === phase); }
    await Promise.all(phones.map((p) => p.until((v) => v.secret && v.crew)));
    const texts = phones.map((p) => p.view.secret!.exhibits.map((e) => JSON.stringify(e.text).slice(1, -1)));
    phones.forEach((p, i) => {
      for (const t of texts[i]!) expect(p.raw).toContain(t);
      for (const t of texts.flat().filter((x) => !texts[i]!.includes(x))) expect(p.raw).not.toContain(t);
    });
    for (const t of texts.flat()) expect(tv.raw).not.toContain(t);
    expect(tv.view.me).toBeNull();
  });

  it("refuses guests who act as host, and screens that act at all", async () => {
    const { code, phones } = await room(["Host", "Guest"]);
    phones[1]!.send({ t: "start" });
    expect(await phones[1]!.saw((m) => m.t === "error")).toMatchObject({ code: "not_allowed" });
    const tv = await Phone.open(code, { as: "tv" });
    await tv.until((v) => v.room);
    tv.send({ t: "start" });
    expect(await tv.saw((m) => m.t === "error")).toMatchObject({ code: "not_allowed" });
    expect(tv.view.room.phase).toBe("lobby");
    const thief = await Phone.open(code, { as: "host", token: "wrong" });
    expect(await thief.saw((m) => m.t === "bye")).toMatchObject({ code: "unknown" });
    const forged = await Phone.open(code, { as: "player", token: `${phones[0]!.view.me!.id}.wrong` });
    expect(await forged.saw((m) => m.t === "bye")).toMatchObject({ code: "unknown" });
  });

  it("survives junk and throttles floods", async () => {
    const { phones, host } = await room(["Calm", "Loud"]);
    for (const junk of ["{", "[]", "null", '{"t":"pick","choice":99}', '{"t":"score","points":9999}', "x".repeat(3000)]) phones[1]!.ws.send(junk);
    await phones[1]!.saw((m) => m.t === "error" && m.code === "bad_message");
    for (let i = 0; i < 60; i++) phones[1]!.send({ t: "ready", on: i % 2 === 0 });
    await phones[1]!.saw((m) => m.t === "error" && m.code === "slow_down");
    host.send({ t: "ready", on: true });
    await host.until((v) => v.players.find((p) => p.name === "Calm")!.ready);
  });

  it("restores a player after a dropped connection, and moves them to the newest tab", async () => {
    const { code, tokens, phones, host } = await room(["Stay", "Drop"]);
    host.send({ t: "start" });
    host.send({ t: "next" }); host.send({ t: "next" });
    const before = (await phones[1]!.until((v) => v.secret)).secret;
    phones[1]!.ws.terminate();
    await host.until((v) => !v.players.find((p) => p.name === "Drop")!.online);
    const again = await Phone.open(code, { as: "player", token: tokens[1]! });
    expect((await again.until((v) => v.secret)).secret).toEqual(before);
    await host.until((v) => v.players.find((p) => p.name === "Drop")!.online);
    const newer = await Phone.open(code, { as: "player", token: tokens[1]! });
    await newer.until((v) => v.secret);
    expect(await again.saw((m) => m.t === "bye")).toMatchObject({ code: "replaced" });
    expect(host.view.players.find((p) => p.name === "Drop")!.online).toBe(true);
  });

  it("removes a kicked player for good", async () => {
    const { code, tokens, phones, host } = await room(["Boss", "Rude", "Nice"]);
    host.send({ t: "kick", playerId: phones[1]!.view.me!.id });
    expect(await phones[1]!.saw((m) => m.t === "bye")).toMatchObject({ code: "kicked" });
    await host.until((v) => v.players.length === 2);
    const back = await Phone.open(code, { as: "player", token: tokens[1]! });
    expect(await back.saw((m) => m.t === "bye")).toMatchObject({ code: "unknown" });
  });

  it("keeps scores through a server restart", async () => {
    const { code, tokens, phones, host } = await room(["Kai", "Lena", "Mo"]);
    host.send({ t: "start" });
    for (let i = 0; i < 3; i++) host.send({ t: "next" });
    await Promise.all(phones.map((p) => p.until((v) => v.room.phase === "decision")));
    for (const p of phones) { p.send({ t: "pick", choice: 1 }); p.send({ t: "lock" }); }
    const before = await host.until((v) => v.reveal);
    const port = app.port;
    await app.close();
    app = await startApp({ ...options, port });
    const back = await Phone.open(code, { as: "player", token: tokens[0]! });
    const after = await back.until((v) => v.reveal);
    expect(after.reveal).toEqual(before.reveal);
    expect(after.teams.map((t) => t.score)).toEqual(before.teams.map((t) => t.score));
    expect(after.room.phase).toBe("reveal");
  });
});

it("blocks impossible rows at the database level", () => {
  const db = new Database(":memory:");
  const store = db.storeFor("ABCDEF");
  store.room({
    code: "ABCDEF", config: { kind: "quick", format: "crews", modes: ["incident"], rounds: 3 }, phase: "lobby", gameNo: 1,
    startedAt: 1, endsAt: null, paused: null, roundIndex: -1, createdAt: 1, activeAt: 1, hostIsScreen: false,
    hostTokenHash: "x", hostOnline: false, hostOfflineSince: null, usedScenarios: [],
  });
  store.round({
    index: 0, mode: "incident", scenarioId: "x", twist: null, level: 1, line: "", firstOfMode: true, options: [], letters: [],
    participants: [], holdings: { a: [1, 1] }, moles: {}, leaked: null, scored: false,
  });
  store.score({ round: 0, subject: "t1", reason: "solve", points: 100 });
  store.score({ round: 0, subject: "t1", reason: "solve", points: 100 });
  expect(db.load("ABCDEF", 1)!.scores).toHaveLength(1);
  expect(() => store.score({ round: 0, subject: "t1", reason: "speed", points: 9999 })).not.toThrow();
  expect(db.load("ABCDEF", 1)!.scores).toHaveLength(1);
  db.remove("ABCDEF");
  expect(db.load("ABCDEF", 1)).toBeNull();
  db.close();
});
