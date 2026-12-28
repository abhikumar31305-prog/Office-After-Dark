/**
 * A full 64-player tournament over real sockets, plus a host and four spectator screens.
 * Every "phone" is a separate connection that only knows what the server sends it.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";

const PLAYERS = Number(process.argv[2] ?? 64), PORT = 3112, ROUNDS = 5;
const dir = mkdtempSync(join(tmpdir(), "office-load-"));
const server = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "dist/server/index.js"], {
  env: { ...process.env, PORT: String(PORT), DATABASE_PATH: join(dir, "load.db") }, stdio: "ignore",
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const base = `http://localhost:${PORT}`;
const fail = (why) => { console.error(`FAILED ${why}`); server.kill(); process.exit(1); };
const guard = setTimeout(() => fail("timed out"), 90_000);
for (let i = 0; ; i++) { try { if ((await fetch(`${base}/api/health`)).ok) break; } catch { if (i > 50) fail("server did not start"); await wait(100); } }

const post = async (path, body) => { const r = await fetch(base + path, { method: "POST", body: JSON.stringify(body) }); if (!r.ok) fail(`${path}: ${r.status}`); return r.json(); };
let bytes = 0;
const delays = [];
function screen(code, hello) {
  const s = { view: {}, ws: new WebSocket(`ws://localhost:${PORT}/api/rooms/${code}/ws`), send: (m) => s.ws.send(JSON.stringify(m)) };
  s.ws.on("open", () => s.send({ t: "hello", ...hello }));
  s.ws.on("message", (d) => {
    bytes += d.length;
    const m = JSON.parse(d);
    if (m.t === "error") fail(`unexpected error for ${hello.as}: ${m.message}`);
    if (m.t !== "patch") return;
    if (m.set.room && m.set.room.phase !== s.view.room?.phase && s.view.room) delays.push(Date.now() - m.set.room.startedAt);
    Object.assign(s.view, m.set);
  });
  return s;
}
const all = (list, test) => (async () => { while (!list.every((s) => s.view.room && test(s.view))) await wait(10); })();

const { code, hostToken } = await post("/api/rooms", { config: { kind: "tournament", format: "crews", modes: ["incident", "hotfix", "prod"], rounds: ROUNDS } });
const seats = await Promise.all(Array.from({ length: PLAYERS }, (_, i) => post(`/api/rooms/${code}/join`, { nickname: `Player ${i + 1}`, avatar: i })));
const host = screen(code, { as: "host", token: hostToken });
const phones = seats.map((s) => screen(code, { as: "player", token: s.token }));
const tvs = Array.from({ length: 4 }, () => screen(code, { as: "tv" }));
const everyone = [host, ...phones, ...tvs];
await all(everyone, (v) => v.players.filter((p) => p.online).length === PLAYERS);
console.log(`${PLAYERS} players connected to ${code}`);

host.send({ t: "start" });
await all(everyone, (v) => v.room.phase === "seating");
const sizes = host.view.teams.map((t) => host.view.players.filter((p) => p.teamId === t.id).length);
console.log(`${sizes.length} crews of ${Math.min(...sizes)} to ${Math.max(...sizes)}`);

for (let r = 0; r < ROUNDS; r++) {
  for (const phase of ["briefing", "discussion", "decision"]) { host.send({ t: "next" }); await all(everyone, (v) => v.room.phase === phase && v.room.roundIndex === r); }
  await all(phones, (v) => v.crew);
  if (r === 1) { // Ten people lose signal in the middle of a round and come back.
    for (const p of phones.slice(0, 10)) p.ws.terminate();
    await all([host], (v) => v.players.filter((p) => !p.online).length === 10);
    seats.slice(0, 10).forEach((s, i) => { phones[i] = screen(code, { as: "player", token: s.token }); everyone[i + 1] = phones[i]; });
    await all(everyone, (v) => v.players.every((p) => p.online));
    await all(phones, (v) => v.crew);
  }
  await Promise.all(phones.map(async (p, i) => {
    await wait(Math.random() * 600);
    const { round, crew, me, players } = p.view;
    if (round.mode === "hotfix") { if (i % 4 === 0) p.send({ t: "move", step: crew.order[0], to: 2 }); await wait(700); }
    else {
      p.send({ t: "pick", choice: Math.floor(Math.random() * 4) });
      const mate = players.find((x) => x.teamId === me.teamId && x.id !== me.id);
      p.send({ t: "flag", target: round.mode === "incident" ? "ABCDEF"[i % 6] : mate.id });
    }
    p.send({ t: "lock" });
  }));
  await all(everyone, (v) => v.reveal && v.room.phase === "reveal");
  if (new Set(everyone.map((s) => JSON.stringify([s.view.teams, s.view.reveal]))).size !== 1) fail("screens disagree about the result");
  console.log(`round ${r + 1} (${host.view.round.mode}): all ${everyone.length} screens agree, leader has ${Math.max(...host.view.teams.map((t) => t.score))}`);
  host.send({ t: "next" });
  await all(everyone, (v) => v.room.phase === (r === ROUNDS - 1 ? "finished" : "standings"));
}
if (!host.view.finale.awards.length || !host.view.teams.some((t) => t.rank === 1)) fail("no winner");
delays.sort((a, b) => a - b);
console.log(`phase changes reached screens in ${delays[Math.floor(delays.length / 2)]} ms (median), ${delays[Math.floor(delays.length * 0.99)]} ms (99th percentile)`);
console.log(`${Math.round(bytes / everyone.length / 1024)} KB per screen for the whole tournament`);
clearTimeout(guard);
server.kill();
rmSync(dir, { recursive: true, force: true });
process.exit(0);
