import type { CastId } from "../../content/types";
import { CREWS } from "../../shared/crews";
import type { PlayerView, RoundView, UnitResult, View } from "../../shared/protocol";
import { CAST } from "../lib/text";
import { useNow } from "../lib/clock";

export const optionName = (round: RoundView, i: number | null) =>
  i === null ? "No answer" : round.mode === "prod" ? CAST[round.options[i] as CastId].name : round.options[i]!;

export function crewOf(view: View, player: PlayerView | undefined) {
  const team = view.teams.find((t) => t.id === player?.teamId);
  return team ? { ...team, look: CREWS[team.crew]! } : null;
}
export const crewmates = (view: View, teamId: string | null) => view.players.filter((p) => p.teamId === teamId);

export function unitName(view: View, id: string): { name: string; color: string; crew: number | null } {
  const team = view.teams.find((t) => t.id === id);
  if (team && view.room.config.format === "crews") return { name: CREWS[team.crew]!.name, color: CREWS[team.crew]!.color, crew: team.crew };
  return { name: view.players.find((p) => p.id === id)?.name ?? "Someone who left", color: "#BDA1FF", crew: null };
}

/** Ranked rows for the scoreboard: crews, or players in a solo match. */
export function standings(view: View) {
  const solo = view.room.config.format === "solo";
  const rows = solo
    ? view.players.map((p) => ({ id: p.id, score: p.score, rank: p.rank }))
    : view.teams.map((t) => ({ id: t.id, score: t.score, rank: t.rank }));
  return rows.sort((a, b) => a.rank - b.rank).map((r) => ({
    ...r, ...unitName(view, r.id), gained: view.reveal?.units.find((u) => u.id === r.id)?.total ?? 0,
  }));
}
export const myUnit = (view: View): UnitResult | undefined =>
  view.reveal?.units.find((u) => u.id === (view.room.config.format === "solo" ? view.me?.id : view.me?.teamId));

/** Steps through a staged reveal in time with every other screen in the room. */
export function useStage(view: View, now: () => number, marks: number[]): number {
  const t = useNow(now, 150);
  if (view.room.phase !== "reveal") return marks.length;
  const elapsed = view.room.paused !== null && view.room.endsAt !== null
    ? view.room.endsAt - view.room.startedAt - view.room.paused : t - view.room.startedAt;
  return marks.filter((m) => elapsed >= m).length;
}
