import { POINTS, type ScoreLine, type ScoreReason, type Twist, type UnitResult } from "../shared/protocol";

/**
 * Pure scoring. It only sees facts the server recorded, never a number sent by a phone.
 */
export interface Ballot {
  playerId: string;
  choice: number | null;
  flag: string | null;
  pickedAt: number | null;
  lockedAt: number | null;
  online: boolean;
}

export interface UnitInput {
  id: string;
  ballots: Ballot[];
  /** Hotfix only: the final board. */
  order: number[] | null;
  moleId: string | null;
}

export interface RoundFacts {
  mode: "incident" | "hotfix" | "prod";
  twist: Twist | null;
  startedAt: number;
  endsAt: number;
  answer: number;
  correctOrder: number[] | null;
  /** Letters (incident) or player ids (prod) that count as naming the forgery. */
  forgedTargets: (unitId: string) => string[];
}

export interface UnitScore extends UnitResult {
  personal: Record<string, ScoreLine[]>;
}

/** The most common value wins. On a tie, the option that was picked first wins. */
export function plurality<T extends string | number>(votes: { value: T | null; at: number | null }[]): T | null {
  const tally = new Map<T, { count: number; first: number }>();
  for (const { value, at } of votes) {
    if (value === null) continue;
    const t = tally.get(value) ?? { count: 0, first: Infinity };
    tally.set(value, { count: t.count + 1, first: Math.min(t.first, at ?? Infinity) });
  }
  let best: [T, { count: number; first: number }] | null = null;
  for (const entry of tally) {
    if (!best || entry[1].count > best[1].count ||
      (entry[1].count === best[1].count && entry[1].first < best[1].first)) best = entry;
  }
  return best?.[0] ?? null;
}

/** The moment more than half of the unit had locked in, or null if that never happened. */
export function majorityLock(ballots: Ballot[]): number | null {
  const present = ballots.filter((b) => b.online || b.lockedAt !== null);
  const times = present.map((b) => b.lockedAt).filter((t): t is number => t !== null).sort((a, b) => a - b);
  return times[Math.floor(present.length / 2)] ?? null;
}

export function speedPoints(lockedAt: number | null, startedAt: number, endsAt: number, max: number): number {
  if (lockedAt === null || endsAt <= startedAt) return 0;
  const left = (endsAt - lockedAt) / (endsAt - startedAt);
  return Math.round(max * Math.min(1, Math.max(0, left)));
}

const sum = (lines: ScoreLine[]) => lines.reduce((n, l) => n + l.points, 0);
const line = (reason: ScoreReason, points: number): ScoreLine => ({ reason, points });

export function scoreUnit(unit: UnitInput, facts: RoundFacts, format: "crews" | "solo"): UnitScore {
  const { ballots, moleId, order } = unit;
  const forged = facts.forgedTargets(unit.id);
  const isForged = (flag: string | null) => flag !== null && forged.includes(flag);
  const maxSpeed = facts.twist === "speed" ? POINTS.speed * 2 : POINTS.speed;

  const choice = plurality(ballots.map((b) => ({ value: b.choice, at: b.pickedAt })));
  const flag = plurality(ballots.map((b) => ({ value: b.flag, at: b.pickedAt })));

  let accuracy: number;
  if (facts.mode === "hotfix") {
    const right = facts.correctOrder!.filter((s, i) => order?.[i] === s).length;
    accuracy = right / facts.correctOrder!.length;
  } else {
    accuracy = choice === facts.answer ? 1 : 0;
  }
  const solved = accuracy === 1;
  const special = facts.mode === "hotfix" ? solved : isForged(flag);

  const lines: ScoreLine[] = [line("solve", Math.round(POINTS.solve * accuracy))];
  if (solved) lines.push(line("speed", speedPoints(majorityLock(ballots), facts.startedAt, facts.endsAt, maxSpeed)));
  if (special) lines.push(line("special", POINTS.special));
  if (solved && facts.twist === "budget") lines.push(line("budget", POINTS.budget));

  const personal: Record<string, ScoreLine[]> = {};
  if (format === "crews") {
    const half = POINTS.personal / 2;
    for (const b of ballots) {
      const own: ScoreLine[] = [];
      if (b.playerId === moleId) {
        if (!solved) own.push(line("moleFrame", 25));
        if (flag !== moleId) own.push(line("moleHide", POINTS.molePersonal - 25));
      } else if (facts.mode === "hotfix") {
        if (b.lockedAt !== null) own.push(line("signoff", Math.round(POINTS.personal * accuracy)));
      } else {
        if (b.choice === facts.answer) own.push(line("vote", half));
        if (isForged(b.flag)) own.push(line("flag", half));
      }
      personal[b.playerId] = own;
    }
    // Averaged, so that a crew of five has no advantage over a crew of four.
    const loyal = ballots.filter((b) => b.playerId !== moleId);
    if (loyal.length) {
      const mean = loyal.reduce((n, b) => n + sum(personal[b.playerId]!), 0) / loyal.length;
      if (mean > 0) lines.push(line("crew", Math.round(mean)));
    }
  }
  if (facts.twist === "overtime") lines.push(line("overtime", Math.round(sum(lines) / 2)));

  return {
    id: unit.id, choice, flag, solved, special, accuracy, order,
    lines, total: sum(lines), moleId,
    moleWon: moleId !== null && !solved,
    personal,
  };
}

/** In solo format one mole bluffs the whole room and is scored on the result. */
export function scoreSoloMole(moleId: string, others: UnitScore[], twist: Twist | null): UnitScore {
  const fooled = others.filter((u) => !u.solved).length;
  const named = others.filter((u) => u.flag === moleId).length;
  const won = others.length > 0 && fooled * 2 >= others.length;
  const lines: ScoreLine[] = [];
  if (won) lines.push(line("moleFrame", POINTS.solve));
  if (named * 2 < others.length) lines.push(line("moleHide", POINTS.special));
  if (twist === "overtime") lines.push(line("overtime", Math.round(sum(lines) / 2)));
  return {
    id: moleId, choice: null, flag: null, solved: false, special: false, accuracy: 0, order: null,
    lines, total: sum(lines), moleId, moleWon: won, personal: {},
  };
}

/** The most a unit could have earned in a round. Used for the final shift grade. */
export function maxPoints(twist: Twist | null): number {
  const base = POINTS.solve + POINTS.speed * (twist === "speed" ? 2 : 1) + POINTS.special +
    POINTS.personal + (twist === "budget" ? POINTS.budget : 0);
  return twist === "overtime" ? base * 1.5 : base;
}
