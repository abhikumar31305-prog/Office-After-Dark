import { EyeOff, Megaphone, Repeat2, Scissors, Sunrise, Zap } from "lucide-react";
import type { CastId } from "../../content/types";
import type { AwardView, Mode, ScoreReason, SourceKind, Twist } from "../../shared/protocol";

export const MODE_INFO: Record<Mode, { name: string; hook: string; how: [string, string, string]; goal: string }> = {
  incident: {
    name: "Incident Room",
    hook: "Everybody holds different evidence. One exhibit is a forgery.",
    how: ["Read out your evidence.", "One exhibit is forged. It clashes with two others.", "Agree on what really happened."],
    goal: "Agree on the answer and spot the forgery",
  },
  hotfix: {
    name: "The Hotfix",
    hook: "One emergency, one right order, and the rules are split between you.",
    how: ["Each of you knows different rules.", "Drag the steps on the shared board.", "Everyone signs off when the order is right."],
    goal: "Put the steps in the right order together",
  },
  prod: {
    name: "Who Broke Prod?",
    hook: "Somebody at the table is covering for the culprit.",
    how: ["Open your secret file and tell the others.", "In a crew of three or more, one of you is a mole who lies.", "Vote for the culprit, then name the mole."],
    goal: "Name the culprit and the liar",
  },
};
/** In a solo match and in pairs the liar works a little differently. */
export const prodHow = (crewSize: number): string[] =>
  crewSize >= 3 ? [...MODE_INFO.prod.how]
  : ["Open your secret file and compare reports.", "One report is false. It clashes with two others.", crewSize === 2 ? "Vote for the culprit, then name who holds the false report." : "Vote for the culprit."];

export const TWIST_INFO: Record<Twist, { name: string; text: string; icon: typeof Zap }> = {
  speed: { name: "Speed review", text: "The speed bonus is doubled this round.", icon: Zap },
  swap: { name: "Hot desking", text: "When voting opens, your evidence goes to a crewmate.", icon: Repeat2 },
  dark: { name: "Power saving", text: "When voting opens, all evidence goes dark. Remember it.", icon: EyeOff },
  budget: { name: "Budget cuts", text: "Much less time to vote, and 25 extra points for a right answer.", icon: Scissors },
  leak: { name: "Reply all", text: "One true exhibit has leaked. Everyone can see it.", icon: Megaphone },
  overtime: { name: "Time and a half", text: "Last round. All points are worth half as much again.", icon: Sunrise },
};

export const REASONS: Record<ScoreReason, string> = {
  solve: "Right answer", speed: "Speed bonus", special: "Special objective", budget: "Budget cuts",
  overtime: "Time and a half", crew: "Crew contribution", vote: "You voted right", flag: "You spotted the lie",
  signoff: "You signed off", moleFrame: "You fooled them", moleHide: "You stayed hidden",
};
export const SPECIAL: Record<Mode, string> = {
  incident: "Spotted the forgery", hotfix: "Perfect order", prod: "Caught the liar",
};
export const SOURCES: Record<SourceKind, string> = {
  cctv: "Seen on camera", email: "Email", badge: "Badge record", note: "Note", chat: "Chat message",
  log: "System log", receipt: "Paperwork", audio: "Overheard",
};
export const AWARDS: Record<AwardView["key"], { name: string; unit: (v: number) => string }> = {
  mvp: { name: "Employee of the night", unit: (v) => `${v} points` },
  detective: { name: "Lie detector", unit: (v) => `${v} ${v === 1 ? "lie" : "lies"} spotted` },
  liar: { name: "Best liar", unit: (v) => `Fooled ${v} ${v === 1 ? "round" : "rounds"}` },
  fastest: { name: "Fastest decision", unit: (v) => `${v} seconds on average` },
};
export const CAST: Record<CastId, { name: string; role: string }> = {
  ishaan: { name: "Ishaan", role: "Intern" }, gloria: { name: "Gloria", role: "Facilities" },
  barnaby: { name: "Barnaby", role: "Sales" }, wen: { name: "Wen", role: "Finance" },
  otis: { name: "Otis", role: "IT support" }, marguerite: { name: "Marguerite", role: "HR" },
  priya: { name: "Priya", role: "Lead engineer" }, kevin: { name: "Kevin", role: "Robot vacuum" },
  invoice: { name: "Invoice", role: "Office cat" }, barista: { name: "Barista-9", role: "Coffee machine" },
  fernando: { name: "Fernando", role: "Fern" },
};
export function grade(share: number): { letter: string; line: string } {
  if (share >= 85) return { letter: "S", line: "MORALE is afraid of you" };
  if (share >= 70) return { letter: "A", line: "Suspiciously competent" };
  if (share >= 50) return { letter: "B", line: "Exceeds some expectations" };
  if (share >= 30) return { letter: "C", line: "Present in the building" };
  return { letter: "D", line: "MORALE has hired you" };
}
export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0]!);
};
