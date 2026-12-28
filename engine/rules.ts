import type { Rule } from "../content/types";

const letterIndex = (c: string) => c.charCodeAt(0) - 97;

/** Tests one Hotfix rule against an order of authored step indexes. */
export function holds(rule: Rule, order: number[]): boolean {
  const pos = (c: string) => order.indexOf(letterIndex(c)) + 1;
  let m: RegExpMatchArray | null;
  if ((m = rule.match(/^([a-f])<([a-f])$/))) return pos(m[1]!) < pos(m[2]!);
  if ((m = rule.match(/^([a-f])>>([a-f])$/))) return pos(m[1]!) + 1 === pos(m[2]!);
  if ((m = rule.match(/^([a-f])@(\d)$/))) return pos(m[1]!) === Number(m[2]);
  if ((m = rule.match(/^([a-f])!(\d)$/))) return pos(m[1]!) !== Number(m[2]);
  if ((m = rule.match(/^([a-f])\+(\d)=([a-f])$/))) return pos(m[1]!) + Number(m[2]) === pos(m[3]!);
  throw new Error(`Bad rule: ${rule}`);
}

export function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  return permutations(n - 1).flatMap((p) =>
    Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)]));
}

export function solutions(stepCount: number, rules: Rule[]): number[][] {
  return permutations(stepCount).filter((order) => rules.every((r) => holds(r, order)));
}
