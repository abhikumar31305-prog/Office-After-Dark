import { useState } from "react";
import { EyeOff, FolderLock, Moon } from "lucide-react";
import type { CastId } from "../../content/types";
import type { SecretView, View } from "../../shared/protocol";
import { Avatar } from "../art/Avatar";
import { CastMember } from "../art/Cast";
import { Emblem } from "../art/Emblem";
import { Morale } from "../art/Morale";
import type { RoomApi } from "../lib/room";
import { CAST, MODE_INFO, prodHow } from "../lib/text";
import { Countdown, Folder, PlayerTag, TwistBanner } from "../ui/bits";
import { Board } from "./Board";
import { LockedNote } from "./PhoneRoom";
import { crewmates, crewOf } from "./shared";

export function Seating({ view }: { view: View }) {
  const me = view.players.find((p) => p.id === view.me!.id)!;
  const crew = crewOf(view, me);
  if (!crew) return null;
  const mates = crewmates(view, crew.id).filter((p) => p.id !== me.id);
  if (view.room.config.format === "solo") {
    return (
      <div className="grid gap-5 text-center justify-items-center pt-6">
        <Morale mood="smug" className="w-32" />
        <h1 className="display text-5xl m-0">Every intern for themselves</h1>
        <p className="m-0 text-lg">The evidence is spread across the whole room. You need each other's clues, but you answer alone. Trade wisely.</p>
      </div>
    );
  }
  return (
    <div className="grid gap-5">
      <div className="grid justify-items-center text-center py-8 -mx-4 px-4" style={{ background: crew.look.color, color: "#140b26" }}>
        <span className="grid place-items-center w-36 h-36 rounded-full bg-[#140b26]"><Emblem crew={crew.crew} size={92} /></span>
        <h1 className="display text-6xl mt-4 mb-1">{crew.look.name}</h1>
        <p className="m-0 text-lg font-bold">{mates.length ? "Hold up your phone and find your crew" : "You are a crew of one tonight"}</p>
      </div>
      {mates.length > 0 && <ul className="list-none p-0 m-0 grid gap-2.5 text-xl">{mates.map((p) => <li key={p.id}><PlayerTag player={p} color={crew.look.color} /></li>)}</ul>}
    </div>
  );
}

export function Briefing({ view }: { view: View }) {
  const round = view.round!;
  const size = crewmates(view, view.me!.teamId).length;
  const how = round.mode === "prod" ? prodHow(size) : MODE_INFO[round.mode].how;
  return (
    <div className="grid gap-5">
      <div className="flex gap-3 items-center">
        <Morale mood={round.index === view.room.config.rounds - 1 ? "alarmed" : "smug"} className="w-20 flex-none" />
        <p className="m-0 machine bg-[#0a0614] p-3 rounded-pane text-cyan">{round.line}</p>
      </div>
      <div>
        <p className="m-0 text-lg text-dim">Round {round.index + 1} of {view.room.config.rounds}: {MODE_INFO[round.mode].name}</p>
        <h1 className="display text-5xl mt-1 mb-2">{round.title}</h1>
        <p className="m-0 text-lg">{round.story}</p>
      </div>
      {round.twist && <TwistBanner twist={round.twist} />}
      {round.firstOfMode
        ? <ol className="list-none p-0 m-0 grid gap-3">{how.map((h, i) => <li key={h} className="flex gap-3 items-start text-lg"><b className="display text-4xl text-cyan w-7 flex-none">{i + 1}</b><span className="pt-1">{h}</span></li>)}</ol>
        : <p className="m-0 text-lg"><b>Your job:</b> {MODE_INFO[round.mode].goal.toLowerCase()}.</p>}
    </div>
  );
}

function Evidence({ view, secret }: { view: View; secret: SecretView }) {
  const round = view.round!;
  const prod = round.mode === "prod";
  const [open, setOpen] = useState(!prod);
  const kind = round.mode === "hotfix" ? { kind: "Rule only you know" } : {};
  if (secret.dark) {
    return <div className="pane p-5 flex gap-4 items-center"><EyeOff size={34} className="text-warn flex-none" /><p className="m-0"><b>The lights are out.</b> You have to remember what your evidence said.</p></div>;
  }
  if (!open) {
    return (
      <button className="btn btn-quiet btn-big btn-wide" onClick={() => setOpen(true)}><FolderLock size={26} />Open your secret file</button>
    );
  }
  return (
    <section aria-label="Your evidence">
      {round.leaked && <Folder exhibit={round.leaked} kind="Everyone can see this" className="opacity-95" />}
      {secret.mole && (
        <div className="bg-warn text-[#2b1000] rounded-pane p-4 grid gap-2">
          <b className="display text-3xl">You are the mole</b>
          <p className="m-0"><b>{CAST[secret.mole.culprit as CastId].name}</b> did it, and you must cover it up. Get your crew to blame <b>{CAST[secret.mole.frame as CastId].name}</b>, or anyone else.</p>
          <p className="m-0">Your cover story is below. {secret.mole.othersHold === "1" ? "The others hold one true report each, so you will not stand out." : `The others hold ${secret.mole.othersHold} true reports each, so do not say you only have one.`}</p>
        </div>
      )}
      {secret.exhibits.map((e) => (
        <Folder key={e.letter} exhibit={e} {...(prod ? { label: secret.mole ? "Say" : "File", kind: secret.mole ? "Your cover story" : undefined } : {})} {...kind} />
      ))}
      {prod && <button className="btn btn-quiet btn-small btn-wide mt-5" onClick={() => setOpen(false)}><EyeOff size={19} />Close the file</button>}
    </section>
  );
}

export function Play({ room }: { room: RoomApi }) {
  const view = room.view!;
  const { send } = room;
  const round = view.round!, me = view.me!, crew = view.crew;
  const voting = view.room.phase === "decision";
  const solo = view.room.config.format === "solo";
  const self = view.players.find((p) => p.id === me.id)!;
  const others = (crew?.votes ?? []).filter((v) => v.playerId !== me.id);
  const byId = (id: string) => view.players.find((p) => p.id === id);
  const targets = round.mode === "prod"
    ? crewmates(view, me.teamId).filter((p) => crewmates(view, me.teamId).length === 2 || p.id !== me.id) : [];

  if (!me.inRound) {
    return (
      <div className="grid gap-4 text-center justify-items-center pt-10"><Moon size={54} className="text-violet-hi" />
        <h1 className="display text-5xl m-0">You arrived mid-crisis</h1><p className="m-0 text-lg">You get your own evidence when the next round starts. Listen in until then.</p></div>
    );
  }
  const waiting = others.filter((v) => !v.locked && byId(v.playerId)?.online).map((v) => byId(v.playerId)!.name);
  const lockText = solo || !others.length ? "Locked in. Waiting for the others."
    : waiting.length ? `Locked in. Waiting for ${waiting.length > 2 ? `${waiting.length} crewmates` : waiting.join(" and ")}.` : "Your whole crew is locked in.";

  return (
    <div className="grid gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><h1 className="display text-[34px] m-0">{round.title}</h1>
          <p className="mt-1.5 mb-0 text-dim">{voting ? (solo ? "Vote now." : "Vote now, and agree with your crew.") : round.mode === "hotfix" ? "Read your rules aloud. The board opens soon." : "Talk first. Voting opens soon."}</p></div>
        <Countdown room={view.room} now={room.now} />
      </div>

      {view.secret && <Evidence key={round.index} view={view} secret={view.secret} />}

      {round.mode === "hotfix" ? (
        voting && crew ? <Board round={round} crew={crew} players={view.players} locked={me.locked || crew.done} send={send} />
          : <ul className="list-none p-0 m-0 grid gap-2">{round.options.map((o) => <li key={o} className="step !block px-3.5 py-3 !min-h-0">{o}</li>)}</ul>
      ) : (
        <section>
          <h2 className="display text-[27px] mt-0 mb-2.5">{round.question}</h2>
          <div className={round.mode === "prod" ? "grid grid-cols-2 gap-2.5" : "grid gap-2.5"}>
            {round.options.map((o, i) => {
              const backers = others.filter((v) => v.choice === i).map((v) => byId(v.playerId)).filter((p) => p !== undefined);
              const faces = (
                <span className="flex -space-x-2.5 justify-end min-h-[30px]">{backers.slice(0, 5).map((p) => (
                  <span key={p.id} className="w-[30px] h-[30px] rounded-full overflow-hidden bg-[#0a0614] border-2 border-wall-2"><Avatar n={p.avatar} size={26} title={p.name} /></span>))}</span>
              );
              const props = { className: "choice", "aria-pressed": me.choice === i, disabled: !voting || me.locked, onClick: () => send({ t: "pick", choice: i }) };
              return round.mode === "prod" ? (
                <button key={o} {...props} className="choice !block !p-0 overflow-hidden">
                  <span className="flex justify-center pt-2 bg-[#0a0614]"><CastMember id={o as CastId} size={86} /></span>
                  <span className="flex items-center justify-between gap-1 px-3 py-2"><span><b className="display text-2xl block">{CAST[o as CastId].name}</b><span className="text-dim text-[15px]">{CAST[o as CastId].role}</span></span></span>
                  {backers.length > 0 && <span className="absolute top-2 right-2">{faces}</span>}
                </button>
              ) : <button key={o} {...props}><span className="choice-key">{i + 1}</span><span>{o}</span>{backers.length > 0 ? faces : <span />}</button>;
            })}
          </div>
        </section>
      )}

      {voting && crew && round.mode === "incident" && (
        <section>
          <h2 className="display text-[27px] mt-0 mb-0.5">Which exhibit is forged?</h2>
          <p className="m-0 mb-2.5 text-dim">It clashes with two others.</p>
          <div className="grid grid-cols-3 gap-2.5">
            {crew.holders.map((h) => {
              const heat = (crew.suspicion[h.letter] ?? 0) - (me.flag === h.letter ? 1 : 0);
              return (
                <button key={h.letter} className="choice !block text-center !px-1.5" aria-pressed={me.flag === h.letter} disabled={me.locked} onClick={() => send({ t: "flag", target: h.letter })}>
                  <b className="display text-3xl block">{h.letter}</b>
                  <span className="block text-[15px] text-dim truncate">{h.playerIds.includes(me.id) ? "Yours" : byId(h.playerIds[0] ?? "")?.name ?? "Lost"}</span>
                  {heat > 0 && <span className="absolute -top-2 -right-1 bg-warn text-[#2b1000] font-bold rounded-full min-w-7 h-7 grid place-items-center">{heat}</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}
      {voting && crew && round.mode === "prod" && targets.length > 0 && (
        <section>
          <h2 className="display text-[27px] mt-0 mb-0.5">{targets.length === 2 && targets.some((p) => p.id === me.id) ? "Who holds the false report?" : "Who is the mole?"}</h2>
          <p className="m-0 mb-2.5 text-dim">{solo ? "One person in this room is lying." : "Your crew can see how suspicious everyone looks."}</p>
          <div className="grid gap-2">
            {targets.map((p) => {
              const heat = crew.suspicion[p.id] ?? 0;
              return (
                <button key={p.id} className="choice !min-h-[54px] !py-1.5 overflow-hidden" aria-pressed={me.flag === p.id} disabled={me.locked} onClick={() => send({ t: "flag", target: p.id })}>
                  <PlayerTag player={p} you={p.id === me.id} /><span />
                  {!solo && heat > 0 && <span className="flex gap-1" aria-label={`${heat} suspect them`}>{Array.from({ length: heat }, (_, i) => <i key={i} className="w-3.5 h-6 bg-warn rounded-[2px]" />)}</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {voting && (
        <div className={self.isHost ? "" : "dock"}>
          {me.locked ? <LockedNote text={lockText} />
            : round.mode === "hotfix" ? <button className="btn btn-cyan btn-big btn-wide" onClick={() => send({ t: "lock" })}>Sign off this order</button>
            : <button className="btn btn-cyan btn-big btn-wide" disabled={me.choice === null} onClick={() => send({ t: "lock" })}>{me.choice === null ? "Pick an answer" : me.flag === null && (round.mode === "incident" || targets.length > 0) ? "Lock in without naming the lie" : "Lock it in"}</button>}
        </div>
      )}
      {!voting && (
        <button className="btn btn-wide" aria-pressed={self.ready} onClick={() => send({ t: "ready", on: !self.ready })}>{self.ready ? "Waiting for the others" : "We are ready to vote"}</button>
      )}
    </div>
  );
}
