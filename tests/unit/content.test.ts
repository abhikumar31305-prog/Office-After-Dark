import { describe, expect, it } from "vitest";
import { CASES, HOTFIXES, INCIDENTS } from "../../content";
import { holds, solutions } from "../../engine/rules";

describe("incidents", () => {
  it("has at least 20 with unique ids", () => {
    expect(INCIDENTS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(INCIDENTS.map((i) => i.id)).size).toBe(INCIDENTS.length);
  });
  it.each(INCIDENTS.map((i) => [i.id, i] as const))("%s: true evidence leaves only the answer", (_, i) => {
    const out = new Set(i.exhibits.flatMap((x) => x[2] ?? []));
    expect([0, 1, 2, 3].filter((t) => !out.has(t))).toEqual([i.answer]);
    // The first two exhibits are the ones that expose the forgery, so they carry no other job.
    expect(i.exhibits[0][2]).toBeUndefined();
    expect(i.exhibits[1][2]).toBeUndefined();
  });
});

describe("hotfixes", () => {
  it("has at least 15, five per level", () => {
    for (const level of [1, 2, 3]) expect(HOTFIXES.filter((h) => h.level === level).length).toBeGreaterThanOrEqual(5);
  });
  it.each(HOTFIXES.map((h) => [h.id, h] as const))("%s: has exactly one right order", (_, h) => {
    const rules = h.clues.flatMap(([, ...r]) => r);
    const correct = h.steps.map((_step, i) => i);
    for (const r of rules) expect(holds(r, correct), r).toBe(true);
    expect(solutions(h.steps.length, rules)).toEqual([correct]);
    expect(h.steps.length).toBe(h.level + 3);
    expect(h.clues.length).toBeLessThanOrEqual(6);
  });
});

describe("prod cases", () => {
  it("has at least 15", () => expect(CASES.length).toBeGreaterThanOrEqual(15));
  it.each(CASES.map((c) => [c.id, c] as const))("%s: true reports clear everyone but the culprit", (_, c) => {
    const cleared = c.reports.map((r) => r[2]).filter((x) => x !== undefined);
    expect(new Set(cleared)).toEqual(new Set([0, 1, 2, 3].filter((s) => s !== c.culprit)));
    expect(cleared.filter((x) => x === c.cover.frames)).toHaveLength(2);
    expect(c.cover.frames).not.toBe(c.culprit);
    expect(new Set(c.suspects).size).toBe(4);
  });
});

it("keeps every line short enough for a phone", () => {
  const lines = [
    ...INCIDENTS.flatMap((i) => [...i.exhibits.map((x) => x[1]), i.forged[1]]),
    ...HOTFIXES.flatMap((h) => h.clues.map((c) => c[0])),
    ...CASES.flatMap((c) => [...c.reports.map((r) => r[1]), c.cover.text]),
  ];
  expect(lines.filter((l) => l.length > 110)).toEqual([]);
});
