import { useEffect, useRef, useSyncExternalStore } from "react";
import type { View } from "../../shared/protocol";
import { loadPref, savePref } from "./storage";

/** Every sound is synthesised here, so there is nothing to download. */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let hum: { stop(): void } | null = null;
let on = loadPref("sound") === "on";
const listeners = new Set<() => void>();

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (!on) return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return { ctx, out: master! };
}

function note(freq: number, at: number, length: number, type: OscillatorType = "triangle", volume = 0.25, slide = freq) {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime + at;
  const osc = a.ctx.createOscillator();
  const gain = a.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(slide, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(a.out);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

export const sfx = {
  tap: () => note(520, 0, 0.06, "square", 0.06),
  join: () => { note(440, 0, 0.12); note(660, 0.08, 0.18); },
  lock: () => { note(180, 0, 0.09, "square", 0.16); note(720, 0.07, 0.16, "triangle", 0.2); },
  tick: () => note(980, 0, 0.05, "square", 0.08),
  round: () => { note(110, 0, 0.5, "sawtooth", 0.14, 220); note(330, 0.35, 0.3); note(495, 0.5, 0.5); },
  open: () => { note(392, 0, 0.12); note(523, 0.1, 0.12); note(784, 0.2, 0.25); },
  right: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.09, 0.28)),
  wrong: () => { note(233, 0, 0.35, "sawtooth", 0.13, 175); note(175, 0.28, 0.6, "sawtooth", 0.13, 110); },
  drum: () => { for (let i = 0; i < 14; i++) note(95 + i * 4, i * 0.09, 0.08, "square", 0.05 + i * 0.008); },
  victory: () => {
    [523, 523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => note(f, [0, 0.14, 0.28, 0.42, 0.7, 0.98, 1.12, 1.26][i]!, i === 7 ? 1.4 : 0.24));
    [131, 165, 196].forEach((f) => note(f, 1.26, 1.6, "sawtooth", 0.07));
  },
};

/** Lobby ambience: an empty office at night. Air conditioning, a mains hum and a far-off piano. */
function startHum() {
  const a = audio();
  if (!a || hum) return;
  const bus = a.ctx.createGain();
  bus.gain.value = 0.0001;
  bus.gain.exponentialRampToValueAtTime(0.5, a.ctx.currentTime + 2);
  bus.connect(a.out);
  const buffer = a.ctx.createBuffer(1, a.ctx.sampleRate * 2, a.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const air = a.ctx.createBufferSource();
  air.buffer = buffer; air.loop = true;
  const low = a.ctx.createBiquadFilter();
  low.type = "lowpass"; low.frequency.value = 260;
  const airGain = a.ctx.createGain(); airGain.gain.value = 0.16;
  air.connect(low).connect(airGain).connect(bus);
  air.start();
  const mains = a.ctx.createOscillator();
  mains.frequency.value = 55;
  const mainsGain = a.ctx.createGain(); mainsGain.gain.value = 0.12;
  mains.connect(mainsGain).connect(bus);
  mains.start();
  const scale = [220, 262, 330, 392, 440, 523];
  const piano = setInterval(() => note(scale[Math.floor(Math.random() * scale.length)]!, 0, 2.4, "sine", 0.07), 1900);
  hum = { stop() { clearInterval(piano); air.stop(); mains.stop(); bus.disconnect(); hum = null; } };
}

export function setSound(next: boolean, remember = true) {
  on = next;
  if (remember) savePref("sound", next ? "on" : "off");
  if (on) audio(); else { hum?.stop(); void ctx?.suspend(); }
  for (const fn of listeners) fn();
}
/** Host screens start with sound on, unless this person has switched it off before. */
export const defaultSoundOn = () => { if (loadPref("sound") === null) setSound(true, false); };
export const useSound = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => on);

/** Plays the right sound when the shared state changes. */
export function useGameSounds(view: View | null, now: () => number) {
  const enabled = useSound();
  const last = useRef<View | null>(null);
  useEffect(() => {
    const was = last.current;
    last.current = view;
    if (!view || !was) return;
    if (view.players.length > was.players.length && view.room.phase === "lobby") sfx.join();
    const locks = (v: View) => v.progress.reduce((n, p) => n + p.locked, 0);
    if (!view.me && locks(view) > locks(was)) sfx.tap();
    if (view.me?.locked && !was.me?.locked) sfx.lock();
    if (view.room.phase !== was.room.phase) {
      const p = view.room.phase;
      if (p === "seating") sfx.open();
      if (p === "briefing") sfx.round();
      if (p === "decision") sfx.open();
      if (p === "reveal") sfx.drum();
      if (p === "finished") sfx.victory();
    }
  }, [view]);

  const phase = view?.room.phase;
  useEffect(() => {
    if (enabled && phase === "lobby") startHum(); else hum?.stop();
    return () => hum?.stop();
  }, [enabled, phase]);

  const endsAt = view?.room.endsAt ?? null;
  const paused = view?.room.paused ?? null;
  useEffect(() => {
    if (!enabled || endsAt === null || paused !== null || (phase !== "decision" && phase !== "discussion")) return;
    const timers = [5, 4, 3, 2, 1].map((s) => endsAt - s * 1000 - now()).filter((ms) => ms > 0).map((ms) => setTimeout(sfx.tick, ms));
    return () => timers.forEach(clearTimeout);
  }, [enabled, endsAt, paused, phase, now]);
}
