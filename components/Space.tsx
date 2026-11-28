"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Camera, ImagePlus, MessageCircle, Send, Trash2, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { ago, api, clock, dayLabel, first, upload, usePoll, type CircleState, type Person, type Post } from "./client";
import { Avatar, Sheet, Spinner, spring, useToast } from "./ui";

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
const EMOJI = ["❤️", "😂", "😮", "🙏", "🔥"];

const staticMap = (lat: number, lng: number) =>
  `https://api.mapbox.com/styles/v1/mapbox/light-v11/static/pin-l+1d5a45(${lng},${lat})/${lng},${lat},14.5,0/640x240@2x?access_token=${TOKEN}`;

export function Composer({ open, onClose, circleId, prompt, onPosted }: { open: boolean; onClose: () => void; circleId: string; prompt: string | null; onPosted: () => void }) {
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState<"photo" | "post" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const say = useToast();
  const pick = async (f?: File) => {
    if (!f) return;
    setBusy("photo"); setErr(null);
    try { setPhoto(await upload(f)); } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  };
  const post = async () => {
    setBusy("post"); setErr(null);
    try {
      await api(`/api/circles/${circleId}/posts`, { body: { kind: prompt ? "answer" : "moment", text, photoUrl: photo } });
      setText(""); setPhoto(null); setBusy(null); onClose(); onPosted(); say(prompt ? "Answered" : "Shared with the family");
    } catch (e) { setErr((e as Error).message); setBusy(null); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={prompt ? "Today's question" : "Share a moment"}>
      {prompt && <p className="mb-3 text-[22px] font-semibold leading-snug tracking-[-0.02em]">{prompt}</p>}
      <label className="relative block cursor-pointer overflow-hidden rounded-[22px] bg-white">
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        {photo ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="" className="max-h-[46dvh] w-full object-cover" />
            <button type="button" aria-label="Remove photo" onClick={(e) => { e.preventDefault(); setPhoto(null); }} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white"><X size={18} /></button>
          </>
        ) : (
          <span className="flex h-[150px] flex-col items-center justify-center gap-2 text-[var(--soft)]">
            {busy === "photo" ? <Spinner /> : <><ImagePlus size={30} className="text-[var(--brand)]" /><span className="text-[15px] font-medium">Add a photo</span></>}
          </span>
        )}
      </label>
      <textarea aria-label="What's happening?" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder={prompt ? "Your answer…" : "What's happening?"} className="mt-3 w-full resize-none rounded-[18px] border-[1.5px] border-[var(--line)] bg-white p-4 text-[17px] leading-snug outline-none focus:border-[var(--brand)]" />
      {err && <p className="mt-2 text-[14px] text-[var(--sos)]">{err}</p>}
      <button type="button" disabled={(!text.trim() && !photo) || busy !== null} onClick={post} className="btn btn-primary mt-3 w-full">{busy === "post" ? <Spinner light /> : "Share with the circle"}</button>
    </Sheet>
  );
}

function Reactions({ p, meId, onChange }: { p: Post; meId: string; onChange: () => void }) {
  const mine = p.reactions.find((r) => r.userId === meId)?.emoji ?? null;
  const [local, setLocal] = useState<string | null | undefined>(undefined);
  const current = local === undefined ? mine : local;
  const counts = EMOJI.map((e) => ({ e, n: p.reactions.filter((r) => r.emoji === e && r.userId !== meId).length + (current === e ? 1 : 0) }));
  const set = async (e: string) => {
    const next = current === e ? null : e;
    setLocal(next);
    navigator.vibrate?.(8);
    await api(`/api/posts/${p.id}/react`, { body: { emoji: next } }).catch(() => setLocal(undefined));
    onChange();
  };
  return (
    <div className="flex flex-wrap gap-1.5">
      {counts.map(({ e, n }) => (
        <motion.button key={e} type="button" whileTap={{ scale: 1.25 }} onClick={() => set(e)} aria-label={`React ${e}`} aria-pressed={current === e} className="flex h-9 items-center gap-1 rounded-full px-2.5 text-[16px] transition-colors" style={{ background: current === e ? "var(--brand-soft)" : "var(--sunk)", boxShadow: current === e ? "inset 0 0 0 1.5px var(--brand)" : "none" }}>
          {e}{n > 0 && <span className="num text-[13px] font-semibold text-[var(--ink)]">{n}</span>}
        </motion.button>
      ))}
    </div>
  );
}

function Comments({ p, me, onChange }: { p: Post; me: Person; onChange: () => void }) {
  const [all, setAll] = useState(false);
  const [text, setText] = useState("");
  const [sent, setSent] = useState<Post["comments"]>([]);
  const list = [...p.comments, ...sent.filter((s) => !p.comments.some((c) => c.text === s.text && c.author.id === s.author.id))];
  const shown = all ? list : list.slice(-2);
  const send = async () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    setSent((s) => [...s, { id: `tmp-${Date.now()}`, text: t, createdAt: new Date().toISOString(), author: me }]);
    await api(`/api/posts/${p.id}/comments`, { body: { text: t } }).catch(() => {});
    onChange();
  };
  return (
    <div className="mt-3">
      {list.length > 2 && !all && <button type="button" onClick={() => setAll(true)} className="mb-1.5 text-[14px] font-medium text-[var(--soft)]">See all {list.length} replies</button>}
      {shown.map((c) => (
        <div key={c.id} className="mb-2 flex items-start gap-2.5">
          <Avatar p={c.author} size={28} />
          <p className="min-w-0 flex-1 rounded-[16px] rounded-tl-[6px] bg-[var(--sunk)] px-3 py-2 text-[15px] leading-snug"><span className="font-semibold">{first(c.author.name)}</span> {c.text}</p>
        </div>
      ))}
      <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input aria-label="Reply" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="Reply…" className="min-h-[42px] min-w-0 flex-1 rounded-full bg-[var(--sunk)] px-4 text-[15px] outline-none" />
        {text.trim() && <button type="submit" aria-label="Send" className="press grid h-[42px] w-[42px] flex-none place-items-center rounded-full bg-[var(--brand)] text-white"><Send size={17} /></button>}
      </form>
    </div>
  );
}

function PostCard({ p, me, onChange }: { p: Post; me: Person; onChange: () => void }) {
  const [gone, setGone] = useState(false);
  const say = useToast();
  if (gone) return null;
  const who = p.author.id === me.id ? "You" : first(p.author.name);

  if (p.kind === "arrived" || p.kind === "left" || p.kind === "joined") {
    return (
      <div className="flex items-center gap-3 px-1 py-2">
        <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-white text-[17px]">{p.kind === "joined" ? "👋" : p.kind === "arrived" ? "📍" : "🚶"}</span>
        <p className="min-w-0 flex-1 text-[15px] text-[var(--soft)]"><span className="font-semibold text-[var(--ink)]">{who}</span> {p.kind === "joined" ? p.text : p.kind === "arrived" ? <>arrived at <span className="font-medium text-[var(--brand)]">{p.placeName}</span></> : <>left {p.placeName}</>}</p>
        <span className="flex-none text-[13px] text-[var(--faint)]">{clock(p.createdAt)}</span>
      </div>
    );
  }

  if (p.kind === "sos") {
    return (
      <article className="rounded-[24px] p-4" style={{ background: p.resolvedAt ? "var(--card)" : "var(--sos-soft)" }}>
        <div className="flex items-center gap-3">
          <Avatar p={p.author} size={40} />
          <p className="min-w-0 flex-1 text-[15.5px]"><span className="font-semibold">{who}</span> {p.author.id === me.id ? "sent" : "sent"} an SOS{p.placeName ? ` near ${p.placeName}` : ""}</p>
          <span className="flex-none text-[13px] text-[var(--faint)]">{clock(p.createdAt)}</span>
        </div>
        <p className="mt-2 text-[14.5px] font-medium" style={{ color: p.resolvedAt ? "var(--brand)" : "var(--sos)" }}>{p.resolvedAt ? `Safe since ${clock(p.resolvedAt)}` : "Still open"}</p>
      </article>
    );
  }

  const del = async () => {
    setGone(true);
    await api(`/api/posts/${p.id}`, { method: "DELETE" }).then(() => say("Deleted")).catch(() => setGone(false));
    onChange();
  };

  return (
    <motion.article layout="position" className="overflow-hidden rounded-[26px] bg-white">
      <header className="flex items-center gap-3 px-4 pb-3 pt-4">
        <Avatar p={p.author} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold leading-tight">{who}</span>
          <span className="block text-[13px] text-[var(--faint)]">{ago(p.createdAt)}{p.kind === "checkin" && p.placeName ? ` · ${p.placeName}` : ""}</span>
        </span>
        {p.author.id === me.id && <button type="button" aria-label="Delete" onClick={del} className="press grid h-9 w-9 place-items-center rounded-full text-[var(--faint)] hover:bg-[var(--sunk)]"><Trash2 size={17} /></button>}
      </header>
      {p.kind === "answer" && p.prompt && <p className="mx-4 mb-2 inline-block rounded-full bg-[var(--warm-soft)] px-3 py-1 text-[13px] font-medium text-[#8a4b12]">{p.prompt}</p>}
      {p.kind === "checkin" && (
        <div className="mx-4 mb-3 flex items-center gap-2.5 rounded-[18px] bg-[var(--brand-soft)] px-3.5 py-3">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--brand)] text-[15px] text-white">✓</span>
          <span className="text-[15.5px] font-semibold text-[var(--brand-ink)]">{who === "You" ? "You're" : `${who} is`} okay{p.placeName ? `, at ${p.placeName}` : ""}</span>
        </div>
      )}
      {p.text && <p className="whitespace-pre-wrap px-4 pb-3 text-[16.5px] leading-[1.45]">{p.text}</p>}
      {p.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.photoUrl} alt="" loading="lazy" className="max-h-[560px] w-full bg-[var(--sunk)] object-cover" />
      )}
      {p.kind === "checkin" && p.lat != null && p.lng != null && TOKEN && !p.photoUrl && (
        <a href={`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`} target="_blank" rel="noreferrer" className="block px-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={staticMap(p.lat, p.lng)} alt="Where they checked in" loading="lazy" className="h-[120px] w-full rounded-[16px] object-cover" />
        </a>
      )}
      <div className="px-4 pb-4 pt-3">
        <Reactions p={p} meId={me.id} onChange={onChange} />
        <Comments p={p} me={me} onChange={onChange} />
      </div>
    </motion.article>
  );
}

export function Space({ state, me, onAddMoment, onAnswer, refreshKey }: { state: CircleState; me: Person; onAddMoment: () => void; onAnswer: (prompt: string) => void; refreshKey: number }) {
  const { data, refresh } = usePoll<{ posts: Post[]; prompt: string }>(`/api/circles/${state.circle.id}/posts?k=${refreshKey}`, 15_000);
  const [older, setOlder] = useState<Post[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [end, setEnd] = useState(false);
  const posts = useMemo(() => [...(data?.posts ?? []), ...older.filter((o) => !data?.posts.some((p) => p.id === o.id))], [data, older]);
  const answeredToday = posts.filter((p) => p.kind === "answer" && p.prompt === data?.prompt && new Date(p.createdAt).toDateString() === new Date().toDateString());
  const iAnswered = answeredToday.some((p) => p.author.id === me.id);
  const bottom = useRef<HTMLDivElement>(null);

  const more = async () => {
    const last = posts.at(-1);
    if (!last || loadingMore) return;
    setLoadingMore(true);
    const d = await api<{ posts: Post[] }>(`/api/circles/${state.circle.id}/posts?before=${encodeURIComponent(last.createdAt)}`).catch(() => ({ posts: [] }));
    setOlder((o) => [...o, ...d.posts]);
    if (d.posts.length < 30) setEnd(true);
    setLoadingMore(false);
  };

  const groups: { day: string; items: Post[] }[] = [];
  for (const p of posts) {
    const day = dayLabel(p.createdAt);
    if (groups.at(-1)?.day === day) groups.at(-1)!.items.push(p);
    else groups.push({ day, items: [p] });
  }

  return (
    <div className="scroll h-full">
      <div className="mx-auto max-w-[620px] px-4 pb-32 pt-[max(env(safe-area-inset-top),16px)]">
        <header className="flex items-center justify-between px-1 pb-4 pt-2">
          <div>
            <h1 className="text-[28px] font-semibold tracking-[-0.03em]">Space</h1>
            <p className="text-[14.5px] text-[var(--soft)]">{state.circle.emoji} {state.circle.name}{state.members.length > 1 ? `, just the ${state.members.length} of you` : ", just you for now"}</p>
          </div>
          <div className="flex -space-x-2.5">{state.members.slice(0, 4).map((m) => <Avatar key={m.id} p={m} size={34} ring={2.5} />)}</div>
        </header>

        {data && (
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={spring} className="relative overflow-hidden rounded-[28px] bg-[var(--brand)] p-5 text-white">
            <span className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/[0.06]" />
            <span className="absolute -bottom-16 right-10 h-32 w-32 rounded-full bg-[var(--warm)]/20" />
            <p className="relative text-[13px] font-semibold uppercase tracking-[0.1em] text-white/65">Today&apos;s question</p>
            <p className="relative mt-2 text-[24px] font-semibold leading-[1.2] tracking-[-0.02em]">{data.prompt}</p>
            <div className="relative mt-5 flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2 text-[14px] text-white/75">
                {answeredToday.length > 0 && <span className="flex -space-x-2">{answeredToday.slice(0, 3).map((p) => <Avatar key={p.id} p={p.author} size={26} ring={2} />)}</span>}
                <span className="truncate">{answeredToday.length ? `${answeredToday.length} answered` : "Be the first to answer"}</span>
              </span>
              <button type="button" onClick={() => onAnswer(data.prompt)} className="press flex-none rounded-full bg-white px-5 py-2.5 text-[15px] font-semibold text-[var(--brand-ink)]">{iAnswered ? "Answer again" : "Answer"}</button>
            </div>
          </motion.section>
        )}

        <button type="button" onClick={onAddMoment} className="press mt-3 flex w-full items-center gap-3 rounded-[22px] bg-white p-3.5 text-left">
          <Avatar p={me} size={40} />
          <span className="flex-1 text-[16px] text-[var(--faint)]">Share a moment with the family…</span>
          <span className="grid h-10 w-10 place-items-center rounded-full bg-[var(--brand-soft)] text-[var(--brand)]"><Camera size={19} /></span>
        </button>

        {!data && <div className="grid place-items-center py-16"><Spinner /></div>}
        {data && posts.length <= 1 && (
          <div className="mt-10 px-6 text-center">
            <p className="text-[40px]">🌱</p>
            <p className="mt-2 text-[17px] font-semibold">This is your family&apos;s space</p>
            <p className="mt-1 text-[15px] leading-snug text-[var(--soft)]">Photos, little updates, answers to the day&apos;s question. Arrivals and check-ins show up here on their own.</p>
          </div>
        )}

        <AnimatePresence initial={false}>
          {groups.map((g) => (
            <section key={g.day} className="mt-6">
              <h2 className="mb-2.5 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">{g.day}</h2>
              <div className="space-y-3">
                {g.items.map((p) => <PostCard key={p.id} p={p} me={me} onChange={refresh} />)}
              </div>
            </section>
          ))}
        </AnimatePresence>
        <div ref={bottom} />
        {posts.length >= 30 && !end && <button type="button" onClick={more} className="btn btn-ghost mt-6 w-full">{loadingMore ? <Spinner /> : "Show earlier"}</button>}
        {posts.length > 0 && <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-[13px] text-[var(--faint)]"><MessageCircle size={14} />Only people in {state.circle.name} can see this</p>}
      </div>
    </div>
  );
}
