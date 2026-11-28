"use client";

import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { Heart, Lock } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { first, type Member, type Person, type Post } from "./client";
import { Avatar, spring } from "./ui";

/* ------------------------------------------------------------------ time */

/** Ticks once a second while mounted. */
export function useTick(on = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [on]);
  return now;
}

/** "2d 4h", "03:12:45", "00:00:09". */
export function countdown(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (d >= 1) return `${d}d ${h}h`;
  return [h, m, sec].map((x) => String(x).padStart(2, "0")).join(":");
}

export function opensAt(iso: string) {
  const d = new Date(iso), now = new Date();
  const tomorrow = new Date(); tomorrow.setDate(now.getDate() + 1);
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return `${d.getHours() >= 17 ? "Tonight" : "Today"} at ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow at ${time}`;
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) + ` at ${time}`;
}

/* ------------------------------------------------------------------ audience */

/** The little lock beside a private post's time: who it's for. */
export function audienceLabel(p: Post, meId: string, members: Member[]) {
  if (!p.audience) return null;
  if (p.author.id === meId) {
    const names = p.audience.map((id) => first(members.find((m) => m.id === id)?.name)).filter(Boolean);
    return names.length <= 2 ? names.join(" & ") : `${names[0]}, ${names[1]} +${names.length - 2}`;
  }
  return p.audience.length === 1 ? "Just for you" : `You + ${p.audience.length - 1}`;
}

export function AudienceTag({ label }: { label: string }) {
  return <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-[var(--sunk)] px-2 py-0.5 align-middle text-[12px] font-medium text-[var(--soft)]"><Lock size={11} />{label}</span>;
}

/* ------------------------------------------------------------------ smile drop */

const WRAP = "linear-gradient(135deg, #f6b07a 0%, #f08f87 52%, #d97aa6 100%)";

/**
 * A sealed smile drop: wrapped, with the sender and a countdown. When the
 * moment arrives it says "Tap to open"; opening fetches it, and the card
 * bursts into the real thing.
 */
export function SealedDrop({ p, me, onOpen }: { p: Post; me: Person; onOpen: () => Promise<void> }) {
  const now = useTick();
  const left = new Date(p.unlockAt!).getTime() - now;
  const ready = left <= 0;
  const box = useAnimationControls();
  const [opening, setOpening] = useState(false);
  const [hint, setHint] = useState(false);
  const forMe = p.audience?.length === 1 && p.audience[0] === me.id;

  const tap = async () => {
    if (!ready) {
      box.start({ rotate: [0, -6, 6, -4, 4, 0], transition: { duration: 0.5 } });
      navigator.vibrate?.(12);
      setHint(true);
      window.setTimeout(() => setHint(false), 1800);
      return;
    }
    setOpening(true);
    navigator.vibrate?.([20, 40, 60]);
    await onOpen();
  };

  return (
    <motion.button type="button" onClick={tap} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="relative block w-full overflow-hidden rounded-[24px] p-5 text-left text-white" style={{ background: WRAP }}>
      {/* the ribbon */}
      <span className="pointer-events-none absolute inset-y-0 left-[62%] w-5 bg-white/25" />
      <span className="pointer-events-none absolute inset-x-0 top-[44%] h-5 bg-white/25" />
      <span className="relative flex items-center gap-3">
        <Avatar p={p.author} size={40} ring={2} />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold uppercase tracking-[0.1em] text-white/80">Smile drop</span>
          <span className="block truncate text-[17px] font-semibold">From {first(p.author.name)}{forMe ? ", just for you" : ""}</span>
        </span>
      </span>
      <span className="relative mt-6 flex items-end justify-between gap-3">
        <motion.span animate={box} className="block text-[54px] leading-none drop-shadow-[0_6px_10px_rgba(0,0,0,.15)]" style={{ transformOrigin: "50% 90%" }}>
          <motion.span className="inline-block" animate={ready && !opening ? { y: [0, -6, 0], rotate: [0, -4, 4, 0] } : opening ? { scale: [1, 1.3, 0], rotate: 20 } : {}} transition={ready && !opening ? { duration: 1.2, repeat: Infinity, repeatDelay: 0.6 } : { duration: 0.5 }}>🎁</motion.span>
        </motion.span>
        <span className="text-right">
          {ready ? (
            <span className="block rounded-full bg-white px-4 py-2 text-[15px] font-bold text-[#c8566f] shadow">{opening ? "Opening…" : "Tap to open"}</span>
          ) : (
            <>
              <span className="num block text-[30px] font-bold leading-none tracking-[-0.02em]">{countdown(left)}</span>
              <span className="mt-1 block text-[13.5px] text-white/85">Opens {opensAt(p.unlockAt!).replace(/^T/, "t")}</span>
            </>
          )}
        </span>
      </span>
      <AnimatePresence>
        {hint && <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-black/35 px-3 py-1 text-[13px] font-medium backdrop-blur">Not yet. No peeking 🤫</motion.span>}
      </AnimatePresence>
    </motion.button>
  );
}

/** For the writer: their own drop, readable, with when it opens for everyone else. */
export function DropBanner({ unlockAt }: { unlockAt: string }) {
  const now = useTick();
  const left = new Date(unlockAt).getTime() - now;
  if (left <= 0) return null;
  return (
    <p className="mt-2.5 inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-[13.5px] font-semibold text-white" style={{ background: WRAP }}>
      <span className="grid h-6 w-6 place-items-center rounded-full bg-white/25 text-[13px]">🎁</span>
      Opens for them in <span className="num">{countdown(left)}</span>
    </p>
  );
}

/** A shower of hearts and sparkles, for the moment a drop opens. */
export function Burst({ show }: { show: boolean }) {
  const bits = ["💛", "✨", "🎉", "💖", "✨", "🌸", "💛", "🎊"];
  return (
    <AnimatePresence>
      {show && (
        <span className="pointer-events-none absolute inset-0 z-10 overflow-visible" aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => {
            const a = (i / 18) * Math.PI * 2;
            const r = 90 + (i % 3) * 40;
            return (
              <motion.span key={i} className="absolute left-1/2 top-1/3 text-[22px]" initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }} animate={{ x: Math.cos(a) * r, y: Math.sin(a) * r - 30, opacity: 0, scale: 1.2, rotate: (i % 2 ? 1 : -1) * 90 }} exit={{ opacity: 0 }} transition={{ duration: 1.3, ease: [0.22, 1, 0.36, 1] }}>
                {bits[i % bits.length]}
              </motion.span>
            );
          })}
        </span>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ thinking of you */

/**
 * Press and hold. A tap stays a tap; holding for `ms` fires instead, and the
 * click that follows the release is swallowed.
 */
export function useHold(onHold: () => void, ms = 650) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const [holding, setHolding] = useState(false);
  const stop = useCallback(() => { if (timer.current) window.clearTimeout(timer.current); timer.current = null; setHolding(false); }, []);
  const handlers = {
    onPointerDown: () => {
      fired.current = false;
      setHolding(true);
      timer.current = window.setTimeout(() => { fired.current = true; setHolding(false); onHold(); }, ms);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClickCapture: (e: React.MouseEvent) => { if (fired.current) { e.preventDefault(); e.stopPropagation(); fired.current = false; } },
  };
  return { holding, handlers };
}

/** A heart that floats up from where you held. */
export function FloatHeart({ show }: { show: boolean }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.span className="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 text-[30px]" initial={{ y: 0, opacity: 1, scale: 0.6 }} animate={{ y: -70, opacity: 0, scale: 1.4 }} exit={{ opacity: 0 }} transition={{ duration: 1.1, ease: "easeOut" }} aria-hidden="true">💛</motion.span>
      )}
    </AnimatePresence>
  );
}

/** The big "hold to send" heart in someone's card. */
export function HoldHeart({ name, onSend }: { name: string; onSend: () => void }) {
  const [sent, setSent] = useState(false);
  const { holding, handlers } = useHold(() => { navigator.vibrate?.([90, 110, 160]); setSent(true); onSend(); window.setTimeout(() => setSent(false), 1600); }, 700);
  return (
    <div className="mt-5 flex flex-col items-center">
      <button type="button" {...handlers} aria-label={`Hold to tell ${name} you're thinking of them`} className="relative grid h-20 w-20 select-none place-items-center rounded-full [touch-action:none]" style={{ background: "linear-gradient(135deg,#ffd27a,#f2a03d)" }}>
        <motion.span animate={holding ? { scale: [1, 1.18, 1.05, 1.22] } : sent ? { scale: [1, 1.4, 1] } : { scale: 1 }} transition={holding ? { duration: 0.7 } : { duration: 0.5 }}>
          <Heart size={34} fill="#fff" className="text-white" />
        </motion.span>
        <svg className="pointer-events-none absolute -inset-1.5" viewBox="0 0 92 92" width="92" height="92"><motion.circle cx="46" cy="46" r="43" fill="none" stroke="#f2a03d" strokeWidth="4" strokeLinecap="round" initial={false} animate={{ pathLength: holding ? 1 : 0 }} transition={{ duration: holding ? 0.7 : 0.2, ease: "linear" }} style={{ rotate: -90, transformOrigin: "50% 50%" }} /></svg>
        <FloatHeart show={sent} />
      </button>
      <p className="mt-2 text-[14px] font-medium text-[var(--soft)]">{sent ? `${name} will feel it 💛` : "Hold to send “thinking of you”"}</p>
    </div>
  );
}

/** What arrives: their face inside a beating heart, and a way to send one back. */
export function BuzzOverlay({ from, onClose, onBack }: { from: Person | null; onClose: () => void; onBack: () => void }) {
  const [back, setBack] = useState(false);
  useEffect(() => {
    if (!from) return;
    navigator.vibrate?.([90, 110, 160, 650, 90, 110, 160]);
    const t = window.setTimeout(onClose, 7000);
    return () => window.clearTimeout(t);
  }, [from, onClose]);
  return (
    <AnimatePresence>
      {from && (
        <motion.div className="fixed inset-0 z-[65] flex flex-col items-center justify-center px-8 text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ background: "radial-gradient(circle at 50% 40%, rgba(255,214,140,.96), rgba(245,165,110,.97) 55%, rgba(222,120,150,.97))" }} onClick={onClose}>
          <div className="relative grid h-56 w-56 place-items-center">
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className="absolute inset-0 rounded-full border-2 border-white/60" initial={{ scale: 0.6, opacity: 0.8 }} animate={{ scale: 1.5, opacity: 0 }} transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.7, ease: "easeOut" }} />
            ))}
            <motion.span animate={{ scale: [1, 1.12, 1, 1.16, 1] }} transition={{ duration: 1.4, repeat: Infinity, times: [0, 0.12, 0.3, 0.42, 1] }} className="absolute text-[190px] leading-none drop-shadow-[0_12px_30px_rgba(180,60,60,.35)]">💛</motion.span>
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...spring, delay: 0.2 }} className="relative mt-2"><Avatar p={from} size={84} ring={4} /></motion.span>
          </div>
          <motion.h2 initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.25 }} className="mt-6 text-[30px] font-bold leading-tight tracking-[-0.02em] text-[#4a1d1d]">{first(from.name)} is thinking of you</motion.h2>
          <motion.button type="button" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 }} onClick={(e) => { e.stopPropagation(); if (!back) { setBack(true); onBack(); window.setTimeout(onClose, 1300); } }} className="press mt-8 min-h-[54px] rounded-full bg-white px-7 text-[17px] font-bold text-[#c8566f] shadow-lg">
            {back ? "Sent 💛" : "Send one back 💛"}
          </motion.button>
          <p className="mt-4 text-[13.5px] text-[#4a1d1d]/70">Tap anywhere to close</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
