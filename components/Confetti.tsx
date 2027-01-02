/**
 * One-shot confetti, pure CSS, plays once when mounted. Mirrors the app's Confetti.
 * - Confetti: a burst that shoots out from a point (or a cannon aimed at an angle), then falls and fades.
 * - ConfettiRain: pieces drift down across the whole width, for full-screen moments.
 */
import { useMemo, type CSSProperties } from "react";

const COLORS = ["#ffd23f", "#ff5d8f", "#7b5cc4", "#3dd6a3", "#4cc9f0", "#ff9f1c", "#ffffff"];
// Same pieces every time, no Math.random in render.
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const shape = (i: number, salt: number) => {
  const round = rnd(i + salt, 5) < 0.3, w = 6 + rnd(i + salt, 4) * 6;
  return { width: w, height: round ? w : 10 + rnd(i + salt, 6) * 8, marginLeft: -w / 2, borderRadius: round ? 99 : 2, background: COLORS[(i + salt) % COLORS.length] };
};

type Burst = {
  /** Where it starts: `top` in px (or any CSS length), `left` as CSS (default the middle). */
  top?: number | string; left?: string;
  /** Direction in degrees (-90 = straight up, -60 = up and right), how wide the fan is (radians), how hard it fires. */
  angle?: number; spread?: number; power?: number;
  count?: number; delay?: number;
};

/** Drop inside a `relative` (or fixed) box. */
export function Confetti({ top = 60, left = "50%", angle = -90, spread = 1.1 * Math.PI, power = 1, count = 64, delay = 0 }: Burst) {
  const salt = Math.abs(Math.round(angle * 7 + power * 13 + count));
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => {
    const a = (angle * Math.PI) / 180 + (rnd(i + salt, 1) - 0.5) * spread;
    const speed = (150 + rnd(i + salt, 2) * 170) * power;
    return {
      "--x": `${Math.cos(a) * speed * 1.4}px`,
      "--up": `${Math.sin(a) * speed}px`,
      "--down": `${260 + rnd(i + salt, 6) * 260 + Math.max(0, Math.sin(a) * speed) * 0.6}px`,
      "--r": `${(rnd(i + salt, 3) - 0.5) * 1440}deg`,
      ...shape(i, salt),
      animationDelay: `${delay + rnd(i + salt, 7) * 0.3}s`,
      animationDuration: `${2.2 + rnd(i + salt, 8) * 0.8 + (power - 1) * 0.5}s`,
    } as CSSProperties;
  }), [angle, spread, power, count, delay, salt]);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-10">
      <div className="absolute" style={{ top, left }}>
        {pieces.map((style, i) => <i key={i} className="confetti-bit" style={style} />)}
      </div>
    </div>
  );
}

/** Pieces falling across the whole box from the top, fluttering side to side. */
export function ConfettiRain({ count = 80, delay = 0 }: { count?: number; delay?: number }) {
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => ({
    left: `${rnd(i, 11) * 100}%`,
    "--x": `${(rnd(i, 12) - 0.5) * 140}px`,
    "--up": `${20 + rnd(i, 13) * 40}px`,
    "--down": `${700 + rnd(i, 14) * 300}px`,
    "--r": `${(rnd(i, 3) - 0.5) * 1440}deg`,
    ...shape(i, 31),
    animationDelay: `${delay + rnd(i, 15) * 1.6}s`,
    animationDuration: `${2.8 + rnd(i, 16) * 1.4}s`,
  }) as CSSProperties), [count, delay]);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      <div className="absolute inset-x-0" style={{ top: -20 }}>
        {pieces.map((style, i) => <i key={i} className="confetti-bit" style={style} />)}
      </div>
    </div>
  );
}
