import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { ClientMessage, ServerMessage, View } from "../../shared/protocol";

export type Status = "connecting" | "live" | "reconnecting" | "ended";
export type Role = "player" | "host" | "tv";
export interface RoomState {
  view: View | null;
  status: Status;
  /** Set when the server closed this screen on purpose. */
  ended: { code: string; message: string } | null;
  notice: { id: number; message: string } | null;
}

/**
 * One socket to one room. The server is the only source of truth: this class merges the sections it
 * is sent, keeps an estimate of the server's clock, and reconnects until told to stop.
 */
export class RoomLink {
  private state: RoomState = { view: null, status: "connecting", ended: null, notice: null };
  private readonly listeners = new Set<() => void>();
  private ws: WebSocket | null = null;
  private attempts = 0;
  private retry: number | undefined;
  private beat: number | undefined;
  private lastHeard = 0;
  private offset = 0;
  private bestTrip = Infinity;
  private stopped = false;
  private notices = 0;

  constructor(readonly code: string, readonly role: Role, private readonly token: string | null) {}

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  snapshot = () => this.state;
  /** The time on the server right now, as well as we can tell. */
  now = () => Date.now() + this.offset;

  private set(next: Partial<RoomState>) {
    this.state = { ...this.state, ...next };
    for (const fn of this.listeners) fn();
  }

  start() {
    this.stopped = false;
    this.open();
    window.addEventListener("online", this.nudge);
    document.addEventListener("visibilitychange", this.nudge);
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.retry);
    clearInterval(this.beat);
    window.removeEventListener("online", this.nudge);
    document.removeEventListener("visibilitychange", this.nudge);
    this.ws?.close();
    this.ws = null;
  }

  /** The phone woke up or found a network. Check the line now instead of waiting. */
  private nudge = () => {
    if (this.stopped || this.state.ended || document.visibilityState === "hidden") return;
    if (this.ws?.readyState === WebSocket.OPEN) this.probe();
    else if (this.ws?.readyState !== WebSocket.CONNECTING) { clearTimeout(this.retry); this.attempts = 0; this.open(); }
  };

  private open() {
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${scheme}://${location.host}/api/rooms/${this.code}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      this.lastHeard = Date.now();
      this.bestTrip = Infinity;
      this.raw({ t: "hello", as: this.role, ...(this.token ? { token: this.token } : {}) });
      for (let i = 0; i < 3; i++) setTimeout(() => this.ws === ws && this.raw({ t: "time", at: Date.now() }), i * 350);
      clearInterval(this.beat);
      this.beat = window.setInterval(() => this.probe(), 9_000);
    };
    ws.onmessage = (e) => { if (this.ws === ws) this.receive(JSON.parse(String(e.data)) as ServerMessage); };
    ws.onclose = () => {
      if (this.ws !== ws || this.stopped || this.state.ended) return;
      this.ws = null;
      clearInterval(this.beat);
      this.set({ status: this.state.view ? "reconnecting" : "connecting" });
      const wait = Math.min(8_000, 400 * 2 ** this.attempts++) * (0.7 + Math.random() * 0.6);
      this.retry = window.setTimeout(() => this.open(), wait);
    };
  }

  private probe() {
    const asked = Date.now();
    this.raw({ t: "time", at: asked });
    setTimeout(() => { if (this.ws?.readyState === WebSocket.OPEN && this.lastHeard < asked) this.ws.close(); }, 5_000);
  }

  private receive(m: ServerMessage) {
    this.lastHeard = Date.now();
    switch (m.t) {
      case "patch":
        this.attempts = 0;
        this.set({ view: m.full ? (m.set as View) : { ...this.state.view!, ...m.set }, status: "live" });
        break;
      case "time": {
        // The quickest round trip gives the most honest reading of the server's clock.
        const trip = Date.now() - m.at;
        if (trip <= this.bestTrip) { this.bestTrip = trip; this.offset = m.now + trip / 2 - Date.now(); }
        break;
      }
      case "error": this.set({ notice: { id: ++this.notices, message: m.message } }); break;
      case "bye": this.set({ ended: { code: m.code, message: m.message }, status: "ended" }); break;
    }
  }

  private raw(m: ClientMessage) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  send = (m: ClientMessage) => {
    if (this.state.status === "live") this.raw(m);
    else this.set({ notice: { id: ++this.notices, message: "You are offline. Reconnecting now." } });
  };
}

export function useRoom(code: string, role: Role, token: string | null) {
  const link = useMemo(() => new RoomLink(code, role, token), [code, role, token]);
  const state = useSyncExternalStore(link.subscribe, link.snapshot);
  useEffect(() => { link.start(); return () => link.stop(); }, [link]);
  return { ...state, send: link.send, now: link.now };
}
export type RoomApi = ReturnType<typeof useRoom>;
