import { useEffect, useState } from "react";
import { Dices, Lock, QrCode, WifiOff } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { LIMITS } from "../../shared/protocol";
import { Emblem } from "../art/Emblem";
import { Logo } from "../art/Logo";
import { Sky } from "../art/Sky";
import { go } from "../lib/router";
import { useRoom, type RoomApi } from "../lib/room";
import { useGameSounds } from "../lib/sound";
import { clearSeat, loadSeat } from "../lib/storage";
import { shiftTime } from "../lib/clock";
import { Oops } from "../screens/Oops";
import { Building } from "../ui/Building";
import { Sheet, SoundButton, TimeBar } from "../ui/bits";
import { HostControls, InvitePanel } from "../ui/HostControls";
import { crewOf } from "./shared";
import { Briefing, Play, Seating } from "./PhonePlay";
import { Finale, Results, Scores } from "./PhoneResults";

export default function PhoneRoom({ code }: { code: string }) {
  const [token] = useState(() => loadSeat(code, "player"));
  const room = useRoom(code, "player", token);
  const { view, status, ended, notice } = room;
  useGameSounds(view, room.now);

  useEffect(() => { if (!token) go(`/j/${code}`, true); }, [token, code]);
  useEffect(() => { if (ended && ended.code !== "replaced" && ended.code !== "closed") clearSeat(code, "player"); }, [ended, code]);

  if (!token) return null;
  if (ended?.code === "replaced") return <Oops mood="smug" title="You are playing somewhere else" text="This seat was opened in another tab or on another phone." action="Use this one instead" onAction={() => location.reload()} />;
  if (ended) return <Oops title={ended.code === "kicked" ? "You have been let go" : "Your seat is gone"} text={ended.message} action="Join again" onAction={() => go(`/j/${code}`, true)} second="Back to the lobby" onSecond={() => go("/")} />;
  if (!view?.me) return <Oops mood="calm" title="Opening the door" text={status === "connecting" ? "Connecting to the office." : "Still trying to reach the office."} />;

  const { phase, roundIndex, config } = view.room;
  const me = view.players.find((p) => p.id === view.me!.id)!;
  const crew = crewOf(view, me);
  const started = phase !== "lobby" && phase !== "seating";
  const dawn = phase === "finished" ? 1 : started ? roundIndex / config.rounds * 0.9 : 0;

  return (
    <>
      <Sky dawn={dawn} />
      <div className="shell min-h-dvh flex flex-col">
        <header className="sticky top-0 z-20 -mx-4 px-4 bg-night">
          <div className="flex items-center gap-2 h-[56px]">
            {started && crew && config.format === "crews"
              ? <span className="flex items-center gap-2 min-w-0 flex-1"><Emblem crew={crew.crew} size={28} className="flex-none" /><b className="display text-2xl truncate" style={{ color: crew.look.color }}>{crew.look.name}</b></span>
              : <span className="flex-1"><Logo size="sm" /></span>}
            {started && <span className="machine text-dim whitespace-nowrap">{shiftTime(roundIndex, config.rounds, phase === "finished")}</span>}
            <SoundButton />
          </div>
          {started && phase !== "finished" && view.room.endsAt !== null && <TimeBar room={view.room} now={room.now} />}
        </header>
        {status === "reconnecting" && (
          <div role="status" className="-mx-4 px-4 py-3 bg-warn text-[#2b1000] font-bold flex items-center gap-3"><WifiOff size={22} />Connection lost. Reconnecting, your seat is safe.</div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          <m.main key={`${phase === "decision" ? "discussion" : phase}-${roundIndex}`} className="flex-1 pt-4 pb-6 min-w-0"
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            {phase === "lobby" && <PhoneLobby room={room} />}
            {phase === "seating" && <Seating view={view} />}
            {phase === "briefing" && <Briefing view={view} />}
            {(phase === "discussion" || phase === "decision") && <Play room={room} />}
            {phase === "reveal" && <Results room={room} />}
            {phase === "standings" && <Scores view={view} />}
            {phase === "finished" && <Finale view={view} />}
          </m.main>
        </AnimatePresence>

        {me.isHost && <div className="dock"><HostControls view={view} send={room.send} /></div>}
      </div>
      <Toast notice={notice} />
    </>
  );
}

export function Toast({ notice }: { notice: RoomApi["notice"] }) {
  const [hidden, setHidden] = useState(0);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setHidden(notice.id), 3200);
    return () => clearTimeout(id);
  }, [notice]);
  if (!notice || hidden === notice.id) return null;
  return <div key={notice.id} role="alert" className="shake fixed z-50 left-4 right-4 top-[72px] mx-auto max-w-[420px] bg-warn text-[#2b1000] font-bold px-4 py-3 rounded-pane text-center">{notice.message}</div>;
}

function PhoneLobby({ room }: { room: RoomApi }) {
  const view = room.view!;
  const [invite, setInvite] = useState(false);
  const me = view.players.find((p) => p.id === view.me!.id)!;
  const others = view.players.length - 1;
  return (
    <div className="grid gap-5">
      <div className="flex items-center justify-between gap-3">
        <div><h1 className="display text-4xl m-0">You are inside, {me.name}</h1>
          <p className="mt-1 mb-0 text-dim">{others === 0 ? "Nobody else yet. Show them the code." : me.isHost ? "Start when everybody is in." : "The host will start the night soon."}</p></div>
      </div>
      <button className="pane flex items-center gap-4 p-4 text-left w-full" onClick={() => setInvite(true)}>
        <QrCode size={44} className="text-cyan flex-none" />
        <span><span className="text-dim">Room code</span><b className="block machine !text-[30px] !leading-tight tracking-[.12em]">{view.room.code}</b></span>
        <span className="ml-auto text-violet-hi underline underline-offset-4">Invite</span>
      </button>
      <Building players={view.players} seats={view.room.config.kind === "quick" ? 8 : 12} columns={4} me={me.id} showReady />
      <div className="grid grid-cols-2 gap-3">
        <button className="btn btn-quiet" onClick={() => room.send({ t: "avatar", n: Math.floor(Math.random() * LIMITS.avatars) })}><Dices size={22} />New look</button>
        <button className="btn btn-cyan" aria-pressed={me.ready} onClick={() => room.send({ t: "ready", on: !me.ready })}>{me.ready ? "Ready" : "I am ready"}</button>
      </div>
      <Sheet open={invite} onClose={() => setInvite(false)} title="Bring people in"><InvitePanel code={view.room.code} /></Sheet>
    </div>
  );
}

export function LockedNote({ text }: { text: string }) {
  return <p className="m-0 flex items-center justify-center gap-2.5 min-h-[58px] bg-[#0b4a58] rounded-pane px-3 text-center"><Lock size={20} className="flex-none" />{text}</p>;
}
