import { Avatar } from "./Avatar";
import { CastMember } from "./Cast";

const LIT = "#FFC56B", VIOLET = "#7B4DFF", CYAN = "#1BB9D6", OFF = "#1B1333";
/** 6 floors x 5 windows. Letters pick what is behind the glass. */
const FLOORS = ["o l o v o", "a o c o l", "o v o p o", "k o l o b", "o i o v o", "l o f o a"].map((r) => r.split(" "));
const FILL: Record<string, string> = { o: OFF, l: LIT, v: VIOLET, a: LIT, c: CYAN, p: LIT, k: VIOLET, b: LIT, i: CYAN, f: LIT };

/** The building from the poster: the night shift, seen from across the street. */
export function Tower({ className }: { className?: string }) {
  const inside: Record<string, React.ReactNode> = {
    a: <Avatar n={43} shirt="#2CE5FF" />, c: <CastMember id="invoice" />, p: <Avatar n={128} shirt="#FF8A3C" />,
    k: <CastMember id="kevin" />, b: <CastMember id="barista" />, i: <Avatar n={82} shirt="#8F5BFF" />, f: <CastMember id="fernando" />,
  };
  return (
    <svg viewBox="0 0 420 560" className={className} role="img" aria-label="An office tower at night. A few people are still inside.">
      <circle cx="338" cy="74" r="40" fill="#F4E9C9" /><circle cx="326" cy="66" r="7" fill="#DCCFA8" /><circle cx="348" cy="88" r="10" fill="#DCCFA8" /><circle cx="349" cy="58" r="4" fill="#DCCFA8" />
      <path d="M0 560V330h52v-46h40v276zM340 560V250h34v-30h46v340z" fill="#120B26" />
      <g fill="#2B1F4F">{[0, 1, 2, 3, 4].map((i) => <rect key={i} x={14 + (i % 2) * 40} y={350 + i * 36} width="14" height="16" />)}<rect x="386" y="270" width="16" height="18" /><rect x="360" y="330" width="16" height="18" /></g>
      <path d="M96 128h228v432H96z" fill="#2C1F57" /><path d="M96 128h30v432H96z" fill="#1E1440" /><path d="M322 128v432" stroke="#5F48A8" strokeWidth="3" />
      <path d="M86 118h248v14H86z" fill="#4A3689" /><path d="M86 118h40v14H86z" fill="#33245F" />
      <g>
        <path d="M150 118V78M270 118V78" stroke="#4A3689" strokeWidth="5" />
        <rect x="128" y="22" width="164" height="68" rx="4" fill="#0A0614" stroke="#5F48A8" strokeWidth="4" />
        <g fill="#2CE5FF" className="blink"><path d="M164 44h26v8a13 13 0 0 1-26 0z" /><path d="M230 44h26v8a13 13 0 0 1-26 0z" /></g>
        <path d="M192 72q20 10 34-3" stroke="#2CE5FF" strokeWidth="5" fill="none" strokeLinecap="round" />
      </g>
      {FLOORS.map((row, y) => (
        <g key={y}>
          <path d={`M96 ${206 + y * 54}h228`} stroke="#1E1440" strokeWidth="4" />
          {row.map((w, x) => (
            <g key={x} transform={`translate(${108 + x * 42} ${150 + y * 54})`}>
              <rect width="34" height="44" fill={FILL[w]} />
              {inside[w] && <svg y="6" width="34" height="38" viewBox="0 0 34 38" overflow="hidden"><g>{inside[w]}</g></svg>}
              {w === "l" && <path d="M9 0v9M4 14l5-6 5 6z" stroke="#8A5A1E" strokeWidth="2" fill="#8A5A1E" />}
              <path d="M0 0h34v44H0zM17 0v44" stroke="#150D2E" strokeWidth="2.5" fill="none" />
              <path d="M-2 45h38" stroke="#4A3689" strokeWidth="4" />
            </g>
          ))}
        </g>
      ))}
      <path d="M176 484h68v76h-68z" fill="#0A0614" /><path d="M182 490h27v70h-27zM212 490h27v70h-27z" fill="#FFC56B" opacity=".85" />
      <path d="M160 474h100v10H160z" fill="#FF8A3C" /><path d="M160 474h24v10h-24z" fill="#C75F1E" />
      <path d="M176 560l-40 0 40-22zM244 538l40 22h-40z" fill="#FFC56B" opacity=".14" />
    </svg>
  );
}
