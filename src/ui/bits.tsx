import { useEffect, useRef, useState, type ReactNode } from "react";
import qrcode from "qrcode-generator";
import { Check, Copy, Share2, Volume2, VolumeX, X } from "lucide-react";
import type { PlayerView, RoomView, ExhibitView, Twist } from "../../shared/protocol";
import { inviteBase } from "../lib/api";
import { timeLeft, useNow } from "../lib/clock";
import { setSound, useSound } from "../lib/sound";
import { SOURCES, TWIST_INFO } from "../lib/text";
import { Avatar } from "../art/Avatar";

export function SoundButton() {
  const on = useSound();
  return (
    <button className="icon-btn" onClick={() => setSound(!on)} aria-pressed={on} aria-label={on ? "Turn sound off" : "Turn sound on"}>
      {on ? <Volume2 size={22} /> : <VolumeX size={22} />}
    </button>
  );
}

export function QR({ text, className }: { text: string; className?: string }) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return (
    <svg viewBox={`-3 -3 ${n + 6} ${n + 6}`} className={className} role="img" aria-label="QR code to join" shapeRendering="crispEdges">
      <rect x="-3" y="-3" width={n + 6} height={n + 6} fill="#fff" /><path d={d} fill="#0c0818" />
    </svg>
  );
}

export function useInvite(code: string) {
  const [base, setBase] = useState(location.origin);
  useEffect(() => { let live = true; void inviteBase().then((b) => { if (live) setBase(b); }); return () => { live = false; }; }, []);
  return { link: `${base}/j/${code}`, short: base.replace(/^https?:\/\//, "") };
}

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* plain http on a local network */ }
  const area = Object.assign(document.createElement("textarea"), { value: text });
  area.style.cssText = "position:fixed;opacity:0";
  document.body.append(area);
  area.select();
  // The clipboard API needs https, which a game on the office wifi does not have.
  const ok = document.execCommand("copy");
  area.remove();
  return ok;
}

export function InviteButtons({ link }: { link: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const canShare = typeof navigator.share === "function";
  return (
    <div className="flex flex-wrap gap-3">
      <button className="btn btn-quiet btn-small flex-1" onClick={() => {
        void copyText(link).then((ok) => { setState(ok ? "copied" : "failed"); setTimeout(() => setState("idle"), 2000); });
      }}>
        {state === "copied" ? <Check size={19} /> : <Copy size={19} />}
        {state === "copied" ? "Link copied" : state === "failed" ? "Could not copy" : "Copy link"}
      </button>
      {canShare && (
        <button className="btn btn-quiet btn-small flex-1" onClick={() => { navigator.share({ title: "Office After Dark", text: "Join my game", url: link }).catch(() => undefined); }}>
          <Share2 size={19} /> Share
        </button>
      )}
    </div>
  );
}

export function Countdown({ room, now, big = false }: { room: RoomView; now: () => number; big?: boolean }) {
  const left = timeLeft(room, useNow(now));
  if (!left) return null;
  const low = left.seconds <= 10;
  const text = left.seconds >= 60 ? `${Math.floor(left.seconds / 60)}:${String(left.seconds % 60).padStart(2, "0")}` : String(left.seconds);
  return (
    <span role="timer" aria-label={`${left.seconds} seconds left`} className={`display numbers ${big ? "text-[clamp(64px,11vw,190px)]" : "text-4xl"} ${low ? "text-warn" : "text-cyan"}`}>
      {room.paused !== null ? "Paused" : text}
    </span>
  );
}
export function TimeBar({ room, now }: { room: RoomView; now: () => number }) {
  const left = timeLeft(room, useNow(now));
  return <div className={`bar ${left && left.seconds <= 10 ? "bar-low" : ""}`} aria-hidden><i style={{ transform: `scaleX(${left?.share ?? 0})` }} /></div>;
}

export function Folder({ exhibit, forged = false, label, kind, className = "" }: { exhibit: ExhibitView; forged?: boolean; label?: string; kind?: string; className?: string }) {
  return (
    <article className={`folder ${forged ? "folder-forged pb-10" : ""} ${className}`}>
      <div className="folder-tab"><b>{label ?? exhibit.letter}</b>{kind ?? SOURCES[exhibit.source]}</div>
      <p className="m-0 text-[1.06em] leading-snug">{exhibit.text}</p>
      {exhibit.from && <p className="m-0 mt-2 text-[15px] font-bold text-[#6a5327]">Passed to you while {exhibit.from} is away</p>}
      {forged && <span className="stamp">Forged</span>}
    </article>
  );
}

export function TwistBanner({ twist, big = false }: { twist: Twist; big?: boolean }) {
  const { icon: Icon, name, text } = TWIST_INFO[twist];
  return (
    <div className={`flex items-center gap-3 bg-warn text-[#2b1000] rounded-pane ${big ? "px-6 py-4" : "px-4 py-3"}`}>
      <Icon size={big ? 44 : 28} strokeWidth={2.4} className="flex-none" />
      <div><div className={`display ${big ? "text-4xl" : "text-2xl"}`}>{name}</div><div className={big ? "text-2xl" : "text-base leading-snug"}>{text}</div></div>
    </div>
  );
}

export function PlayerTag({ player, color, you = false }: { player: PlayerView; color?: string; you?: boolean }) {
  return (
    <span className={`flex items-center gap-2 min-w-0 ${player.online ? "" : "opacity-50"}`}>
      <span className="flex-none w-9 h-9 rounded-full overflow-hidden bg-[#0a0614]"><Avatar n={player.avatar} shirt={color ?? "#8F5BFF"} asleep={!player.online} size={36} /></span>
      <span className="truncate">{player.name}{you && " (you)"}</span>
    </span>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} aria-label={title} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {open && (
        <div className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="display text-3xl m-0">{title}</h2>
            <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={24} /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** A confirm step that never blocks the page: the first tap arms the button, the second one acts. */
export function ArmedButton({ children, armed: armedText, onConfirm, className = "btn btn-quiet btn-small" }: {
  children: ReactNode; armed: string; onConfirm: () => void; className?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);
  return (
    <button className={armed ? className.replace("btn-quiet", "btn-warn") : className} onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>
      {armed ? armedText : children}
    </button>
  );
}
