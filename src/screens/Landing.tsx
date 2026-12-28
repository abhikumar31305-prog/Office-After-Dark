import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { CAST, MODE_INFO, SOURCES } from "../lib/text";
import { go } from "../lib/router";
import { Logo } from "../art/Logo";
import { Sky } from "../art/Sky";
import { Tower } from "../art/Tower";
import { Morale } from "../art/Morale";
import { CastMember } from "../art/Cast";
import { Folder } from "../ui/bits";
import type { CastId } from "../../content/types";
import { MODES } from "../../shared/protocol";

export function CodeForm() {
  const [code, setCode] = useState("");
  const ready = code.length === 6;
  return (
    <form className="flex gap-3 items-start" onSubmit={(e) => { e.preventDefault(); if (ready) go(`/j/${code}`); }}>
      <label className="flex-1 min-w-0">
        <span className="sr-only">Room code</span>
        <input id="room-code" className="field field-code" placeholder="CODE" inputMode="text" autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
          value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} />
      </label>
      <button className="btn btn-cyan" disabled={!ready}>Join</button>
    </form>
  );
}

const MODE_ART = {
  incident: (
    <div className="grid content-start" aria-hidden>
      <Folder label="B" exhibit={{ letter: "B", source: "cctv", text: "2:20 AM: a desk glides past the camera." }} className="-rotate-2" />
      <Folder label="E" exhibit={{ letter: "E", source: "note", text: "\"He did not leave the dock all night.\"" }} forged className="rotate-1" />
      <span className="sr-only">{SOURCES.cctv}</span>
    </div>
  ),
  hotfix: (
    <ol className="list-none p-0 m-0 mt-6 grid gap-2 content-start" aria-hidden>
      {["Dim the lights", "Lay a trail of oats", "Quack reassuringly"].map((s, i) => (
        <li key={s} className={`step px-3 ${i === 1 ? "step-dragging translate-x-3 -rotate-1" : ""}`}><span className="choice-key">{i + 1}</span>{s}</li>
      ))}
    </ol>
  ),
  prod: (
    <div className="grid grid-cols-3 gap-2 mt-6 content-start" aria-hidden>
      {(["barista", "marguerite", "kevin"] as CastId[]).map((id, i) => (
        <div key={id} className={`pt-2 px-1 ${i === 1 ? "bg-warn" : "bg-violet-lo"}`}><CastMember id={id} /></div>
      ))}
    </div>
  ),
};

export function Landing() {
  return (
    <main className="overflow-x-clip">
      <Sky />
      <section className="max-w-[1240px] mx-auto px-5 md:px-10 min-h-[100svh] grid md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:items-end gap-x-10">
        <div className="pt-8 md:pb-[12vh] md:self-end grid gap-6 content-start max-w-[620px]">
          <h1 className="m-0"><Logo size="lg" /></h1>
          <p className="m-0 text-xl md:text-2xl leading-snug max-w-[30ch]">Every phone in the room holds different evidence. One piece is a lie. Talk fast.</p>
          <div className="grid gap-4 max-w-[430px]">
            <CodeForm />
            <button className="btn btn-big btn-wide" onClick={() => go("/new")}>Start a game <ArrowRight size={26} /></button>
            <button className="btn btn-quiet btn-wide" onClick={() => go("/new/tournament")}>Host an office tournament</button>
          </div>
          <p className="m-0 text-dim">2 to 12 players, or up to 64 in a tournament. Nothing to install.</p>
        </div>
        <Tower className="w-full max-w-[540px] justify-self-center self-end block md:max-h-[94svh]" />
      </section>

      <section className="bg-violet-lo">
        <div className="max-w-[1240px] mx-auto px-5 md:px-10 py-12 md:py-16 grid md:grid-cols-[auto_minmax(0,1fr)] gap-6 md:gap-12 items-center">
          <Morale mood="smug" className="w-32 md:w-52" />
          <div>
            <h2 className="display text-4xl md:text-6xl m-0">It is 11 PM and the office AI has locked the doors</h2>
            <p className="text-lg md:text-xl max-w-[58ch] mb-0">Its name is MORALE. It runs the building, it causes the emergencies, and it is grading you. Your crew has until sunrise to solve them. Nobody has the whole story, so you will have to talk to each other.</p>
          </div>
        </div>
      </section>

      <section className="bg-night">
        <div className="max-w-[1240px] mx-auto px-5 md:px-10 py-12 md:py-20 grid md:grid-cols-3 gap-12 md:gap-10">
          {MODES.map((mode) => (
            <article key={mode} className="grid grid-rows-[auto_1fr] gap-5">
              <div>
                <h3 className="display text-4xl m-0 text-cyan">{MODE_INFO[mode].name}</h3>
                <p className="mt-2 mb-0">{MODE_INFO[mode].hook}</p>
              </div>
              {MODE_ART[mode]}
            </article>
          ))}
        </div>
      </section>

      <section className="bg-wall">
        <div className="max-w-[1240px] mx-auto px-5 md:px-10 pt-12 md:pt-16">
          <h2 className="display text-4xl md:text-5xl m-0">Still in the building</h2>
          <ul className="list-none p-0 m-0 mt-8 flex gap-4 overflow-x-auto pb-0 items-end">
            {(Object.keys(CAST) as CastId[]).map((id) => (
              <li key={id} className="flex-none w-[104px] text-center">
                <CastMember id={id} size={96} />
                <div className="bg-wall-2 py-2 -mt-1 leading-tight"><b>{CAST[id].name}</b><br /><span className="text-dim text-[15px]">{CAST[id].role}</span></div>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <footer className="bg-night">
        <div className="max-w-[1240px] mx-auto px-5 md:px-10 py-10 flex flex-wrap gap-6 items-center justify-between">
          <Logo size="md" />
          <button className="btn" onClick={() => go("/new")}>Start a game</button>
        </div>
      </footer>
    </main>
  );
}
