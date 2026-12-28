import { Morale, type Mood } from "../art/Morale";
import { Sky } from "../art/Sky";

export function Oops({ title, text, action, onAction, second, onSecond, mood = "alarmed" }: {
  title: string; text: string; action?: string; onAction?: () => void; second?: string; onSecond?: () => void; mood?: Mood;
}) {
  return (
    <main className="shell min-h-dvh grid content-center justify-items-center text-center gap-5">
      <Sky />
      <Morale mood={mood} className="w-36" />
      <h1 className="display text-5xl m-0">{title}</h1>
      <p className="m-0 text-dim text-lg max-w-[34ch]">{text}</p>
      {action && <button className="btn btn-wide max-w-xs" onClick={onAction}>{action}</button>}
      {second && <button className="link" onClick={onSecond}>{second}</button>}
    </main>
  );
}
