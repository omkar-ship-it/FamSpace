"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Camera, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, upload, type Me } from "./client";
import { Avatar, Spinner, spring } from "./ui";

const slide = { initial: { opacity: 0, x: 28 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -28 }, transition: spring };

/** The quiet animation on the welcome screen: a few people, circling home. */
function Orbit() {
  const dots = [
    { r: 128, hue: 12, d: 38, s: 0 },
    { r: 128, hue: 200, d: 38, s: 0.5 },
    { r: 86, hue: 148, d: 26, s: 0.2 },
    { r: 86, hue: 292, d: 26, s: 0.72 },
    { r: 128, hue: 32, d: 38, s: 0.78 },
  ];
  return (
    <div className="relative mx-auto grid h-[300px] w-[300px] place-items-center" aria-hidden="true">
      {[128, 86, 44].map((r, i) => (
        <motion.span key={r} className="absolute rounded-full border" style={{ width: r * 2, height: r * 2, borderColor: `rgba(29,90,69,${0.1 + i * 0.07})` }} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...spring, delay: 0.1 + i * 0.08 }} />
      ))}
      {dots.map((d, i) => (
        <motion.span key={i} className="absolute left-1/2 top-1/2" style={{ width: 0, height: 0 }} animate={{ rotate: 360 }} initial={{ rotate: d.s * 360 }} transition={{ duration: d.d, repeat: Infinity, ease: "linear" }}>
          <motion.span className="absolute block h-[26px] w-[26px] rounded-full ring-4 ring-[var(--bg)]" style={{ left: d.r - 13, top: -13, background: `hsl(${d.hue} 50% 52%)` }} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...spring, delay: 0.4 + i * 0.07 }} />
        </motion.span>
      ))}
      <motion.span className="pulse grid h-[72px] w-[72px] place-items-center overflow-hidden rounded-[22px]" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...spring, delay: 0.2 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width={72} height={72} />
      </motion.span>
    </div>
  );
}

export function Welcome({ onDone, joining }: { onDone: () => void; testMode?: boolean; joining: { name: string; emoji: string } | null }) {
  const [step, setStep] = useState<"hello" | "phone" | "code">("hello");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait(wait - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  const send = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ testCode?: string }>("/api/auth/request", { body: { phone } });
      setHint(r.testCode ?? null);
      setStep("code"); setCode(""); setWait(30);
      window.setTimeout(() => codeRef.current?.focus(), 350);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const verify = async (c = code) => {
    if (c.length !== 6) return;
    setBusy(true); setErr(null);
    try { await api("/api/auth/verify", { body: { phone, code: c } }); onDone(); }
    catch (e) { setErr((e as Error).message); setCode(""); setBusy(false); }
  };
  const digits = phone.replace(/\D/g, "");

  return (
    <main className="scroll mx-auto flex h-full max-w-[460px] flex-col px-6 pb-[max(env(safe-area-inset-bottom),24px)] pt-[max(env(safe-area-inset-top),20px)]">
      <AnimatePresence mode="wait" initial={false}>
        {step === "hello" && (
          <motion.section key="hello" {...slide} className="flex flex-1 flex-col">
            <p className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.01em] text-[var(--brand)]"><img src="/icon.svg" alt="" width={26} height={26} className="rounded-[8px]" />FamCircle</p> {/* eslint-disable-line @next/next/no-img-element */}
            <div className="flex flex-1 flex-col justify-center py-6">
              <Orbit />
              <h1 className="mt-8 text-[38px] font-semibold leading-[1.05] tracking-[-0.035em]">{joining ? <>Join {joining.emoji} {joining.name}</> : <>Your family,<br />close.</>}</h1>
              <p className="mt-4 text-[17px] leading-relaxed text-[var(--soft)]">{joining ? "You've been invited to their circle. See that everyone got home, and share the little moments of the day." : "See that everyone got home. Share the little moments of the day. Just your people, nobody else."}</p>
            </div>
            <button type="button" className="btn btn-primary w-full" onClick={() => setStep("phone")}>Continue with phone <ArrowRight size={19} /></button>
            <p className="mt-4 text-center text-[13.5px] leading-snug text-[var(--faint)]">Your location is only ever shared with circles you join, and you can pause it any time.</p>
          </motion.section>
        )}
        {step === "phone" && (
          <motion.section key="phone" {...slide} className="flex flex-1 flex-col">
            <button type="button" aria-label="Back" onClick={() => setStep("hello")} className="press -ml-2 grid h-11 w-11 place-items-center rounded-full"><ArrowLeft size={22} /></button>
            <h1 className="mt-6 text-[30px] font-semibold leading-tight tracking-[-0.03em]">What&apos;s your number?</h1>
            <p className="mt-2 text-[16px] text-[var(--soft)]">We&apos;ll text you a code. Your family finds you by name, never by number.</p>
            <form className="mt-8" onSubmit={(e) => { e.preventDefault(); if (digits.length === 10) send(); }}>
              <label className="flex items-center gap-3 rounded-[18px] border-[1.5px] border-[var(--line)] bg-white px-4 focus-within:border-[var(--brand)]">
                <span className="text-[19px] font-medium text-[var(--soft)]">+91</span>
                <input aria-label="Mobile number" autoFocus inputMode="numeric" autoComplete="tel-national" className="num min-h-[60px] flex-1 bg-transparent text-[21px] tracking-[0.04em] outline-none" placeholder="98765 43210" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d ]/g, "").slice(0, 11))} />
              </label>
              {err && <p className="mt-3 text-[14.5px] text-[var(--sos)]">{err}</p>}
              <button type="submit" disabled={digits.length !== 10 || busy} className="btn btn-primary mt-6 w-full">{busy ? <Spinner light /> : "Send code"}</button>
            </form>
          </motion.section>
        )}
        {step === "code" && (
          <motion.section key="code" {...slide} className="flex flex-1 flex-col">
            <button type="button" aria-label="Back" onClick={() => setStep("phone")} className="press -ml-2 grid h-11 w-11 place-items-center rounded-full"><ArrowLeft size={22} /></button>
            <h1 className="mt-6 text-[30px] font-semibold leading-tight tracking-[-0.03em]">Enter the code</h1>
            <p className="mt-2 text-[16px] text-[var(--soft)]">Sent to <span className="num font-medium text-[var(--ink)]">+91 {digits.slice(0, 5)} {digits.slice(5)}</span></p>
            {hint && (
              <button type="button" onClick={() => { setCode(hint); verify(hint); }} className="press mt-5 flex items-center gap-3 rounded-[16px] bg-[var(--warm-soft)] px-4 py-3 text-left">
                <span className="min-w-0 flex-1 text-[14.5px] leading-snug"><b className="font-semibold">Test mode.</b> SMS isn&apos;t switched on yet, so here&apos;s your code: <span className="num font-semibold tracking-[0.12em]">{hint}</span></span>
                <span className="flex-none text-[14px] font-semibold text-[var(--brand)]">Use it</span>
              </button>
            )}
            <label className="relative mt-8 block">
              <input ref={codeRef} aria-label="6-digit code" inputMode="numeric" autoComplete="one-time-code" className="absolute inset-0 opacity-0" value={code} onChange={(e) => { const c = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(c); if (c.length === 6) verify(c); }} />
              <span className="flex justify-between gap-2" onClick={() => codeRef.current?.focus()}>
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} className="num grid h-[62px] flex-1 place-items-center rounded-[16px] border-[1.5px] bg-white text-[26px] font-semibold transition-colors" style={{ borderColor: i === code.length ? "var(--brand)" : "var(--line)" }}>{code[i] ?? ""}</span>
                ))}
              </span>
            </label>
            {err && <p className="mt-3 text-[14.5px] text-[var(--sos)]">{err}</p>}
            <div className="mt-6 flex items-center justify-between">
              {busy ? <Spinner /> : <span />}
              <button type="button" disabled={wait > 0 || busy} onClick={send} className="press text-[15px] font-semibold text-[var(--brand)]">{wait > 0 ? <span className="num">Resend in {wait}s</span> : "Resend code"}</button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </main>
  );
}

export function Profile({ me, onDone }: { me: Me; onDone: () => void }) {
  const [name, setName] = useState(me.name ?? "");
  const [photo, setPhoto] = useState<string | null>(me.photoUrl);
  const [busy, setBusy] = useState<"photo" | "save" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const pick = async (f?: File) => {
    if (!f) return;
    setBusy("photo"); setErr(null);
    try { setPhoto(await upload(f, 640)); } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  };
  const save = async () => {
    setBusy("save"); setErr(null);
    try { await api("/api/me", { method: "PATCH", body: { name, photoUrl: photo } }); onDone(); }
    catch (e) { setErr((e as Error).message); setBusy(null); }
  };
  return (
    <main className="scroll mx-auto flex h-full max-w-[460px] flex-col px-6 pb-[max(env(safe-area-inset-bottom),24px)] pt-[max(env(safe-area-inset-top),28px)]">
      <motion.section {...slide} className="flex flex-1 flex-col">
        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.03em]">Who&apos;s joining?</h1>
        <p className="mt-2 text-[16px] text-[var(--soft)]">A name and a face, so your family knows it&apos;s you on the map.</p>
        <label className="press relative mx-auto mt-10 block cursor-pointer">
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          <Avatar p={{ name: name || "?", photoUrl: photo, hue: me.hue }} size={128} />
          <span className="absolute bottom-1 right-1 grid h-10 w-10 place-items-center rounded-full bg-[var(--ink)] text-white ring-4 ring-[var(--bg)]">{busy === "photo" ? <Spinner size={16} light /> : <Camera size={18} />}</span>
        </label>
        <p className="mt-3 text-center text-[14px] text-[var(--faint)]">{photo ? "Looking good" : "Add a photo (optional)"}</p>
        <input aria-label="Your name" className="field mt-8 text-center text-[20px]" placeholder="Your name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && name.trim() && save()} />
        {err && <p className="mt-3 text-center text-[14.5px] text-[var(--sos)]">{err}</p>}
        <div className="flex-1" />
        <button type="button" disabled={!name.trim() || busy !== null} onClick={save} className="btn btn-primary mt-8 w-full">{busy === "save" ? <Spinner light /> : <>Continue <ArrowRight size={19} /></>}</button>
      </motion.section>
    </main>
  );
}

const EMOJI = ["🏡", "💛", "🌿", "👨‍👩‍👧", "🦁", "🌸", "⭐", "🏖️", "🐘", "☕"];

export function CircleSetup({ me, onDone, onBack, presetCode }: { me: Me; onDone: (id: string) => void; onBack?: () => void; presetCode?: string | null }) {
  const [mode, setMode] = useState<"pick" | "make" | "join">(presetCode ? "join" : "pick");
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🏡");
  const [code, setCode] = useState(presetCode ?? "");
  const [peek, setPeek] = useState<{ name: string; emoji: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

  useEffect(() => {
    let on = true;
    if (clean.length !== 6) return;
    api<{ circle: { name: string; emoji: string } }>(`/api/circles/join?code=${clean}`)
      .then((r) => { if (on) { setPeek(r.circle); setErr(null); } })
      .catch((e) => { if (on) { setPeek(null); setErr(e.message); } });
    return () => { on = false; };
  }, [clean]);

  const make = async () => {
    setBusy(true); setErr(null);
    try { onDone((await api<{ id: string }>("/api/circles", { body: { name, emoji } })).id); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const join = async () => {
    setBusy(true); setErr(null);
    try { onDone((await api<{ id: string }>("/api/circles/join", { body: { code: clean } })).id); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const surname = (me.name ?? "").trim().split(" ").slice(1).join(" ");

  return (
    <main className="scroll mx-auto flex h-full max-w-[460px] flex-col px-6 pb-[max(env(safe-area-inset-bottom),24px)] pt-[max(env(safe-area-inset-top),20px)]">
      <AnimatePresence mode="wait" initial={false}>
        {mode === "pick" && (
          <motion.section key="pick" {...slide} className="flex flex-1 flex-col">
            {onBack ? <button type="button" aria-label="Back" onClick={onBack} className="press -ml-2 grid h-11 w-11 place-items-center rounded-full"><ArrowLeft size={22} /></button> : <div className="h-11" />}
            <h1 className="mt-4 text-[30px] font-semibold leading-tight tracking-[-0.03em]">{onBack ? "Add a circle" : `Hi ${(me.name ?? "").split(" ")[0]}. Who are your people?`}</h1>
            <p className="mt-2 text-[16px] text-[var(--soft)]">A circle is a small group who look out for each other. Your family, your parents, your flatmates.</p>
            <div className="mt-8 space-y-3">
              <button type="button" onClick={() => setMode("make")} className="press flex w-full items-center gap-4 rounded-[22px] bg-[var(--brand)] p-5 text-left text-white">
                <span className="grid h-12 w-12 flex-none place-items-center rounded-[16px] bg-white/15 text-[26px]">🏡</span>
                <span className="min-w-0 flex-1"><span className="block text-[18px] font-semibold">Start a circle</span><span className="text-[14.5px] text-white/75">Then invite them with a code</span></span>
                <ArrowRight size={20} />
              </button>
              <button type="button" onClick={() => setMode("join")} className="press flex w-full items-center gap-4 rounded-[22px] bg-white p-5 text-left">
                <span className="grid h-12 w-12 flex-none place-items-center rounded-[16px] bg-[var(--brand-soft)] text-[26px]">🔑</span>
                <span className="min-w-0 flex-1"><span className="block text-[18px] font-semibold">I have a code</span><span className="text-[14.5px] text-[var(--soft)]">Someone invited you</span></span>
                <ArrowRight size={20} className="text-[var(--soft)]" />
              </button>
            </div>
          </motion.section>
        )}
        {mode === "make" && (
          <motion.section key="make" {...slide} className="flex flex-1 flex-col">
            <button type="button" aria-label="Back" onClick={() => setMode("pick")} className="press -ml-2 grid h-11 w-11 place-items-center rounded-full"><ArrowLeft size={22} /></button>
            <h1 className="mt-4 text-[30px] font-semibold leading-tight tracking-[-0.03em]">Name your circle</h1>
            <div className="mt-8 flex items-center gap-3">
              <span className="grid h-[60px] w-[60px] flex-none place-items-center rounded-[20px] bg-white text-[32px]">{emoji}</span>
              <input aria-label="Circle name" autoFocus className="field min-h-[60px] text-[19px]" placeholder={surname ? `The ${surname} family` : "Family"} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {EMOJI.map((e) => (
                <button key={e} type="button" aria-label={`Use ${e}`} onClick={() => setEmoji(e)} className="press grid h-12 w-12 place-items-center rounded-[16px] text-[24px] transition-colors" style={{ background: e === emoji ? "var(--brand-soft)" : "transparent", boxShadow: e === emoji ? "inset 0 0 0 2px var(--brand)" : "none" }}>{e}</button>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              {["Family", "Parents", "Siblings", "Flatmates"].map((s) => <button key={s} type="button" onClick={() => setName(s)} className="press rounded-full bg-[var(--sunk)] px-4 py-2 text-[14.5px]">{s}</button>)}
            </div>
            {err && <p className="mt-4 text-[14.5px] text-[var(--sos)]">{err}</p>}
            <div className="flex-1" />
            <button type="button" disabled={!name.trim() || busy} onClick={make} className="btn btn-primary mt-8 w-full">{busy ? <Spinner light /> : "Create circle"}</button>
          </motion.section>
        )}
        {mode === "join" && (
          <motion.section key="join" {...slide} className="flex flex-1 flex-col">
            <button type="button" aria-label="Back" onClick={() => setMode("pick")} className="press -ml-2 grid h-11 w-11 place-items-center rounded-full"><ArrowLeft size={22} /></button>
            <h1 className="mt-4 text-[30px] font-semibold leading-tight tracking-[-0.03em]">Enter your invite code</h1>
            <p className="mt-2 text-[16px] text-[var(--soft)]">Six letters and numbers, from whoever invited you.</p>
            <input aria-label="Invite code" autoFocus autoCapitalize="characters" autoComplete="off" className="field num mt-8 min-h-[64px] text-center text-[28px] font-semibold uppercase tracking-[0.3em]" placeholder="ABC234" value={clean} onChange={(e) => setCode(e.target.value)} />
            <AnimatePresence>
              {peek && clean.length === 6 && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-5 flex items-center gap-4 rounded-[20px] bg-white p-4">
                  <span className="grid h-12 w-12 place-items-center rounded-[16px] bg-[var(--brand-soft)] text-[26px]">{peek.emoji}</span>
                  <span className="min-w-0 flex-1"><span className="block text-[17px] font-semibold">{peek.name}</span><span className="text-[14px] text-[var(--soft)]">is waiting for you</span></span>
                  <Check className="text-[var(--brand)]" />
                </motion.div>
              )}
            </AnimatePresence>
            {err && clean.length === 6 && <p className="mt-4 text-[14.5px] text-[var(--sos)]">{err}</p>}
            <div className="flex-1" />
            <button type="button" disabled={!peek || clean.length !== 6 || busy} onClick={join} className="btn btn-primary mt-8 w-full">{busy ? <Spinner light /> : peek ? `Join ${peek.name}` : "Join"}</button>
          </motion.section>
        )}
      </AnimatePresence>
    </main>
  );
}
