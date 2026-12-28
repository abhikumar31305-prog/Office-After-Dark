import { Check } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { CREWS } from "../../shared/crews";
import type { PlayerView, TeamView } from "../../shared/protocol";
import { Avatar } from "../art/Avatar";

/** Everyone who has joined gets a lit window. An empty seat is a dark one. */
export function Building({ players, seats, teams = [], columns, me, showReady = false }: {
  players: PlayerView[]; seats: number; teams?: TeamView[]; columns: number; me?: string | undefined; showReady?: boolean;
}) {
  const dark = Math.max(0, Math.ceil(Math.max(seats, players.length) / columns) * columns - players.length);
  return (
    <div className="building">
      <ul className="building-floor list-none m-0 p-0 pb-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        <AnimatePresence initial={false}>
          {players.map((p) => {
            const crew = teams.find((t) => t.id === p.teamId)?.crew;
            return (
              <m.li key={p.id} layout="position" className="window" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
                style={{ background: !p.online ? "#1b1333" : crew !== undefined ? CREWS[crew]!.color : p.id === me ? "#2ce5ff" : "#ffc56b" }}
                aria-label={`${p.name}${p.online ? "" : ", away"}${p.ready ? ", ready" : ""}${p.isHost ? ", host" : ""}`}>
                <Avatar n={p.avatar} shirt={p.isHost ? "#FF8A3C" : "#5A2FC4"} asleep={!p.online} />
                {showReady && p.ready && <span className="window-mark"><Check size={16} strokeWidth={4} /></span>}
                <span className="window-name">{p.name}</span>
              </m.li>
            );
          })}
        </AnimatePresence>
        {Array.from({ length: dark }, (_, i) => <li key={`dark-${i}`} className="window" aria-hidden />)}
      </ul>
    </div>
  );
}
