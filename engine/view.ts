import { getCase, getHotfix, getIncident } from "../content";
import {
  LETTERS, type AwardView, type CrewView, type ExhibitView, type FinaleView, type PlayerView,
  type RevealView, type RoundView, type SecretView, type TeamView, type View,
} from "../shared/protocol";
import type { Game } from "./game";
import { maxPoints } from "./scoring";
import { FORGED, type PlayerRow, type RoundRow } from "./types";

/**
 * Builds exactly what one viewer may see. This is the only place where private evidence leaves the
 * engine, so it is the only place that has to be right about privacy.
 */
export function viewFor(game: Game, viewer: string | null, now: number, handoverMs: number): View {
  const { room } = game.s;
  const round = room.phase === "lobby" || room.phase === "seating" ? null : game.round;
  const me = viewer ? game.player(viewer) : undefined;
  const revealed = room.phase === "reveal" || room.phase === "standings" || room.phase === "finished";
  const live = room.phase === "discussion" || room.phase === "decision";

  return {
    room: {
      code: room.code, config: room.config, phase: room.phase, gameNo: room.gameNo,
      startedAt: room.startedAt, endsAt: room.endsAt, paused: room.paused, roundIndex: room.roundIndex,
      hostOnline: room.hostIsScreen ? room.hostOnline : game.s.players.some((p) => p.isHost && p.online),
      hostPlays: !room.hostIsScreen,
    },
    players: rankedPlayers(game),
    teams: rankedTeams(game),
    round: round && roundView(round),
    progress: round && live
      ? game.units().map((u) => ({
          id: u.id, size: u.members.length, done: game.unitDone(u.members),
          locked: u.members.filter((p) => game.vote(p.id)?.lockedAt).length,
        }))
      : [],
    reveal: round && revealed && round.scored ? revealView(game, round) : null,
    finale: room.phase === "finished" ? finale(game) : null,
    me: me
      ? {
          id: me.id, isHost: me.isHost, teamId: me.teamId,
          inRound: !round || round.participants.includes(me.id),
          choice: (round && game.vote(me.id)?.choice) ?? null,
          flag: (round && game.vote(me.id)?.flag) ?? null,
          locked: !!(round && game.vote(me.id)?.lockedAt),
        }
      : null,
    secret: me && round && live && round.participants.includes(me.id) ? secretFor(game, round, me, now, handoverMs) : null,
    crew: me && round && room.phase === "decision" && round.participants.includes(me.id) ? crewFor(game, round, me) : null,
  };
}

function exhibit(round: RoundRow, authored: number): ExhibitView {
  const letter = LETTERS[round.letters.indexOf(authored)] ?? "?";
  if (round.mode === "hotfix") {
    return { letter, source: "note", text: getHotfix(round.scenarioId).clues[authored]![0] };
  }
  if (round.mode === "incident") {
    const sc = getIncident(round.scenarioId);
    const [source, text] = authored === FORGED ? sc.forged : sc.exhibits[authored]!;
    return { letter, source, text };
  }
  const sc = getCase(round.scenarioId);
  if (authored === FORGED) return { letter, source: sc.cover.source, text: sc.cover.text };
  const [source, text] = sc.reports[authored]!;
  return { letter, source, text };
}

function roundView(round: RoundRow): RoundView {
  const common = {
    index: round.index, mode: round.mode, twist: round.twist, level: round.level, line: round.line,
    firstOfMode: round.firstOfMode, exhibitCount: round.letters.length,
    leaked: round.leaked === null ? null : exhibit(round, round.leaked),
  };
  if (round.mode === "incident") {
    const sc = getIncident(round.scenarioId);
    return { ...common, title: sc.title, story: sc.story, question: sc.question, options: round.options.map((i) => sc.theories[i]!) };
  }
  if (round.mode === "prod") {
    const sc = getCase(round.scenarioId);
    return { ...common, title: sc.title, story: sc.story, question: "Who did it?", options: round.options.map((i) => sc.suspects[i]!) };
  }
  const sc = getHotfix(round.scenarioId);
  return { ...common, title: sc.title, story: sc.story, question: "What is the right order?", options: round.options.map((i) => sc.steps[i]!) };
}

function secretFor(game: Game, round: RoundRow, me: PlayerRow, now: number, handoverMs: number): SecretView {
  if (round.twist === "dark" && game.s.room.phase === "decision") return { exhibits: [], dark: true, mole: null };
  const mine = (round.holdings[me.id] ?? []).map((i) => exhibit(round, i));

  if (game.isMole(me)) {
    const sc = getCase(round.scenarioId);
    const counts = game.participants().filter((p) => p.teamId === me.teamId && p.id !== me.id)
      .map((p) => round.holdings[p.id]?.length ?? 0);
    const [lo, hi] = [Math.min(...counts), Math.max(...counts)];
    return {
      exhibits: mine, dark: false,
      mole: {
        culprit: sc.suspects[sc.culprit]!, frame: sc.suspects[sc.cover.frames]!,
        othersHold: lo === hi ? `${lo}` : `${lo} or ${hi}`,
      },
    };
  }

  // Evidence held by someone who has dropped out goes to the next crewmate who is still here.
  const crew = game.participants().filter((p) => p.teamId === me.teamId);
  const here = crew.filter((p) => p.online && !game.isMole(p));
  const extra = crew
    .filter((p) => !p.online && !game.isMole(p) && now - (p.offlineSince ?? now) >= handoverMs)
    .filter((p) => here[crew.indexOf(p) % Math.max(1, here.length)]?.id === me.id)
    .flatMap((p) => (round.holdings[p.id] ?? [])
      .filter((i) => !(round.holdings[me.id] ?? []).includes(i))
      .map((i) => ({ ...exhibit(round, i), from: p.name })));
  return { exhibits: [...mine, ...extra], dark: false, mole: null };
}

function crewFor(game: Game, round: RoundRow, me: PlayerRow): CrewView {
  const unit = game.units().find((u) => u.id === game.unitOf(me))!;
  const board = game.board(unit.id);
  const suspicion: Record<string, number> = {};
  for (const m of unit.members) {
    const flag = game.vote(m.id)?.flag;
    if (flag) suspicion[flag] = (suspicion[flag] ?? 0) + 1;
  }
  const crew = game.participants().filter((p) => p.teamId === me.teamId);
  return {
    votes: unit.members.map((m) => ({
      playerId: m.id, choice: game.vote(m.id)?.choice ?? null, locked: !!game.vote(m.id)?.lockedAt,
    })),
    suspicion,
    // Who holds what is public in an incident. In a prod round it would give the mole away.
    holders: round.mode === "incident"
      ? round.letters.map((authored, i) => ({
          letter: LETTERS[i]!,
          playerIds: crew.filter((p) => round.holdings[p.id]?.includes(authored)).map((p) => p.id),
        }))
      : [],
    order: board ? [...board.order] : null,
    lastMove: board?.by ? { by: board.by, step: board.step! } : null,
    done: game.unitDone(unit.members),
  };
}

function revealView(game: Game, round: RoundRow): RevealView {
  const why = round.mode === "incident" ? getIncident(round.scenarioId).why
    : round.mode === "prod" ? getCase(round.scenarioId).why : getHotfix(round.scenarioId).why;
  const results = game.results(round.index);
  return {
    answer: game.answer(round),
    order: round.mode === "hotfix" ? game.correctOrder(round) : null,
    why,
    exhibits: round.letters.map((i) => ({ ...exhibit(round, i), forged: round.mode !== "hotfix" && i === FORGED })),
    units: results.map(({ personal: _personal, ...u }) => u),
    personal: Object.assign({}, ...results.map((u) => u.personal)),
  };
}

const average = (p: PlayerRow) => (p.responses ? p.responseMs / p.responses : Infinity);

function rank<T>(rows: T[], compare: (a: T, b: T) => number): Map<T, number> {
  const sorted = [...rows].sort(compare);
  const ranks = new Map<T, number>();
  sorted.forEach((row, i) => {
    const prev = sorted[i - 1];
    ranks.set(row, prev !== undefined && compare(prev, row) === 0 ? ranks.get(prev)! : i + 1);
  });
  return ranks;
}

/** Points first. Ties go to whoever decided faster on average. */
function rankedPlayers(game: Game): PlayerView[] {
  const score = new Map(game.s.players.map((p) => [p, game.total(p.id)]));
  const ranks = rank(game.s.players, (a, b) => score.get(b)! - score.get(a)! || Math.sign(average(a) - average(b)) || 0);
  return game.s.players.map((p) => ({
    id: p.id, name: p.name, avatar: p.avatar, teamId: p.teamId, online: p.online, ready: p.ready,
    isHost: p.isHost, score: score.get(p)!, rank: ranks.get(p)!,
  }));
}

function rankedTeams(game: Game): TeamView[] {
  const pace = (id: string) => {
    const crew = game.s.players.filter((p) => p.teamId === id && p.responses > 0);
    return crew.length ? crew.reduce((n, p) => n + average(p), 0) / crew.length : Infinity;
  };
  const rows = game.s.teams.map((t) => ({ t, score: game.total(t.id), pace: pace(t.id) }));
  const ranks = rank(rows, (a, b) => b.score - a.score || (a.pace === b.pace ? 0 : a.pace - b.pace));
  return rows.map((r) => ({ id: r.t.id, crew: r.t.crew, score: r.score, rank: ranks.get(r)! }));
}

function finale(game: Game): FinaleView {
  const { players, scores, rounds } = game.s;
  const count = (id: string, reasons: string[]) =>
    scores.filter((x) => x.subject === id && reasons.includes(x.reason)).length;
  const best = (key: AwardView["key"], value: (p: PlayerRow) => number, min: number, lowest = false): AwardView | null => {
    const list = players.map((p) => ({ p, v: value(p) })).filter((x) => x.v >= min && Number.isFinite(x.v))
      .sort((a, b) => (lowest ? a.v - b.v : b.v - a.v) || average(a.p) - average(b.p));
    return list[0] ? { key, playerId: list[0].p.id, value: list[0].v } : null;
  };
  const played = rounds.filter((r) => r.scored);
  const max = played.reduce((n, r) => n + maxPoints(r.twist), 0);
  const units = game.solo ? players.map((p) => p.id) : game.s.teams.map((t) => t.id);
  return {
    awards: [
      best("mvp", (p) => game.total(p.id), 1),
      best("detective", (p) => count(p.id, game.solo ? ["special"] : ["flag"]), 1),
      best("liar", (p) => count(p.id, ["moleFrame"]), 1),
      best("fastest", (p) => Math.round(average(p) / 100) / 10, 0, true),
    ].filter((a): a is AwardView => a !== null),
    grades: Object.fromEntries(units.map((id) => [id, max ? Math.round((game.total(id) / max) * 100) : 0])),
  };
}
