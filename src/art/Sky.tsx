import { memo } from "react";

// Scattered with a fixed seed: evenly spaced stars read as a grid.
const scatter = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const STARS = Array.from({ length: 54 }, (_, i) => ({ x: scatter(i + 1) * 100, y: scatter(i + 91) ** 1.4 * 68, r: 0.6 + scatter(i + 37) ** 3 * 1.3 }));
const SKYLINE = "M0 100V62h7V48h9v14h5V34h8v28h4V52h10V40h3v-6h2v6h4v22h6V56h9V30h10v26h5v-8h9v14h6V44h8v18h5v38z";

/** Night sky behind everything. `dawn` runs from 0 (11 PM) to 1 (sunrise). */
export const Sky = memo(function Sky({ dawn = 0 }: { dawn?: number }) {
  return (
    <div className="sky" aria-hidden>
      <div className="sky-late" style={{ opacity: Math.min(1, dawn * 1.1) }} />
      <div className="sky-dawn" style={{ opacity: dawn >= 1 ? 1 : 0 }} />
      <svg className="sky-stars" style={{ opacity: 1 - dawn * 0.9 }}>
        {STARS.map((s, i) => <circle key={i} cx={`${s.x}%`} cy={`${s.y}%`} r={s.r} fill="#D9CCFF" />)}
      </svg>
      <svg className="sky-line" viewBox="0 0 110 100" preserveAspectRatio="none"><path d={SKYLINE} /></svg>
    </div>
  );
});
