import { LIMITS, MODES, type ClientMessage, type CreateRoomRequest, type Mode } from "../shared/protocol";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const int = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const str = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function normaliseCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return code.length === 6 && [...code].every((c) => CODE_ALPHABET.includes(c)) ? code : null;
}

const BLOCKED = /(f+u+c+k|s+h+i+t+|b+i+t+c+h|c+u+n+t|n+i+g+g|f+a+g+g|r+a+p+i+s|n+a+z+i|w+h+o+r+e|s+l+u+t)/i;

/** Returns a clean nickname, or null when nothing usable is left. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 200) return null;
  const text = raw.normalize("NFKC")
    .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}<>]/gu, "")
    .replace(/\p{M}{3,}/gu, "")
    .replace(/\s+/g, " ").trim();
  const name = [...text].slice(0, LIMITS.nickname).join("").trim();
  if (!name || !/[\p{L}\p{N}]/u.test(name)) return null;
  const plain = name.replace(/[\s._\-*]/g, "").replace(/0/g, "o").replace(/[1!]/g, "i").replace(/3/g, "e").replace(/\$/g, "s");
  return BLOCKED.test(plain) ? null : name;
}

function modes(v: unknown): Mode[] | null {
  if (!Array.isArray(v) || !v.length || v.length > 3) return null;
  return v.every((m) => MODES.includes(m as Mode)) && new Set(v).size === v.length
    ? MODES.filter((m) => v.includes(m)) : null;
}

export function parseCreate(body: unknown): CreateRoomRequest | null {
  if (!isObj(body) || !isObj(body.config)) return null;
  const { kind, format, rounds } = body.config;
  const picked = modes(body.config.modes);
  if ((kind !== "quick" && kind !== "tournament") || (format !== "crews" && format !== "solo") || !picked) return null;
  if (!(kind === "quick" ? int(rounds, 1, 9) : int(rounds, 5, 9))) return null;
  if (kind === "tournament" && (format !== "crews" || body.nickname !== undefined)) return null;
  return {
    config: { kind, format, rounds: rounds as number, modes: picked },
    ...(body.nickname === undefined ? {} : { nickname: String(body.nickname) }),
    avatar: int(body.avatar, 0, LIMITS.avatars - 1) ? body.avatar : 0,
  };
}

/** Accepts only known message shapes. Unknown fields are dropped, so nothing extra reaches the engine. */
export function parseMessage(raw: string): ClientMessage | null {
  if (raw.length > LIMITS.message) return null;
  let m: unknown;
  try { m = JSON.parse(raw); } catch { return null; }
  if (!isObj(m)) return null;
  switch (m.t) {
    case "hello":
      if (m.as !== "player" && m.as !== "host" && m.as !== "tv") return null;
      return { t: "hello", as: m.as, ...(str(m.token, 100) ? { token: m.token } : {}) };
    case "time": return typeof m.at === "number" && Number.isFinite(m.at) ? { t: "time", at: m.at } : null;
    case "ready": return typeof m.on === "boolean" ? { t: "ready", on: m.on } : null;
    case "avatar": return int(m.n, 0, LIMITS.avatars - 1) ? { t: "avatar", n: m.n } : null;
    case "pick": return int(m.choice, 0, 3) ? { t: "pick", choice: m.choice } : null;
    case "flag": return str(m.target, 24) ? { t: "flag", target: m.target } : null;
    case "move": return int(m.step, 0, 5) && int(m.to, 0, 5) ? { t: "move", step: m.step, to: m.to } : null;
    case "assign": return str(m.playerId, 24) && str(m.teamId, 8) ? { t: "assign", playerId: m.playerId, teamId: m.teamId } : null;
    case "kick": return str(m.playerId, 24) ? { t: "kick", playerId: m.playerId } : null;
    case "config": {
      const picked = modes(m.modes);
      return picked && int(m.rounds, 1, 9) && (m.format === "crews" || m.format === "solo")
        ? { t: "config", modes: picked, rounds: m.rounds, format: m.format } : null;
    }
    case "lock": case "start": case "next": case "pause": case "resume":
    case "extend": case "reshuffle": case "end": case "rematch":
      return { t: m.t };
    default: return null;
  }
}
