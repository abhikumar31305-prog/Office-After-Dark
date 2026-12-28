/**
 * Only seat tokens and preferences live in the browser, never game state. The tab's own seat comes
 * first, so two tabs on one computer can be two different players.
 */
const read = (s: Storage, k: string) => { try { return s.getItem(k); } catch { return null; } };
const write = (s: Storage, k: string, v: string) => { try { s.setItem(k, v); } catch { /* private mode */ } };
const drop = (s: Storage, k: string) => { try { s.removeItem(k); } catch { /* private mode */ } };

const seat = (code: string, role: "player" | "host") => `oad:${role}:${code}`;
export const loadSeat = (code: string, role: "player" | "host") =>
  read(sessionStorage, seat(code, role)) ?? read(localStorage, seat(code, role));
export function saveSeat(code: string, role: "player" | "host", token: string) {
  write(sessionStorage, seat(code, role), token);
  write(localStorage, seat(code, role), token);
}
export function clearSeat(code: string, role: "player" | "host") {
  const token = loadSeat(code, role);
  drop(sessionStorage, seat(code, role));
  if (read(localStorage, seat(code, role)) === token) drop(localStorage, seat(code, role));
}
export const loadPref = (key: string) => read(localStorage, `oad:pref:${key}`);
export const savePref = (key: string, value: string) => write(localStorage, `oad:pref:${key}`, value);
