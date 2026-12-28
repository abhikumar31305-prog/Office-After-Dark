import type { Mode, Phase } from "../shared/protocol";

export interface Timing {
  phase(phase: Phase, ctx: { mode: Mode; level: number; firstOfMode: boolean; budget: boolean; tournament: boolean }): number | null;
  /** An absent player's evidence is passed on after this long. */
  handover: number;
  /** A playing host is replaced after this long away. */
  hostGrace: number;
  /** When a screen host is gone this long, the game moves itself along. */
  hostFallback: number;
  lastCall: number;
}

/** Real timings. `scale` shortens everything for automated tests. */
export function timing(scale = 1): Timing {
  const ms = (seconds: number) => Math.round(seconds * 1000 * scale);
  return {
    phase(phase, { mode, level, firstOfMode, budget, tournament }) {
      switch (phase) {
        case "seating": return tournament ? null : ms(20);
        case "briefing": return ms(firstOfMode ? 15 : 9);
        case "discussion": return ms(mode === "hotfix" ? 12 : 25);
        case "decision": {
          const base = mode === "hotfix" ? 65 + level * 15 : mode === "incident" ? 75 : 65;
          return ms(budget ? base * 0.6 : base);
        }
        case "reveal": return ms(17);
        case "standings": return tournament ? null : ms(12);
        default: return null;
      }
    },
    handover: ms(8),
    hostGrace: ms(25),
    hostFallback: ms(60),
    lastCall: ms(1.2),
  };
}
