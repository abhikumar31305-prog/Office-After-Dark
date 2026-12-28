import type { Mode, Phase, RoomConfig, ScoreReason, Twist } from "../shared/protocol";

export interface RoomRow {
  code: string;
  config: RoomConfig;
  phase: Phase;
  gameNo: number;
  startedAt: number;
  endsAt: number | null;
  /** Milliseconds left on the clock while paused. */
  paused: number | null;
  roundIndex: number;
  createdAt: number;
  activeAt: number;
  /** True when the host is a separate screen and not one of the players. */
  hostIsScreen: boolean;
  hostTokenHash: string;
  hostOnline: boolean;
  hostOfflineSince: number | null;
  usedScenarios: string[];
}

export interface PlayerRow {
  id: string;
  name: string;
  avatar: number;
  tokenHash: string;
  teamId: string | null;
  isHost: boolean;
  ready: boolean;
  online: boolean;
  offlineSince: number | null;
  joinedAt: number;
  responseMs: number;
  responses: number;
  moleCount: number;
}

export interface TeamRow { id: string; crew: number }

export interface RoundRow {
  index: number;
  mode: Mode;
  scenarioId: string;
  twist: Twist | null;
  level: number;
  line: string;
  firstOfMode: boolean;
  /** Displayed option index -> authored option index. */
  options: number[];
  /** Displayed letter index -> authored exhibit index. The forgery is authored index 5. */
  letters: number[];
  participants: string[];
  /** Player id -> authored exhibit indexes. */
  holdings: Record<string, number[]>;
  /** Team id -> mole's player id. */
  moles: Record<string, string>;
  leaked: number | null;
  scored: boolean;
}

export interface VoteRow {
  round: number;
  playerId: string;
  choice: number | null;
  flag: string | null;
  pickedAt: number | null;
  lockedAt: number | null;
}

export interface BoardRow {
  round: number;
  unitId: string;
  order: number[];
  by: string | null;
  step: number | null;
}

export interface ScoreRow {
  round: number;
  subject: string;
  reason: ScoreReason;
  points: number;
}

export interface Snapshot {
  room: RoomRow;
  players: PlayerRow[];
  teams: TeamRow[];
  rounds: RoundRow[];
  votes: VoteRow[];
  boards: BoardRow[];
  scores: ScoreRow[];
}

/** Persistence port. The engine calls it after every change and never reads back from it. */
export interface Store {
  room(row: RoomRow): void;
  player(row: PlayerRow): void;
  dropPlayer(id: string): void;
  teams(rows: TeamRow[]): void;
  round(row: RoundRow): void;
  vote(row: VoteRow): void;
  board(row: BoardRow): void;
  /** Must ignore a row whose (round, subject, reason) already exists. */
  score(row: ScoreRow): void;
  /** Forget rounds, votes, boards and scores before a rematch. */
  resetGame(): void;
}

export const memoryStore: Store = {
  room() {}, player() {}, dropPlayer() {}, teams() {}, round() {}, vote() {},
  board() {}, score() {}, resetGame() {},
};

export const FORGED = 5;
