import { useEffect, useState } from "react";
import type { RoomView } from "../../shared/protocol";

/** Re-renders a few times a second and returns the server's time. */
export function useNow(now: () => number, every = 200): number {
  const [value, setValue] = useState(now);
  useEffect(() => {
    const id = setInterval(() => setValue(now()), every);
    return () => clearInterval(id);
  }, [now, every]);
  return value;
}
export function timeLeft(room: RoomView, now: number) {
  if (room.endsAt === null) return null;
  const ms = Math.max(0, room.paused ?? room.endsAt - now);
  const total = room.endsAt - room.startedAt;
  return { ms, seconds: Math.ceil(ms / 1000), share: total > 0 ? Math.min(1, ms / total) : 0 };
}
/** The night runs from 11 PM to sunrise at 6 AM, however many rounds there are. */
export function shiftTime(roundIndex: number, rounds: number, finished: boolean): string {
  const minutes = finished ? 420 : Math.round(((Math.max(0, roundIndex) / rounds) * 420) / 15) * 15;
  const h = (23 + Math.floor(minutes / 60)) % 24;
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}
