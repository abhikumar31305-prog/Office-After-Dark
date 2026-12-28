import { useState } from "react";
import { ArrowRight, MoreHorizontal, Pause, Play, Plus, Shuffle } from "lucide-react";
import { CREWS } from "../../shared/crews";
import { LIMITS, type RoomConfig, type View } from "../../shared/protocol";
import type { RoomApi } from "../lib/room";
import { ArmedButton, InviteButtons, PlayerTag, QR, Sheet, useInvite } from "./bits";
import { Setup } from "./Setup";

export function InvitePanel({ code }: { code: string }) {
  const { link, short } = useInvite(code);
  return (
    <div className="grid gap-4">
      <QR text={link} className="w-full max-w-[300px] mx-auto rounded-pane" />
      <p className="m-0 text-center">Scan this, or open <b className="break-all">{short}</b> and enter <b className="machine text-xl text-cyan">{code}</b></p>
      <InviteButtons link={link} />
    </div>
  );
}

function People({ view, send }: { view: View; send: RoomApi["send"] }) {
  const canMove = view.room.phase === "seating" && view.teams.length > 1;
  return (
    <ul className="list-none p-0 m-0 grid gap-2">
      {view.players.map((p) => {
        const crew = view.teams.find((t) => t.id === p.teamId)?.crew;
        return (
          <li key={p.id} className="flex items-center gap-2 justify-between min-h-[48px]">
            <PlayerTag player={p} {...(crew !== undefined ? { color: CREWS[crew]!.color } : {})} />
            <span className="flex items-center gap-2 flex-none">
              {canMove && (
                <select className="bg-night border-2 border-trim rounded-pane h-11 px-2 max-w-[140px]" aria-label={`Crew for ${p.name}`} value={p.teamId ?? ""} onChange={(e) => send({ t: "assign", playerId: p.id, teamId: e.target.value })}>
                  {view.teams.map((t) => <option key={t.id} value={t.id}>{CREWS[t.crew]!.name}</option>)}
                </select>
              )}
              {p.isHost ? <span className="chip">Host</span> : <ArmedButton armed="Remove?" onConfirm={() => send({ t: "kick", playerId: p.id })}>Remove</ArmedButton>}
            </span>
          </li>
        );
      })}
      {!view.players.length && <li className="text-dim">Nobody has joined yet.</li>}
    </ul>
  );
}

export function canStart(view: View): { ok: boolean; label: string } {
  const here = view.players.filter((p) => p.online).length;
  const { kind, format } = view.room.config;
  if (kind === "tournament") {
    const need = LIMITS.tournament.minToCompete - here;
    return need > 0 ? { ok: false, label: `Waiting for ${need} more` } : { ok: true, label: `Lock the doors with ${here} inside` };
  }
  if (here === 0) return { ok: false, label: "Waiting for people" };
  if (here === 1) return { ok: true, label: "Practise alone" };
  return { ok: true, label: format === "crews" && here > 5 ? "Make the crews" : "Start the night" };
}

/** The host's controls. The same set sits under the big screen and on a hosting player's phone. */
export function HostControls({ view, send, wide = false }: { view: View; send: RoomApi["send"]; wide?: boolean }) {
  const [sheet, setSheet] = useState<"none" | "menu" | "setup">("none");
  const [draft, setDraft] = useState<RoomConfig>(view.room.config);
  const { phase, paused, endsAt, roundIndex, config } = view.room;
  const start = canStart(view);
  const last = roundIndex + 1 >= config.rounds;
  const timed = endsAt !== null && phase !== "seating" && phase !== "standings";
  const next =
    phase === "seating" ? "Start round 1" : phase === "briefing" ? "Start talking" : phase === "discussion" ? "Open voting"
    : phase === "decision" ? "Close voting" : phase === "reveal" ? (last ? "Final results" : "Show scores") : "Next round";

  const talking = phase === "discussion" || phase === "decision";
  const clockButtons = timed && (
    <>
      <button className="btn btn-quiet" onClick={() => send({ t: paused === null ? "pause" : "resume" })}>{paused === null ? <Pause size={22} /> : <Play size={22} />}{paused === null ? "Pause" : "Resume"}</button>
      {talking && <button className="btn btn-quiet" onClick={() => send({ t: "extend" })}><Plus size={20} />30 seconds</button>}
    </>
  );

  return (
    <div className={`flex gap-2.5 items-stretch ${wide ? "justify-end" : ""}`}>
      {phase === "lobby" && <button className={`btn btn-cyan ${wide ? "px-8" : "flex-1"}`} disabled={!start.ok} onClick={() => send({ t: "start" })}>{start.label}</button>}
      {phase === "finished" && <button className={`btn btn-cyan ${wide ? "px-8" : "flex-1"}`} onClick={() => send({ t: "rematch" })}>Play again</button>}
      {phase === "seating" && <button className="btn btn-quiet" onClick={() => send({ t: "reshuffle" })} aria-label="Shuffle the crews" disabled={view.teams.length < 2}><Shuffle size={22} />{wide && "Shuffle"}</button>}
      {wide && clockButtons}
      {phase !== "lobby" && phase !== "finished" && (
        <button className={`btn ${phase === "standings" || phase === "seating" ? "btn-cyan" : talking ? "btn-quiet" : ""} ${wide ? "px-8" : "flex-1"}`} onClick={() => send({ t: "next" })}>{next}<ArrowRight size={22} /></button>
      )}
      <button className="btn btn-quiet !px-3.5" onClick={() => setSheet("menu")} aria-label="More host options"><MoreHorizontal size={26} /></button>

      <Sheet open={sheet === "menu"} onClose={() => setSheet("none")} title="Host desk">
        <div className="grid gap-6">
          {!wide && clockButtons && <div className="flex gap-3 [&>*]:flex-1">{clockButtons}</div>}
          {phase === "lobby" && (
            <div className="flex items-center justify-between gap-3">
              <span>{config.rounds} rounds, {config.modes.length === 1 ? "1 game" : `${config.modes.length} games`}{config.format === "solo" && ", scored alone"}</span>
              <button className="btn btn-small" onClick={() => { setDraft(config); setSheet("setup"); }}>Change settings</button>
            </div>
          )}
          <InvitePanel code={view.room.code} />
          <p className="m-0">Put the game on a TV or projector: <a className="text-violet-hi" href={`/tv/${view.room.code}`} target="_blank" rel="noreferrer">open the big screen view</a></p>
          <div><h3 className="display text-2xl mt-0 mb-2">People</h3><People view={view} send={send} /></div>
          {phase !== "lobby" && phase !== "finished" && <ArmedButton armed="Tap again to end the game" className="btn btn-quiet btn-wide" onConfirm={() => { send({ t: "end" }); setSheet("none"); }}>End the game now</ArmedButton>}
        </div>
      </Sheet>
      <Sheet open={sheet === "setup"} onClose={() => setSheet("none")} title="Game settings">
        <Setup config={draft} onChange={setDraft} />
        <button className="btn btn-big btn-wide mt-6" onClick={() => { send({ t: "config", format: draft.format, modes: draft.modes, rounds: draft.rounds }); setSheet("none"); }}>Save settings</button>
      </Sheet>
    </div>
  );
}
