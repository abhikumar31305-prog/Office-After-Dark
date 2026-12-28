import { getCase, getHotfix, getIncident } from "../content";
import {
  LETTERS, LIMITS, type HostAction, type Mode, type PlayerAction, type ScoreLine,
} from "../shared/protocol";
import { crewCount, deal, planRounds } from "./plan";
import { moraleLine } from "./morale";
import { shuffle, type Rng } from "./random";
import { scoreSoloMole, scoreUnit, type Ballot, type UnitScore } from "./scoring";
import type { Timing } from "./timing";
import {
  FORGED, type BoardRow, type PlayerRow, type RoundRow, type Snapshot, type Store, type VoteRow,
} from "./types";

export type ActionError =
  | "not_allowed" | "wrong_phase" | "already_locked" | "bad_target" | "need_players"
  | "room_full" | "closed" | "nothing_to_lock";

export type Actor = { as: "host" } | { as: "player"; id: string };

const ACTIVE = ["briefing", "discussion", "decision", "reveal", "standings"];

/**
 * One room, start to finish. All rules live here. It is synchronous, has no timers and no I/O:
 * the caller supplies the time, a random source and somewhere to persist rows.
 */
export class Game {
  constructor(
    readonly s: Snapshot,
    private readonly store: Store,
    private readonly timing: Timing,
    private readonly rng: Rng,
  ) {}

  // Lookups ------------------------------------------------------------------------------

  get round(): RoundRow | null { return this.s.rounds[this.s.room.roundIndex] ?? null; }
  get tournament() { return this.s.room.config.kind === "tournament"; }
  get solo() { return this.s.room.config.format === "solo"; }
  player(id: string) { return this.s.players.find((p) => p.id === id); }
  anyoneOnline() { return this.s.players.some((p) => p.online); }

  /** The unit that decides together: a crew, or one player in solo format. */
  unitOf(p: PlayerRow): string { return this.solo ? p.id : p.teamId ?? p.id; }

  participants(): PlayerRow[] {
    const ids = this.round?.participants ?? [];
    return this.s.players.filter((p) => ids.includes(p.id));
  }
  units(): { id: string; members: PlayerRow[] }[] {
    const map = new Map<string, PlayerRow[]>();
    for (const p of this.participants()) {
      const id = this.unitOf(p);
      map.set(id, [...(map.get(id) ?? []), p]);
    }
    return [...map].map(([id, members]) => ({ id, members }));
  }
  vote(playerId: string, round = this.s.room.roundIndex): VoteRow | undefined {
    return this.s.votes.find((v) => v.round === round && v.playerId === playerId);
  }
  board(unitId: string): BoardRow | undefined {
    return this.s.boards.find((b) => b.round === this.s.room.roundIndex && b.unitId === unitId);
  }
  unitDone(members: PlayerRow[]): boolean {
    const present = members.filter((p) => p.online || this.vote(p.id)?.lockedAt);
    return present.length > 0 && present.every((p) => this.vote(p.id)?.lockedAt);
  }
  isMole(p: PlayerRow): boolean {
    return !!p.teamId && this.round?.moles[p.teamId] === p.id;
  }

  // Joining and presence -----------------------------------------------------------------

  joinError(): ActionError | null {
    const { phase, config } = this.s.room;
    if (this.tournament && phase !== "lobby") return "closed";
    if (phase === "finished") return "closed";
    if (this.s.players.length >= LIMITS[config.kind].max) return "room_full";
    return null;
  }

  join(input: { id: string; name: string; avatar: number; tokenHash: string; isHost?: boolean }, now: number): PlayerRow {
    const taken = new Set(this.s.players.map((p) => p.name.toLowerCase()));
    let name = input.name;
    for (let n = 2; taken.has(name.toLowerCase()); n++) {
      const suffix = ` ${n}`;
      name = [...input.name].slice(0, LIMITS.nickname - suffix.length).join("").trimEnd() + suffix;
    }
    const row: PlayerRow = {
      id: input.id, name, avatar: input.avatar, tokenHash: input.tokenHash,
      isHost: input.isHost ?? false, teamId: null, ready: false, online: false, offlineSince: now,
      joinedAt: now, responseMs: 0, responses: 0, moleCount: 0,
    };
    if (this.s.room.phase !== "lobby" && this.s.teams.length) {
      const size = (id: string) => this.s.players.filter((p) => p.teamId === id).length;
      row.teamId = [...this.s.teams].sort((a, b) => size(a.id) - size(b.id))[0]!.id;
    }
    this.s.players.push(row);
    this.store.player(row);
    this.touch(now);
    return row;
  }

  setOnline(actor: Actor, online: boolean, now: number) {
    if (actor.as === "host") {
      const r = this.s.room;
      if (r.hostOnline === online) return;
      r.hostOnline = online;
      r.hostOfflineSince = online ? null : now;
      this.touch(now);
      return;
    }
    const p = this.player(actor.id);
    if (!p || p.online === online) return;
    p.online = online;
    p.offlineSince = online ? null : now;
    if (!online && this.s.room.phase === "lobby") p.ready = false;
    this.store.player(p);
    this.touch(now);
    if (!online) this.settle(now);
  }

  // Actions ------------------------------------------------------------------------------

  playerAction(id: string, a: PlayerAction, now: number): ActionError | null {
    const p = this.player(id);
    if (!p) return "not_allowed";
    const { phase } = this.s.room;
    this.touch(now);

    if (a.t === "ready") {
      if (phase !== "lobby" && phase !== "discussion") return "wrong_phase";
      p.ready = a.on;
      this.store.player(p);
      if (phase === "discussion" && this.s.room.paused === null) {
        const here = this.participants().filter((x) => x.online);
        if (here.length && here.every((x) => x.ready)) this.advance(now);
      }
      return null;
    }
    if (a.t === "avatar") {
      if (phase !== "lobby") return "wrong_phase";
      p.avatar = a.n;
      this.store.player(p);
      return null;
    }

    const round = this.round;
    if (phase !== "decision" || !round || this.s.room.paused !== null) return "wrong_phase";
    if (now >= (this.s.room.endsAt ?? 0)) return "wrong_phase";
    if (!round.participants.includes(id)) return "not_allowed";
    const vote = this.vote(id) ?? this.newVote(id);
    if (vote.lockedAt !== null) return "already_locked";
    const unit = this.units().find((u) => u.id === this.unitOf(p))!;

    switch (a.t) {
      case "pick":
        if (round.mode === "hotfix" || a.choice >= round.options.length) return "bad_target";
        vote.choice = a.choice;
        vote.pickedAt = now;
        break;
      case "flag":
        if (!this.flagTargets(p).includes(a.target)) return "bad_target";
        vote.flag = a.target;
        break;
      case "move": {
        const board = this.board(unit.id);
        if (round.mode !== "hotfix" || !board) return "bad_target";
        const from = board.order.indexOf(a.step);
        if (from < 0 || a.to >= board.order.length) return "bad_target";
        if (from === a.to) return null;
        board.order.splice(from, 1);
        board.order.splice(a.to, 0, a.step);
        board.by = p.id;
        board.step = a.step;
        this.store.board(board);
        // A changed plan needs a fresh sign-off from everyone who had already agreed to it.
        for (const m of unit.members) {
          const v = this.vote(m.id);
          if (v?.lockedAt) { v.lockedAt = null; this.store.vote(v); }
        }
        return null;
      }
      case "lock":
        if (round.mode !== "hotfix" && vote.choice === null) return "nothing_to_lock";
        vote.lockedAt = now;
        break;
    }
    this.store.vote(vote);
    this.settle(now);
    return null;
  }

  flagTargets(p: PlayerRow): string[] {
    const round = this.round;
    if (!round || round.mode === "hotfix") return [];
    if (round.mode === "incident") return LETTERS.slice(0, round.letters.length) as unknown as string[];
    const crew = this.participants().filter((x) => x.teamId === p.teamId);
    if (crew.length < 2) return [];
    // With a mole you accuse somebody else. In a pair, the bad report may be in your own hands.
    return crew.filter((x) => crew.length === 2 || x.id !== p.id).map((x) => x.id);
  }

  canHost(actor: Actor): boolean {
    return actor.as === "host" || !!this.player(actor.id)?.isHost;
  }

  hostAction(actor: Actor, a: HostAction, now: number): ActionError | null {
    if (!this.canHost(actor)) return "not_allowed";
    const r = this.s.room;
    this.touch(now);
    switch (a.t) {
      case "config": {
        if (r.phase !== "lobby") return "wrong_phase";
        r.config = { ...r.config, modes: a.modes, rounds: a.rounds, format: this.tournament ? "crews" : a.format };
        break;
      }
      case "start": {
        if (r.phase !== "lobby") return "wrong_phase";
        const here = this.s.players.filter((p) => p.online);
        if (here.length < (this.tournament ? LIMITS.tournament.minToCompete : 1)) return "need_players";
        this.seat();
        const sizes = this.s.teams.map((t) => this.s.players.filter((p) => p.teamId === t.id).length);
        const plan = planRounds(
          { modes: r.config.modes, rounds: r.config.rounds, used: r.usedScenarios, smallestCrew: Math.min(...sizes) },
          this.rng,
        );
        this.s.rounds = plan.map((q, index) => ({
          ...q, index, line: "", letters: [], options: [], participants: [], holdings: {}, moles: {},
          leaked: null, scored: false, firstOfMode: plan.findIndex((x) => x.mode === q.mode) === index,
        }));
        r.usedScenarios.push(...plan.map((q) => q.scenarioId));
        for (const row of this.s.rounds) this.store.round(row);
        this.enter("seating", now);
        break;
      }
      case "next":
        if (r.phase === "lobby" || r.phase === "finished") return "wrong_phase";
        r.paused = null;
        this.advance(now);
        break;
      case "pause":
        if (r.endsAt === null || r.paused !== null || !ACTIVE.includes(r.phase)) return "wrong_phase";
        r.paused = Math.max(0, r.endsAt - now);
        break;
      case "resume":
        if (r.paused === null || r.endsAt === null) return "wrong_phase";
        this.unpause(now);
        break;
      case "extend":
        if (r.endsAt === null || (r.phase !== "discussion" && r.phase !== "decision")) return "wrong_phase";
        r.endsAt += 30_000;
        if (r.paused !== null) r.paused += 30_000;
        break;
      case "reshuffle":
        if (r.phase !== "seating") return "wrong_phase";
        this.seat();
        break;
      case "assign": {
        const p = this.player(a.playerId);
        if (r.phase !== "seating" || this.solo) return "wrong_phase";
        if (!p || !this.s.teams.some((t) => t.id === a.teamId)) return "bad_target";
        if (this.s.players.filter((x) => x.teamId === p.teamId).length === 1) return "need_players";
        p.teamId = a.teamId;
        this.store.player(p);
        break;
      }
      case "kick": {
        const p = this.player(a.playerId);
        if (!p) return "bad_target";
        if (p.isHost) return "not_allowed";
        this.remove(p, now);
        break;
      }
      case "end":
        if (r.phase === "lobby" || r.phase === "finished") return "wrong_phase";
        r.paused = null;
        this.enter("finished", now);
        break;
      case "rematch":
        if (r.phase !== "finished") return "wrong_phase";
        this.s.rounds = []; this.s.votes = []; this.s.boards = []; this.s.scores = []; this.s.teams = [];
        this.store.resetGame();
        this.store.teams([]);
        for (const p of this.s.players) {
          Object.assign(p, { teamId: null, ready: false, responseMs: 0, responses: 0, moleCount: 0 });
          this.store.player(p);
        }
        r.gameNo += 1;
        r.roundIndex = -1;
        this.enter("lobby", now);
        break;
    }
    this.store.room(r);
    return null;
  }

  // Clock --------------------------------------------------------------------------------

  /** Applies everything that should have happened by `now`. Safe to call at any time. */
  tick(now: number) {
    this.replaceMissingHost(now);
    const r = this.s.room;
    for (let i = 0; i < 20 && r.paused === null && r.endsAt !== null && now >= r.endsAt; i++) {
      if (r.phase === "standings" && !this.anyoneOnline()) { r.endsAt = null; break; }
      this.advance(Math.max(r.endsAt, r.startedAt));
    }
    if (r.endsAt === null && this.fallbackAt() !== null && now >= this.fallbackAt()!) this.advance(now);
  }

  nextWake(): number | null {
    const r = this.s.room;
    const times: number[] = [];
    if (r.endsAt !== null && r.paused === null) times.push(r.endsAt);
    const fallback = this.fallbackAt();
    if (fallback !== null) times.push(fallback);
    const host = this.s.players.find((p) => p.isHost);
    if (host && !host.online && this.s.players.some((p) => p.online)) times.push(host.offlineSince! + this.timing.hostGrace);
    if (r.phase === "discussion" || r.phase === "decision") {
      for (const p of this.participants()) {
        if (!p.online && p.offlineSince !== null) times.push(p.offlineSince + this.timing.handover);
      }
    }
    return times.length ? Math.min(...times) : null;
  }

  /** When the host has vanished from a phase that waits for them, the night goes on regardless. */
  private fallbackAt(): number | null {
    const r = this.s.room;
    if (r.endsAt !== null || (r.phase !== "standings" && r.phase !== "seating")) return null;
    if (!this.anyoneOnline() || !r.hostIsScreen || r.hostOnline || r.hostOfflineSince === null) return null;
    return Math.max(r.hostOfflineSince, r.startedAt) + this.timing.hostFallback;
  }

  private replaceMissingHost(now: number) {
    if (this.s.room.hostIsScreen) return;
    const host = this.s.players.find((p) => p.isHost);
    if (host?.online || (host && now < host.offlineSince! + this.timing.hostGrace)) return;
    const next = [...this.s.players].filter((p) => p.online).sort((a, b) => a.joinedAt - b.joinedAt)[0];
    if (!next) return;
    if (host) { host.isHost = false; this.store.player(host); }
    next.isHost = true;
    this.store.player(next);
  }

  private unpause(now: number) {
    const r = this.s.room;
    const newEnd = now + r.paused!;
    r.startedAt += newEnd - r.endsAt!;
    // Locks made before the pause keep the same distance from the deadline.
    for (const v of this.s.votes) {
      if (v.round === r.roundIndex && v.lockedAt !== null) { v.lockedAt += newEnd - r.endsAt!; this.store.vote(v); }
    }
    if (this.closedEarlyFrom !== null) this.closedEarlyFrom += newEnd - r.endsAt!;
    r.endsAt = newEnd;
    r.paused = null;
  }

  private touch(now: number) { this.s.room.activeAt = now; }

  // Flow ---------------------------------------------------------------------------------

  private enter(phase: Snapshot["room"]["phase"], now: number) {
    const r = this.s.room;
    r.phase = phase;
    r.startedAt = now;
    r.paused = null;
    this.closedEarlyFrom = null;
    const round = this.round;
    const length = this.timing.phase(phase, {
      mode: round?.mode ?? "incident", level: round?.level ?? 1, firstOfMode: round?.firstOfMode ?? false,
      budget: round?.twist === "budget", tournament: this.tournament,
    });
    r.endsAt = length === null ? null : now + length;
    this.store.room(r);
  }

  private advance(now: number) {
    const r = this.s.room;
    switch (r.phase) {
      case "seating": this.openRound(0, now); break;
      case "briefing": this.clearReady(); this.enter("discussion", now); break;
      case "discussion":
        this.clearReady();
        if (this.round!.twist === "swap") this.swapEvidence();
        this.enter("decision", now);
        break;
      case "decision": this.settleScores(); this.enter("reveal", now); break;
      case "reveal": this.enter(r.roundIndex + 1 >= this.s.rounds.length ? "finished" : "standings", now); break;
      case "standings": this.openRound(r.roundIndex + 1, now); break;
    }
  }

  private clearReady() {
    for (const p of this.s.players) if (p.ready) { p.ready = false; this.store.player(p); }
  }

  /** Splits everyone into crews whose sizes differ by at most one. */
  private seat() {
    const crews = this.solo ? 1 : crewCount(this.s.players.length, this.tournament);
    const looks = shuffle([...Array(16).keys()], this.rng).slice(0, crews);
    this.s.teams = looks.map((crew, i) => ({ id: `t${i + 1}`, crew }));
    this.store.teams(this.s.teams);
    // Absent players are dealt last, so they are spread evenly too.
    const order = shuffle(this.s.players, this.rng).sort((a, b) => Number(b.online) - Number(a.online));
    order.forEach((p, i) => {
      p.teamId = this.s.teams[i % crews]!.id;
      this.store.player(p);
    });
  }

  private openRound(index: number, now: number) {
    const r = this.s.room;
    const previous = this.s.rounds[index - 1];
    r.roundIndex = index;
    const round = this.s.rounds[index]!;
    const here = this.s.players.filter((p) => p.online);
    // If a whole crew is offline at this instant, keep its seats so it can still come back.
    round.participants = this.s.players
      .filter((p) => p.online || !here.some((h) => h.teamId === p.teamId)).map((p) => p.id);

    const optionCount = round.mode === "hotfix" ? getHotfix(round.scenarioId).steps.length : 4;
    round.options = shuffle([...Array(optionCount).keys()], this.rng);
    const evidence = round.mode === "hotfix" ? getHotfix(round.scenarioId).clues.length : FORGED + 1;
    round.letters = shuffle([...Array(evidence).keys()], this.rng);
    round.leaked = round.twist === "leak" && round.mode !== "prod"
      ? Math.floor(this.rng() * Math.min(evidence, FORGED)) : null;

    for (const team of this.s.teams) this.dealTeam(round, team.id);

    if (round.mode === "hotfix") {
      for (const unit of this.units()) {
        const board: BoardRow = { round: index, unitId: unit.id, order: this.scrambled(round), by: null, step: null };
        this.s.boards.push(board);
        this.store.board(board);
      }
    }
    const last = previous ? this.results(previous.index) : null;
    round.line = moraleLine({
      round: index, last: index === this.s.rounds.length - 1 && index > 0,
      mode: round.mode, twist: round.twist, firstOfMode: round.firstOfMode,
      previous: last && { solved: last.filter((u) => u.solved).length, units: last.length, moleWon: last.some((u) => u.moleWon) },
    }, this.rng);
    this.store.round(round);
    this.enter("briefing", now);
  }

  private dealTeam(round: RoundRow, teamId: string) {
    const crew = this.s.players.filter((p) => p.teamId === teamId && round.participants.includes(p.id));
    if (!crew.length) return;
    const ids = crew.map((p) => p.id);
    if (round.mode === "prod" && crew.length >= 3) {
      const least = Math.min(...crew.map((p) => p.moleCount));
      const mole = shuffle(crew.filter((p) => p.moleCount === least), this.rng)[0]!;
      mole.moleCount += 1;
      this.store.player(mole);
      round.moles[teamId] = mole.id;
      Object.assign(round.holdings, deal([0, 1, 2, 3, 4], ids.filter((id) => id !== mole.id), this.rng));
      round.holdings[mole.id] = [FORGED];
    } else {
      Object.assign(round.holdings, deal([...round.letters], ids, this.rng));
    }
  }

  /** A starting order with at most one step already in the right place. */
  private scrambled(round: RoundRow): number[] {
    const correct = this.correctOrder(round);
    for (;;) {
      const order = shuffle(correct, this.rng);
      if (order.filter((s, i) => s === correct[i]).length <= 1) return order;
    }
  }

  /** The right order, written in displayed step ids. */
  correctOrder(round: RoundRow): number[] {
    return round.options.map((_, authored) => round.options.indexOf(authored));
  }

  /** Displayed index of the right answer. */
  answer(round: RoundRow): number {
    if (round.mode === "hotfix") return -1;
    const authored = round.mode === "incident" ? getIncident(round.scenarioId).answer : getCase(round.scenarioId).culprit;
    return round.options.indexOf(authored);
  }

  private swapEvidence() {
    const round = this.round!;
    for (const team of this.s.teams) {
      const ids = this.participants().filter((p) => p.teamId === team.id).map((p) => p.id);
      if (ids.length < 2) continue;
      const hands = ids.map((id) => round.holdings[id] ?? []);
      ids.forEach((id, i) => { round.holdings[id] = hands[(i + 1) % ids.length]!; });
    }
    this.store.round(round);
  }

  private newVote(playerId: string): VoteRow {
    const row: VoteRow = { round: this.s.room.roundIndex, playerId, choice: null, flag: null, pickedAt: null, lockedAt: null };
    this.s.votes.push(row);
    return row;
  }

  /** Cuts the clock short once every unit with somebody present has locked in. */
  private settle(now: number) {
    const r = this.s.room;
    if (r.phase !== "decision" || r.endsAt === null || r.paused !== null) return;
    const live = this.units().filter((u) => u.members.some((p) => p.online));
    if (!live.length || !live.every((u) => this.unitDone(u.members))) return;
    const soon = now + this.timing.lastCall;
    if (r.endsAt > soon) {
      this.closedEarlyFrom = r.endsAt;
      r.endsAt = soon;
      this.store.room(r);
    }
  }
  /** The deadline everyone was playing against, kept so an early finish does not shrink the speed bonus. */
  private closedEarlyFrom: number | null = null;

  private remove(p: PlayerRow, now: number) {
    const round = this.round;
    if (round) {
      const mates = this.participants().filter((x) => x.teamId === p.teamId && x.id !== p.id);
      const heir = mates.find((x) => x.online) ?? mates[0];
      if (heir && !this.isMole(p) && (this.s.room.phase === "discussion" || this.s.room.phase === "decision")) {
        const merged = new Set([...(round.holdings[heir.id] ?? []), ...(round.holdings[p.id] ?? [])]);
        if (!this.isMole(heir)) round.holdings[heir.id] = [...merged];
      }
      delete round.holdings[p.id];
      round.participants = round.participants.filter((id) => id !== p.id);
      this.store.round(round);
    }
    this.s.players = this.s.players.filter((x) => x.id !== p.id);
    this.store.dropPlayer(p.id);
    this.settle(now);
  }

  // Results ------------------------------------------------------------------------------

  private roundFacts(round: RoundRow) {
    const letter = LETTERS[round.letters.indexOf(FORGED)];
    return {
      mode: round.mode as Mode, twist: round.twist, answer: this.answer(round),
      correctOrder: round.mode === "hotfix" ? this.correctOrder(round) : null,
      forgedTargets: (unitId: string): string[] => {
        if (round.mode === "incident") return [letter!];
        if (round.mode === "hotfix") return [];
        const teamId = this.solo ? this.s.teams[0]!.id : unitId;
        const mole = round.moles[teamId];
        if (mole) return [mole];
        return this.participants().filter((p) => p.teamId === teamId && round.holdings[p.id]?.includes(FORGED)).map((p) => p.id);
      },
    };
  }

  private scored = new Map<number, UnitScore[]>();

  /** Scores the round once and writes the points to the ledger. */
  private settleScores() {
    const r = this.s.room;
    const round = this.round!;
    if (round.scored) return;
    const facts = { ...this.roundFacts(round), startedAt: r.startedAt, endsAt: this.closedEarlyFrom ?? r.endsAt ?? r.startedAt };
    const format = r.config.format;
    const units = this.units();
    const ballot = (p: PlayerRow): Ballot => {
      const v = this.vote(p.id);
      return {
        playerId: p.id, choice: v?.choice ?? null, flag: v?.flag ?? null,
        pickedAt: v?.pickedAt ?? null, lockedAt: v?.lockedAt ?? null, online: p.online,
      };
    };
    const soloMole = this.solo ? round.moles[this.s.teams[0]!.id] ?? null : null;
    const results = units.filter((u) => u.id !== soloMole).map((u) => scoreUnit({
      id: u.id, ballots: u.members.map(ballot), order: this.board(u.id)?.order ?? null,
      moleId: this.solo ? null : round.moles[u.id] ?? null,
    }, facts, format));
    if (soloMole && units.some((u) => u.id === soloMole)) results.push(scoreSoloMole(soloMole, results, round.twist));

    for (const u of results) {
      for (const l of u.lines) this.award(round.index, u.id, l);
      for (const [pid, lines] of Object.entries(u.personal)) for (const l of lines) this.award(round.index, pid, l);
    }
    const length = facts.endsAt - facts.startedAt;
    for (const p of this.participants()) {
      const at = this.vote(p.id)?.lockedAt;
      p.responses += 1;
      p.responseMs += at ? Math.max(0, at - facts.startedAt) : length;
      this.store.player(p);
    }
    round.scored = true;
    this.store.round(round);
    this.scored.set(round.index, results);
  }

  private award(round: number, subject: string, { reason, points }: ScoreLine) {
    if (points <= 0) return;
    if (this.s.scores.some((x) => x.round === round && x.subject === subject && x.reason === reason)) return;
    const row = { round, subject, reason, points };
    this.s.scores.push(row);
    this.store.score(row);
  }

  /** Round results, rebuilt from the recorded votes and ledger if the process restarted. */
  results(index: number): UnitScore[] {
    const cached = this.scored.get(index);
    if (cached) return cached;
    const round = this.s.rounds[index];
    if (!round?.scored) return [];
    const facts = this.roundFacts(round);
    const linesFor = (subject: string): ScoreLine[] =>
      this.s.scores.filter((x) => x.round === index && x.subject === subject).map(({ reason, points }) => ({ reason, points }));
    const units = new Map<string, PlayerRow[]>();
    for (const p of this.s.players.filter((x) => round.participants.includes(x.id))) {
      units.set(this.unitOf(p), [...(units.get(this.unitOf(p)) ?? []), p]);
    }
    const out = [...units].map(([id, members]): UnitScore => {
      const votes = members.map((m) => this.vote(m.id, index));
      const base = scoreUnit({
        id, moleId: this.solo ? null : round.moles[id] ?? null,
        order: this.s.boards.find((b) => b.round === index && b.unitId === id)?.order ?? null,
        ballots: members.map((m, i) => ({
          playerId: m.id, choice: votes[i]?.choice ?? null, flag: votes[i]?.flag ?? null,
          pickedAt: votes[i]?.pickedAt ?? null, lockedAt: null, online: true,
        })),
      }, { ...facts, startedAt: 0, endsAt: 0 }, this.s.room.config.format);
      const lines = linesFor(id);
      return {
        ...base, lines, total: lines.reduce((n, l) => n + l.points, 0),
        personal: this.solo ? {} : Object.fromEntries(members.map((m) => [m.id, linesFor(m.id)])),
      };
    });
    this.scored.set(index, out);
    return out;
  }

  total(subject: string): number {
    return this.s.scores.reduce((n, x) => (x.subject === subject ? n + x.points : n), 0);
  }
}
