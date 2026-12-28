import type { ApiError, CreateRoomRequest, CreateRoomResponse, JoinResponse, RoomPeek } from "../../shared/protocol";

export class ApiFailure extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, body === undefined ? undefined : {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
  } catch {
    throw new ApiFailure("offline", "Cannot reach the office. Check your connection.");
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data as ApiError | null;
    throw new ApiFailure(e?.error ?? "server", e?.message ?? "Something broke on our side. Try again.");
  }
  return data as T;
}

export const createRoom = (body: CreateRoomRequest) => call<CreateRoomResponse>("/api/rooms", body);
export const peekRoom = (code: string) => call<RoomPeek>(`/api/rooms/${encodeURIComponent(code)}`);
export const joinRoom = (code: string, nickname: string, avatar: number) =>
  call<JoinResponse>(`/api/rooms/${code}/join`, { nickname, avatar });

let base: Promise<string> | null = null;
/** The address phones should open. On localhost that has to be this computer's address on the wifi. */
export function inviteBase(): Promise<string> {
  base ??= call<{ publicUrl: string | null; lan: string[] }>("/api/info").then(({ publicUrl, lan }) => {
    if (publicUrl) return publicUrl;
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
    return local && lan[0] ? lan[0] : location.origin;
  }).catch(() => { base = null; return location.origin; });
  return base;
}
