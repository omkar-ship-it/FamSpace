/**
 * A one-shot confetti burst: pieces shoot up and out from a point, then fall
 * and fade. Pure CSS, plays once when mounted. Mirrors the app's Confetti.
 */
import type { CSSProperties } from "react";

const COLORS = ["#ffd23f", "#ff5d8f", "#7b5cc4", "#3dd6a3", "#4cc9f0", "#ff9f1c", "#ffffff"];
// Same pieces every time, no Math.random in render.
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const PIECES = Array.from({ length: 64 }, (_, i) => {
  const angle = -Math.PI / 2 + (rnd(i, 1) - 0.5) * Math.PI * 1.1;
  const speed = 150 + rnd(i, 2) * 170;
  const round = rnd(i, 5) < 0.3, w = 6 + rnd(i, 4) * 6;
  return {
    "--x": `${Math.cos(angle) * speed * 1.4}px`,
    "--up": `${Math.sin(angle) * speed}px`,
    "--down": `${260 + rnd(i, 6) * 260}px`,
    "--r": `${(rnd(i, 3) - 0.5) * 1440}deg`,
    width: w, height: round ? w : 10 + rnd(i, 6) * 8, marginLeft: -w / 2,
    borderRadius: round ? 99 : 2,
    background: COLORS[i % COLORS.length],
    animationDelay: `${rnd(i, 7) * 0.3}s`,
    animationDuration: `${2.2 + rnd(i, 8) * 0.8}s`,
  } as CSSProperties;
});

/** Drop inside a `relative` box; `top` is where the burst starts. */
export function Confetti({ top = 60 }: { top?: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-10">
      <div className="absolute left-1/2" style={{ top }}>
        {PIECES.map((style, i) => <i key={i} className="confetti-bit" style={style} />)}
      </div>
    </div>
  );
}
