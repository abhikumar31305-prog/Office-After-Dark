export type Mood = "calm" | "smug" | "alarmed" | "sulking" | "asleep";

const EYES: Record<Mood, React.ReactNode> = {
  calm: <><rect x="31" y="36" width="11" height="20" rx="5" /><rect x="70" y="36" width="11" height="20" rx="5" /></>,
  smug: <><path d="M27 44h19v5a9.5 9.5 0 0 1-19 0z" /><path d="M66 44h19v5a9.5 9.5 0 0 1-19 0z" /></>,
  alarmed: <><circle cx="36" cy="46" r="10" /><circle cx="76" cy="46" r="10" /></>,
  sulking: <><path d="M27 38l19 8v8H27z" /><path d="M85 38l-19 8v8h19z" /></>,
  asleep: <><rect x="27" y="48" width="19" height="4" rx="2" /><rect x="66" y="48" width="19" height="4" rx="2" /></>,
};
const MOUTH: Record<Mood, string> = {
  calm: "M44 68q12 7 24 0", smug: "M42 66q18 12 28-2", alarmed: "M50 72a6 6 0 1 0 12 0 6 6 0 1 0-12 0", sulking: "M44 73q12-8 24 0", asleep: "M50 70h12",
};

/** MORALE lives in the wall intercom. The screen is its face. */
export function Morale({ mood = "calm", className }: { mood?: Mood; className?: string }) {
  const glow = mood === "alarmed" || mood === "sulking" ? "#FF8A3C" : "#2CE5FF";
  return (
    <svg viewBox="0 0 112 128" className={className} role="img" aria-label="MORALE, the office AI">
      <path d="M56 12V4" stroke="#6A5F8F" strokeWidth="3" /><circle cx="56" cy="4" r="4" fill={glow} className="pulse" />
      <path d="M12 12h88c4 0 7 3 7 7v98c0 4-3 7-7 7H12c-4 0-7-3-7-7V19c0-4 3-7 7-7z" fill="#5A3FB0" />
      <path d="M12 12h14v112H12c-4 0-7-3-7-7V19c0-4 3-7 7-7z" fill="#3F2A85" />
      <path d="M100 12c4 0 7 3 7 7v98c0 4-3 7-7 7" fill="none" stroke="#A783FF" strokeWidth="2" />
      <rect x="15" y="22" width="82" height="66" rx="6" fill="#0A0614" />
      <g className="blink" fill={glow}>{EYES[mood]}</g>
      <path d={MOUTH[mood]} stroke={glow} strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M15 28c0-3 3-6 6-6h24L22 88h-1c-3 0-6-3-6-6z" fill="#fff" opacity=".05" />
      <g fill="#241650">{[0, 1, 2, 3].map((i) => <rect key={i} x="18" y={96 + i * 6} width="46" height="3" rx="1.5" />)}</g>
      <circle cx="77" cy="105" r="6" fill="#FF8A3C" /><path d="M72 108a6 6 0 0 0 10 0" fill="#B95712" /><circle cx="92" cy="105" r="4" fill="#241650" />
    </svg>
  );
}
