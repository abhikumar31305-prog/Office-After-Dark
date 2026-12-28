import { MODES, type Format, type Mode, type RoomConfig } from "../../shared/protocol";
import { MODE_INFO } from "../lib/text";
import { Check } from "lucide-react";

/** Game settings. Used when a room is created and again from the lobby. */
export function Setup({ config, onChange }: { config: RoomConfig; onChange: (c: RoomConfig) => void }) {
  const toggle = (m: Mode) => {
    const next = config.modes.includes(m) ? config.modes.filter((x) => x !== m) : [...config.modes, m];
    if (next.length) onChange({ ...config, modes: MODES.filter((x) => next.includes(x)) });
  };
  const lengths = config.kind === "tournament" ? [5, 7, 9] : [3, 5, 7];
  return (
    <div className="grid gap-6">
      <fieldset className="border-0 p-0 m-0 grid gap-2.5 min-w-0">
        <legend className="display text-2xl mb-2.5 p-0">Which games?</legend>
        {MODES.map((m) => {
          const on = config.modes.includes(m);
          return (
            <button key={m} type="button" className="choice" aria-pressed={on} onClick={() => toggle(m)}>
              <span className={`grid place-items-center w-8 h-8 border-2 rounded-pane ${on ? "bg-cyan border-cyan text-[#06222a]" : "border-trim"}`}>{on && <Check size={22} strokeWidth={3.5} />}</span>
              <span><b className="display text-2xl block">{MODE_INFO[m].name}</b><span className="text-dim text-base">{MODE_INFO[m].hook}</span></span>
            </button>
          );
        })}
      </fieldset>
      <fieldset className="border-0 p-0 m-0 min-w-0">
        <legend className="display text-2xl mb-2.5 p-0">How long?</legend>
        <div className="grid grid-cols-3 gap-2.5">
          {lengths.map((n) => (
            <button key={n} type="button" className="choice !block text-center" aria-pressed={config.rounds === n} onClick={() => onChange({ ...config, rounds: n })}>
              <b className="display text-4xl block">{n}</b><span className="text-dim text-[15px]">rounds, {Math.round(n * 1.8)} min</span>
            </button>
          ))}
        </div>
      </fieldset>
      {config.kind === "quick" && (
        <fieldset className="border-0 p-0 m-0 min-w-0">
          <legend className="display text-2xl mb-2.5 p-0">Who wins?</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {([["crews", "Crews", "Teams share answers and points"], ["solo", "Every intern for themselves", "Swap evidence, score alone"]] as [Format, string, string][]).map(([f, name, text]) => (
              <button key={f} type="button" className="choice !block" aria-pressed={config.format === f} onClick={() => onChange({ ...config, format: f })}>
                <b className="display text-2xl block">{name}</b><span className="text-dim text-[15px] block mt-1">{text}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
