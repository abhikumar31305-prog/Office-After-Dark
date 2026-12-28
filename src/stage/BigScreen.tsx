import { useEffect, useState } from "react";
import { Check, WifiOff } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import type { CastId } from "../../content/types";
import { CREWS } from "../../shared/crews";
import { LIMITS, type View } from "../../shared/protocol";
import { Avatar } from "../art/Avatar";
import { CastMember } from "../art/Cast";
import { Emblem } from "../art/Emblem";
import { Logo } from "../art/Logo";
import { Morale } from "../art/Morale";
import { Sky } from "../art/Sky";
import { shiftTime } from "../lib/clock";
import { useRoom, type RoomApi } from "../lib/room";
import { go } from "../lib/router";
import { sfx, useGameSounds } from "../lib/sound";
import { loadSeat } from "../lib/storage";
import { AWARDS, CAST, grade, MODE_INFO, SPECIAL } from "../lib/text";
import { Oops } from "../screens/Oops";
import { Building } from "../ui/Building";
import { Countdown, Folder, PlayerTag, QR, SoundButton, TimeBar, TwistBanner, useInvite } from "../ui/bits";
import { HostControls } from "../ui/HostControls";
import { Paper } from "../ui/Paper";
import { Toast } from "./PhoneRoom";
import { crewmates, optionName, standings, unitName, useStage } from "./shared";

export default function BigScreen({ code, role }: { code: string; role: "host" | "tv" }) {
  const [token] = useState(() => (role === "host" ? loadSeat(code, "host") : null));
  const room = useRoom(code, role === "host" && token ? "host" : "tv", token);
  const { view, status, ended } = room;
  useGameSounds(view, room.now);
  const lost = role === "host" && !token;
  useEffect(() => { if (lost) go(`/tv/${code}`, true); }, [lost, code]);

  // Televisions are read from across the room, so the whole scale grows with the screen.
  useEffect(() => {
    document.documentElement.classList.add("tv");
    return () => document.documentElement.classList.remove("tv");
  }, []);

  if (ended) return <Oops title={ended.code === "unknown" ? "No such room" : "This screen was closed"} text={ended.message} action="Watch with a code" onAction={() => go(`/tv/${code}`, true)} second="Back to the lobby" onSecond={() => go("/")} />;
  if (!view) return <Oops mood="calm" title="Opening the building" text="Connecting to the office." />;

  const { phase, roundIndex, config } = view.room;
  const started = phase !== "lobby" && phase !== "seating";
  const here = view.players.filter((p) => p.online).length;
  return (
    <div className="min-h-dvh flex flex-col">
      <Sky dawn={phase === "finished" ? 1 : started ? (roundIndex / config.rounds) * 0.9 : 0} />
      <header className="flex items-center gap-x-6 gap-y-1 flex-wrap px-5 md:px-10 pt-4 pb-3">
        <Logo size="md" />
        {started && phase !== "finished" && <span className="text-xl">Round {roundIndex + 1} of {config.rounds}</span>}
        <span className="ml-auto flex items-center gap-4">
          {started && <span className="machine !text-xl text-lamp">{shiftTime(roundIndex, config.rounds, phase === "finished")}</span>}
          {phase !== "lobby" && <span className="text-lg text-dim">{here} of {view.players.length} here</span>}
          {phase !== "lobby" && <span className="machine !text-lg">{code}</span>}
          <SoundButton />
        </span>
      </header>
      {started && phase !== "finished" && view.room.endsAt !== null && <TimeBar room={view.room} now={room.now} />}
      {status === "reconnecting" && <div role="status" className="bg-warn text-[#2b1000] font-bold text-lg px-5 md:px-10 py-2 flex items-center gap-3"><WifiOff />Connection lost. Reconnecting.</div>}
      {role === "tv" && !view.room.hostOnline && status === "live" && <div role="status" className="bg-wall-2 text-lg px-5 md:px-10 py-2">The host has stepped away. The game carries on without them in a minute.</div>}

      <AnimatePresence mode="wait" initial={false}>
        <m.main key={`${phase === "decision" ? "discussion" : phase}-${roundIndex}`} className="flex-1 grid px-5 md:px-10 py-5 min-w-0"
          initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
          {phase === "lobby" && <Lobby view={view} />}
          {phase === "seating" && <Crews view={view} />}
          {phase === "briefing" && <Briefing view={view} />}
          {(phase === "discussion" || phase === "decision") && <Live room={room} />}
          {phase === "reveal" && <Reveal room={room} />}
          {phase === "standings" && <Leaderboard view={view} />}
          {phase === "finished" && <Podium view={view} />}
        </m.main>
      </AnimatePresence>

      {role === "host" && (
        <div className="sticky bottom-0 z-20 bg-[#0a0614] border-t border-trim px-5 md:px-10 pt-3 pb-2">
          <HostControls view={view} send={room.send} wide={innerWidth >= 760} />
        </div>
      )}
      <Toast notice={room.notice} />
    </div>
  );
}

function Lobby({ view }: { view: View }) {
  const { link, short } = useInvite(view.room.code);
  const tournament = view.room.config.kind === "tournament";
  const n = view.players.length;
  const columns = innerWidth < 760 ? 4 : n > 48 ? 13 : n > 40 ? 11 : n > 24 ? 9 : n > 12 ? 7 : 6;
  return (
    <div className="grid lg:grid-cols-[minmax(320px,430px)_minmax(0,1fr)] gap-8 lg:gap-14 items-end">
      <div className="self-center grid gap-5">
        <h1 className="display text-[clamp(44px,5vw,84px)] m-0">Scan to clock in</h1>
        <QR text={link} className="w-full max-w-[min(400px,40vh)] rounded-pane" />
        <div>
          <p className="m-0 text-xl">or open <b className="break-all">{short}</b> and enter</p>
          <p className="machine !text-[clamp(40px,4.4vw,70px)] !leading-tight font-bold text-cyan m-0 tracking-[.08em]">{view.room.code}</p>
        </div>
      </div>
      <div className="min-w-0">
        <p className="display text-4xl m-0 mb-4">{n === 0 ? "The building is empty" : `${n} ${n === 1 ? "person" : "people"} in the building`}<span className="text-dim"> of {LIMITS[view.room.config.kind].max}</span></p>
        <Building players={view.players} seats={tournament ? 18 : 12} columns={columns} showReady />
      </div>
    </div>
  );
}

function Crews({ view }: { view: View }) {
  if (view.room.config.format === "solo") {
    return <div className="grid place-items-center content-center text-center gap-6"><Morale mood="smug" className="w-52" /><h1 className="display text-[clamp(48px,7vw,120px)] m-0">Every intern for themselves</h1><p className="m-0 text-3xl max-w-[40ch]">The evidence is spread across the whole room. Trade it, then answer alone.</p></div>;
  }
  const many = view.teams.length > 8;
  return (
    <div className={`content-center grid ${many ? "gap-3" : "gap-6"}`}>
      <h1 className={`display m-0 ${many ? "text-[clamp(36px,3vw,56px)]" : "text-[clamp(44px,5.5vw,96px)]"}`}>Find your crew</h1>
      <ul className={`list-none p-0 m-0 grid gap-4 ${many ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 !gap-2.5" : "grid-cols-[repeat(auto-fit,minmax(290px,1fr))]"}`}>
        {view.teams.map((t) => (
          <li key={t.id} className="pane bg-wall overflow-hidden">
            <div className={`flex items-center gap-3 px-4 ${many ? "py-0.5" : "py-2.5"}`} style={{ background: CREWS[t.crew]!.color, color: "#140b26" }}>
              <span className={`grid place-items-center rounded-full bg-[#140b26] flex-none ${many ? "w-8 h-8" : "w-11 h-11"}`}><Emblem crew={t.crew} size={many ? 20 : 28} /></span>
              <b className={`display !leading-[1.25] truncate ${many ? "text-2xl" : "text-3xl"}`}>{CREWS[t.crew]!.name}</b>
            </div>
            <div className={`grid grid-cols-2 gap-x-3 ${many ? "px-3 py-1 gap-y-0 text-lg" : "p-3 gap-y-1.5 text-xl"}`}>{crewmates(view, t.id).map((p) => <PlayerTag key={p.id} player={p} color={CREWS[t.crew]!.color} />)}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Briefing({ view }: { view: View }) {
  const round = view.round!;
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(300px,400px)] gap-10 items-center">
      <div>
        <p className="display text-[clamp(28px,2.8vw,48px)] text-cyan m-0">{MODE_INFO[round.mode].name}</p>
        <h1 className="display text-[clamp(56px,8vw,150px)] mt-2 mb-5">{round.title}</h1>
        <p className="text-[clamp(22px,2.3vw,40px)] leading-snug m-0 max-w-[36ch]">{round.story}</p>
        {round.twist && <div className="mt-8 max-w-[860px]"><TwistBanner twist={round.twist} big /></div>}
        {round.firstOfMode && <ol className="list-none p-0 mt-8 mb-0 grid gap-2 text-[clamp(18px,1.6vw,28px)]">{MODE_INFO[round.mode].how.map((h, i) => <li key={h} className="flex gap-4 items-baseline"><b className="display text-[1.5em] text-cyan w-6">{i + 1}</b>{h}</li>)}</ol>}
      </div>
      <div className="grid justify-items-center gap-4"><Morale mood="smug" className="w-[min(100%,300px)]" /><p className="machine !text-lg bg-[#0a0614] text-cyan p-4 rounded-pane m-0">{round.line}</p></div>
    </div>
  );
}

/** Which crews have locked in. Never what they chose. */
function Progress({ view }: { view: View }) {
  const many = view.progress.length > 6;
  return (
    <ul className={`list-none p-0 m-0 grid gap-2.5 ${many ? "grid-cols-[repeat(auto-fill,minmax(12.6rem,1fr))]" : "grid-cols-[repeat(auto-fit,minmax(230px,1fr))]"}`}>
      {view.progress.map((u) => {
        const { name, color, crew } = unitName(view, u.id);
        return (
          <li key={u.id} className={`flex items-center gap-2.5 ${many ? "px-2.5 py-1" : "px-3.5 py-2.5"} rounded-pane border-2 ${u.done ? "bg-[#0b4a58] border-cyan" : "bg-wall border-trim"}`}>
            {crew !== null && <Emblem crew={crew} size={30} className="flex-none" />}
            <b className={`truncate flex-1 ${many ? "text-lg" : "text-xl"}`} style={{ color: u.done ? "#fff" : color }}>{name}</b>
            {u.done ? <Check className="text-cyan flex-none" strokeWidth={4} /> : u.size > 1 && <span className="numbers text-lg text-dim flex-none">{u.locked}/{u.size}</span>}
          </li>
        );
      })}
    </ul>
  );
}

function Options({ view, reveal = false }: { view: View; reveal?: boolean }) {
  const round = view.round!;
  const answer = reveal ? view.reveal!.answer : null;
  const look = (i: number) => (answer === null ? "" : answer === i ? "choice-right" : "choice-out");
  if (round.mode === "prod") {
    return (
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {round.options.map((id, i) => (
          <div key={id} className={`choice !cursor-default !block !p-0 overflow-hidden ${look(i)}`}>
            <span className="flex justify-center bg-[#0a0614] pt-4"><CastMember id={id as CastId} size={innerWidth > 1300 ? 180 : 130} /></span>
            <span className="block px-4 py-3"><b className="display text-4xl block">{CAST[id as CastId].name}</b><span className="text-dim text-xl">{CAST[id as CastId].role}</span></span>
          </div>
        ))}
      </div>
    );
  }
  const steps = round.mode === "hotfix";
  const list = reveal && view.reveal!.order ? view.reveal!.order.map((s) => round.options[s]!) : round.options;
  return (
    <ol className={`list-none p-0 m-0 grid gap-3 ${steps ? "md:grid-cols-2" : ""}`}>
      {list.map((o, i) => <li key={o} className={`choice !cursor-default !text-[clamp(20px,1.9vw,32px)] ${steps ? (reveal ? "choice-right" : "") : look(i)}`}><span className="choice-key !text-[1.4em]">{!steps || reveal ? i + 1 : "?"}</span>{o}</li>)}
    </ol>
  );
}

function Live({ room }: { room: RoomApi }) {
  const view = room.view!;
  const round = view.round!;
  const voting = view.room.phase === "decision";
  return (
    <div className="grid gap-6 content-between">
      <div className="flex items-start justify-between gap-8">
        <div className="min-w-0">
          <h1 className="display text-[clamp(44px,5.4vw,100px)] m-0">{round.title}</h1>
          <p className="text-[clamp(20px,2vw,34px)] m-0 mt-2">{voting ? (round.mode === "hotfix" ? "Build the right order together" : "Vote on your phones") : round.mode === "hotfix" ? "Read your rules to each other" : "Talk. What does your evidence say?"}</p>
        </div>
        <Countdown room={view.room} now={room.now} big />
      </div>
      <div className={`grid gap-8 ${round.leaked || round.twist ? "xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]" : ""} items-start`}>
        <div><h2 className="display text-4xl mt-0 mb-3 text-violet-hi">{round.question}</h2><Options view={view} /></div>
        {(round.leaked || round.twist) && <div className="grid gap-4 text-2xl">{round.twist && <TwistBanner twist={round.twist} />}{round.leaked && <Folder exhibit={round.leaked} kind="Leaked to everyone" />}</div>}
      </div>
      <Progress view={view} />
    </div>
  );
}

function Reveal({ room }: { room: RoomApi }) {
  const view = room.view!;
  const stage = useStage(view, room.now, [2600, 6500]);
  useEffect(() => { if (stage === 1) sfx.open(); if (stage === 2) sfx.right(); }, [stage]);
  const { reveal, round } = view;
  if (stage === 0 || !reveal || !round) {
    return <div className="grid place-items-center content-center gap-8 text-center"><Morale mood="calm" className="w-[min(60vw,340px)]" /><h1 className="display text-[clamp(48px,7vw,130px)] m-0">What really happened?</h1></div>;
  }
  const forged = reveal.exhibits.find((e) => e.forged);
  const units = [...reveal.units].sort((a, b) => b.total - a.total);
  const solo = view.room.config.format === "solo";
  const many = units.length > 8;
  return (
    <div className="grid xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-10 content-center items-start">
      <div className="grid gap-5">
        <h1 className="display text-[clamp(40px,4.4vw,80px)] m-0">{round.title}</h1>
        <Options view={view} reveal />
        <p className="text-[clamp(20px,2vw,34px)] m-0 leading-snug">{reveal.why}</p>
        {forged && <div className="text-xl"><Folder exhibit={forged} forged {...(round.mode === "prod" ? { label: "Lie", kind: "The cover story" } : {})} /></div>}
      </div>
      {stage > 1 && (
        <ul className={`list-none p-0 m-0 grid ${many ? "sm:grid-cols-2 gap-1.5" : "gap-2.5"}`}>
          {units.map((u, i) => {
            const { name, color, crew } = unitName(view, u.id);
            const mole = u.moleId && view.players.find((p) => p.id === u.moleId)?.name;
            const soloMole = solo && u.moleId === u.id;
            return (
              <m.li key={u.id} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i * 0.09, 1) }}
                className={`flex items-center gap-3.5 px-4 rounded-pane bg-wall border-2 border-trim ${many ? "py-1 !gap-2.5 !px-3" : "py-3"}`}>
                {crew !== null && <Emblem crew={crew} size={34} className="flex-none" />}
                <span className="min-w-0 flex-1"><b className={`block truncate ${many ? "text-xl" : "text-2xl"}`} style={{ color }}>{name}</b>
                  <span className={`text-lg block truncate ${u.solved || u.moleWon && soloMole ? "text-cyan" : "text-warn"}`}>
                    {soloMole ? (u.moleWon ? "The mole. Fooled the room" : "The mole. Nobody believed them")
                      : round.mode === "hotfix" ? `${Math.round(u.accuracy * round.options.length)} of ${round.options.length} steps right` : many ? (u.solved ? "Right" : "Wrong") : `${u.solved ? "Right" : "Wrong"}: ${optionName(round, u.choice)}`}
                    {u.special && round.mode !== "hotfix" && !soloMole && `${many ? ", " : ". "}${many ? SPECIAL[round.mode].toLowerCase() : SPECIAL[round.mode]}`}
                    {mole && !solo && !u.special && `. Mole: ${mole}`}
                  </span></span>
                <b className="display text-4xl numbers">+{u.total}</b>
              </m.li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Leaderboard({ view }: { view: View }) {
  const rows = standings(view);
  const top = Math.max(1, rows[0]?.score ?? 1);
  const solo = view.room.config.format === "solo";
  const people = [...view.players].sort((a, b) => a.rank - b.rank).slice(0, 6);
  const tight = rows.length > 8;
  return (
    <div className={`grid gap-10 content-center items-start ${solo ? "" : "xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]"}`}>
      <section>
        <h1 className="display text-[clamp(44px,5vw,90px)] mt-0 mb-5">{rows.length === 1 ? "The crew so far" : "The board"}</h1>
        <ol className={`list-none p-0 m-0 grid gap-2 ${tight ? "2xl:grid-cols-2" : ""}`}>
          {rows.map((r) => (
            <m.li key={r.id} layout className={`relative overflow-hidden grid grid-cols-[48px_auto_minmax(0,1fr)_auto_auto] items-center gap-3 px-3 rounded-pane bg-wall ${tight ? "h-[54px]" : "h-[74px]"}`}>
              <m.i className="absolute inset-y-0 left-0 opacity-30" style={{ background: r.color }} initial={{ width: 0 }} animate={{ width: `${(r.score / top) * 100}%` }} transition={{ duration: 0.9 }} />
              <b className="display text-4xl numbers relative text-center">{r.rank}</b>
              <span className="relative">{r.crew !== null && <Emblem crew={r.crew} size={tight ? 28 : 38} />}</span>
              <b className={`relative truncate ${tight ? "text-2xl" : "text-3xl"}`}>{r.name}</b>
              <span className="relative text-cyan text-xl numbers">{r.gained > 0 && `+${r.gained}`}</span>
              <b className="display text-4xl numbers relative">{r.score}</b>
            </m.li>
          ))}
        </ol>
      </section>
      {!solo && (
        <section>
          <h2 className="display text-[clamp(32px,3vw,56px)] mt-0 mb-5">Top individuals</h2>
          <ol className="list-none p-0 m-0 grid gap-2.5 text-2xl">
            {people.map((p) => {
              const crew = view.teams.find((t) => t.id === p.teamId)?.crew;
              return <li key={p.id} className="flex items-center gap-3"><b className="display text-3xl w-9 numbers">{p.rank}</b><span className="flex-1 min-w-0"><PlayerTag player={p} {...(crew !== undefined ? { color: CREWS[crew]!.color } : {})} /></span><b className="numbers text-cyan">{p.score}</b></li>;
            })}
          </ol>
        </section>
      )}
    </div>
  );
}

const STAND = [{ place: 2, h: "h-[24vh]", tone: "#6F52C9" }, { place: 1, h: "h-[34vh]", tone: "#FF8A3C" }, { place: 3, h: "h-[16vh]", tone: "#4A3689" }];

function Podium({ view }: { view: View }) {
  const rows = standings(view);
  const solo = view.room.config.format === "solo";
  const winner = rows[0];
  const members = (id: string) => (solo ? view.players.filter((p) => p.id === id) : crewmates(view, id));
  return (
    <div className="grid xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-10 items-end">
      <Paper />
      <div className="grid gap-6">
        <div className="text-center">
          <p className="text-3xl m-0">{rows.length > 1 ? "Sunrise. Tonight belongs to" : "Sunrise. The crew made it out"}</p>
          <h1 className="display text-[clamp(60px,9vw,170px)] m-0">{winner?.name}</h1>
        </div>
        <div className="grid grid-cols-3 gap-3 items-end">
          {STAND.map(({ place, h, tone }) => {
            const r = rows[place - 1];
            return (
              <m.div key={place} className="min-w-0 text-center" initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: r ? 1 : 0 }} transition={{ delay: place === 1 ? 1.1 : place === 2 ? 0.6 : 0.2, type: "spring", bounce: 0.25 }}>
                {r && <>
                  <div className="flex justify-center -space-x-5">{members(r.id).slice(0, 5).map((p) => <Avatar key={p.id} n={p.avatar} shirt={r.color} size={innerWidth > 1200 ? 92 : 54} title={p.name} />)}</div>
                  <div className={`${h} px-2 pt-3`} style={{ background: tone, color: place === 1 ? "#2b1000" : "#fff" }}>
                    <b className="display text-[clamp(38px,4.6vw,84px)] block">{place}</b>
                    <b className="block truncate text-[clamp(17px,1.7vw,28px)]">{r.name}</b>
                    <span className="numbers text-[clamp(16px,1.5vw,25px)]">{r.score} points</span>
                  </div></>}
              </m.div>
            );
          })}
        </div>
      </div>
      <div className="grid gap-6 pb-2">
        <ul className="list-none p-5 m-0 grid gap-4 pane bg-wall">
          {view.finale?.awards.map((a) => {
            const p = view.players.find((x) => x.id === a.playerId);
            return p && <li key={a.key} className="flex items-center gap-4"><Avatar n={p.avatar} size={58} /><span className="min-w-0"><b className="display text-3xl block">{AWARDS[a.key].name}</b><span className="text-xl block truncate"><b className="text-cyan">{p.name}</b>, {AWARDS[a.key].unit(a.value).toLowerCase()}</span></span></li>;
          })}
          {winner && <li className="flex items-center gap-4"><b className="display text-6xl text-cyan w-[58px] text-center">{grade(view.finale?.grades[winner.id] ?? 0).letter}</b><span><b className="display text-3xl block">Shift grade for {winner.name}</b><span className="text-xl">{grade(view.finale?.grades[winner.id] ?? 0).line}</span></span></li>}
        </ul>
        {rows.length > 3 && <ol className="list-none p-5 m-0 pane bg-wall grid grid-cols-2 gap-x-6 gap-y-1.5 text-lg">{rows.slice(3).map((r) => <li key={r.id} className="flex gap-2 min-w-0"><b className="numbers w-6">{r.rank}</b><span className="truncate flex-1">{r.name}</span><b className="numbers">{r.score}</b></li>)}</ol>}
      </div>
    </div>
  );
}

