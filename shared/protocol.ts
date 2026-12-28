/** Everything that crosses the wire. Imported by both the server and the browser. */

export type Mode = "incident" | "hotfix" | "prod";
export type Kind = "quick" | "tournament";
/** crews: teams compete. solo: everyone shares one set of evidence and scores alone. */
export type Format = "crews" | "solo";
export type Phase =
  | "lobby" | "seating" | "briefing" | "discussion" | "decision" | "reveal" | "standings" | "finished";
export type Twist = "speed" | "swap" | "dark" | "budget" | "leak" | "overtime";
export type SourceKind = "cctv" | "email" | "badge" | "note" | "chat" | "log" | "receipt" | "audio";

export const MODES: Mode[] = ["incident", "hotfix", "prod"];
export const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

export const LIMITS = {
  quick: { max: 12, minToCompete: 2 },
  tournament: { max: 64, minToCompete: 8 },
  nickname: 14,
  message: 1024,
  avatars: 240,
} as const;

export const POINTS = {
  solve: 100,
  speed: 50,
  special: 25,
  personal: 20,
  molePersonal: 40,
  budget: 25,
} as const;

export interface RoomConfig {
  kind: Kind;
  format: Format;
  modes: Mode[];
  rounds: number;
}

export interface PlayerView {
  id: string;
  name: string;
  avatar: number;
  teamId: string | null;
  online: boolean;
  ready: boolean;
  isHost: boolean;
  score: number;
  rank: number;
}

export interface TeamView {
  id: string;
  /** Index into CREWS. */
  crew: number;
  score: number;
  rank: number;
}

/** Live progress for one deciding unit. A unit is a crew, or a single player in solo format. */
export interface UnitProgress {
  id: string;
  locked: number;
  size: number;
  done: boolean;
}

export interface RoundView {
  index: number;
  mode: Mode;
  title: string;
  story: string;
  question: string;
  twist: Twist | null;
  level: number;
  /** What MORALE says before the round. */
  line: string;
  firstOfMode: boolean;
  /** incident: theories. prod: cast ids. hotfix: step texts, indexed by step id. */
  options: string[];
  exhibitCount: number;
  leaked: ExhibitView | null;
}

export interface ExhibitView {
  letter: string;
  source: SourceKind;
  text: string;
  /** Set when this exhibit was passed on because its holder dropped out. */
  from?: string;
}

export interface MoleBrief {
  culprit: string;
  frame: string;
  othersHold: string;
}

/** Private to one player. Never sent to anyone else. */
export interface SecretView {
  exhibits: ExhibitView[];
  /** The lights are out: evidence has been withdrawn. */
  dark: boolean;
  mole: MoleBrief | null;
}

export interface CrewVote {
  playerId: string;
  choice: number | null;
  locked: boolean;
}

/** Shared inside one deciding unit only. */
export interface CrewView {
  votes: CrewVote[];
  /** Suspicion count for each exhibit letter or player id. */
  suspicion: Record<string, number>;
  holders: { letter: string; playerIds: string[] }[];
  order: number[] | null;
  lastMove: { by: string; step: number } | null;
  done: boolean;
}

export interface MeView {
  id: string;
  isHost: boolean;
  teamId: string | null;
  /** False when the player arrived after the round started. */
  inRound: boolean;
  choice: number | null;
  flag: string | null;
  locked: boolean;
}

export type ScoreReason =
  | "solve" | "speed" | "special" | "budget" | "overtime" | "crew"
  | "vote" | "flag" | "signoff" | "moleFrame" | "moleHide";

export interface ScoreLine {
  reason: ScoreReason;
  points: number;
}

export interface UnitResult {
  id: string;
  choice: number | null;
  flag: string | null;
  solved: boolean;
  special: boolean;
  accuracy: number;
  order: number[] | null;
  lines: ScoreLine[];
  total: number;
  /** Player id of the mole, in prod rounds that had one. */
  moleId: string | null;
  moleWon: boolean;
}

export interface RevealView {
  answer: number;
  order: number[] | null;
  why: string;
  exhibits: (ExhibitView & { forged: boolean })[];
  units: UnitResult[];
  personal: Record<string, ScoreLine[]>;
}

export interface AwardView {
  key: "mvp" | "liar" | "detective" | "fastest";
  playerId: string;
  value: number;
}

export interface FinaleView {
  awards: AwardView[];
  /** Share of the points on offer that each unit took, 0 to 100. */
  grades: Record<string, number>;
}

export interface RoomView {
  code: string;
  config: RoomConfig;
  phase: Phase;
  gameNo: number;
  startedAt: number;
  endsAt: number | null;
  paused: number | null;
  roundIndex: number;
  hostOnline: boolean;
  hostPlays: boolean;
}

export interface View {
  room: RoomView;
  players: PlayerView[];
  teams: TeamView[];
  round: RoundView | null;
  progress: UnitProgress[];
  reveal: RevealView | null;
  finale: FinaleView | null;
  me: MeView | null;
  secret: SecretView | null;
  crew: CrewView | null;
}

export type HostAction =
  | { t: "start" } | { t: "next" } | { t: "pause" } | { t: "resume" } | { t: "extend" }
  | { t: "reshuffle" } | { t: "assign"; playerId: string; teamId: string }
  | { t: "kick"; playerId: string } | { t: "end" } | { t: "rematch" }
  | { t: "config"; format: Format; modes: Mode[]; rounds: number };

export type PlayerAction =
  | { t: "ready"; on: boolean } | { t: "avatar"; n: number } | { t: "pick"; choice: number }
  | { t: "flag"; target: string } | { t: "move"; step: number; to: number } | { t: "lock" };

export type ClientMessage =
  | { t: "hello"; as: "player" | "host" | "tv"; token?: string }
  | { t: "time"; at: number }
  | HostAction | PlayerAction;

export type ServerMessage =
  | { t: "patch"; set: Partial<View>; full: boolean }
  | { t: "time"; at: number; now: number }
  | { t: "error"; code: string; message: string }
  | { t: "bye"; code: "kicked" | "replaced" | "closed" | "unknown"; message: string };

export interface CreateRoomRequest {
  config: RoomConfig;
  /** Present when the host also plays. */
  nickname?: string;
  avatar?: number;
}
export interface CreateRoomResponse {
  code: string;
  hostToken: string;
  playerToken: string | null;
}
export interface JoinResponse { token: string; playerId: string }
export interface RoomPeek {
  code: string;
  kind: Kind;
  phase: Phase;
  players: number;
  max: number;
  joinable: boolean;
}
export interface ApiError { error: string; message: string }
