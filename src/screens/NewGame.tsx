import { useState } from "react";
import { ArrowLeft, MonitorPlay, Smartphone } from "lucide-react";
import { LIMITS, MODES, type Kind, type RoomConfig } from "../../shared/protocol";
import { Sky } from "../art/Sky";
import { createRoom, type ApiFailure } from "../lib/api";
import { go } from "../lib/router";
import { defaultSoundOn } from "../lib/sound";
import { loadPref, savePref, saveSeat } from "../lib/storage";
import { Setup } from "../ui/Setup";
import { NameFields } from "./Join";

export default function NewGame({ kind }: { kind: Kind }) {
  const tournament = kind === "tournament";
  const [config, setConfig] = useState<RoomConfig>({ kind, format: "crews", modes: MODES, rounds: tournament ? 5 : 3 });
  const [plays, setPlays] = useState(!tournament && innerWidth < 900);
  const [name, setName] = useState(loadPref("name") ?? "");
  const [avatar, setAvatar] = useState(() => Math.floor(Math.random() * LIMITS.avatars));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const blocked = busy || (plays && !name.trim());

  const create = async () => {
    setBusy(true); setError(null);
    try {
      const room = await createRoom({ config, ...(plays ? { nickname: name, avatar } : {}) });
      if (room.playerToken) {
        savePref("name", name.trim());
        saveSeat(room.code, "player", room.playerToken);
        go(`/play/${room.code}`);
      } else {
        saveSeat(room.code, "host", room.hostToken);
        defaultSoundOn();
        go(`/host/${room.code}`);
      }
    } catch (e) { setError((e as ApiFailure).message); setBusy(false); }
  };

  return (
    <main className="shell">
      <Sky />
      <button className="icon-btn mt-3 -ml-2" onClick={() => go("/")} aria-label="Back"><ArrowLeft size={26} /></button>
      <h1 className="display text-5xl mt-1 mb-2">{tournament ? "Office tournament" : "Start a game"}</h1>
      <p className="text-dim mt-0 mb-6">{tournament
        ? "8 to 64 people, sorted into crews of about four. This screen runs the show, so put it on the big display."
        : "2 to 12 people. Try it alone first if you like: you will hold all of the evidence yourself."}</p>
      <form onSubmit={(e) => { e.preventDefault(); if (!blocked) void create(); }} className="grid gap-7">
        {!tournament && (
          <fieldset className="border-0 p-0 m-0 min-w-0">
            <legend className="display text-2xl mb-2.5 p-0">This device is</legend>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" className="choice !block" aria-pressed={plays} onClick={() => setPlays(true)}><Smartphone size={30} className="text-cyan mb-2" /><b className="display text-2xl block">My phone</b><span className="text-dim text-[15px]">I host and play</span></button>
              <button type="button" className="choice !block" aria-pressed={!plays} onClick={() => setPlays(false)}><MonitorPlay size={30} className="text-cyan mb-2" /><b className="display text-2xl block">The big screen</b><span className="text-dim text-[15px]">It shows the game to the room</span></button>
            </div>
            {plays && <div className="mt-5"><NameFields {...{ name, setName, avatar, setAvatar }} /></div>}
          </fieldset>
        )}
        <Setup config={config} onChange={setConfig} />
        <div className="dock">
          {error && <p role="alert" className="mt-0 mb-3 text-warn font-bold">{error}</p>}
          <button className="btn btn-big btn-wide" disabled={blocked}>{busy ? "Unlocking the building" : tournament ? "Open the tournament" : "Open the room"}</button>
        </div>
      </form>
    </main>
  );
}
