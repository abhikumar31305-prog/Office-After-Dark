import { CASES, HOTFIXES, INCIDENTS, getCase, getHotfix } from "../content";
import type { Mode, Twist } from "../shared/protocol";
import { pick, shuffle, type Rng } from "./random";

export interface PlannedRound { mode: Mode; scenarioId: string; twist: Twist | null; level: number }

const TWISTS: Record<Mode, Twist[]> = {
  incident: ["speed", "swap", "dark", "budget", "leak"],
  hotfix: ["speed", "swap", "dark", "budget", "leak"],
  prod: ["speed", "budget"],
};

/** Hotfix difficulty rises as the night goes on. */
export const levelFor = (index: number, rounds: number) =>
  Math.min(3, 1 + Math.floor((index * 3) / Math.max(1, rounds - 1)));

function draw(ids: string[], used: Set<string>, rng: Rng): string {
  const fresh = ids.filter((id) => !used.has(id));
  const id = pick(fresh.length ? fresh : ids, rng);
  used.add(id);
  return id;
}

export function planRounds(
  opts: { modes: Mode[]; rounds: number; used: string[]; smallestCrew: number },
  rng: Rng,
): PlannedRound[] {
  const used = new Set(opts.used);
  let bag: Twist[] = [];
  return Array.from({ length: opts.rounds }, (_, index) => {
    const mode = opts.modes[index % opts.modes.length]!;
    const wantLevel = levelFor(index, opts.rounds);
    const scenarioId =
      mode === "incident" ? draw(INCIDENTS.map((s) => s.id), used, rng)
      : mode === "prod" ? draw(CASES.map((s) => s.id), used, rng)
      : draw(HOTFIXES.filter((h) => h.level === wantLevel).map((s) => s.id), used, rng);

    let twist: Twist | null = null;
    if (index === opts.rounds - 1 && opts.rounds > 1) twist = "overtime";
    else if (index > 0) {
      const fits = (t: Twist) => TWISTS[mode].includes(t) && (t !== "swap" || opts.smallestCrew > 1);
      if (!bag.some(fits)) bag = shuffle(["speed", "swap", "dark", "budget", "leak"], rng);
      twist = bag.find(fits) ?? null;
      bag = bag.filter((t) => t !== twist);
    }
    return { mode, scenarioId, twist, level: mode === "hotfix" ? getHotfix(scenarioId).level : 1 };
  });
}

/** Everyone gets at least one item, and every item is held by someone. */
export function deal(items: number[], playerIds: string[], rng: Rng): Record<string, number[]> {
  const hands: Record<string, number[]> = Object.fromEntries(playerIds.map((id) => [id, []]));
  if (!playerIds.length) return hands;
  const seats = shuffle(playerIds, rng);
  const deck = shuffle(items, rng);
  const count = Math.max(deck.length, seats.length);
  for (let i = 0; i < count; i++) hands[seats[i % seats.length]!]!.push(deck[i % deck.length]!);
  return hands;
}

/** Up to five people play as one crew against the clock. Beyond that, nobody is in a crew smaller than three. */
export const crewCount = (players: number, tournament: boolean): number =>
  !tournament && players <= 5 ? 1 : Math.min(16, Math.max(2, Math.round(players / 4)));

export { getCase, getHotfix };
