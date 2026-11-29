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

/* ------------------------------------------------------------------ surprise drop */

const WRAP = "linear-gradient(135deg, #f6b07a 0%, #f08f87 52%, #d97aa6 100%)";

/**
 * A sealed surprise drop: wrapped, with the sender and a countdown. When the
 * moment arrives it says "Tap to open"; opening fetches it, and the card
 * bursts into the real thing.
 */
export function SealedDrop({ p, me, onOpen, onPeek, forNames }: { p: Post; me: Person; onOpen: () => Promise<void>; onPeek?: () => void; forNames?: string | null }) {
  const now = useTick();
  const left = new Date(p.unlockAt!).getTime() - now;
  const ready = left <= 0;
  const final = !ready && left <= 10_000;
  const box = useAnimationControls();
  const [opening, setOpening] = useState(false);
  const [hint, setHint] = useState(false);
  const mine = p.author.id === me.id;
  const forMe = p.audience?.length === 1 && p.audience[0] === me.id;
  const secs = Math.ceil(left / 1000);
  // The last ten seconds: a tick you can feel.
  useEffect(() => { if (final) navigator.vibrate?.(8); }, [final, secs]);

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
    setOpening(false);
  };

  return (
    <motion.div role="button" tabIndex={0} onClick={tap} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && tap()} aria-label={ready ? "Surprise drop. Tap to open" : `Surprise drop. Opens in ${countdown(left)}`} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="relative block w-full cursor-pointer overflow-hidden rounded-[24px] p-5 text-left text-white" style={{ background: WRAP }}>
      {/* the ribbon */}
      <span className="pointer-events-none absolute inset-y-0 left-[62%] w-5 bg-white/25" />
      <span className="pointer-events-none absolute inset-x-0 top-[44%] h-5 bg-white/25" />
      <span className="relative flex items-center gap-3">
        <Avatar p={p.author} size={40} ring={2} />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold uppercase tracking-[0.1em] text-white/80">{mine ? "Your surprise" : "Surprise drop"}</span>
          <span className="block truncate text-[17px] font-semibold">{mine ? `For ${forNames ?? "everyone"}` : `From ${first(p.author.name)}${forMe ? ", just for you" : ""}`}</span>
        </span>
        {mine && onPeek && !ready && (
          <button type="button" onClick={(e) => { e.stopPropagation(); onPeek(); }} className="relative flex-none rounded-full bg-white/25 px-3 py-1.5 text-[13px] font-semibold backdrop-blur hover:bg-white/35">Peek 👀</button>
        )}
      </span>
      <span className="relative mt-6 flex items-end justify-between gap-3">
        <motion.span animate={box} className="block text-[54px] leading-none drop-shadow-[0_6px_10px_rgba(0,0,0,.15)]" style={{ transformOrigin: "50% 90%" }}>
          <motion.span
            className="inline-block"
            animate={opening ? { scale: [1, 1.3, 1.1], rotate: [0, 12, -8] } : ready ? { y: [0, -6, 0], rotate: [0, -4, 4, 0] } : final ? { rotate: [0, -10, 10, -10, 10, 0], scale: [1, 1.08, 1] } : {}}
            transition={opening ? { duration: 0.4 } : ready ? { duration: 1.2, repeat: Infinity, repeatDelay: 0.6 } : final ? { duration: 0.5, repeat: Infinity, repeatDelay: 0.5 } : { duration: 0.3 }}
          >🎁</motion.span>
        </motion.span>
        <span className="text-right">
          {ready ? (
            <motion.span animate={{ scale: [1, 1.06, 1] }} transition={{ duration: 1.1, repeat: Infinity }} className="block rounded-full bg-white px-4 py-2 text-[15px] font-bold text-[#c8566f] shadow">{opening ? "Opening…" : "Tap to open"}</motion.span>
          ) : (
            <>
              <motion.span key={final ? secs : "n"} initial={final ? { scale: 1.5, opacity: 0.4 } : false} animate={{ scale: 1, opacity: 1 }} transition={spring} className={`num block font-bold leading-none tracking-[-0.02em] ${final ? "text-[44px]" : "text-[30px]"}`}>{final ? secs : countdown(left)}</motion.span>
              <span className="mt-1 block text-[13.5px] text-white/85">{final ? "Get ready…" : `Opens ${opensAt(p.unlockAt!).replace(/^T/, "t")}`}</span>
            </>
          )}
        </span>
      </span>
      <AnimatePresence>
        {hint && <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute left-1/2 top-3 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/35 px-3 py-1 text-[13px] font-medium backdrop-blur">{mine ? "Wrapped till then. No peeking, even for you 🤫" : "Not yet. No peeking 🤫"}</motion.span>}
      </AnimatePresence>
    </motion.div>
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
export function useHold(onHold: () => void, ms = 450) {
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
export function FloatHeart({ show, emoji = "❤️" }: { show: boolean; emoji?: string }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.span className="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 text-[30px]" initial={{ y: 0, opacity: 1, scale: 0.6 }} animate={{ y: -70, opacity: 0, scale: 1.4 }} exit={{ opacity: 0 }} transition={{ duration: 1.1, ease: "easeOut" }} aria-hidden="true">{emoji}</motion.span>
      )}
    </AnimatePresence>
  );
}

/** The big "hold to send" heart in someone's card. */
export function HoldHeart({ name, onSend, onNote }: { name: string; onSend: () => void; onNote: () => void }) {
  const [sent, setSent] = useState(false);
  const { holding, handlers } = useHold(() => { navigator.vibrate?.([90, 110, 160]); setSent(true); onSend(); window.setTimeout(() => setSent(false), 1600); }, 450);
  return (
    <div className="mt-5 flex flex-col items-center">
      <button type="button" {...handlers} aria-label={`Hold to tell ${name} you're thinking of them`} className="relative grid h-20 w-20 select-none place-items-center rounded-full [touch-action:none]" style={{ background: "linear-gradient(135deg,#ff7a8f,#e2304f)", boxShadow: "0 10px 24px -10px rgba(226,48,79,.7)" }}>
        <motion.span animate={holding ? { scale: [1, 1.18, 1.05, 1.22] } : sent ? { scale: [1, 1.4, 1] } : { scale: 1 }} transition={holding ? { duration: 0.7 } : { duration: 0.5 }}>
          <Heart size={34} fill="#fff" className="text-white" />
        </motion.span>
        <svg className="pointer-events-none absolute -inset-1.5" viewBox="0 0 92 92" width="92" height="92"><motion.circle cx="46" cy="46" r="43" fill="none" stroke="#e2304f" strokeWidth="4" strokeLinecap="round" initial={false} animate={{ pathLength: holding ? 1 : 0 }} transition={{ duration: holding ? 0.7 : 0.2, ease: "linear" }} style={{ rotate: -90, transformOrigin: "50% 50%" }} /></svg>
        <FloatHeart show={sent} />
      </button>
      <p className="mt-2 text-[14px] font-medium text-[var(--soft)]">{sent ? `${name} will feel it ❤️` : "Hold to send “thinking of you”"}</p>
      <button type="button" onClick={onNote} className="mt-1 text-[14px] font-semibold text-[#d23a57]">Or send a note with it</button>
    </div>
  );
}

/** What arrives: their face inside a beating heart (or their emoji), their words, and a way back. */
export function BuzzOverlay({ from, emoji = "❤️", text, onClose, onBack, onNote }: { from: Person | null; emoji?: string; text?: string | null; onClose: () => void; onBack: () => void; onNote: () => void }) {
  const [back, setBack] = useState(false);
  useEffect(() => {
    if (!from) return;
    navigator.vibrate?.([90, 110, 160, 650, 90, 110, 160]);
    const t = window.setTimeout(onClose, text ? 11000 : 7000);
    return () => window.clearTimeout(t);
  }, [from, onClose, text]);
  return (
    <AnimatePresence>
      {from && (
        <motion.div className="fixed inset-0 z-[65] flex flex-col items-center justify-center px-8 text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ background: "radial-gradient(circle at 50% 38%, rgba(255,222,226,.97), rgba(255,145,165,.97) 55%, rgba(214,70,110,.97))" }} onClick={onClose}>
          <div className="relative grid h-56 w-56 place-items-center">
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className="absolute inset-0 rounded-full border-2 border-white/60" initial={{ scale: 0.6, opacity: 0.8 }} animate={{ scale: 1.5, opacity: 0 }} transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.7, ease: "easeOut" }} />
            ))}
            <motion.span initial={{ scale: 0.3 }} animate={{ scale: [1, 1.12, 1, 1.16, 1] }} transition={{ duration: 1.4, repeat: Infinity, times: [0, 0.12, 0.3, 0.42, 1] }} className="absolute text-[190px] leading-none drop-shadow-[0_14px_30px_rgba(150,20,50,.35)]">{emoji}</motion.span>
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...spring, delay: 0.15 }} className="relative mt-2"><Avatar p={from} size={84} ring={4} /></motion.span>
          </div>
          <motion.h2 initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="mt-6 text-[29px] font-bold leading-tight tracking-[-0.02em] text-[#4a0f1e]">{text ? `From ${first(from.name)}` : `${first(from.name)} is thinking of you`}</motion.h2>
          {text && <motion.p initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }} className="mt-3 max-w-[320px] rounded-[22px] bg-white/85 px-5 py-3.5 text-[19px] font-medium leading-snug text-[#4a0f1e] shadow-sm">“{text}”</motion.p>}
          <motion.button type="button" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.35 }} onClick={(e) => { e.stopPropagation(); if (!back) { setBack(true); onBack(); window.setTimeout(onClose, 1100); } }} className="press mt-7 min-h-[54px] rounded-full bg-white px-7 text-[17px] font-bold text-[#d23a57] shadow-lg">
            {back ? "Sent ❤️" : "Send one back ❤️"}
          </motion.button>
          <button type="button" onClick={(e) => { e.stopPropagation(); onClose(); onNote(); }} className="mt-3 text-[15px] font-semibold text-[#4a0f1e]/80">Reply with a note</button>
          <p className="mt-5 text-[13px] text-[#4a0f1e]/60">Tap anywhere to close</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ send love */

export const LOVE = ["❤️", "💛", "🤗", "😘", "🥹", "🙏", "☕", "🌙"];
const PHRASES = ["Thinking of you", "Miss you", "Love you", "Proud of you", "Call me when free", "Chai later?", "Good night", "Take care"];

/** A buzz with something to say: pick a feeling, a few words if you like. */
export function LoveSheet({ to, onClose, onSend }: { to: Person | null; onClose: () => void; onSend: (emoji: string, text: string) => void }) {
  const [emoji, setEmoji] = useState("❤️");
  const [text, setText] = useState("");
  const send = () => { onSend(emoji, text.trim()); setText(""); setEmoji("❤️"); onClose(); };
  return (
    <AnimatePresence>
      {to && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center" initial={{ opacity: 1 }} exit={{ opacity: 1 }}>
          <motion.button type="button" aria-label="Close" className="absolute inset-0 bg-[#16201b]/40 backdrop-blur-[2px]" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div role="dialog" aria-label={`Send love to ${first(to.name)}`} className="relative w-full rounded-t-[28px] bg-[var(--bg)] px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={spring}>
            <div className="mx-auto h-1.5 w-10 rounded-full bg-[var(--line)]" />
            <div className="mt-4 flex items-center gap-3">
              <span className="relative"><Avatar p={to} size={48} /><span className="absolute -bottom-1 -right-1 text-[20px]">{emoji}</span></span>
              <div className="min-w-0 flex-1"><p className="text-[19px] font-semibold tracking-[-0.01em]">Send love to {first(to.name)}</p><p className="text-[13.5px] text-[var(--soft)]">Their phone buzzes with a heartbeat</p></div>
            </div>
            <div className="mt-4 grid grid-cols-8 gap-1.5">
              {LOVE.map((e) => (
                <motion.button key={e} type="button" whileTap={{ scale: 1.25 }} aria-label={`Send ${e}`} aria-pressed={emoji === e} onClick={() => setEmoji(e)} className="grid aspect-square place-items-center rounded-[14px] text-[24px] transition-colors" style={{ background: emoji === e ? "#ffe3e8" : "var(--card)", boxShadow: emoji === e ? "inset 0 0 0 2px #e2304f" : "none" }}>{e}</motion.button>
              ))}
            </div>
            <div className="scroll -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1">
              {PHRASES.map((ph) => (
                <button key={ph} type="button" onClick={() => setText(ph)} className="press flex-none rounded-full px-3.5 py-2 text-[14px] font-medium" style={{ background: text === ph ? "#e2304f" : "var(--card)", color: text === ph ? "#fff" : "var(--ink)" }}>{ph}</button>
              ))}
            </div>
            <form className="mt-3 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <input aria-label="Add a few words" value={text} maxLength={80} onChange={(e) => setText(e.target.value)} placeholder="Add a few words (optional)" className="field min-h-[50px] flex-1 text-[16px]" />
              <button type="submit" className="press flex min-h-[50px] flex-none items-center gap-1.5 rounded-full px-5 text-[16px] font-bold text-white" style={{ background: "linear-gradient(135deg,#ff6f86,#e2304f)" }}>Send {emoji}</button>
            </form>
            <p className="mt-2 px-1 text-right text-[12px] text-[var(--faint)]"><span className="num">{text.length}</span>/80</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
