"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Camera, Check, ImagePlus, Lock, Link2, Users, MessageCircle, Mic, MoreHorizontal, Paperclip, SmilePlus, Trash2, X } from "lucide-react";
import { MentionList, Rich, useMentions } from "./Mentions";
import { Burst, DropBanner, SealedDrop, audienceLabel, opensAt } from "./Delight";
import { LiveBars, VoiceNote, canRecord, mmss, useRecorder, MAX_SECONDS } from "./Voice";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { SnapshotCard, screenSnap } from "./Screen";
import { GameTeaser } from "./Game";
import { ago, api, clock, dayLabel, first, upload, useNow, usePoll, type CircleState, type Member, type Person, type Post } from "./client";
import { Avatar, Sheet, Spinner, spring, useToast } from "./ui";
import { DRIVES } from "@/lib/features";

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
const EMOJI = ["❤️", "😂", "😮", "🙏", "🔥"];
const ACTIVITY = new Set<Post["kind"]>(["arrived", "left", "joined", "sos"]);
/** An arrival that ended a drive carries its minutes and kilometres. */
/** Shown only while driving reports are on (lib/features.ts). */
const driveOf = (p: Post) => (!DRIVES ? null : (p.data as { drive?: { min: number; km: number } } | null)?.drive ?? null);

const staticMap = (lat: number, lng: number) =>
  `https://api.mapbox.com/styles/v1/mapbox/light-v11/static/pin-l+1d5a45(${lng},${lat})/${lng},${lat},14.5,0/640x260@2x?access_token=${TOKEN}`;

type Feed = { posts: Post[]; prompt: string };
/** The circle, for @-tags: who can be tagged, and whose names light up in text. */
const People = createContext<Member[]>([]);
/** Whether you run this circle, and how to report a post: for the ••• menu on every post. */
const Mod = createContext<{ admin: boolean; report: (p: Post) => void }>({ admin: false, report: () => {} });

/* ------------------------------------------------------------------ composer */

export type ComposeStart = "drop" | "link" | "people" | null;

type Unfurled = { url: string; title: string | null; image: string | null; site: string };

/** The card a shared link becomes: picture, title, site. Opens in a new tab. */
export function LinkCard({ link, compact = false }: { link: Unfurled; compact?: boolean }) {
  return (
    <a href={link.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="mt-3 block overflow-hidden rounded-[16px] bg-[var(--sunk)] ring-1 ring-[var(--line)] transition-transform active:scale-[0.99]">
      {link.image && !compact && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={link.image} alt="" loading="lazy" className="aspect-[1.91/1] w-full bg-[var(--line)] object-cover" onError={(e) => (e.currentTarget.style.display = "none")} />
      )}
      <span className="flex items-center gap-2.5 px-3.5 py-3">
        <span className="grid h-9 w-9 flex-none place-items-center rounded-[10px] bg-white text-[var(--brand)]"><Link2 size={18} /></span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 block text-[15px] font-semibold leading-snug">{link.title ?? link.url.replace(/^https?:\/\/(www\.)?/, "")}</span>
          <span className="block truncate text-[12.5px] text-[var(--soft)]">{link.site}</span>
        </span>
      </span>
    </a>
  );
}

/** Quick ways to say when a surprise opens, then an exact pick. */
function whenChoices(now: number) {
  const at = (h: number, m = 0, addDays = 0) => { const d = new Date(now); d.setDate(d.getDate() + addDays); d.setHours(h, m, 0, 0); return d; };
  const sunday = (() => { const d = at(10); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7)); return d; })();
  return {
    soon: [5, 15, 30, 60, 180].map((m) => ({ label: m < 60 ? `${m} min` : `${m / 60} hr`, t: new Date(now + m * 60_000) })),
    later: [
      ...(new Date(now).getHours() < 20 ? [{ label: "Tonight, 9 pm", t: at(21) }] : []),
      { label: "Tomorrow, 8 am", t: at(8, 0, 1) },
      { label: "This Sunday, 10 am", t: sunday },
    ],
  };
}

export function Composer({ open, onClose, circleId, prompt, onPosted, seedText = "", seedPhoto = null, meId = "", start = null, seedUnlock = null }: { seedUnlock?: Date | null; meId?: string; open: boolean; onClose: () => void; circleId: string; prompt: string | null; onPosted: () => void; seedText?: string; seedPhoto?: string | null; start?: ComposeStart }) {
  const [text, setText] = useState(seedText);
  const [photo, setPhoto] = useState<string | null>(seedPhoto);
  const [busy, setBusy] = useState<"photo" | "voice" | "post" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  /** A voice note to go with it (or inside the surprise). */
  const [audio, setAudio] = useState<{ url: string; seconds: number; peaks: string } | null>(null);
  const rec = useRecorder((m) => setErr(m));
  const stopVoice = async () => {
    const r = await rec.stop();
    if (!r) { setErr("Too short. Hold on a little longer."); return; }
    setBusy("voice"); setErr(null);
    try { setAudio({ url: await upload(r.blob), seconds: r.seconds, peaks: r.peaks }); }
    catch (e) { setErr((e as Error).message); }
    setBusy((b) => (b === "voice" ? null : b));
  };
  const say = useToast();
  const box = useRef<HTMLTextAreaElement>(null);
  const people = useContext(People);
  const tag = useMentions(people, meId);
  const others = people.filter((m) => m.id !== meId);
  const [who, setWho] = useState<string[] | null>(null); // null: everyone
  const [panel, setPanel] = useState<"who" | "when" | null>(start === "drop" && !seedUnlock ? "when" : start === "people" ? "who" : null);
  // The link box sits alongside the other choices; opening it never closes them.
  const [showLink, setShowLink] = useState(start === "link");
  const [unlock, setUnlock] = useState<Date | null>(seedUnlock);
  const [linkText, setLinkText] = useState("");
  const [link, setLink] = useState<Unfurled | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const clockNow = useNow(30_000);
  const choices = whenChoices(clockNow);
  useEffect(() => { if (open && start !== "link") window.setTimeout(() => box.current?.focus(), 320); }, [open, start]);

  // Preview a pasted link after a short pause.
  useEffect(() => {
    const raw = linkText.trim();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!raw || !/\./.test(raw)) { setLink(null); return; }
    let on = true;
    setLinkBusy(true);
    const t = window.setTimeout(() => {
      api<Unfurled>(`/api/unfurl?url=${encodeURIComponent(raw)}`).then((u) => on && setLink(u)).catch(() => on && setLink(null)).finally(() => on && setLinkBusy(false));
    }, 450);
    return () => { on = false; window.clearTimeout(t); };
  }, [linkText]);

  const toggle = (id: string) => setWho((w) => { const next = w?.includes(id) ? w.filter((x) => x !== id) : [...(w ?? []), id]; return next.length ? next : null; });
  const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  const pick = async (f?: File) => {
    if (!f) return;
    setBusy("photo"); setErr(null);
    try { setPhoto(await upload(f)); } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  };
  const post = async () => {
    setBusy("post"); setErr(null);
    try {
      await api(`/api/circles/${circleId}/posts`, { body: { kind: prompt ? "answer" : "moment", text, photoUrl: photo, audioUrl: audio?.url ?? null, audioSeconds: audio?.seconds ?? null, audioPeaks: audio?.peaks ?? null, link: link?.url ?? (linkText.trim() || null), mentions: tag.ids(text), audience: who, unlockAt: unlock?.toISOString() ?? null } });
      setText(""); setPhoto(null); setAudio(null); setLinkText(""); setLink(null); setBusy(null); onClose(); onPosted();
      say(unlock ? `Surprise set. It opens ${opensAt(unlock.toISOString()).toLowerCase()} 🎁` : who ? `Shared with ${who.length === 1 ? first(others.find((m) => m.id === who[0])?.name) : `${who.length} people`}` : "Shared");
    } catch (e) { setErr((e as Error).message); setBusy(null); }
  };
  const ready = (text.trim() || photo || audio || linkText.trim()) && busy === null && !rec.recording && !(panel === "when" && !unlock);
  const surprise = Boolean(unlock) || panel === "when";
  const chip = (on: boolean) => ({ background: on ? "var(--brand)" : "var(--card)", color: on ? "#fff" : "var(--ink)" });

  return (
    <Sheet open={open} onClose={onClose} title={prompt ? "Answer" : surprise ? "Surprise drop 🎁" : "New post"}>
      {surprise && !unlock && <p className="mb-3 rounded-[16px] px-4 py-3 text-[14px] leading-snug text-white" style={{ background: "linear-gradient(135deg,#f6b07a,#e08a9c)" }}>Put a note, a voice message, a photo or a link in the box. It stays wrapped with a countdown, and opens by itself at the time you pick.</p>}
      {prompt && <p className="mb-3 rounded-[16px] bg-[var(--warm-soft)] px-4 py-3 text-[16px] font-semibold leading-snug text-[#6b3a0e]">{prompt}</p>}
      <div className="relative"><MentionList open={tag.open} matches={tag.matches} onPick={(m) => box.current && setText(tag.pick(box.current, m))} /></div>
      <textarea ref={box} aria-label="Write something" rows={3} maxLength={1000} value={text} onChange={(e) => { setText(e.target.value); tag.track(e.currentTarget); }} placeholder={surprise ? "Write the surprise…" : prompt ? "Your answer…" : "What's happening?"} className="w-full resize-none bg-transparent text-[18px] leading-snug outline-none placeholder:text-[var(--faint)] focus-visible:outline-none" />
      {photo && (
        <div className="relative mt-2 overflow-hidden rounded-[18px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" className="max-h-[280px] w-full object-cover" />
          <button type="button" aria-label="Remove photo" onClick={() => setPhoto(null)} className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white"><X size={16} /></button>
        </div>
      )}
      {rec.recording ? (
        <div className="mt-2.5 flex items-center gap-2.5 rounded-[20px] bg-white px-3 py-2 ring-1 ring-[var(--line)]" role="status" aria-label="Recording">
          <button type="button" aria-label="Discard voice note" onClick={() => rec.cancel()} className="press grid h-9 w-9 flex-none place-items-center rounded-full bg-[var(--sunk)] text-[var(--soft)]"><Trash2 size={17} /></button>
          <span className="sos-pulse h-2.5 w-2.5 flex-none rounded-full bg-[var(--sos)]" />
          <span className="num w-10 flex-none text-[15px] font-semibold">{mmss(rec.seconds)}</span>
          <LiveBars levels={rec.live} />
          <button type="button" aria-label="Done recording" onClick={stopVoice} className="press grid h-9 w-9 flex-none place-items-center rounded-full bg-[var(--brand)] text-white"><Check size={18} /></button>
        </div>
      ) : busy === "voice" ? (
        <p className="mt-2.5 flex items-center gap-2.5 rounded-[20px] bg-[var(--sunk)] px-3.5 py-3 text-[14px] text-[var(--soft)]"><Spinner size={16} />Adding your voice note…</p>
      ) : audio ? (
        <div>
          <VoiceNote src={audio.url} seconds={audio.seconds} peaks={audio.peaks} mine />
          <button type="button" onClick={() => setAudio(null)} className="ml-auto mt-1.5 flex items-center gap-1 px-1.5 text-[13px] font-semibold text-[var(--soft)]"><X size={14} />Remove voice note</button>
        </div>
      ) : null}
      {(showLink || linkText) && (
        <div className="mt-2">
          <label className="flex items-center gap-2 rounded-[14px] bg-white px-3 ring-1 ring-[var(--line)] focus-within:ring-2 focus-within:ring-[var(--brand)]">
            <Link2 size={17} className="flex-none text-[var(--brand)]" />
            <input aria-label="Link" autoFocus={start === "link"} inputMode="url" value={linkText} onChange={(e) => setLinkText(e.target.value)} placeholder="Paste a link" className="min-h-[46px] min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
            {linkBusy ? <Spinner size={16} /> : linkText && <button type="button" aria-label="Remove link" onClick={() => { setLinkText(""); setLink(null); }} className="grid h-7 w-7 place-items-center rounded-full bg-[var(--sunk)]"><X size={14} /></button>}
          </label>
          {link && <LinkCard link={link} />}
        </div>
      )}

      {/* What goes in, who sees it, and when */}
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="press flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 text-[14.5px] font-medium">
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          {busy === "photo" ? <Spinner size={15} /> : <ImagePlus size={16} className="text-[var(--brand)]" />}{photo ? "Change photo" : "Photo"}
        </label>
        {canRecord() && <button type="button" disabled={rec.recording || busy === "voice"} onClick={() => { setAudio(null); rec.start(); }} aria-pressed={Boolean(audio)} className="press flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-[14.5px] font-medium" style={chip(Boolean(audio) || rec.recording)}><Mic size={16} />{audio ? "Re-record" : rec.recording ? "Recording…" : "Voice"}</button>}
        <button type="button" onClick={() => { if (showLink) { setShowLink(false); setLinkText(""); setLink(null); } else setShowLink(true); }} aria-pressed={showLink} className="press flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-[14.5px] font-medium" style={chip(showLink || Boolean(linkText))}><Link2 size={16} />Link</button>
        <button type="button" onClick={() => setPanel(panel === "who" ? null : "who")} aria-expanded={panel === "who"} className="press flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-[14.5px] font-medium" style={chip(Boolean(who))}>
          {who ? <Lock size={14} /> : <Users size={15} />}{who ? (who.length === 1 ? `Only ${first(others.find((m) => m.id === who[0])?.name)}` : `${who.length} people`) : "Everyone"}
        </button>
        {unlock ? (
          <span className="flex min-h-[38px] items-center gap-1.5 rounded-full pl-3.5 pr-1.5 text-[14.5px] font-semibold text-white" style={{ background: "linear-gradient(135deg,#f6b07a,#e08a9c)" }}>
            🎁 {opensAt(unlock.toISOString())}
            <button type="button" aria-label="Change when it opens" onClick={() => { setUnlock(null); setPanel("when"); }} className="grid h-7 w-7 place-items-center rounded-full bg-white/25"><X size={14} /></button>
          </span>
        ) : (
          !prompt && <button type="button" onClick={() => setPanel(panel === "when" ? null : "when")} aria-expanded={panel === "when"} className="press flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-[14.5px] font-medium" style={chip(panel === "when")}>🎁 Surprise</button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {panel === "who" && (
          <motion.div key="who" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-2 flex flex-wrap gap-2 rounded-[18px] bg-white p-3">
              <button type="button" onClick={() => setWho(null)} className="press flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[14px] font-medium" style={{ background: who ? "var(--sunk)" : "var(--brand)", color: who ? "var(--ink)" : "#fff" }}><Users size={14} />Everyone</button>
              {others.map((m) => {
                const on = who?.includes(m.id);
                return (
                  <button key={m.id} type="button" onClick={() => toggle(m.id)} aria-pressed={Boolean(on)} className="press flex items-center gap-1.5 rounded-full py-1 pl-1 pr-3 text-[14px] font-medium" style={{ background: on ? "var(--brand)" : "var(--sunk)", color: on ? "#fff" : "var(--ink)" }}>
                    <Avatar p={m} size={26} />{first(m.name)}
                  </button>
                );
              })}
              <p className="w-full px-1 pt-1 text-[12.5px] text-[var(--faint)]">{who ? "Only they will see it, its replies, and get notified." : "Everyone in the circle sees it."}</p>
            </div>
          </motion.div>
        )}
        {panel === "when" && !unlock && (
          <motion.div key="when" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-2 rounded-[18px] bg-white p-3">
              <p className="px-1 text-[12.5px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Opens in</p>
              <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                {choices.soon.map((x) => <button key={x.label} type="button" onClick={() => { setUnlock(x.t); setPanel(null); }} className="press num rounded-[12px] bg-[var(--warm-soft)] py-2.5 text-[14px] font-semibold text-[#7a4512]">{x.label}</button>)}
              </div>
              <p className="mt-3 px-1 text-[12.5px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Or on</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {choices.later.map((x) => <button key={x.label} type="button" onClick={() => { setUnlock(x.t); setPanel(null); }} className="press rounded-full bg-[var(--warm-soft)] px-3.5 py-2 text-[14px] font-medium text-[#7a4512]">{x.label}</button>)}
              </div>
              <label className="mt-3 flex items-center gap-2 px-1 text-[14px] text-[var(--soft)]">A date and time:
                <input type="datetime-local" aria-label="Open at" min={local(new Date(clockNow + 120_000))} className="min-h-[40px] flex-1 rounded-[12px] bg-[var(--sunk)] px-2.5 text-[14.5px] text-[var(--ink)] outline-none" onChange={(e) => { const d = new Date(e.target.value); if (!Number.isNaN(d.getTime()) && d.getTime() > Date.now() + 60_000) { setUnlock(d); setPanel(null); } }} />
              </label>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {err && <p className="mt-2 text-[14px] text-[var(--sos)]">{err}</p>}
      <button type="button" disabled={!ready} onClick={post} className="btn mt-4 w-full text-white" style={{ background: unlock ? "linear-gradient(135deg,#f08a5d,#e0577a)" : "var(--brand)" }}>
        {busy === "post" ? <Spinner size={18} light /> : unlock ? `Wrap it 🎁 · opens ${opensAt(unlock.toISOString()).toLowerCase()}` : panel === "when" ? "Pick when it opens" : "Post"}
      </button>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ pieces */

/** Reactions as small pills, like a group chat: tap one to add yours. */
function Reactions({ p, meId, onReact }: { p: Post; meId: string; onReact: (e: string) => void }) {
  const [picking, setPicking] = useState(false);
  const mine = p.reactions.find((r) => r.userId === meId)?.emoji;
  const used = EMOJI.filter((e) => p.reactions.some((r) => r.emoji === e));
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      {used.map((e) => (
        <motion.button key={e} type="button" layout whileTap={{ scale: 1.2 }} onClick={() => onReact(e)} aria-label={`React ${e}`} aria-pressed={mine === e} className="flex h-8 items-center gap-1 rounded-full px-2.5 text-[15px]" style={{ background: mine === e ? "var(--brand-soft)" : "var(--sunk)", boxShadow: mine === e ? "inset 0 0 0 1.5px var(--brand)" : "none" }}>
          {e}<span className="num text-[13px] font-semibold">{p.reactions.filter((r) => r.emoji === e).length}</span>
        </motion.button>
      ))}
      <AnimatePresence initial={false}>
        {picking ? (
          <motion.span key="pick" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="flex h-8 items-center gap-0.5 rounded-full bg-white px-1 shadow-[0_4px_16px_-6px_rgba(0,0,0,.25)] ring-1 ring-[var(--line)]">
            {EMOJI.map((e) => <button key={e} type="button" aria-label={`React ${e}`} onClick={() => { setPicking(false); onReact(e); }} className="press grid h-7 w-7 place-items-center text-[16px]">{e}</button>)}
          </motion.span>
        ) : (
          <motion.button key="add" type="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} aria-label="Add a reaction" onClick={() => setPicking(true)} className="press grid h-8 w-9 place-items-center rounded-full bg-[var(--sunk)] text-[var(--soft)]"><SmilePlus size={17} /></motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

function Photo({ src, bleed = false }: { src: string; bleed?: boolean }) {
  const [tall, setTall] = useState(false);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" loading="lazy" onLoad={(e) => setTall(e.currentTarget.naturalHeight > e.currentTarget.naturalWidth * 1.25)} className={`${bleed ? "-mx-4 mt-3.5 block w-[calc(100%+2rem)] max-w-none" : "mt-3 w-full rounded-[16px]"} bg-[var(--sunk)] object-cover ${tall ? "aspect-[4/5]" : "max-h-[480px]"}`} />
  );
}

function Body({ p, me, clamp }: { p: Post; me: Person; clamp: boolean }) {
  const people = useContext(People);
  const clockNow = useNow(5_000);
  const mineDrop = p.unlockAt && p.author.id === me.id && new Date(p.unlockAt).getTime() > clockNow;
  const [more, setMore] = useState(false);
  const long = (p.text?.length ?? 0) > 320;
  const who = p.author.id === me.id ? "You" : first(p.author.name);
  const contents = (
    <>
      {p.text && (
        <p className={`${p.unlockAt ? "" : "mt-2.5"} whitespace-pre-wrap text-[16.5px] leading-[1.45] ${clamp && long && !more ? "line-clamp-6" : ""}`}><Rich text={p.text} members={people} /></p>
      )}
      {clamp && long && !more && <button type="button" onClick={(e) => { e.stopPropagation(); setMore(true); }} className="mt-1 text-[15px] font-medium text-[var(--soft)]">Show more</button>}
      {p.audioUrl && <VoiceNote src={p.audioUrl} seconds={p.audioSeconds} peaks={p.audioPeaks} mine={p.author.id === me.id} />}
      {p.photoUrl && <Photo src={p.photoUrl} bleed={clamp && !p.unlockAt} />}
      {p.link && <LinkCard link={p.link} />}
    </>
  );
  // A surprise keeps its box: everything inside sits in the opened gift.
  if (p.unlockAt) {
    const opened = new Date(p.unlockAt).getTime() <= clockNow;
    return (
      <div className="relative mt-3 rounded-[20px] p-[2px]" style={{ background: "linear-gradient(135deg,#f6b07a,#f08f87 52%,#d97aa6)" }}>
        <div className="relative overflow-hidden rounded-[18px] bg-[#fffaf6] px-3.5 pb-3.5 pt-3">
          <span className="pointer-events-none absolute inset-y-0 right-8 w-2.5 bg-[#f6b6a8]/25" aria-hidden="true" />
          <p className="relative -mx-3.5 mb-3 flex items-center gap-2 border-b border-dashed border-[#f1c7b4] px-3.5 pb-2.5 text-[12.5px] font-semibold text-[#9a4434]">
            <span className="text-[15px]">🎁</span>
            {mineDrop ? <>Your surprise · opens for them {opensAt(p.unlockAt).toLowerCase()}</> : opened ? <>Surprise from {p.author.id === me.id ? "you" : first(p.author.name)} · opened {clock(p.unlockAt)}</> : <>Surprise drop</>}
          </p>
          {mineDrop && <div className="relative -mt-1 mb-2"><DropBanner unlockAt={p.unlockAt} /></div>}
          <div className="relative">{contents}</div>
        </div>
      </div>
    );
  }
  return (
    <>
      {p.kind === "answer" && p.prompt && <p className="mt-2.5 border-l-[3px] border-[var(--warm)] pl-3 text-[14px] leading-snug text-[var(--soft)]">{p.prompt}</p>}
      {p.kind === "checkin" && (
        <p className="mt-2.5 inline-flex items-center gap-2 rounded-full bg-[var(--brand-soft)] py-1.5 pl-1.5 pr-3.5 text-[14.5px] font-semibold text-[var(--brand-ink)]">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--brand)] text-[12px] text-white">✓</span>
          {who === "You" ? "You're" : `${who} is`} okay{p.placeName ? ` · ${p.placeName}` : ""}
        </p>
      )}
      {contents}
      {screenSnap(p) && <SnapshotCard s={screenSnap(p)!} />}
      {p.kind === "checkin" && !p.photoUrl && p.lat != null && p.lng != null && TOKEN && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={staticMap(p.lat, p.lng)} alt="Where they checked in" loading="lazy" className="mt-3 h-[130px] w-full rounded-[16px] bg-[var(--sunk)] object-cover" />
      )}
    </>
  );
}

function Header({ p, me, onDelete }: { p: Post; me: Person; onDelete?: () => void }) {
  const aud = audienceLabel(p, me.id, useContext(People));
  const { admin, report } = useContext(Mod);
  const [menu, setMenu] = useState(false);
  const [sure, setSure] = useState<"delete" | "report" | null>(null);
  const mine = p.author.id === me.id;
  const canDelete = Boolean(onDelete) && (mine || admin);
  const canReport = !mine && Boolean(onDelete);
  const item = "block w-full px-4 py-3 text-left text-[15px] font-medium";
  return (
    <header className="flex items-center gap-[11px]">
      <Avatar p={p.author} size={38} />
      <p className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold tracking-[-0.005em]">{mine ? "You" : p.author.name}</span>
        <span className="flex items-center gap-1.5 text-[12.5px] text-[var(--faint)]">{p.id.startsWith("tmp-") ? "Sending…" : ago(p.createdAt)}{aud && <span className="inline-flex min-w-0 items-center gap-1 truncate"><Lock size={10} />{aud}</span>}</span>
      </p>
      {(canDelete || canReport) && (
        <span className="relative">
          <button type="button" aria-label="More" onClick={(e) => { e.stopPropagation(); setMenu(!menu); setSure(null); }} className="press -mr-1.5 grid h-9 w-9 place-items-center rounded-full text-[var(--faint)] hover:bg-[var(--sunk)]"><MoreHorizontal size={20} /></button>
          <AnimatePresence>
            {menu && (
              <motion.span initial={{ opacity: 0, scale: 0.94, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94 }} transition={spring} className="absolute right-0 top-10 z-10 w-[210px] origin-top-right overflow-hidden rounded-[16px] bg-white shadow-[0_12px_32px_-8px_rgba(0,0,0,.25)] ring-1 ring-[var(--line)]">
                {canReport && <button type="button" onClick={(e) => { e.stopPropagation(); if (sure === "report") { setMenu(false); report(p); } else setSure("report"); }} className={`${item} text-[var(--ink)]`}>{sure === "report" ? "Tap again to report" : "Report post"}</button>}
                {canDelete && <button type="button" onClick={(e) => { e.stopPropagation(); if (sure === "delete") { setMenu(false); onDelete!(); } else setSure("delete"); }} className={`${item} text-[var(--sos)] ${canReport ? "border-t border-[var(--line)]" : ""}`}>{sure === "delete" ? "Tap again to delete" : mine ? "Delete post" : "Delete for everyone"}</button>}
              </motion.span>
            )}
          </AnimatePresence>
        </span>
      )}
    </header>
  );
}

/** One card in the feed. Tapping anywhere opens the conversation. */
function PostCard({ p, me, onOpen, onReact, onDelete, onUnwrap, burst, wrapped }: { p: Post; me: Person; onOpen: () => void; onReact: (e: string) => void; onDelete: () => void; onUnwrap: () => Promise<void>; burst: boolean; wrapped: boolean }) {
  const people = useContext(People);
  const forNames = p.audience ? p.audience.map((id) => first(people.find((m) => m.id === id)?.name)).join(", ") : null;
  // Wrapped for everyone until the moment, the writer included. No peeking.
  if (p.locked || wrapped) return <SealedDrop p={p} me={me} onOpen={onUnwrap} forNames={forNames} />;
  // Still on its way to the server: shown, but not tappable for a moment.
  if (p.id.startsWith("tmp-")) return <div className="pointer-events-none opacity-75"><OpenCard p={p} me={me} onOpen={() => {}} onReact={() => {}} onDelete={() => {}} burst={false} /></div>;
  return <OpenCard p={p} me={me} onOpen={onOpen} onReact={onReact} onDelete={onDelete} burst={burst} />;
}

function OpenCard({ p, me, onOpen, onReact, onDelete, burst }: { p: Post; me: Person; onOpen: () => void; onReact: (e: string) => void; onDelete: () => void; burst: boolean }) {
  const repliers = [...new Map(p.comments.map((c) => [c.author.id, c.author])).values()].slice(-3);
  return (
    <motion.article layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} transition={spring} onClick={onOpen} className="relative cursor-pointer overflow-hidden rounded-[22px] bg-white px-4 pb-2.5 pt-[15px] ring-1 ring-[rgba(22,32,27,.07)] transition-shadow hover:shadow-[0_6px_24px_-12px_rgba(0,0,0,.14)]">
      <Burst show={burst} />
      <Header p={p} me={me} onDelete={onDelete} />
      <Body p={p} me={me} clamp />
      <footer className="mt-3 flex min-h-[40px] items-center gap-3">
        <Reactions p={p} meId={me.id} onReact={onReact} />
        <span className="flex-1" />
        <span className="flex flex-none items-center gap-2 text-[14px]">
          {repliers.length > 0 && <span className="flex -space-x-1.5">{repliers.map((a) => <Avatar key={a.id} p={a} size={20} ring={1.5} />)}</span>}
          <span className="flex items-center gap-1.5 font-semibold" style={{ color: p.comments.length ? "var(--brand)" : "var(--faint)" }}><MessageCircle size={16} />{p.comments.length ? `${p.comments.length} ${p.comments.length === 1 ? "reply" : "replies"}` : "Reply"}</span>
        </span>
      </footer>
    </motion.article>
  );
}

/**
 * The reveal: the gift fills the screen, shakes, bursts, and the surprise
 * rises in full. It waits, still shaking, if the content is still on its way.
 */
function Reveal({ p, me, onClose, onReact, onReply }: { p: Post | null; me: Person; onClose: () => void; onReact: (e: string) => void; onReply: () => void }) {
  const [phase, setPhase] = useState<"shake" | "burst" | "show">("shake");
  const [shaken, setShaken] = useState(false);
  const people = useContext(People);
  const id = p?.id ?? null;
  // A new surprise starts from the top.
  useEffect(() => {
    if (!id) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase("shake"); setShaken(false);
    const t = window.setTimeout(() => setShaken(true), 1200);
    // Small ticks in the hand, closer together as it shakes harder.
    const ticks = [0, 350, 620, 820, 970, 1080].map((ms) => window.setTimeout(() => navigator.vibrate?.(12), ms));
    return () => { window.clearTimeout(t); ticks.forEach(window.clearTimeout); };
  }, [id]);
  const ready = Boolean(p && !p.locked);
  useEffect(() => {
    if (!shaken || !ready || phase !== "shake") return;
    navigator.vibrate?.([30, 50, 120]);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase("burst");
  }, [shaken, ready, phase]);
  // Its own timer: tying it to the effect above cancelled it the moment the phase changed.
  useEffect(() => {
    if (phase !== "burst") return;
    const t = window.setTimeout(() => setPhase("show"), 650);
    return () => window.clearTimeout(t);
  }, [phase]);
  const mine = p?.reactions.find((r) => r.userId === me.id)?.emoji ?? null;
  return (
    <AnimatePresence>
      {p && (
        <motion.div className="fixed inset-0 z-[70] flex flex-col overflow-hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ background: "radial-gradient(circle at 50% 30%, #fff1e2 0%, #ffd2b8 38%, #f5a0a8 72%, #d9739f 100%)" }}>
          <button type="button" aria-label="Close" onClick={onClose} className="press absolute right-4 top-[max(env(safe-area-inset-top),14px)] z-10 grid h-10 w-10 place-items-center rounded-full bg-white/60 backdrop-blur"><X size={20} /></button>

          {/* light, turning slowly behind everything */}
          <motion.span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[180vmax] w-[180vmax] -translate-x-1/2 -translate-y-1/2" style={{ background: "repeating-conic-gradient(from 0deg, rgba(255,255,255,.28) 0deg 9deg, transparent 9deg 24deg)", maskImage: "radial-gradient(circle, #000 0%, transparent 55%)", WebkitMaskImage: "radial-gradient(circle, #000 0%, transparent 55%)" }} animate={{ rotate: 360, opacity: phase === "show" ? 0.35 : 1 }} transition={{ rotate: { duration: 24, repeat: Infinity, ease: "linear" }, opacity: { duration: 0.6 } }} />

          {/* the gift */}
          <AnimatePresence>
            {phase !== "show" && (
              <motion.div key="gift" className="absolute inset-0 grid place-items-center" exit={{ opacity: 0 }}>
                <div className="relative grid place-items-center">
                  <motion.span
                    className="block text-[150px] leading-none drop-shadow-[0_24px_40px_rgba(150,40,60,.35)]"
                    initial={{ scale: 0.3, rotate: -10 }}
                    animate={phase === "burst" ? { scale: [1.15, 1.6, 0], rotate: [0, 10, 40], opacity: [1, 1, 0] } : { scale: [1, 1.04, 1.08, 1.12, 1.15], rotate: [0, -4, 4, -7, 7, -10, 10, -13, 13, -15, 15, 0], y: [0, -4, 0, -8, 0, -12, 0] }}
                    transition={phase === "burst" ? { duration: 0.5 } : { duration: 1.2, ease: "easeIn" }}
                  >🎁</motion.span>
                  <Burst show={phase === "burst"} />
                  <Burst show={phase === "burst"} />
                  {phase === "shake" && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="absolute top-[175px] whitespace-nowrap text-[17px] font-semibold text-[#5a1d2b]">{p.author.id === me.id ? "Your surprise is opening…" : `A surprise from ${first(p.author.name)}…`}</motion.p>}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {/* the flash */}
          <AnimatePresence>{phase === "burst" && <motion.span key="flash" className="pointer-events-none absolute inset-0 bg-white" initial={{ opacity: 0 }} animate={{ opacity: [0, 0.9, 0] }} exit={{ opacity: 0 }} transition={{ duration: 0.55, times: [0, 0.25, 1] }} />}</AnimatePresence>

          {/* the surprise */}
          {phase === "show" && (
            <motion.div className="scroll flex min-h-0 flex-1 flex-col px-6 pb-[max(env(safe-area-inset-bottom),20px)] pt-[max(env(safe-area-inset-top),22px)]" initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
              <div className="flex items-center gap-3 pr-12">
                <Avatar p={p.author} size={52} ring={3} />
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold uppercase tracking-[0.12em] text-[#8a3346]">{p.author.id === me.id ? "Your surprise just opened" : "A surprise from"}</p>
                  <p className="truncate text-[22px] font-bold leading-tight text-[#3d0f1b]">{p.author.id === me.id ? "Everyone can see it now" : p.author.name}</p>
                </div>
              </div>
              <motion.div initial={{ opacity: 0, y: 40, scale: 0.7, rotateX: 70 }} animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }} transition={{ type: "spring", stiffness: 260, damping: 20 }} className="relative mx-auto my-auto w-full max-w-[420px] rounded-[28px] p-[3px] shadow-[0_30px_60px_-24px_rgba(120,20,50,.55)]" style={{ transformPerspective: 900, background: "linear-gradient(135deg,#f6b07a,#f08f87 52%,#d97aa6)" }}>
              <span className="absolute -top-7 left-1/2 z-10 grid h-14 w-14 -translate-x-1/2 place-items-center rounded-full bg-white text-[30px] shadow-[0_8px_20px_-8px_rgba(120,20,50,.5)]">🎁</span>
              <div className="relative overflow-hidden rounded-[25px] bg-[#fffaf6] px-5 pb-6 pt-10">
                <span className="pointer-events-none absolute inset-x-0 top-0 h-2.5" style={{ background: "linear-gradient(90deg,#f6b07a,#f08f87,#d97aa6)" }} aria-hidden="true" />
                {p.text && <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="whitespace-pre-wrap text-center text-[26px] font-semibold leading-[1.28] tracking-[-0.02em] text-[#3d0f1b]"><Rich text={p.text} members={people} /></motion.p>}
                {p.photoUrl && (
                  <motion.img initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.25 }} src={p.photoUrl} alt="" className={`${p.text ? "mt-5" : ""} max-h-[42vh] w-full rounded-[18px] object-cover`} />
                )}
                {p.audioUrl && <div className="mt-4"><VoiceNote src={p.audioUrl} seconds={p.audioSeconds} peaks={p.audioPeaks} /></div>}
                {p.link && <div className="mt-5"><LinkCard link={p.link} /></div>}
              </div>
              </motion.div>
              <div className="mt-9 flex justify-center gap-2">
                {EMOJI.map((e) => (
                  <motion.button key={e} type="button" whileTap={{ scale: 1.3 }} aria-label={`React ${e}`} aria-pressed={mine === e} onClick={() => { navigator.vibrate?.(10); onReact(e); }} className="grid h-12 w-12 place-items-center rounded-full text-[24px] shadow-sm" style={{ background: mine === e ? "#fff" : "rgba(255,255,255,.55)", boxShadow: mine === e ? "0 0 0 2px #d23a57" : undefined }}>{e}</motion.button>
                ))}
              </div>
              <button type="button" onClick={onReply} className="press mt-4 min-h-[52px] w-full rounded-full bg-[#3d0f1b] text-[16.5px] font-semibold text-white">Reply to {first(p.author.name)}</button>
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const EVENT: Record<string, { icon: string; bg: string }> = {
  arrived: { icon: "📍", bg: "var(--brand-soft)" },
  left: { icon: "👋", bg: "var(--sunk)" },
  joined: { icon: "🎉", bg: "var(--warm-soft)" },
  sos: { icon: "🚨", bg: "var(--sos-soft)" },
};

/** Arrivals, departures, joins and SOS history on one soft card: lighter than a post, but with a surface of its own. */
function Activity({ items, me }: { items: Post[]; me: Person }) {
  return (
    <ul className="rounded-[20px] bg-white/75 px-3.5 py-1 ring-1 ring-[rgba(22,32,27,.07)]">
      {items.map((p, i) => {
        const who = p.author.id === me.id ? "You" : first(p.author.name);
        const e = EVENT[p.kind] ?? EVENT.joined;
        const line =
          p.kind === "arrived" ? <>arrived at <b className="font-semibold text-[var(--brand)]">{p.placeName}</b>{driveOf(p) ? <span className="text-[var(--soft)]"> · {driveOf(p)!.min} min drive</span> : null}</>
          : p.kind === "left" ? <>left <b className="font-semibold text-[var(--ink)]">{p.placeName}</b></>
          : p.kind === "joined" ? <>{p.text ?? "joined"}</>
          : <>sent an SOS{p.placeName ? ` near ${p.placeName}` : ""}</>;
        return (
          <li key={p.id} className={`flex items-center gap-3 py-2.5 ${i ? "border-t border-[var(--line)]" : ""}`}>
            <span className="grid h-[30px] w-[30px] flex-none place-items-center rounded-full text-[14px]" style={{ background: e.bg }}>{e.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] leading-snug text-[var(--soft)]"><b className="font-semibold text-[var(--ink)]">{who}</b> {line}</span>
              {p.kind === "sos" && <span className="mt-1 inline-block rounded-full px-2 py-0.5 text-[12px] font-semibold" style={{ background: p.resolvedAt ? "var(--brand-soft)" : "var(--sos-soft)", color: p.resolvedAt ? "var(--brand)" : "var(--sos)" }}>{p.resolvedAt ? "Safe now" : "Still open"}</span>}
            </span>
            <span className="num flex-none text-[12px] text-[var(--faint)]">{clock(p.createdAt)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ thread */

function Thread({ p, me, onClose, onReact, onReply, onDelete }: { p: Post | null; me: Person; onClose: () => void; onReact: (e: string) => void; onReply: (t: string, mentions: string[]) => Promise<void>; onDelete: () => void }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const people = useContext(People);
  const tag = useMentions(people, me.id);
  const count = p?.comments.length ?? 0;
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [count]);
  const mine = p?.reactions.find((r) => r.userId === me.id)?.emoji ?? null;
  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true); setText("");
    const ids = tag.ids(t);
    tag.reset();
    await onReply(t, ids);
    setSending(false);
  };
  return (
    <Sheet open={Boolean(p)} onClose={onClose} wide>
      {p && (
        <div>
          <div className="pb-2 pt-2">
            <div className="-mt-1 mb-2 flex justify-end"><button type="button" onClick={onClose} aria-label="Close conversation" className="press grid h-9 w-9 place-items-center rounded-full bg-[var(--sunk)]"><X size={18} /></button></div>
            <Header p={p} me={me} onDelete={() => { onClose(); onDelete(); }} />
            <Body p={p} me={me} clamp={false} />
            <div className="mt-4 flex flex-wrap gap-1.5">
              {EMOJI.map((e) => {
                const n = p.reactions.filter((r) => r.emoji === e).length;
                return (
                  <motion.button key={e} type="button" whileTap={{ scale: 1.25 }} onClick={() => onReact(e)} aria-label={`React ${e}`} aria-pressed={mine === e} className="flex h-10 items-center gap-1 rounded-full px-3 text-[17px] transition-colors" style={{ background: mine === e ? "var(--brand-soft)" : "var(--card)", boxShadow: mine === e ? "inset 0 0 0 1.5px var(--brand)" : "none" }}>
                    {e}{n > 0 && <span className="num text-[13.5px] font-semibold">{n}</span>}
                  </motion.button>
                );
              })}
            </div>
            <h3 className="mb-1 mt-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">{count ? `${count} ${count === 1 ? "reply" : "replies"}` : "No replies yet"}</h3>
            <ul>
              {p.comments.map((c) => {
                const own = c.author.id === me.id;
                return (
                  <motion.li key={c.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-2.5 py-2">
                    <Avatar p={c.author} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px]"><span className="font-semibold">{own ? "You" : c.author.name}</span> <span className="text-[var(--faint)]">· {ago(c.createdAt).replace(" ago", "")}</span></p>
                      <p className="mt-0.5 whitespace-pre-wrap text-[16px] leading-snug"><Rich text={c.text} members={people} /></p>
                    </div>
                  </motion.li>
                );
              })}
            </ul>
            <div ref={end} />
          </div>
          <form className="sticky -bottom-6 -mx-5 flex items-end gap-2 border-t border-[var(--line)] bg-[var(--bg)] px-5 pb-6 pt-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <Avatar p={me} size={36} />
            <MentionList open={tag.open} matches={tag.matches} onPick={(m) => box.current && setText(tag.pick(box.current, m))} />
            <textarea ref={box} aria-label="Reply" rows={1} value={text} maxLength={500} onChange={(e) => { setText(e.target.value); tag.track(e.currentTarget); }} onBlur={() => window.setTimeout(tag.close, 150)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} placeholder={`Reply to ${p.author.id === me.id ? "everyone" : first(p.author.name)}…`} className="max-h-28 min-h-[42px] min-w-0 flex-1 resize-none rounded-[21px] bg-white px-4 py-2.5 text-[16px] leading-snug outline-none ring-1 ring-[var(--line)] transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]" />
            <button type="submit" aria-label="Send reply" disabled={!text.trim() || sending} className="press grid h-[42px] w-[42px] flex-none place-items-center rounded-full bg-[var(--brand)] text-white disabled:opacity-30"><ArrowUp size={20} /></button>
          </form>
        </div>
      )}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ space */

export function Space({ state, me, refreshKey, bell, focusPost, onFocused, onCheckin, preset, onPresetUsed, onGames }: { state: CircleState; me: Person; refreshKey: number; bell?: React.ReactNode; focusPost?: string | null; onFocused?: () => void; onCheckin?: () => void; preset?: { unlock: Date; text: string; n: number } | null; onPresetUsed?: () => void; onGames?: () => void }) {
  const say = useToast();
  type Compose = { prompt: string | null; text: string; photo: string | null; n: number; start?: ComposeStart; unlock?: Date | null };
  const [compose, setComposeState] = useState<Compose>({ prompt: null, text: "", photo: null, n: 0 });
  const [attach, setAttach] = useState(false);
  const [composing, setComposing] = useState(false);
  const setCompose = (c: Compose) => { setComposeState(c); setComposing(true); setAttach(false); };
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const [burstId] = useState<string | null>(null);
  // From the calendar: "Leave a surprise" arrives here with its date filled in.
  const usedPreset = useRef<number | null>(null);
  useEffect(() => {
    if (!preset || usedPreset.current === preset.n) return;
    usedPreset.current = preset.n;
    setCompose({ prompt: null, text: preset.text, photo: null, n: Date.now(), start: "drop", unlock: preset.unlock });
    onPresetUsed?.();
  });
  // Surprises stay wrapped on each phone until that person opens them, so everyone gets the reveal.
  const [revealed, setRevealed] = useState<Set<string>>(() => { try { return new Set(JSON.parse(localStorage.getItem("fc_revealed") ?? "[]")); } catch { return new Set(); } });
  const [revealId, setRevealId] = useState<string | null>(null);
  const unrevealed = (p: Post) => Boolean(p.unlockAt && !revealed.has(p.id));
  const markRevealed = (id: string) => setRevealed((s) => { const n = new Set(s).add(id); try { localStorage.setItem("fc_revealed", JSON.stringify([...n].slice(-300))); } catch {} return n; });
  const onAddMoment = () => setCompose({ prompt: null, text: draft, photo: null, n: Date.now() });
  /**
   * What you've just done, kept on screen until the server has it: new posts, your reaction,
   * your reply, a deletion. Everything answers the tap at once; the network catches up behind.
   */
  const local = useRef({ posts: [] as Post[], rx: new Map<string, { list: Post["reactions"]; until: number }>(), cm: new Map<string, Post["comments"]>(), gone: new Map<string, number>() });
  const merge = useCallback((fresh: Feed): Feed => {
    const L = local.current, now = Date.now();
    for (const [id, until] of L.gone) if (until < now) L.gone.delete(id);
    for (const [id, o] of L.rx) if (o.until < now) L.rx.delete(id);
    L.posts = L.posts.filter((t) => !fresh.posts.some((p) => p.author.id === t.author.id && p.text === t.text && Math.abs(new Date(p.createdAt).getTime() - new Date(t.createdAt).getTime()) < 120_000));
    const posts = fresh.posts.filter((p) => !L.gone.has(p.id)).map((p) => {
      const rx = L.rx.get(p.id);
      const pending = (L.cm.get(p.id) ?? []).filter((c) => !p.comments.some((s) => s.author.id === c.author.id && s.text === c.text));
      if (pending.length) L.cm.set(p.id, pending); else L.cm.delete(p.id);
      return rx || pending.length ? { ...p, reactions: rx ? rx.list : p.reactions, comments: [...p.comments, ...pending] } : p;
    });
    return { ...fresh, posts: [...L.posts, ...posts] };
  }, []);
  const { data, refresh, setData } = usePoll<Feed>(`/api/circles/${state.circle.id}/posts`, 12_000, merge);
  const [older, setOlder] = useState<Post[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [end, setEnd] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => { if (refreshKey) refresh(); }, [refreshKey, refresh]);

  const posts = useMemo(() => [...(data?.posts ?? []), ...older.filter((o) => !data?.posts.some((p) => p.id === o.id))], [data, older]);
  const opened = posts.find((p) => p.id === open) ?? null;
  // Arriving from a notification: open that post's conversation, once. If it's
  // newer than the feed we're holding, fetch once more before giving up.
  const handled = useRef<string | null>(null);
  const fetched = useRef<string | null>(null);
  const [checked, setChecked] = useState<string | null>(null);
  useEffect(() => {
    if (!focusPost || !data || handled.current === focusPost) return;
    const hit = posts.find((p) => p.id === focusPost);
    if (hit) {
      handled.current = focusPost;
      // A surprise arrives as its reveal; anything else opens its conversation.
      const isSurprise = hit.unlockAt && !revealed.has(hit.id) && new Date(hit.unlockAt).getTime() <= Date.now() + 2000;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (isSurprise) setRevealId(focusPost); else setOpen(focusPost);
      onFocused?.();
    } else if (fetched.current !== focusPost) {
      fetched.current = focusPost;
      refresh().then(() => setChecked(focusPost));
    } else if (checked === focusPost) {
      handled.current = focusPost;
      onFocused?.();
    }
  }, [focusPost, data, posts, onFocused, refresh, checked, me.id, revealed]);

  /** Apply a change to one post everywhere it lives, so the screen answers the tap instantly. */
  const edit = useCallback((id: string, f: (p: Post) => Post | null) => {
    setData((d) => (d ? { ...d, posts: d.posts.map((p) => (p.id === id ? f(p) : p)).filter(Boolean) as Post[] } : d));
    setOlder((o) => o.map((p) => (p.id === id ? f(p) : p)).filter(Boolean) as Post[]);
  }, [setData]);

  const react = useCallback(async (p: Post, emoji: string) => {
    const mine = p.reactions.find((r) => r.userId === me.id)?.emoji;
    const next = mine === emoji ? null : emoji;
    navigator.vibrate?.(8);
    const list = [...p.reactions.filter((r) => r.userId !== me.id), ...(next ? [{ userId: me.id, emoji: next }] : [])];
    local.current.rx.set(p.id, { list, until: Date.now() + 15_000 });
    edit(p.id, (x) => ({ ...x, reactions: list }));
    await api(`/api/posts/${p.id}/react`, { body: { emoji: next } }).catch(() => { local.current.rx.delete(p.id); say("Couldn't save that"); refresh(); });
  }, [edit, me.id, refresh, say]);

  const reply = useCallback(async (p: Post, text: string, mentions: string[]) => {
    const temp = { id: `tmp-${Date.now()}`, text, createdAt: new Date().toISOString(), author: me };
    local.current.cm.set(p.id, [...(local.current.cm.get(p.id) ?? []), temp]);
    edit(p.id, (x) => ({ ...x, comments: [...x.comments, temp] }));
    const ok = await api(`/api/posts/${p.id}/comments`, { body: { text, mentions } }).then(() => true).catch(() => false);
    if (!ok) {
      local.current.cm.set(p.id, (local.current.cm.get(p.id) ?? []).filter((c) => c.id !== temp.id));
      edit(p.id, (x) => ({ ...x, comments: x.comments.filter((c) => c.id !== temp.id) }));
      say("Couldn't send that. Try again.");
      return;
    }
    refresh();
  }, [edit, me, refresh, say]);

  const remove = useCallback(async (p: Post) => {
    local.current.gone.set(p.id, Date.now() + 30_000);
    edit(p.id, () => null);
    await api(`/api/posts/${p.id}`, { method: "DELETE" }).then(() => say("Deleted")).catch(() => { local.current.gone.delete(p.id); say("Couldn't delete"); refresh(); });
  }, [edit, refresh, say]);

  /** Reporting hides it for you at once; the circle's admins are told. */
  const report = useCallback(async (p: Post) => {
    local.current.gone.set(p.id, Date.now() + 30_000);
    edit(p.id, () => null);
    setOpen(null);
    await api(`/api/posts/${p.id}/report`, { body: {} }).then(() => say("Reported. You won't see it again.")).catch(() => { local.current.gone.delete(p.id); say("Couldn't report"); refresh(); });
  }, [edit, refresh, say]);
  const mod = useMemo(() => ({ admin: state.role === "admin", report }), [state.role, report]);

  /** Text-only updates go straight out from the bar, like a message. */
  const quick = async () => {
    const t = draft.trim();
    if (!t) return;
    // On screen at once, like a message; the server catches up behind it.
    const mentions = tag.ids(t);
    // eslint-disable-next-line react-hooks/purity -- runs on send, not while drawing
    const temp: Post = { id: `tmp-${Date.now()}`, kind: "moment", text: t, photoUrl: null, audioUrl: null, audioSeconds: null, audioPeaks: null, prompt: null, placeName: null, lat: null, lng: null, resolvedAt: null, createdAt: new Date().toISOString(), author: me, unlockAt: null, locked: false, audience: null, link: null, reactions: [], comments: [] };
    local.current.posts = [temp, ...local.current.posts];
    setData((d) => (d ? { ...d, posts: [temp, ...d.posts] } : d));
    setDraft("");
    tag.reset();
    scroller.current?.scrollTo({ top: 0, behavior: "smooth" });
    try {
      await api(`/api/circles/${state.circle.id}/posts`, { body: { kind: "moment", text: t, mentions } });
      refresh();
    } catch (e) {
      local.current.posts = local.current.posts.filter((x) => x.id !== temp.id);
      setData((d) => (d ? { ...d, posts: d.posts.filter((x) => x.id !== temp.id) } : d));
      setDraft((cur) => cur || t);
      say((e as Error).message);
    }
  };
  const voice = useRecorder(say);
  const bar = useRef<HTMLTextAreaElement>(null);
  const tag = useMentions(state.members, me.id);
  const [micOk] = useState(canRecord);
  const sendVoice = async () => {
    const rec = await voice.stop();
    if (!rec) { say("Too short. Hold on a little longer."); return; }
    setSending(true);
    try {
      const url = await upload(rec.blob);
      await api(`/api/circles/${state.circle.id}/posts`, { body: { kind: "moment", audioUrl: url, audioSeconds: rec.seconds, audioPeaks: rec.peaks } });
      navigator.vibrate?.(20);
      say("Voice note sent");
      await refresh();
      scroller.current?.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) { say((e as Error).message); }
    setSending(false);
  };
  const photoFirst = async (f?: File) => {
    if (!f) return;
    setUploading(true);
    try { setCompose({ prompt: null, text: draft, photo: await upload(f), n: Date.now() }); setDraft(""); } catch (e) { say((e as Error).message); }
    setUploading(false);
  };

  const more = async () => {
    const last = posts.at(-1);
    if (!last || loadingMore) return;
    setLoadingMore(true);
    const d = await api<{ posts: Post[] }>(`/api/circles/${state.circle.id}/posts?before=${encodeURIComponent(last.createdAt)}`).catch(() => ({ posts: [] }));
    setOlder((o) => [...o, ...d.posts]);
    if (d.posts.length < 30) setEnd(true);
    setLoadingMore(false);
  };

  // Days, and inside each day, cards with runs of quiet activity between them.
  const days = useMemo(() => {
    const out: { day: string; blocks: ({ t: "post"; p: Post } | { t: "activity"; items: Post[] })[] }[] = [];
    for (const p of posts) {
      const day = dayLabel(p.createdAt);
      if (out.at(-1)?.day !== day) out.push({ day, blocks: [] });
      const blocks = out.at(-1)!.blocks;
      if (ACTIVITY.has(p.kind)) {
        const lastBlock = blocks.at(-1);
        if (lastBlock?.t === "activity") lastBlock.items.push(p);
        else blocks.push({ t: "activity", items: [p] });
      } else blocks.push({ t: "post", p });
    }
    return out;
  }, [posts]);

  const real = posts.filter((p) => !ACTIVITY.has(p.kind)).length;

  return (
    <People.Provider value={state.members}>
    <Mod.Provider value={mod}>
    <div className="relative h-full">
    <div ref={scroller} className="scroll h-full">
      <header className="sticky top-0 z-20 border-b border-[var(--line)]/70 bg-[var(--bg)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[620px] items-center gap-3 px-5 pb-3 pt-[max(env(safe-area-inset-top),14px)]">
          <div className="min-w-0 flex-1">
            <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.03em]">Space</h1>
            <p className="truncate text-[13.5px] text-[var(--soft)]">{state.circle.emoji} {state.circle.name} · {state.members.length > 1 ? `just the ${state.members.length} of you` : "just you, for now"}</p>
          </div>
          {bell}
        </div>
      </header>

      <div className="mx-auto max-w-[620px] px-3 pb-28 pt-3">

        {onGames && <GameTeaser state={state} onOpen={onGames} />}

        {!data && (
          <div className="space-y-2.5" aria-label="Loading">
            {[0, 1, 2].map((i) => (
              <div key={i} className="animate-pulse rounded-[24px] bg-white p-4" style={{ animationDelay: `${i * 120}ms` }}>
                <div className="flex items-center gap-3"><span className="h-[38px] w-[38px] rounded-full bg-[var(--sunk)]" /><span className="h-3.5 w-32 rounded-full bg-[var(--sunk)]" /></div>
                <div className="mt-4 h-3.5 w-11/12 rounded-full bg-[var(--sunk)]" />
                <div className="mt-2.5 h-3.5 w-7/12 rounded-full bg-[var(--sunk)]" />
                {i === 0 && <div className="mt-4 h-40 rounded-[16px] bg-[var(--sunk)]" />}
              </div>
            ))}
          </div>
        )}

        {data && real === 0 && (
          <div className="px-8 pb-2 pt-10 text-center">
            <p className="text-[17px] font-semibold">Your family&apos;s own feed</p>
            <p className="mt-1.5 text-[15px] leading-snug text-[var(--soft)]">A photo from lunch, a win at school, a quick update. Arrivals and check-ins appear here by themselves.</p>
            <button type="button" onClick={onAddMoment} className="btn btn-primary mt-5">Share the first post</button>
          </div>
        )}

        {days.map((d) => (
          <section key={d.day} className="mt-7 first:mt-3">
            <h2 className="mb-2.5 px-1.5 text-[12px] font-semibold uppercase tracking-[0.09em] text-[var(--faint)]">{d.day}</h2>
            <div className="space-y-3.5">
              <AnimatePresence initial={false}>
                {d.blocks.map((b) =>
                  b.t === "post" ? (
                    <PostCard key={b.p.id} p={b.p} me={me} onOpen={() => setOpen(b.p.id)} onReact={(e) => react(b.p, e)} onDelete={() => remove(b.p)} burst={burstId === b.p.id} wrapped={unrevealed(b.p)} onUnwrap={async () => { setRevealId(b.p.id); if (b.p.locked) await refresh(); }} />
                  ) : (
                    <Activity key={b.items[0].id} items={b.items} me={me} />
                  )
                )}
              </AnimatePresence>
            </div>
          </section>
        ))}

        {posts.length >= 30 && !end && <button type="button" onClick={more} className="btn btn-ghost mt-6 w-full">{loadingMore ? <Spinner /> : "Show earlier"}</button>}
      </div>

    </div>

      {/* The attachment card, WhatsApp-style, above the bar. */}
      <AnimatePresence>
        {attach && (
          <>
            <motion.button type="button" aria-label="Close attachments" className="absolute inset-0 z-20 bg-black/10" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAttach(false)} />
            <motion.div role="menu" aria-label="Attach" initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.97 }} transition={spring} className="absolute inset-x-3 bottom-[72px] z-30 grid grid-cols-3 gap-y-5 rounded-[26px] bg-white px-3 py-5 shadow-[0_20px_50px_-18px_rgba(0,0,0,.35)] ring-1 ring-[var(--line)]">
              {[
                { label: "Gallery", bg: "#7b5bd6", icon: <ImagePlus size={24} />, file: true },
                { label: "Camera", bg: "#e05a7a", icon: <Camera size={24} />, file: true, capture: true },
                { label: "Surprise", bg: "linear-gradient(135deg,#f6a26b,#e0577a)", icon: <span className="text-[24px]">🎁</span>, go: () => setCompose({ prompt: null, text: draft, photo: null, n: Date.now(), start: "drop" }) },
                { label: "Link", bg: "#3b82d6", icon: <Link2 size={24} />, go: () => setCompose({ prompt: null, text: draft, photo: null, n: Date.now(), start: "link" }) },
                { label: "Check in", bg: "var(--brand)", icon: <span className="text-[22px] font-bold">✓</span>, go: () => { setAttach(false); onCheckin?.(); } },
                { label: "Only some", bg: "#0f8f8a", icon: <Lock size={22} />, go: () => setCompose({ prompt: null, text: draft, photo: null, n: Date.now(), start: "people" }) },
              ].map((x, i) =>
                x.file ? (
                  <motion.label key={x.label} role="menuitem" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: i * 0.03 }} className="press flex cursor-pointer flex-col items-center gap-1.5">
                    <input type="file" accept="image/*" {...(x.capture ? { capture: "environment" as const } : {})} className="sr-only" onChange={(e) => { setAttach(false); photoFirst(e.target.files?.[0]); e.target.value = ""; }} />
                    <span className="grid h-[54px] w-[54px] place-items-center rounded-full text-white shadow-[0_8px_18px_-8px_rgba(0,0,0,.4)]" style={{ background: x.bg }}>{x.icon}</span>
                    <span className="text-[13px] font-medium text-[var(--soft)]">{x.label}</span>
                  </motion.label>
                ) : (
                  <motion.button key={x.label} type="button" role="menuitem" onClick={x.go} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: i * 0.03 }} className="press flex flex-col items-center gap-1.5">
                    <span className="grid h-[54px] w-[54px] place-items-center rounded-full text-white shadow-[0_8px_18px_-8px_rgba(0,0,0,.4)]" style={{ background: x.bg }}>{x.icon}</span>
                    <span className="text-[13px] font-medium text-[var(--soft)]">{x.label}</span>
                  </motion.button>
                )
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* The bar at the bottom, where thumbs are. */}
      <form onSubmit={(e) => { e.preventDefault(); quick(); }} className="absolute inset-x-0 bottom-0 z-20 flex items-end gap-2 border-t border-[var(--line)] bg-[var(--bg)]/95 px-3 pb-2.5 pt-2.5 backdrop-blur-md">
        <MentionList open={tag.open && !voice.recording} matches={tag.matches} onPick={(m) => bar.current && setDraft(tag.pick(bar.current, m))} />
        {voice.recording ? (
          <>
            <motion.button type="button" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} aria-label="Discard voice note" onClick={() => voice.cancel()} className="press grid h-[42px] w-[42px] flex-none place-items-center rounded-full bg-white text-[var(--soft)] ring-1 ring-[var(--line)]"><Trash2 size={19} /></motion.button>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex min-h-[42px] min-w-0 flex-1 items-center gap-2.5 rounded-[21px] bg-white px-4 ring-1 ring-[var(--line)]" role="status" aria-label="Recording">
              <span className="sos-pulse h-2.5 w-2.5 flex-none rounded-full bg-[var(--sos)]" />
              <span className="num w-10 flex-none text-[15px] font-semibold">{mmss(voice.seconds)}</span>
              <LiveBars levels={voice.live} />
              {voice.seconds >= MAX_SECONDS - 10 && <span className="num flex-none text-[12px] text-[var(--sos)]">{MAX_SECONDS - voice.seconds}s</span>}
            </motion.div>
            <motion.button type="button" initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={spring} aria-label="Send voice note" onClick={sendVoice} className="grid h-[42px] w-[42px] flex-none place-items-center rounded-full bg-[var(--brand)] text-white"><ArrowUp size={20} /></motion.button>
          </>
        ) : (
          <>
            <div className="flex min-h-[44px] min-w-0 flex-1 items-end rounded-[22px] bg-white ring-1 ring-[var(--line)] focus-within:ring-2 focus-within:ring-[var(--brand)]">
              <button type="button" aria-label="Attach" aria-expanded={attach} onClick={() => setAttach(!attach)} className="press grid h-[44px] w-[42px] flex-none place-items-center pl-1 text-[var(--soft)]">
                {uploading ? <Spinner size={18} /> : <motion.span animate={{ rotate: attach ? -45 : 0 }} transition={spring}><Paperclip size={21} /></motion.span>}
              </button>
              <textarea ref={bar} aria-label="Share with the family" rows={1} value={draft} maxLength={1000} onChange={(e) => { setDraft(e.target.value); tag.track(e.currentTarget); }} onBlur={() => window.setTimeout(tag.close, 150)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); quick(); } }} placeholder={`Share with ${state.circle.name}…`} className="max-h-28 min-h-[42px] min-w-0 flex-1 resize-none bg-transparent py-2.5 pl-0.5 pr-4 text-[16px] leading-snug outline-none focus-visible:outline-none" />
            </div>
            {draft.trim() || !micOk ? (
              <motion.button key="send" type="submit" aria-label="Post" disabled={sending || !draft.trim()} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring} className="grid h-[42px] w-[42px] flex-none place-items-center rounded-full bg-[var(--brand)] text-white disabled:opacity-40">{sending ? <Spinner size={18} light /> : <ArrowUp size={20} />}</motion.button>
            ) : (
              <motion.button key="mic" type="button" aria-label="Record a voice note" disabled={sending || voice.preparing} onClick={voice.start} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileTap={{ scale: 0.9 }} transition={spring} className="grid h-[42px] w-[42px] flex-none place-items-center rounded-full bg-[var(--brand)] text-white">{sending || voice.preparing ? <Spinner size={18} light /> : <Mic size={20} />}</motion.button>
            )}
          </>
        )}
      </form>

      <Reveal p={revealId ? posts.find((x) => x.id === revealId) ?? null : null} onClose={() => { if (revealId) markRevealed(revealId); setRevealId(null); }} onReact={(e) => { const x = posts.find((y) => y.id === revealId); if (x) react(x, e); }} onReply={() => { const id = revealId; if (id) { markRevealed(id); setRevealId(null); setOpen(id); } }} me={me} />
      <Thread p={opened} me={me} onClose={() => setOpen(null)} onReact={(e) => opened && react(opened, e)} onReply={(t, ids) => (opened ? reply(opened, t, ids) : Promise.resolve())} onDelete={() => opened && remove(opened)} />
      <Composer key={compose.n} meId={me.id} open={composing} onClose={() => setComposing(false)} circleId={state.circle.id} prompt={compose.prompt} seedText={compose.text} seedPhoto={compose.photo} start={compose.start ?? null} seedUnlock={compose.unlock ?? null} onPosted={() => { refresh(); scroller.current?.scrollTo({ top: 0, behavior: "smooth" }); }} />
    </div>
    </Mod.Provider>
    </People.Provider>
  );
}
