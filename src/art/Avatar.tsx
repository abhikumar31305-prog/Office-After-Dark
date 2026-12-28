import { memo } from "react";

/**
 * Night-shift workers, drawn from one number. 6 skins x 8 hairstyles x 5 extras = 240 people.
 * One light source: the desk lamp, low on the right.
 */
const SKIN = ["#F6CBA6", "#E3A877", "#C98757", "#A3673F", "#7A4A2C", "#573220"];
const SHADE = ["#D9A07C", "#BF8052", "#A5673B", "#804C2C", "#5A341D", "#3D2114"];
const HAIR = ["#2A1B3D", "#5B2E1E", "#120D1C", "#C2562B", "#D9B25F", "#1F2A4A", "#6B3FA0", "#3A2A24"];

interface Look { skin: number; hair: number; extra: number; hairColor?: string }
const fromNumber = (n: number): Look => ({ skin: n % 6, hair: Math.floor(n / 6) % 8, extra: Math.floor(n / 48) % 5 });

export function Person({ look, shirt, asleep = false }: { look: Look; shirt: string; asleep?: boolean }) {
  const skin = SKIN[look.skin]!, shade = SHADE[look.skin]!;
  const hair = look.hairColor ?? HAIR[(look.hair + look.skin * 3) % HAIR.length]!;
  const h = look.hair;
  return (
    <g>
      {h === 2 && <path d="M15 27c0-13 8-18 17-18s17 5 17 18v20H15z" fill={hair} />}
      {h === 5 && <path d="M13 30C13 14 22 8 32 8s19 6 19 22c0 9 3 13 4 20H9c1-7 4-11 4-20z" fill={hair} />}
      <path d="M8 66c0-13 9-18 24-18s24 5 24 18z" fill={shirt} />
      <path d="M8 66c0-13 9-18 24-18-9 3-13 9-14 18z" fill="#000" opacity=".28" />
      <path d="M27 40h10v9c0 3-10 3-10 0z" fill={shade} />
      {h !== 5 && <><circle cx="18.5" cy="30" r="3" fill={shade} /><circle cx="45.5" cy="30" r="3" fill={skin} /></>}
      <path d="M19 25c0-9 5-14 13-14s13 5 13 14v6c0 9-6 14-13 14s-13-5-13-14z" fill={skin} />
      <path d="M19 25c0-9 5-14 13-14-6 3-8 8-8 16 0 9 3 15 8 18-7 0-13-5-13-14z" fill={shade} opacity=".75" />
      {asleep
        ? <path d="M24 30q2.5 2 5 0M36 30q2.5 2 5 0" stroke="#1A1026" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        : <g className="blink"><circle cx="26.5" cy="29.5" r="1.9" fill="#1A1026" /><circle cx="38" cy="29.5" r="1.9" fill="#1A1026" /></g>}
      <path d="M28 37.5q4.5 3 8.5-.5" stroke="#1A1026" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {h === 0 && <path d="M18 25c-1-11 6-16 14-16 9 0 15 5 14 16-2-5-4-7-6-8-6 2-14 2-18 0-2 2-3 4-4 8z" fill={hair} />}
      {h === 1 && <><circle cx="32" cy="7.5" r="6" fill={hair} /><path d="M18 26c-1-11 6-16 14-16s15 5 14 16c-2-6-7-9-14-9s-12 3-14 9z" fill={hair} /></>}
      {h === 2 && <path d="M18 27c0-12 6-17 14-17s14 5 14 17c-3-3-5-6-6-9-5 4-14 5-18 4-2 1-3 3-4 5z" fill={hair} />}
      {h === 3 && <g fill={hair}><circle cx="20" cy="18" r="6.5" /><circle cx="27" cy="12" r="7" /><circle cx="36" cy="11.5" r="7" /><circle cx="44" cy="18" r="6.5" /><circle cx="17.5" cy="25" r="4.5" /><circle cx="46.5" cy="25" r="4.5" /></g>}
      {h === 4 && <path d="M19 30c0 10 5 17 13 17s13-7 13-17c-2 4-4 5-7 5h-12c-3 0-5-1-7-5zm9 7h8q-4 4-8 0z" fill={hair} fillRule="evenodd" />}
      {h === 5 && <path d="M17 30c0-13 6-19 15-19s15 6 15 19c0 8-4 13-7 16 3-6 4-12 3-17-1-7-5-10-11-10s-10 3-11 10c-1 5 0 11 3 17-3-3-7-8-7-16z" fill={hair} />}
      {h === 6 && <><path d="M16 23c-1-10 6-17 16-17s17 7 16 17c-9-6-23-6-32 0z" fill={hair} /><path d="M17 20c8-9 20-12 29-6M20 13c9-2 19 0 27 7" stroke="#fff" strokeOpacity=".25" strokeWidth="1.5" fill="none" /></>}
      {h === 7 && <path d="M18 25l1-9 5 3 1-9 6 6 4-8 3 8 6-4-1 7 5-1-2 8c-4-6-8-7-14-7s-10 1-14 6z" fill={hair} />}
      {look.extra === 1 && <g fill="none" stroke="#F3EFFF" strokeWidth="1.7"><circle cx="26.5" cy="29.5" r="4.6" /><circle cx="38" cy="29.5" r="4.6" /><path d="M31 29h2.6" /></g>}
      {look.extra === 2 && <g><path d="M17 28C16 12 24 8 32 8s16 4 15 20" stroke="#1A1026" strokeWidth="3" fill="none" /><rect x="14" y="25" width="6" height="10" rx="2.5" fill="#2CE5FF" /><rect x="44" y="25" width="6" height="10" rx="2.5" fill="#2CE5FF" /><path d="M17 35q1 7 9 6" stroke="#1A1026" strokeWidth="1.8" fill="none" /></g>}
      {look.extra === 3 && <path d="M24.5 35.5q3.5-3 7.5 0 4-3 7.5 0-3.5 3.5-7.5 1-4 2.5-7.5-1z" fill={hair} />}
      {look.extra === 4 && <g><path d="M26 49l6 5 6-5 1 4-7 4-7-4z" fill="#fff" /><path d="M32 54l3 3-2 9h-2l-2-9z" fill="#FF8A3C" /></g>}
    </g>
  );
}

export const Avatar = memo(function Avatar({ n, shirt = "#8F5BFF", asleep, size, title }: {
  n: number; shirt?: string; asleep?: boolean; size?: number; title?: string;
}) {
  return (
    <svg viewBox="4 2 56 62" width={size} height={size} role={title ? "img" : undefined} aria-label={title} aria-hidden={!title}>
      <Person look={fromNumber(n)} shirt={shirt} {...(asleep ? { asleep } : {})} />
    </svg>
  );
});
