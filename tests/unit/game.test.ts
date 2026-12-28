import { beforeEach, describe, expect, it } from "vitest";
import { getCase, getIncident } from "../../content";
import { Game } from "../../engine/game";
import { crewCount, deal, planRounds } from "../../engine/plan";
import { seeded } from "../../engine/random";
import { timing } from "../../engine/timing";
import { FORGED, memoryStore, type Snapshot } from "../../engine/types";
import { viewFor } from "../../engine/view";
import { LETTERS, MODES, type Mode, type RoomConfig } from "../../shared/protocol";

const T = timing();
let now = 1_000_000;

function newGame(config: Partial<RoomConfig> = {}, screenHost = false, seed = 7) {
  now = 1_000_000;
  const s: Snapshot = {
    room: {
      code: "ABCDEF", config: { kind: "quick", format: "crews", modes: MODES, rounds: 3, ...config }, phase: "lobby",
      gameNo: 1, startedAt: now, endsAt: null, paused: null, roundIndex: -1, createdAt: now, activeAt: now,
      hostIsScreen: screenHost, hostTokenHash: "", hostOnline: screenHost, hostOfflineSince: null, usedScenarios: [],
    },
    players: [], teams: [], rounds: [], votes: [], boards: [], scores: [],
  };
  return new Game(s, memoryStore, T, seeded(seed));
}
function fill(g: Game, n: number) {
  for (let i = 0; i < n; i++) {
    g.join({ id: `p${i}`, name: `Player ${i}`, avatar: i, tokenHash: "", isHost: i === 0 && !g.s.room.hostIsScreen }, now + i);
    g.setOnline({ as: "player", id: `p${i}` }, true, now);
  }
  return g;
}
const host = { as: "player", id: "p0" } as const;
const next = (g: Game, actor: { as: "host" } | typeof host = host) => expect(g.hostAction(actor, { t: "next" }, ++now)).toBeNull();
function toPhase(g: Game, phase: string, actor: { as: "host" } | typeof host = host) {
  if (g.s.room.phase === "lobby") expect(g.hostAction(actor, { t: "start" }, ++now)).toBeNull();
  for (let i = 0; g.s.room.phase !== phase && i < 60; i++) next(g, actor);
  expect(g.s.room.phase).toBe(phase);
}
const wake = (g: Game) => { now = g.nextWake()!; g.tick(now); };
const view = (g: Game, id: string | null) => viewFor(g, id, now, T.handover);

describe("crews and evidence", () => {
  it("splits any crowd into crews that differ by at most one", () => {
    for (let n = 8; n <= 64; n++) {
      const g = fill(newGame({ kind: "tournament", rounds: 5 }, true), n);
      expect(g.hostAction({ as: "host" }, { t: "start" }, now)).toBeNull();
      const sizes = g.s.teams.map((t) => g.s.players.filter((p) => p.teamId === t.id).length);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(3);
      expect(new Set(g.s.teams.map((t) => t.crew)).size).toBe(crewCount(n, true));
    }
  });
  it("deals every exhibit and leaves nobody empty-handed", () => {
    for (let n = 1; n <= 12; n++) {
      const hands = deal([0, 1, 2, 3, 4, 5], Array.from({ length: n }, (_, i) => `p${i}`), seeded(n));
      expect(new Set(Object.values(hands).flat()).size).toBe(6);
      expect(Object.values(hands).every((h) => h.length > 0)).toBe(true);
    }
  });
  it("plans distinct scenarios, raises difficulty and saves overtime for last", () => {
    const plan = planRounds({ modes: MODES, rounds: 9, used: [], smallestCrew: 4 }, seeded(3));
    expect(new Set(plan.map((r) => r.scenarioId)).size).toBe(9);
    expect(plan.map((r) => r.twist)[0]).toBeNull();
    expect(plan.at(-1)!.twist).toBe("overtime");
    const levels = plan.filter((r) => r.mode === "hotfix").map((r) => r.level);
    expect(levels).toEqual([...levels].sort());
  });
});

describe("privacy", () => {
  it("only ever sends a player their own evidence, and spectators none, before the reveal", () => {
    for (const mode of MODES) {
      const g = fill(newGame({ modes: [mode], rounds: 1 }), 9);
      for (const phase of ["briefing", "discussion", "decision"]) {
        toPhase(g, phase);
        const round = g.round!;
        for (const id of [...g.s.players.map((p) => p.id), null]) {
          const seen = JSON.stringify(view(g, id));
          const own = id ? round.holdings[id]!.map((x) => view(g, id).secret?.exhibits.find((e) => e.letter === LETTERS[round.letters.indexOf(x)])) : [];
          if (phase !== "briefing") expect(own.every(Boolean)).toBe(true);
          for (const other of g.s.players) {
            if (other.id === id || phase === "briefing") continue;
            for (const e of view(g, other.id).secret!.exhibits) {
              const alsoMine = view(g, id).secret?.exhibits.some((m) => m.text === e.text);
              if (!alsoMine) expect(seen).not.toContain(JSON.stringify(e.text).slice(1, -1));
            }
          }
          expect(view(g, id).reveal).toBeNull();
          expect(seen).not.toMatch(/forged|"moles"|scenarioId|tokenHash/);
        }
      }
    }
  });
  it("shows the truth to the mole and to nobody else", () => {
    const g = fill(newGame({ modes: ["prod"], rounds: 1 }), 7);
    toPhase(g, "decision");
    const moles = g.s.players.filter((p) => view(g, p.id).secret!.mole);
    expect(moles.map((m) => m.id).sort()).toEqual(Object.values(g.round!.moles).sort());
    expect(moles).toHaveLength(2);
    const h = fill(newGame({ modes: ["prod"], rounds: 1 }), 3);
    toPhase(h, "decision");
    const mole = h.s.players.filter((p) => view(h, p.id).secret!.mole);
    expect(mole).toHaveLength(1);
    expect(h.round!.holdings[mole[0]!.id]).toEqual([FORGED]);
    expect(view(h, mole[0]!.id).crew!.holders).toEqual([]);
  });
  it("hides crew votes from other crews", () => {
    const g = fill(newGame({ modes: ["incident"], rounds: 1 }), 8);
    toPhase(g, "decision");
    g.playerAction("p1", { t: "pick", choice: 3 }, now);
    const team = g.player("p1")!.teamId;
    for (const p of g.s.players) {
      const sees = view(g, p.id).crew!.votes.some((v) => v.playerId === "p1");
      expect(sees).toBe(p.teamId === team);
    }
  });
});

describe("a round", () => {
  let g: Game;
  beforeEach(() => { g = fill(newGame({ modes: ["incident"], rounds: 1 }), 4); toPhase(g, "decision"); });

  it("refuses votes outside the decision phase", () => {
    const h = fill(newGame({ modes: ["incident"] }), 2);
    toPhase(h, "discussion");
    expect(h.playerAction("p0", { t: "pick", choice: 0 }, now)).toBe("wrong_phase");
  });
  it("accepts one locked answer per player", () => {
    expect(g.playerAction("p1", { t: "lock" }, now)).toBe("nothing_to_lock");
    expect(g.playerAction("p1", { t: "pick", choice: 1 }, now)).toBeNull();
    expect(g.playerAction("p1", { t: "pick", choice: 2 }, now)).toBeNull();
    expect(g.playerAction("p1", { t: "lock" }, now)).toBeNull();
    expect(g.playerAction("p1", { t: "pick", choice: 0 }, now)).toBe("already_locked");
    expect(g.playerAction("p1", { t: "lock" }, now)).toBe("already_locked");
    expect(g.s.votes.filter((v) => v.playerId === "p1")).toHaveLength(1);
  });
  it("refuses anything at or after the deadline", () => {
    expect(g.playerAction("p1", { t: "pick", choice: 1 }, g.s.room.endsAt!)).toBe("wrong_phase");
  });
  it("ends early when everyone still connected has locked in, and keeps the full speed bonus", () => {
    const deadline = g.s.room.endsAt!;
    const start = g.s.room.startedAt;
    const answer = g.answer(g.round!);
    now = start + (deadline - start) / 2;
    g.setOnline({ as: "player", id: "p3" }, false, now);
    for (const id of ["p0", "p1", "p2"]) {
      g.playerAction(id, { t: "pick", choice: answer }, now);
      g.playerAction(id, { t: "lock" }, now);
    }
    expect(g.s.room.endsAt).toBe(now + T.lastCall);
    wake(g);
    expect(g.s.room.phase).toBe("reveal");
    const pair = view(g, "p0").reveal!.units.map((u) => u.lines.find((l) => l.reason === "speed")?.points);
    expect(pair).toEqual([25]);
  });
  it("awards points once, and totals match the ledger", () => {
    const answer = g.answer(g.round!);
    for (const p of g.s.players) { g.playerAction(p.id, { t: "pick", choice: answer }, now); g.playerAction(p.id, { t: "lock" }, now); }
    wake(g);
    const rows = g.s.scores.length;
    g.tick(now); g.tick(now);
    expect(g.s.scores).toHaveLength(rows);
    for (const t of view(g, null).teams) {
      expect(t.score).toBe(g.s.scores.filter((x) => x.subject === t.id).reduce((n, x) => n + x.points, 0));
      expect(t.score).toBe(160);
    }
  });
  it("names the exhibit that contradicts the truth as the forgery", () => {
    next(g);
    const r = view(g, null).reveal!;
    expect(r.exhibits.filter((e) => e.forged).map((e) => e.text)).toEqual([getIncident(g.round!.scenarioId).forged[1]]);
    expect(view(g, null).round!.options[r.answer]).toBe(getIncident(g.round!.scenarioId).theories[getIncident(g.round!.scenarioId).answer]);
  });
  it("freezes while paused and gives the time back", () => {
    const left = g.s.room.endsAt! - now;
    g.hostAction(host, { t: "pause" }, now);
    expect(g.playerAction("p1", { t: "pick", choice: 1 }, now)).toBe("wrong_phase");
    now += 500_000;
    g.tick(now);
    expect(g.s.room.phase).toBe("decision");
    g.hostAction(host, { t: "resume" }, now);
    expect(g.s.room.endsAt! - now).toBe(left);
  });
});

describe("hotfix board", () => {
  it("is shared by the crew, and a move cancels earlier sign-offs", () => {
    const g = fill(newGame({ modes: ["hotfix"], rounds: 1 }), 3);
    toPhase(g, "decision");
    const before = view(g, "p1").crew!.order!;
    expect(g.playerAction("p1", { t: "lock" }, now)).toBeNull();
    expect(g.playerAction("p2", { t: "move", step: before[0]!, to: 2 }, now)).toBeNull();
    const after = view(g, "p0").crew!;
    expect(after.order![2]).toBe(before[0]);
    expect(after.votes.every((v) => !v.locked)).toBe(true);
    expect(after.lastMove).toEqual({ by: "p2", step: before[0] });
    expect(g.playerAction("p2", { t: "move", step: 5, to: 0 }, now)).toBe("bad_target");
  });
});

describe("dropouts and hosts", () => {
  it("passes an absent player's evidence to a crewmate, and takes it back on return", () => {
    const g = fill(newGame({ modes: ["incident"], rounds: 1 }), 3);
    toPhase(g, "discussion");
    const total = () => new Set(["p0", "p2"].flatMap((id) => view(g, id).secret!.exhibits.map((e) => e.letter))).size;
    g.setOnline({ as: "player", id: "p1" }, false, now);
    expect(total()).toBe(4);
    now += T.handover;
    expect(total()).toBe(6);
    expect(["p0", "p2"].flatMap((id) => view(g, id).secret!.exhibits).some((e) => e.from === "Player 1")).toBe(true);
    g.setOnline({ as: "player", id: "p1" }, true, now);
    expect(total()).toBe(4);
    expect(view(g, "p1").secret!.exhibits).toHaveLength(2);
  });
  it("hands the host role on, but only after a grace period", () => {
    const g = fill(newGame(), 3);
    g.setOnline(host, false, now);
    g.tick(now + T.hostGrace - 1);
    expect(g.player("p0")!.isHost).toBe(true);
    g.tick(now + T.hostGrace);
    expect(g.s.players.filter((p) => p.isHost).map((p) => p.id)).toEqual(["p1"]);
  });
  it("only lets the host run the game", () => {
    const g = fill(newGame(), 3);
    expect(g.hostAction({ as: "player", id: "p1" }, { t: "start" }, now)).toBe("not_allowed");
    expect(g.hostAction({ as: "player", id: "p1" }, { t: "kick", playerId: "p2" }, now)).toBe("not_allowed");
  });
  it("keeps a tournament moving if the host screen dies", () => {
    const g = fill(newGame({ kind: "tournament", rounds: 5 }, true), 8);
    toPhase(g, "standings", { as: "host" });
    expect(g.nextWake()).toBeNull();
    g.setOnline({ as: "host" }, false, now);
    wake(g);
    expect(g.s.room.phase).toBe("briefing");
  });
  it("closes a tournament to newcomers once it starts, and needs eight people", () => {
    const g = fill(newGame({ kind: "tournament", rounds: 5 }, true), 7);
    expect(g.hostAction({ as: "host" }, { t: "start" }, now)).toBe("need_players");
    expect(g.joinError()).toBeNull();
    g.join({ id: "late", name: "Late", avatar: 0, tokenHash: "" }, now);
    g.setOnline({ as: "player", id: "late" }, true, now);
    expect(g.hostAction({ as: "host" }, { t: "start" }, now)).toBeNull();
    expect(g.joinError()).toBe("closed");
  });
  it("gives duplicate nicknames a number", () => {
    const g = newGame();
    const names = ["Asha", "asha", "Asha"].map((name, i) => g.join({ id: `${i}`, name, avatar: 0, tokenHash: "" }, now).name);
    expect(names).toEqual(["Asha", "asha 2", "Asha 3"]);
  });
});

describe("whole games", () => {
  const cases: [string, Partial<RoomConfig>, number, boolean][] = [
    ["1 player practising", {}, 1, false], ["2 players", {}, 2, false], ["2 solo", { format: "solo" }, 2, false],
    ["5 players", { rounds: 7 }, 5, false], ["12 players", { rounds: 9 }, 12, false],
    ["12 solo", { format: "solo", rounds: 9 }, 12, false], ["64 in a tournament", { kind: "tournament", rounds: 7 }, 64, true],
  ];
  it.each(cases)("%s: plays to the end on the clock alone", (_, config, n, screen) => {
    for (let seed = 1; seed <= 8; seed++) {
      const g = fill(newGame(config, screen, seed), n);
      const actor = screen ? ({ as: "host" } as const) : host;
      const rng = seeded(seed);
      expect(g.hostAction(actor, { t: "start" }, now)).toBeNull();
      const modes = new Set<Mode>();
      for (let i = 0; g.s.room.phase !== "finished" && i < 200; i++) {
        if (g.s.room.phase === "decision") {
          modes.add(g.round!.mode);
          for (const p of g.participants()) {
            if (g.round!.mode !== "hotfix") {
              expect(g.playerAction(p.id, { t: "pick", choice: Math.floor(rng() * 4) }, now)).toBeNull();
              const targets = g.flagTargets(p);
              if (targets.length) expect(g.playerAction(p.id, { t: "flag", target: targets[0]! }, now)).toBeNull();
            }
            g.playerAction(p.id, { t: "lock" }, now + 5);
          }
        }
        for (const p of g.s.players.slice(0, 3)) view(g, p.id);
        if (g.nextWake() === null) next(g, actor); else wake(g);
      }
      const end = view(g, null);
      expect(end.room.phase).toBe("finished");
      expect(end.finale!.awards.length).toBeGreaterThan(0);
      expect(g.s.rounds.every((r) => r.scored)).toBe(true);
      expect(Math.max(...Object.values(end.finale!.grades))).toBeLessThanOrEqual(100);
      expect(g.hostAction(actor, { t: "rematch" }, ++now)).toBeNull();
      expect(view(g, null).players.every((p) => p.score === 0)).toBe(true);
    }
  });
  it("lets a latecomer into a quick game from the next round", () => {
    const g = fill(newGame({ modes: ["incident"], rounds: 3 }), 4);
    toPhase(g, "discussion");
    g.join({ id: "late", name: "Late", avatar: 0, tokenHash: "" }, now);
    g.setOnline({ as: "player", id: "late" }, true, now);
    expect(view(g, "late").me!.inRound).toBe(false);
    expect(view(g, "late").secret).toBeNull();
    next(g);
    expect(g.playerAction("late", { t: "pick", choice: 0 }, now)).toBe("not_allowed");
    toPhase(g, "standings"); next(g); next(g);
    expect(view(g, "late").secret!.exhibits.length).toBeGreaterThan(0);
  });
  it("names a culprit who is one of the suspects on screen", () => {
    const g = fill(newGame({ modes: ["prod"], rounds: 1 }), 3);
    toPhase(g, "reveal");
    const v = view(g, null);
    const sc = getCase(g.round!.scenarioId);
    expect(v.round!.options[v.reveal!.answer]).toBe(sc.suspects[sc.culprit]);
  });
});
