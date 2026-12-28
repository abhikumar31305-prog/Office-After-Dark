import { useEffect, useState } from "react";
import { Dices } from "lucide-react";
import { LIMITS, type RoomPeek } from "../../shared/protocol";
import { Avatar } from "../art/Avatar";
import { Logo } from "../art/Logo";
import { Sky } from "../art/Sky";
import { ApiFailure, joinRoom, peekRoom } from "../lib/api";
import { go } from "../lib/router";
import { loadPref, loadSeat, savePref, saveSeat } from "../lib/storage";
import { CodeForm } from "./Landing";
import { Oops } from "./Oops";

const randomLook = () => Math.floor(Math.random() * LIMITS.avatars);

export function NameFields({ name, setName, avatar, setAvatar }: {
  name: string; setName: (v: string) => void; avatar: number; setAvatar: (n: number) => void;
}) {
  return (
    <div className="flex gap-4 items-end">
      <button type="button" className="relative flex-none w-[104px] h-[120px] bg-lamp border-[3px] border-b-[6px] border-[#4a3689] overflow-hidden" onClick={() => setAvatar(randomLook())} aria-label="Change your look">
        <Avatar n={avatar} size={98} />
        <span className="absolute right-0 bottom-0 bg-[#0a0614e0] p-1.5"><Dices size={20} /></span>
      </button>
      <label className="flex-1 min-w-0">
        <span className="block mb-1.5">Your nickname</span>
        <input id="nickname" className="field" maxLength={LIMITS.nickname} autoComplete="nickname" autoCapitalize="words" enterKeyHint="go" placeholder="Asha" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
    </div>
  );
}

export function Join({ code }: { code: string }) {
  const [peek, setPeek] = useState<RoomPeek | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [name, setName] = useState(loadPref("name") ?? "");
  const [avatar, setAvatar] = useState(randomLook);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seated = code ? loadSeat(code, "player") : null;

  useEffect(() => {
    if (!code) return;
    let live = true;
    peekRoom(code).then((p) => { if (live) setPeek(p); }, (e: ApiFailure) => { if (live) setMissing(e.message); });
    return () => { live = false; };
  }, [code]);

  if (!code) {
    return (
      <main className="shell min-h-dvh grid content-center gap-6"><Sky /><Logo />
        <h1 className="display text-4xl m-0">Enter the code on the big screen</h1><CodeForm />
      </main>
    );
  }
  if (missing) return <Oops title="No such room" text={missing} action="Enter another code" onAction={() => go("/join")} second="Start your own game" onSecond={() => go("/new")} />;
  if (peek && !peek.joinable && !seated) {
    const full = peek.phase === "lobby" || peek.players >= peek.max;
    return <Oops mood="smug" title={full ? "This room is full" : "The doors are already locked"} text={full ? `All ${peek.max} seats are taken. You can still watch.` : "This game has started. You can still watch it on the big screen view."} action="Watch the game" onAction={() => go(`/tv/${code}`)} second="Start your own game" onSecond={() => go("/new")} />;
  }

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      const seat = await joinRoom(code, name, avatar);
      savePref("name", name.trim());
      saveSeat(code, "player", seat.token);
      go(`/play/${code}`, true);
    } catch (e) { setError((e as ApiFailure).message); setBusy(false); }
  };

  return (
    <main className="shell min-h-dvh grid content-center gap-6">
      <Sky />
      <Logo />
      <div>
        <h1 className="display text-5xl m-0">Clock in</h1>
        <p className="mt-2 mb-0 text-dim">{peek ? `${peek.kind === "tournament" ? "Tournament" : "Room"} ${code}. ${peek.players === 0 ? "You are the first one here." : `${peek.players} ${peek.players === 1 ? "person is" : "people are"} already inside.`}` : `Room ${code}`}</p>
      </div>
      {seated && (
        <div className="pane p-4 grid gap-3">
          <p className="m-0">You already have a seat in this room on this device.</p>
          <button className="btn btn-cyan btn-wide" onClick={() => go(`/play/${code}`, true)}>Back to my seat</button>
          {peek?.joinable && <p className="m-0 text-dim">Or join below as someone else.</p>}
        </div>
      )}
      {(!peek || peek.joinable) && (
        <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); if (name.trim() && !busy) void submit(); }}>
          <NameFields {...{ name, setName, avatar, setAvatar }} />
          {error && <p role="alert" className="m-0 text-warn font-bold">{error}</p>}
          <button className="btn btn-big btn-wide" disabled={!name.trim() || busy || !peek}>{busy ? "Opening the door" : "Join the night shift"}</button>
        </form>
      )}
    </main>
  );
}
