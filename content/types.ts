/** Authoring formats for the three scenario decks. Everything here is server-side only. */

export type SourceKind =
  | "cctv" | "email" | "badge" | "note" | "chat" | "log" | "receipt" | "audio";

export type CastId =
  | "ishaan" | "gloria" | "barnaby" | "wen" | "otis" | "marguerite"
  | "priya" | "kevin" | "invoice" | "barista" | "fernando";

/** [source, text, indexes of the theories this exhibit rules out] */
export type TrueExhibit = [SourceKind, string, number[]?];

export interface Incident {
  id: string;
  title: string;
  story: string;
  question: string;
  theories: [string, string, string, string];
  answer: number;
  /** The first two exhibits always establish the fact that the forgery denies. */
  exhibits: [TrueExhibit, TrueExhibit, TrueExhibit, TrueExhibit, TrueExhibit];
  /** Contradicts exhibits 0 and 1, and wrongly rules out the answer. */
  forged: [SourceKind, string];
  why: string;
}

/**
 * Constraint language, checked by brute force in the tests. Steps are a, b, c... in correct order.
 *   a<b  a comes before b            a>>b  a comes immediately before b
 *   a@2  a is step 2                 a!2   a is not step 2
 *   a+3=d  d comes exactly 3 steps after a
 */
export type Rule = string;

export interface Hotfix {
  id: string;
  title: string;
  story: string;
  level: 1 | 2 | 3;
  /** Written in the correct order. Shuffled before anyone sees them. */
  steps: string[];
  clues: [string, ...Rule[]][];
  why: string;
}

/** [source, text, index of the suspect this report clears] */
export type Report = [SourceKind, string, number?];

export interface ProdCase {
  id: string;
  title: string;
  story: string;
  suspects: [CastId, CastId, CastId, CastId];
  culprit: number;
  /** The first two reports both clear the suspect that the cover story frames. */
  reports: [Report, Report, Report, Report, Report];
  cover: { source: SourceKind; text: string; frames: number };
  why: string;
}
