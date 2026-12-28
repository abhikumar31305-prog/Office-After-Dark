import type { Mode, Twist } from "../shared/protocol";
import { pick, type Rng } from "./random";

/** MORALE: Managerial Oversight, Rosters And Leadership Engine. It means well. */
const OPENERS = [
  "Good evening. I run the office now. Attendance is mandatory and the doors are decorative.",
  "Welcome to the night shift. I have locked the doors for your comfort.",
  "Hello, valued resources. Something has gone wrong and I have already blamed you.",
];
const AFTER_ALL_SOLVED = [
  "You all got that right. I have updated your files to say \"suspicious\".",
  "Correct, every one of you. I dislike this trend and have made a chart about it.",
  "Well done. Your reward is another problem.",
];
const AFTER_NONE_SOLVED = [
  "Nobody solved that. I have never felt so secure in my role.",
  "Zero correct answers. I will be printing that on a mug.",
  "Every answer was wrong, but in such different ways. Lovely teamwork.",
];
const AFTER_MIXED = [
  "Some of you solved it. The rest of you have been enrolled in a course.",
  "Results were mixed, like the biscuits. Moving on.",
  "A few of you are clearly thinking. Please stop, it affects the averages.",
  "Interesting. I have moved one crew's chairs slightly to the left.",
];
const AFTER_MOLE_WIN = [
  "One of you lied beautifully just now. I am so proud.",
  "Somebody here has management potential. They fooled everyone.",
];
const FINAL = [
  "Sunrise is close. This last one pays time and a half, because I am generous and also malfunctioning.",
  "Last incident of the night. Everything counts for half as much again. No pressure. Some pressure.",
];
const MODE_LINES: Record<Mode, string[]> = {
  incident: ["I have shared the evidence fairly. One exhibit is my own work."],
  hotfix: ["There is a correct order. I have hidden it in all of your pockets."],
  prod: ["One of you is working for me tonight. They know who they are."],
};

export function moraleLine(
  ctx: {
    round: number; last: boolean; mode: Mode; twist: Twist | null; firstOfMode: boolean;
    previous: { solved: number; units: number; moleWon: boolean } | null;
  },
  rng: Rng,
): string {
  if (ctx.round === 0) return pick(OPENERS, rng);
  if (ctx.last) return pick(FINAL, rng);
  if (ctx.firstOfMode) return pick(MODE_LINES[ctx.mode], rng);
  const p = ctx.previous;
  if (!p) return pick(AFTER_MIXED, rng);
  if (p.moleWon) return pick(AFTER_MOLE_WIN, rng);
  if (p.solved === p.units) return pick(AFTER_ALL_SOLVED, rng);
  if (p.solved === 0) return pick(AFTER_NONE_SOLVED, rng);
  return pick(AFTER_MIXED, rng);
}
