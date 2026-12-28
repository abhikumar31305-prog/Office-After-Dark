import { describe, expect, it } from "vitest";
import { majorityLock, plurality, scoreSoloMole, scoreUnit, speedPoints, type Ballot, type RoundFacts } from "../../engine/scoring";

const ballot = (playerId: string, over: Partial<Ballot> = {}): Ballot =>
  ({ playerId, choice: 2, flag: null, pickedAt: 1, lockedAt: 1000, online: true, ...over });
const facts = (over: Partial<RoundFacts> = {}): RoundFacts =>
  ({ mode: "incident", twist: null, startedAt: 0, endsAt: 10_000, answer: 2, correctOrder: null, forgedTargets: () => ["C"], ...over });
const points = (lines: { reason: string; points: number }[]) => Object.fromEntries(lines.map((l) => [l.reason, l.points]));

describe("plurality", () => {
  it("takes the most common pick", () => expect(plurality([{ value: 1, at: 1 }, { value: 2, at: 2 }, { value: 2, at: 3 }])).toBe(2));
  it("breaks ties by who picked first", () => expect(plurality([{ value: 1, at: 9 }, { value: 2, at: 3 }])).toBe(2));
  it("ignores blanks", () => expect(plurality([{ value: null, at: null }])).toBeNull());
});

describe("speed", () => {
  it("falls in a straight line from full to zero", () => {
    expect(speedPoints(0, 0, 100, 50)).toBe(50);
    expect(speedPoints(50, 0, 100, 50)).toBe(25);
    expect(speedPoints(100, 0, 100, 50)).toBe(0);
    expect(speedPoints(null, 0, 100, 50)).toBe(0);
  });
  it("counts from the moment most of the crew had locked in", () => {
    expect(majorityLock([ballot("a", { lockedAt: 5 }), ballot("b", { lockedAt: 9 }), ballot("c", { lockedAt: null })])).toBe(9);
    expect(majorityLock([ballot("a", { lockedAt: 5 }), ballot("b", { lockedAt: null })])).toBeNull();
  });
  it("does not wait for people who dropped out", () =>
    expect(majorityLock([ballot("a", { lockedAt: 5 }), ballot("b", { lockedAt: null, online: false })])).toBe(5));
});

describe("scoreUnit", () => {
  it("pays a correct crew in full", () => {
    const u = scoreUnit({ id: "t1", order: null, moleId: null, ballots: [ballot("a", { flag: "C" }), ballot("b", { flag: "C" })] }, facts(), "crews");
    expect(points(u.lines)).toEqual({ solve: 100, speed: 45, special: 25, crew: 20 });
    expect(points(u.personal.a!)).toEqual({ vote: 10, flag: 10 });
  });
  it("pays nothing for a wrong answer, but still credits those who dissented", () => {
    const u = scoreUnit({ id: "t1", order: null, moleId: null, ballots: [ballot("a", { choice: 0 }), ballot("b", { choice: 0 }), ballot("c")] }, facts(), "crews");
    expect(u.solved).toBe(false);
    expect(points(u.lines)).toEqual({ solve: 0, crew: 3 });
    expect(points(u.personal.c!)).toEqual({ vote: 10 });
  });
  it("pays Hotfix by share of steps in place, with extras only for a perfect order", () => {
    const f = facts({ mode: "hotfix", correctOrder: [0, 1, 2, 3], forgedTargets: () => [] });
    const half = scoreUnit({ id: "t1", order: [0, 1, 3, 2], moleId: null, ballots: [ballot("a")] }, f, "crews");
    expect(points(half.lines)).toEqual({ solve: 50, crew: 10 });
    const all = scoreUnit({ id: "t1", order: [0, 1, 2, 3], moleId: null, ballots: [ballot("a")] }, f, "crews");
    expect(points(all.lines)).toEqual({ solve: 100, speed: 45, special: 25, crew: 20 });
  });
  it("rewards a mole for a wrong verdict and for staying hidden", () => {
    const f = facts({ mode: "prod", forgedTargets: () => ["m"] });
    const u = scoreUnit({ id: "t1", order: null, moleId: "m", ballots: [ballot("m", { choice: 0 }), ballot("a", { choice: 0, flag: "b" }), ballot("b", { flag: "m", pickedAt: 5 })] }, f, "crews");
    expect(u.moleWon).toBe(true);
    expect(points(u.personal.m!)).toEqual({ moleFrame: 25, moleHide: 15 });
    expect(points(u.personal.b!)).toEqual({ vote: 10, flag: 10 });
    expect(points(u.lines)).toEqual({ solve: 0, crew: 10 });
  });
  it("applies twists", () => {
    const one = { id: "t1", order: null, moleId: null, ballots: [ballot("a", { lockedAt: 0, flag: "C" })] };
    expect(points(scoreUnit(one, facts({ twist: "speed" }), "crews").lines).speed).toBe(100);
    expect(points(scoreUnit(one, facts({ twist: "budget" }), "crews").lines).budget).toBe(25);
    expect(scoreUnit(one, facts({ twist: "overtime" }), "crews").total).toBe(Math.round(195 * 1.5));
  });
  it("scores a solo mole on how many people were fooled", () => {
    const f = facts({ mode: "prod", forgedTargets: () => ["m"] });
    const other = (id: string, choice: number, flag: string | null) => scoreUnit({ id, order: null, moleId: null, ballots: [ballot(id, { choice, flag })] }, f, "solo");
    const u = scoreSoloMole("m", [other("a", 0, null), other("b", 2, "m"), other("c", 1, "a")], null);
    expect(points(u.lines)).toEqual({ moleFrame: 100, moleHide: 25 });
  });
});
