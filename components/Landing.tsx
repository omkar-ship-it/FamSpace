"use client";

import { motion } from "framer-motion";
import { ArrowRight, KeyRound, Lock, MapPinOff, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { spring } from "./ui";
import { countdown, useTick } from "./Delight";

/* ---------------------------------------------------------------- the family in the hero */

const FAMILY = [
  { name: "Amma", hue: 12, bubble: "Reached home 🏠", x: -96, y: -78, d: 0.25 },
  { name: "Papa", hue: 200, bubble: "💛", x: 104, y: -54, d: 0.4 },
  { name: "Riya", hue: 292, bubble: "🎙 0:12", x: -88, y: 86, d: 0.55 },
  { name: "Arjun", hue: 148, bubble: "📸 New photo", x: 92, y: 92, d: 0.7 },
];

function Face({ name, hue, size = 46 }: { name: string; hue: number; size?: number }) {
  return (
    <span className="grid flex-none place-items-center rounded-full font-semibold text-white ring-[3px] ring-white" style={{ width: size, height: size, background: `hsl(${hue} 45% 50%)`, fontSize: size * 0.36 }}>
      {name[0]}
    </span>
  );
}

/** The family around their circle, each with something they just shared. */
function Hero() {
  return (
    <div className="relative mx-auto mt-2 grid h-[290px] w-full max-w-[340px] place-items-center" aria-hidden="true">
      {[130, 92].map((r, i) => (
        <motion.span key={r} className="absolute rounded-full border-[1.5px] border-dashed" style={{ width: r * 2, height: r * 2, borderColor: `rgba(29,90,69,${0.16 + i * 0.1})` }} initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1, rotate: i ? -360 : 360 }} transition={{ scale: spring, opacity: { duration: 0.4 }, rotate: { duration: 90 + i * 30, repeat: Infinity, ease: "linear" } }} />
      ))}
      <motion.span initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...spring, delay: 0.1 }} className="relative grid h-[92px] w-[92px] place-items-center rounded-[28px] shadow-[0_18px_40px_-16px_rgba(16,58,45,.7)]">
        <img src="/icon.svg" alt="" width={92} height={92} className="rounded-[28px]" /> {/* eslint-disable-line @next/next/no-img-element */}
      </motion.span>
      {FAMILY.map((f) => (
        <motion.span key={f.name} className="absolute left-1/2 top-1/2" initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }} animate={{ x: f.x, y: f.y, opacity: 1, scale: 1 }} transition={{ ...spring, delay: f.d }}>
          <motion.span className="relative -ml-[23px] -mt-[23px] block" animate={{ y: [0, -5, 0] }} transition={{ duration: 3 + f.d * 2, repeat: Infinity, ease: "easeInOut", delay: f.d }}>
            <Face name={f.name} hue={f.hue} />
            <motion.span initial={{ opacity: 0, scale: 0.6, y: 6 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ ...spring, delay: f.d + 0.6 }} className={`absolute top-[-30px] whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-[var(--ink)] shadow-[0_6px_16px_-6px_rgba(0,0,0,.25)] ${f.x < 0 ? "left-1/2 -translate-x-1/3" : "right-1/2 translate-x-1/3"}`}>
              {f.bubble}
            </motion.span>
          </motion.span>
        </motion.span>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- the cards */

function MapMini() {
  return (
    <div className="relative h-[150px] overflow-hidden rounded-[18px] bg-[#eef1ec]">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 300 150" preserveAspectRatio="none" aria-hidden="true">
        <path d="M-10 40 C80 60 140 10 310 30" stroke="#fff" strokeWidth="10" fill="none" />
        <path d="M60 -10 C70 60 40 100 90 170" stroke="#fff" strokeWidth="8" fill="none" />
        <path d="M-10 120 C100 100 200 140 310 105" stroke="#fff" strokeWidth="7" fill="none" />
        <path d="M230 -10 C210 50 250 110 220 170" stroke="#fff" strokeWidth="6" fill="none" />
      </svg>
      <span className="absolute left-[46%] top-[38%] h-[84px] w-[84px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-dashed border-[var(--brand)]/50 bg-[var(--brand)]/10" />
      <span className="absolute left-[46%] top-[66%] -translate-x-1/2 rounded-full bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[var(--brand-ink)] shadow-sm">🎒 School</span>
      <motion.span className="absolute left-[40%] top-[20%]" animate={{ x: [60, 0], y: [40, 0] }} transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 2.4, ease: "easeInOut" }}><Face name="Riya" hue={292} size={30} /></motion.span>
      <span className="absolute right-[12%] top-[56%]"><Face name="Papa" hue={200} size={30} /></span>
      <motion.span className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-[12px] bg-white/95 px-3 py-2 text-[12.5px] shadow-sm" animate={{ opacity: [0, 0, 1, 1, 0] }} transition={{ duration: 4.6, repeat: Infinity, times: [0, 0.45, 0.52, 0.92, 1] }}>
        <span>📍</span><span><b>Riya</b> arrived at School · 8:12 am</span>
      </motion.span>
    </div>
  );
}

function MomentMini() {
  return (
    <div className="h-[150px] overflow-hidden rounded-[18px] bg-white p-3">
      <div className="flex items-center gap-2 text-[12.5px]"><Face name="Amma" hue={12} size={26} /><b>Amma</b><span className="text-[var(--faint)]">· 2m</span></div>
      <p className="mt-1.5 text-[13px]">Made your favourite payasam 😋 Come home early!</p>
      <div className="mt-2 flex items-center gap-2 rounded-[12px] bg-[var(--brand-soft)] px-2 py-1.5">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--brand)] text-[10px] text-white">▶</span>
        <span className="flex h-4 flex-1 items-center gap-[2px]">{[30, 60, 90, 50, 70, 100, 40, 80, 55, 30, 75, 45, 90, 35, 60, 25].map((h, i) => <span key={i} className="flex-1 rounded-full bg-[var(--brand)]/60" style={{ height: `${h}%` }} />)}</span>
        <span className="text-[11px] font-medium text-[var(--soft)]">0:12</span>
      </div>
      <div className="mt-2 flex gap-1.5 text-[12px]"><span className="rounded-full bg-[var(--sunk)] px-2 py-0.5">❤️ 3</span><span className="rounded-full bg-[var(--sunk)] px-2 py-0.5">😂 1</span><span className="ml-auto font-semibold text-[var(--brand)]">2 replies</span></div>
    </div>
  );
}

function DropMini() {
  const now = useTick();
  const [target] = useState(() => Date.now() + (2 * 3600 + 14 * 60 + 9) * 1000);
  return (
    <div className="relative h-[150px] overflow-hidden rounded-[18px] p-4 text-white" style={{ background: "linear-gradient(135deg,#f6b07a,#f08f87 52%,#d97aa6)" }}>
      <span className="absolute inset-y-0 left-[62%] w-4 bg-white/25" /><span className="absolute inset-x-0 top-[44%] h-4 bg-white/25" />
      <div className="relative flex items-center gap-2 text-[12.5px]"><Face name="Papa" hue={200} size={26} /><span><span className="block text-[10px] font-semibold uppercase tracking-[0.1em] text-white/80">Surprise drop</span><b>From Papa, just for you</b></span></div>
      <div className="relative mt-4 flex items-end justify-between">
        <motion.span className="text-[44px] leading-none" animate={{ rotate: [0, -6, 6, -3, 0] }} transition={{ duration: 0.9, repeat: Infinity, repeatDelay: 2 }}>🎁</motion.span>
        <span className="text-right"><span className="num block text-[24px] font-bold leading-none">{countdown(target - now)}</span><span className="text-[11.5px] text-white/85">Opens on your birthday</span></span>
      </div>
    </div>
  );
}

function BuzzMini() {
  return (
    <div className="relative grid h-[150px] place-items-center overflow-hidden rounded-[18px]" style={{ background: "radial-gradient(circle at 50% 45%, #ffe0a8, #f6a878 60%, #e58ca6)" }}>
      {[0, 1].map((i) => <motion.span key={i} className="absolute h-24 w-24 rounded-full border-2 border-white/70" animate={{ scale: [0.7, 1.6], opacity: [0.8, 0] }} transition={{ duration: 2, repeat: Infinity, delay: i, ease: "easeOut" }} />)}
      <motion.span className="absolute text-[86px] leading-none" animate={{ scale: [1, 1.12, 1, 1.16, 1] }} transition={{ duration: 1.4, repeat: Infinity }}>💛</motion.span>
      <span className="relative mt-1"><Face name="Arjun" hue={148} size={40} /></span>
      <span className="absolute bottom-2.5 rounded-full bg-white/90 px-3 py-1 text-[12.5px] font-semibold text-[#7a2f3a]">Arjun is thinking of you</span>
    </div>
  );
}

function SafeMini() {
  return (
    <div className="flex h-[150px] items-center gap-4 rounded-[18px] bg-white p-4">
      <motion.span className="sos-pulse grid h-[70px] w-[70px] flex-none place-items-center rounded-full bg-[var(--sos)] text-[16px] font-bold text-white">SOS</motion.span>
      <div className="min-w-0 flex-1 space-y-2">
        <span className="flex items-center gap-2 rounded-[12px] bg-[var(--brand-soft)] px-2.5 py-2 text-[12.5px] font-semibold text-[var(--brand-ink)]"><span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--brand)] text-[10px] text-white">✓</span>Riya is okay · Home</span>
        <span className="flex items-center gap-2 rounded-[12px] bg-[var(--sunk)] px-2.5 py-2 text-[12.5px]">🤍 <span><b>Papa</b> is checking on you</span></span>
      </div>
    </div>
  );
}

const CARDS = [
  { title: "Know they're safe", line: "See everyone on one map, and get told when they reach home, school or work. No more “Reached?” texts.", visual: <MapMini />, tint: "#e6f0eb" },
  { title: "Share the little moments", line: "A private feed for your family: photos, voice notes and quick updates, with replies and reactions.", visual: <MomentMini />, tint: "#fdf1e6" },
  { title: "Surprise drops", line: "Leave a note, photo or voice for later. It stays wrapped with a countdown, and opens right on time.", visual: <DropMini />, tint: "#fbe9ea" },
  { title: "Thinking of you", line: "Hold someone's face and their phone buzzes with a heartbeat. Love, without having to find the words.", visual: <BuzzMini />, tint: "#fff3df" },
  { title: "Help in one press", line: "Hold SOS and your family sees where you are, right away. Or one tap to say “I'm okay”.", visual: <SafeMini />, tint: "#fde9e8" },
];

/** Swipeable, and it turns its own pages until you touch it. */
function Cards() {
  const rail = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (touched) return;
    const t = window.setInterval(() => {
      const el = rail.current;
      if (!el) return;
      const next = (Math.round(el.scrollLeft / (el.clientWidth * 0.84)) + 1) % CARDS.length;
      el.scrollTo({ left: next * el.clientWidth * 0.84, behavior: "smooth" });
    }, 4200);
    return () => window.clearInterval(t);
  }, [touched]);
  return (
    <section aria-label="What FamCircle does" className="mt-6">
      <div ref={rail} onPointerDown={() => setTouched(true)} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / (e.currentTarget.clientWidth * 0.84)))} className="scroll -mx-6 flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-1">
        {CARDS.map((c, i) => (
          <article key={c.title} className="w-[84%] flex-none snap-center rounded-[26px] p-3.5" style={{ background: c.tint }} aria-roledescription="slide" aria-label={`${i + 1} of ${CARDS.length}: ${c.title}`}>
            {c.visual}
            <h3 className="mt-3.5 px-1 text-[19px] font-semibold tracking-[-0.015em]">{c.title}</h3>
            <p className="mt-1 px-1 pb-1 text-[14.5px] leading-snug text-[var(--soft)]">{c.line}</p>
          </article>
        ))}
      </div>
      <div className="mt-3 flex justify-center gap-1.5" aria-hidden="true">
        {CARDS.map((c, i) => <span key={c.title} className="h-1.5 rounded-full transition-all duration-300" style={{ width: i === at ? 18 : 6, background: i === at ? "var(--brand)" : "var(--line)" }} />)}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- the page */

export function Landing({ joining, onStart, onCode }: { joining: { name: string; emoji: string } | null; onStart: () => void; onCode: () => void }) {
  return (
    <motion.section key="hello" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: -28 }} className="-mx-6 flex min-h-full flex-col">
      <div className="px-6">
        <header className="flex items-center justify-between">
          <p className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.01em] text-[var(--brand)]"><img src="/icon.svg" alt="" width={28} height={28} className="rounded-[9px]" />FamCircle</p> {/* eslint-disable-line @next/next/no-img-element */}
          <button type="button" onClick={onStart} className="press rounded-full px-3 py-1.5 text-[15px] font-semibold text-[var(--brand)]">Sign in</button>
        </header>

        <Hero />

        <h1 className="text-center text-[36px] font-semibold leading-[1.05] tracking-[-0.035em]">
          {joining ? <>You&apos;re invited to<br />{joining.emoji} {joining.name}</> : <>Bringing families<br />closer.</>}
        </h1>
        <p className="mx-auto mt-3 max-w-[330px] text-center text-[16.5px] leading-relaxed text-[var(--soft)]">
          One private space for your family: know everyone got home, share the little moments, and feel close from anywhere.
        </p>

        <Cards />

        <section className="mt-8">
          <h2 className="px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Start in a minute</h2>
          <ol className="mt-2.5 overflow-hidden rounded-[22px] bg-white">
            {[
              { icon: "📱", title: "Sign in with your phone number", line: "A 6-digit code by SMS. No passwords." },
              { icon: "🏡", title: joining ? `Join ${joining.name}` : "Start your family circle", line: joining ? "Your invite is waiting." : "Name it, pick an emoji. Add places like Home and School." },
              { icon: "🔑", title: joining ? "Say hello" : "Invite your family", line: joining ? "Share a moment, or just check in." : "Send them a link or a 6-letter code." },
            ].map((s, i) => (
              <li key={s.title} className={`flex items-center gap-3.5 px-4 py-3.5 ${i ? "border-t border-[var(--line)]" : ""}`}>
                <span className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-[var(--brand-soft)] text-[20px]">{s.icon}</span>
                <span className="min-w-0 flex-1"><span className="block text-[15.5px] font-semibold">{s.title}</span><span className="block text-[13.5px] leading-snug text-[var(--soft)]">{s.line}</span></span>
                <span className="num grid h-6 w-6 flex-none place-items-center rounded-full bg-[var(--sunk)] text-[12px] font-semibold text-[var(--soft)]">{i + 1}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-6 grid grid-cols-3 gap-2 pb-6 text-center">
          {[
            { Icon: Lock, line: "Only your circle sees you" },
            { Icon: MapPinOff, line: "Pause location any time" },
            { Icon: ShieldCheck, line: "No ads. Ever." },
          ].map(({ Icon, line }) => (
            <div key={line} className="rounded-[18px] bg-white px-2 py-3.5">
              <Icon size={20} className="mx-auto text-[var(--brand)]" />
              <p className="mt-1.5 text-[12.5px] font-medium leading-snug">{line}</p>
            </div>
          ))}
        </section>
      </div>

      {/* Always in reach */}
      <div className="sticky bottom-0 mt-auto bg-gradient-to-t from-[var(--bg)] from-70% to-transparent px-6 pb-[max(env(safe-area-inset-bottom),16px)] pt-6">
        <button type="button" className="btn btn-primary w-full shadow-[0_14px_30px_-14px_rgba(29,90,69,.8)]" onClick={onStart}>
          {joining ? `Join ${joining.name}` : "Get started, it's free"} <ArrowRight size={19} />
        </button>
        {!joining && (
          <button type="button" onClick={onCode} className="mt-2 flex w-full items-center justify-center gap-1.5 py-2 text-[14.5px] font-semibold text-[var(--brand)]"><KeyRound size={16} />I have an invite code</button>
        )}
      </div>
    </motion.section>
  );
}

