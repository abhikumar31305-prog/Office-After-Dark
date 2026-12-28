import type { CastId } from "../../content/types";
import { Person } from "./Avatar";

const Eye = ({ x, y, r = 2 }: { x: number; y: number; r?: number }) => <circle cx={x} cy={y} r={r} fill="#1A1026" className="blink" />;

const FIGURES: Record<CastId, React.ReactNode> = {
  ishaan: <Person look={{ skin: 2, hair: 7, extra: 2, hairColor: "#120D1C" }} shirt="#2CE5FF" />,
  gloria: <Person look={{ skin: 4, hair: 3, extra: 0, hairColor: "#1D1428" }} shirt="#FF8A3C" />,
  barnaby: <Person look={{ skin: 0, hair: 0, extra: 4, hairColor: "#C2562B" }} shirt="#3D5BD9" />,
  wen: <Person look={{ skin: 1, hair: 1, extra: 1, hairColor: "#120D1C" }} shirt="#E3486B" />,
  otis: <Person look={{ skin: 5, hair: 4, extra: 1, hairColor: "#0D0914" }} shirt="#7C5CFF" />,
  marguerite: <Person look={{ skin: 0, hair: 2, extra: 0, hairColor: "#D9D3E8" }} shirt="#B84BC9" />,
  priya: <Person look={{ skin: 3, hair: 2, extra: 1, hairColor: "#1A1026" }} shirt="#1FAF9A" />,
  kevin: (
    <g>
      <ellipse cx="32" cy="56" rx="25" ry="5" fill="#000" opacity=".35" />
      <path d="M6 42c0-13 11-20 26-20s26 7 26 20v7c0 5-4 7-8 7H14c-4 0-8-2-8-7z" fill="#4A4168" />
      <path d="M6 42c0-13 11-20 26-20-12 3-18 10-18 21v13c-4 0-8-2-8-7z" fill="#2F2847" />
      <path d="M12 36c3-7 10-10 20-10s17 3 20 10c-6 3-34 3-40 0z" fill="#6A5F8F" />
      <circle cx="32" cy="17" r="3" fill="#FF8A3C" /><path d="M32 20v6" stroke="#2F2847" strokeWidth="2.5" />
      <rect x="17" y="41" width="30" height="9" rx="4.5" fill="#120D1C" />
      <g className="blink"><rect x="22" y="43" width="6" height="5" rx="1.5" fill="#2CE5FF" /><rect x="36" y="43" width="6" height="5" rx="1.5" fill="#2CE5FF" /></g>
      <path d="M8 56l-3 5M14 57l-2 5M50 57l2 5M56 56l3 5" stroke="#B7AEDB" strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  invoice: (
    <g>
      <path d="M10 66c-2-20 8-28 22-28s24 8 22 28z" fill="#3A2F55" />
      <path d="M50 58c9-2 10-14 5-20" stroke="#3A2F55" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M13 30L14 9l12 9c4-1 8-1 12 0l12-9 1 21c1 12-7 19-19 19s-20-7-19-19z" fill="#53467A" />
      <path d="M13 30L14 9l12 9c-6 6-8 16-1 30-8-2-13-9-12-18z" fill="#3A2F55" />
      <path d="M17 15l6 5-5 4zM47 15l-6 5 5 4z" fill="#FF9EB5" />
      <g className="blink"><ellipse cx="24" cy="30" rx="4.5" ry="5" fill="#FFD84D" /><ellipse cx="41" cy="30" rx="4.5" ry="5" fill="#FFD84D" /><rect x="23" y="26" width="2" height="8" rx="1" fill="#120D1C" /><rect x="40" y="26" width="2" height="8" rx="1" fill="#120D1C" /></g>
      <path d="M30 37h5l-2.5 3z" fill="#FF9EB5" /><path d="M32.5 40q-3 4-6 1M32.5 40q3 4 6 1" stroke="#120D1C" strokeWidth="1.5" fill="none" />
      <path d="M8 34l9 2M7 40l10-1M57 34l-9 2M58 40l-10-1" stroke="#B7AEDB" strokeWidth="1" />
      <path d="M22 50h20l-10 9z" fill="#FF8A3C" />
    </g>
  ),
  barista: (
    <g>
      <path d="M12 8h40c3 0 4 2 4 4v48H8V12c0-2 1-4 4-4z" fill="#C9C2E3" />
      <path d="M12 8h12v52H8V12c0-2 1-4 4-4z" fill="#8F86B5" />
      <rect x="14" y="14" width="36" height="16" rx="2" fill="#120D1C" />
      <g className="blink"><path d="M21 19h7v6h-7zM36 19h7v6h-7z" fill="#FF8A3C" /></g>
      <path d="M19 17l9 3M45 17l-9 3" stroke="#120D1C" strokeWidth="2.5" />
      <rect x="16" y="34" width="32" height="22" fill="#2A2140" />
      <path d="M27 34h10v5H27z" fill="#6A5F8F" /><path d="M32 39v6" stroke="#8A5230" strokeWidth="2.5" />
      <path d="M25 45h13v7c0 2-1 3-3 3h-7c-2 0-3-1-3-3z" fill="#F3EFFF" /><path d="M38 47h3c2 0 2 5-1 5h-2" stroke="#F3EFFF" strokeWidth="1.8" fill="none" />
      <circle cx="52.5" cy="38" r="1.8" fill="#2CE5FF" /><circle cx="52.5" cy="44" r="1.8" fill="#FF8A3C" />
      <path d="M22 5q-3-3 0-5M42 5q3-3 0-5" stroke="#C9C2E3" strokeWidth="1.5" fill="none" opacity=".6" />
    </g>
  ),
  fernando: (
    <g>
      <g stroke="#2E8F55" strokeWidth="5" fill="none" strokeLinecap="round">
        <path d="M32 44C30 26 18 20 7 25" /><path d="M32 44C34 24 46 18 58 24" /><path d="M32 44C28 26 24 12 15 7" />
        <path d="M32 44C36 26 42 12 50 7" />
      </g>
      <g stroke="#6BE88B" strokeWidth="4" fill="none" strokeLinecap="round">
        <path d="M32 44C32 26 32 14 32 5" /><path d="M32 44C38 34 48 32 57 38" /><path d="M32 44C26 34 16 32 6 38" />
      </g>
      <path d="M15 42h34l-4 22H19z" fill="#FF8A3C" /><path d="M15 42h12l-1 22h-7z" fill="#C75F1E" /><path d="M13 39h38v6H13z" fill="#FFA866" />
      <Eye x={27} y={53} /><Eye x={38} y={53} /><path d="M30 58h5" stroke="#1A1026" strokeWidth="1.6" strokeLinecap="round" />
    </g>
  ),
};

export function CastMember({ id, size }: { id: CastId; size?: number }) {
  return <svg viewBox="2 0 60 66" width={size} height={size} aria-hidden>{FIGURES[id]}</svg>;
}
