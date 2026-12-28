import { useEffect } from "react";
import { Check, X } from "lucide-react";
import type { CastId } from "../../content/types";
import type { ScoreLine, View } from "../../shared/protocol";
import { CastMember } from "../art/Cast";
import { Emblem } from "../art/Emblem";
import { Morale } from "../art/Morale";
import { go } from "../lib/router";
import type { RoomApi } from "../lib/room";
import { sfx } from "../lib/sound";
import { AWARDS, grade, ordinal, REASONS, SPECIAL } from "../lib/text";
import { Folder } from "../ui/bits";
import { Paper } from "../ui/Paper";
import { myUnit, optionName, standings, unitName, useStage } from "./shared";

function Lines({ lines, view }: { lines: ScoreLine[]; view: View }) {
  const special = SPECIAL[view.round!.mode];
  return (
    <dl className="m-0 grid grid-cols-[1fr_auto] gap-y-1.5 text-lg">
      {lines.filter((l) => l.points > 0).map((l) => (
        <div key={l.reason} className="contents"><dt>{l.reason === "special" ? special : l.reason === "solve" && view.round!.mode === "hotfix" ? "Steps in place" : REASONS[l.reason]}</dt><dd className="m-0 numbers font-bold text-cyan">+{l.points}</dd></div>
      ))}
    </dl>
  );
}

export function Results({ room }: { room: RoomApi }) {
  const view = room.view!;
  const { reveal, round, me } = view;
  const stage = useStage(view, room.now, [3000]);
  const unit = myUnit(view);
  const iAmMole = !!unit?.moleId && unit.moleId === me!.id;
  const good = unit ? (iAmMole ? unit.moleWon : unit.solved) : false;
  useEffect(() => { if (stage > 0 && unit) (good ? sfx.right : sfx.wrong)(); }, [stage, good, unit !== undefined]); // eslint-disable-line react-hooks/exhaustive-deps

  if (stage === 0) {
    return <div className="grid justify-items-center content-center gap-5 min-h-[60vh] text-center"><Morale mood="calm" className="w-40" /><h1 className="display text-5xl m-0">MORALE is checking your work</h1></div>;
  }
  if (!reveal || !round) return null;
  const solo = view.room.config.format === "solo";
  const mine = reveal.personal[me!.id] ?? [];
  const forged = reveal.exhibits.find((e) => e.forged);
  const moleName = unit?.moleId && !solo ? view.players.find((p) => p.id === unit.moleId)?.name : null;
  const partial = round.mode === "hotfix" && unit && unit.accuracy > 0 && !unit.solved;

  return (
    <div className="grid gap-6">
      {unit ? (
        <div className={`-mx-4 px-4 py-6 ${good ? "bg-cyan text-[#06222a]" : "bg-warn text-[#2b1000]"}`}>
          <h1 className="display text-6xl m-0">{iAmMole ? (good ? "They bought it" : "They saw through it") : good ? "Solved" : partial ? "Partly fixed" : "Wrong"}</h1>
          <p className="mt-2 mb-0 text-lg font-bold">
            {round.mode === "hotfix" ? `${Math.round(unit.accuracy * round.options.length)} of ${round.options.length} steps in the right place`
              : solo && iAmMole ? "You were the mole this round"
              : `${solo ? "You" : "Your crew"} said: ${optionName(round, unit.choice)}`}
          </p>
          <p className="display text-5xl numbers mt-3 mb-0">+{unit.total} {solo ? "points" : "for the crew"}</p>
        </div>
      ) : <h1 className="display text-5xl m-0">Here is what happened</h1>}
      {unit && unit.lines.some((l) => l.points > 0) && <Lines lines={unit.lines} view={view} />}
      {!solo && mine.length > 0 && <div className="pane p-4"><h2 className="display text-2xl mt-0 mb-2">Your own record</h2><Lines lines={mine} view={view} /></div>}

      <section>
        <h2 className="display text-3xl mt-0 mb-2">{round.mode === "hotfix" ? "The right order" : "The truth"}</h2>
        {reveal.order
          ? <ol className="list-none p-0 m-0 grid gap-2">{reveal.order.map((s, i) => {
              const ok = unit?.order?.[i] === s;
              return <li key={s} className={`step px-1 ${ok ? "choice-right" : ""}`}><span className="choice-key text-center">{i + 1}</span><span>{round.options[s]}</span>{unit && (ok ? <Check className="mx-3 text-cyan" /> : <X className="mx-3 text-warn" />)}</li>;
            })}</ol>
          : <div className="flex gap-4 items-center choice choice-right !flex">{round.mode === "prod" && <CastMember id={round.options[reveal.answer] as CastId} size={76} />}<b className="text-xl">{optionName(round, reveal.answer)}</b></div>}
        <p className="mb-0 mt-3 text-lg">{reveal.why}</p>
      </section>
      {moleName && !iAmMole && <p className="m-0 text-xl"><b className="text-warn">{moleName}</b> was the mole{unit!.special ? (unit!.moleWon ? ". You caught them, but blamed the wrong suspect." : ", and you caught them.") : unit!.moleWon ? ", and got away with it." : ", and nobody noticed."}</p>}
      {forged && <section><h2 className="display text-3xl mt-0 mb-3">{round.mode === "prod" ? "The cover story" : "The forgery"}</h2><Folder exhibit={forged} forged {...(round.mode === "prod" ? { label: "Lie" } : {})} /></section>}
    </div>
  );
}

export function Scores({ view }: { view: View }) {
  const rows = standings(view);
  const solo = view.room.config.format === "solo";
  const mine = solo ? view.me!.id : view.me!.teamId;
  const at = rows.findIndex((r) => r.id === mine);
  const me = view.players.find((p) => p.id === view.me!.id)!;
  const near = rows.filter((_, i) => i < 3 || Math.abs(i - at) <= 1);
  return (
    <div className="grid gap-5">
      {at >= 0 && <h1 className="display text-6xl m-0">{rows.length === 1 ? `${rows[0]!.score} points` : `You are ${ordinal(rows[at]!.rank)}`}</h1>}
      <ol className="list-none p-0 m-0 grid gap-2">
        {near.map((r) => (
          <li key={r.id} className={`choice !cursor-default ${r.id === mine ? "!border-cyan" : ""}`}>
            <span className="choice-key numbers">{r.rank}</span>
            <span className="flex items-center gap-2.5 min-w-0">{r.crew !== null && <Emblem crew={r.crew} size={26} className="flex-none" />}<b className="truncate" style={{ color: r.color }}>{r.name}</b></span>
            <span className="display text-3xl numbers">{r.score}</span>
          </li>
        ))}
      </ol>
      {!solo && <p className="m-0 text-lg">On your own record you have <b className="text-cyan">{me.score} points</b>, {ordinal(me.rank)} of {view.players.length}.</p>}
      <p className="m-0 text-dim">{view.room.config.kind === "tournament" ? "The host starts the next round." : "The next round starts in a moment."}</p>
    </div>
  );
}

export function Finale({ view }: { view: View }) {
  const rows = standings(view);
  const solo = view.room.config.format === "solo";
  const mine = solo ? view.me!.id : view.me!.teamId;
  const row = rows.find((r) => r.id === mine);
  const g = grade(view.finale?.grades[mine ?? ""] ?? 0);
  const won = row?.rank === 1 && row.score > 0;
  return (
    <div className="grid gap-6">
      {won && <Paper pieces={80} />}
      <div className="text-center py-4">
        <p className="m-0 text-xl">Sunrise. The doors are open.</p>
        <h1 className="display text-7xl mt-2 mb-0">{rows.length === 1 ? "You made it" : won ? (solo ? "You won" : "Your crew won") : `You came ${ordinal(row?.rank ?? 0)}`}</h1>
        {row && <p className="display text-4xl text-lamp mt-2 mb-0 numbers">{row.score} points</p>}
      </div>
      <div className="pane bg-wall p-5 flex items-center gap-5">
        <b className="display text-[110px] leading-[.8] text-cyan">{g.letter}</b>
        <div><p className="m-0 text-dim">MORALE's review of {solo || rows.length === 1 ? "you" : unitName(view, mine ?? "").name}</p><p className="display text-3xl m-0 mt-1">{g.line}</p></div>
      </div>
      {!!view.finale?.awards.length && (
        <ul className="list-none p-4 m-0 grid gap-3 pane bg-wall">
          {view.finale.awards.map((a) => {
            const p = view.players.find((x) => x.id === a.playerId);
            return p && <li key={a.key} className="flex justify-between gap-3 items-baseline"><span><b className="display text-2xl block">{AWARDS[a.key].name}</b><span className="text-dim">{AWARDS[a.key].unit(a.value)}</span></span><b className={a.playerId === view.me!.id ? "text-cyan" : ""}>{a.playerId === view.me!.id ? "You" : p.name}</b></li>;
          })}
        </ul>
      )}
      <button className="btn btn-quiet btn-wide" onClick={() => go("/")}>Leave the building</button>
    </div>
  );
}
