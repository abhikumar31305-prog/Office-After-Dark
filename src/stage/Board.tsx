import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, GripVertical } from "lucide-react";
import { m } from "motion/react";
import type { CrewView, PlayerView, RoundView } from "../../shared/protocol";
import type { RoomApi } from "../lib/room";

const moved = (order: number[], step: number, to: number) => {
  const out = order.filter((s) => s !== step);
  out.splice(to, 0, step);
  return out;
};

/** The shared Hotfix board. A move shows at once here and is settled by the server a moment later. */
export function Board({ round, crew, players, locked, send }: {
  round: RoundView; crew: CrewView; players: PlayerView[]; locked: boolean; send: RoomApi["send"];
}) {
  const server = crew.order!;
  const key = server.join();
  const list = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ step: number; from: number; to: number; startY: number; dy: number; rows: { mid: number; height: number }[] } | null>(null);
  const [pending, setPending] = useState<{ base: string; order: number[]; dropped: boolean } | null>(null);
  const shown = pending?.base === key ? pending.order : server;
  // The list keeps its order in the page while a finger is down: moving the row itself would end the touch.
  const shift = (i: number) => {
    if (!drag) return 0;
    if (i === drag.from) return drag.dy;
    const gap = drag.rows[drag.from]!.height + 8;
    return i > drag.from && i <= drag.to ? -gap : i < drag.from && i >= drag.to ? gap : 0;
  };

  useEffect(() => {
    if (!pending) return;
    const id = setTimeout(() => setPending(null), 1500);
    return () => clearTimeout(id);
  }, [pending]);

  const move = (step: number, to: number, dropped = false) => {
    if (to < 0 || to >= shown.length || server.indexOf(step) === to) return;
    setPending({ base: key, order: moved(server, step, to), dropped });
    send({ t: "move", step, to });
  };
  const by = crew.lastMove && players.find((p) => p.id === crew.lastMove!.by);

  return (
    <div>
      <ol ref={list} className="list-none p-0 m-0 grid gap-2">
        {shown.map((step, i) => (
          <m.li key={step} layout={drag || pending?.dropped ? false : "position"} transition={{ duration: 0.18 }} className={drag?.step === step ? "relative z-10" : ""}>
            <div className={`step ${drag?.step === step ? "step-dragging" : ""}`} style={drag ? { transform: `translateY(${shift(i)}px)`, transition: i === drag.from ? "none" : "transform .16s" } : undefined}>
            <span className="choice-key text-center">{i + 1}</span>
            <span className="py-1.5">{round.options[step]}</span>
            {!locked && (
              <span className="flex self-stretch">
                <span className="grid">
                  <button className="w-11 min-h-[29px] grid place-items-center bg-transparent border-0 text-violet-hi disabled:opacity-25" disabled={i === 0} onClick={() => move(step, i - 1)} aria-label={`Move "${round.options[step]}" up`}><ChevronUp size={24} /></button>
                  <button className="w-11 min-h-[29px] grid place-items-center bg-transparent border-0 text-violet-hi disabled:opacity-25" disabled={i === shown.length - 1} onClick={() => move(step, i + 1)} aria-label={`Move "${round.options[step]}" down`}><ChevronDown size={24} /></button>
                </span>
                <span className="grip" aria-hidden
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    const rows = [...list.current!.children].map((r) => { const b = r.getBoundingClientRect(); return { mid: b.top + b.height / 2, height: b.height }; });
                    setDrag({ step, from: i, to: i, startY: e.clientY, dy: 0, rows });
                  }}
                  onPointerMove={(e) => {
                    if (drag?.step !== step) return;
                    const dy = e.clientY - drag.startY;
                    const middle = drag.rows[drag.from]!.mid + dy;
                    const to = drag.rows.filter((r, x) => x !== drag.from && middle > r.mid).length;
                    setDrag({ ...drag, dy, to });
                  }}
                  onPointerUp={() => { if (drag) { setDrag(null); move(step, drag.to, true); } }}
                  onPointerCancel={() => setDrag(null)}
                ><GripVertical size={24} /></span>
              </span>
            )}
            </div>
          </m.li>
        ))}
      </ol>
      <p className="mt-3 mb-0 text-dim min-h-[1.5em]" aria-live="polite">{by ? `${by.name} moved "${round.options[crew.lastMove!.step]}"` : "Drag the steps, or use the arrows."}</p>
    </div>
  );
}
