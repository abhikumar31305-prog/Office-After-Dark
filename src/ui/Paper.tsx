import { useEffect, useRef } from "react";

const COLORS = ["#F4F0FF", "#FFD84D", "#FF8A3C", "#2CE5FF", "#8F5BFF", "#FF7EB6"];

/** Office confetti: sticky notes and memos thrown from the windows. */
export function Paper({ pieces = 110 }: { pieces?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext("2d");
    if (!canvas || !c || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const w = (canvas.width = innerWidth), h = (canvas.height = innerHeight);
    const bits = Array.from({ length: pieces }, (_, i) => ({
      x: Math.random() * w, y: -Math.random() * h * 0.9 - 20, size: 9 + Math.random() * 14, long: i % 3 ? 1 : 1.4,
      speed: 90 + Math.random() * 140, sway: 20 + Math.random() * 50, phase: Math.random() * 6, turn: 1 + Math.random() * 3,
      color: COLORS[i % COLORS.length]!,
    }));
    const start = performance.now();
    let frame = 0;
    const draw = (t: number) => {
      const s = (t - start) / 1000;
      c.clearRect(0, 0, w, h);
      let falling = false;
      for (const b of bits) {
        const y = b.y + b.speed * s;
        if (y > h + 30) continue;
        falling = true;
        c.save();
        c.translate(b.x + Math.sin(s * 1.4 + b.phase) * b.sway, y);
        c.rotate(Math.sin(s * b.turn + b.phase));
        c.scale(1, Math.abs(Math.cos(s * b.turn + b.phase)) * 0.85 + 0.15);
        c.fillStyle = b.color;
        c.fillRect(-b.size / 2, (-b.size * b.long) / 2, b.size, b.size * b.long);
        c.restore();
      }
      if (falling) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [pieces]);
  return <canvas ref={ref} className="fixed inset-0 z-40 pointer-events-none" aria-hidden />;
}
