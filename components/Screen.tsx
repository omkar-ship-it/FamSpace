"use client";

/**
 * Screen time on the website: the ring around someone's face, the card on
 * their profile (tap a day to see it), the snapshot posted in Space, and the
 * sheet to share one. The website only shows it; phones running the app collect it.
 */
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Calculator, Camera, ChevronLeft, ChevronRight, Clock, Contact, Folder, Gamepad2, Globe, Heart, Image as ImageIcon, LayoutGrid, MessageCircle, Music, Phone, Play, Settings, Share2, Smartphone, Users, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { api, first, type Member, type Post } from "./client";
import { Sheet, spring } from "./ui";
import { appLook, catInfo, fixDay, hm, isDark, localDay, ringFill, ZONES, zone, type ScreenDay } from "@/lib/screenKinds";
import type { Snapshot } from "@/lib/screen";

type Latest = { day: string; total: number; approx: boolean } | null | undefined;
type Data = { shared: boolean; share?: boolean; days: ScreenDay[] };

const ICONS: Record<string, LucideIcon> = { Users, Play, Gamepad2, MessageCircle, Music, Globe, BookOpen, LayoutGrid, Phone, Contact, Camera, Image: ImageIcon, Settings, Clock, Calculator, Folder, Heart };
const ease = [0.22, 1, 0.36, 1] as const;

/** Today's numbers, or nothing if the latest day isn't today on this device. */
export const today = (s: Latest) => (s && s.day === localDay() ? s : null);

/** "1h 48m" → "1h48" for the small badge under a face. */
const short = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${m}m`);

/**
 * A coloured ring around a face that draws itself in. Green under 2 h, amber
 * to 4 h, red beyond; full at 6 h. `badge` adds today's time under the face.
 */
export function UsageRing({ screen, size, width = 3, gap = 2, badge = false, children }: { screen: Latest; size: number; width?: number; gap?: number; badge?: boolean; children: React.ReactNode }) {
  const t = today(screen);
  if (!t) return <>{children}</>;
  const outer = size + 2 * (width + gap);
  const r = (outer - width) / 2, c = 2 * Math.PI * r;
  const color = ZONES[zone(t.total)];
  return (
    <span className="relative inline-grid flex-none place-items-center" style={{ width: outer, height: outer }} aria-label={`Screen time today ${hm(t.total, t.approx)}`}>
      <svg width={outer} height={outer} className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx={outer / 2} cy={outer / 2} r={r} fill="none" stroke="rgba(22,32,27,.08)" strokeWidth={width} />
        <motion.circle cx={outer / 2} cy={outer / 2} r={r} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" initial={{ strokeDasharray: `0 ${c}` }} animate={{ strokeDasharray: `${c * ringFill(t.total)} ${c}` }} transition={{ duration: 0.9, ease }} />
      </svg>
      {children}
      {badge && (
        <span className="num absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-1.5 py-[1px] text-[10.5px] font-bold leading-[14px] shadow-[0_1px_4px_rgba(0,0,0,.14)]" style={{ color }}>
          {t.approx ? "~" : ""}{short(t.total)}
        </span>
      )}
    </span>
  );
}

/** An app's own mark (Chrome, WhatsApp…), a system icon (Phone, Camera…), or a coloured initial. */
export function AppIcon({ name, cat, size = 30 }: { name: string; cat: string; size?: number }) {
  const look = appLook(name, cat);
  const dark = isDark(look.color);
  const fg = dark ? "#16201b" : look.color;
  const Icon = look.icon ? ICONS[look.icon] : null;
  return (
    <span className="grid flex-none place-items-center rounded-[9px]" style={{ width: size, height: size, background: dark ? "var(--sunk)" : `${look.color}1c` }} aria-hidden="true">
      {look.brand ? (
        <svg viewBox="0 0 24 24" width={size * 0.56} height={size * 0.56} fill={fg}><path d={look.brand.p} /></svg>
      ) : Icon ? (
        <Icon size={size * 0.56} color={fg} strokeWidth={2.2} />
      ) : (
        <span className="text-[13px] font-bold" style={{ color: fg }}>{look.letter}</span>
      )}
    </span>
  );
}

function CatIcon({ k, size = 13 }: { k: string; size?: number }) {
  const info = catInfo(k);
  const Icon = ICONS[info.icon] ?? LayoutGrid;
  return <Icon size={size} color={info.color} strokeWidth={2.4} aria-hidden="true" />;
}

const usualOf = (days: ScreenDay[], day: string) => {
  const before = days.filter((d) => d.day < day).slice(0, 7);
  return before.length >= 3 ? Math.round(before.reduce((s, d) => s + d.total, 0) / before.length) : null;
};

function Diff({ total, usual }: { total: number; usual: number | null }) {
  if (usual == null || Math.abs(total - usual) < 10) return null;
  const up = total > usual;
  return <span className="whitespace-nowrap rounded-full px-2 py-0.5 text-[12.5px] font-semibold" style={{ color: up ? "#c2410c" : "var(--brand)", background: up ? "#fff1e8" : "var(--brand-soft)" }}>{up ? "↑" : "↓"} {hm(Math.abs(total - usual))} vs usual</span>;
}

const dayName = (d: string) => {
  if (d === localDay()) return "Today";
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (d === localDay(y)) return "Yesterday";
  return new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
};

/** Seven bars that grow in; tap one to see that day. A dashed line marks the usual day. */
function Bars({ bars, usual, selected, onPick }: { bars: { day: string; m: number }[]; usual: number | null; selected?: string; onPick?: (day: string) => void }) {
  const max = Math.max(60, usual ?? 0, ...bars.map((b) => b.m));
  const H = 64;
  return (
    <div className="relative mt-2 flex h-[86px] items-end gap-[6px]">
      {usual != null && <span className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--faint)]/50" style={{ bottom: 22 + (usual / max) * H }} aria-hidden="true" />}
      {bars.map((b, i) => {
        const on = selected ? b.day === selected : i === bars.length - 1;
        const color = ZONES[zone(b.m)];
        const Tag = onPick ? "button" : "span";
        return (
          <Tag key={b.day} {...(onPick ? { type: "button" as const, onClick: () => b.m > 0 && onPick(b.day), "aria-label": `${dayName(b.day)}: ${hm(b.m)}`, "aria-pressed": on } : {})} className={`flex flex-1 flex-col items-center gap-1.5 ${onPick && b.m > 0 ? "cursor-pointer" : ""}`}>
            <motion.span
              className="block w-full rounded-[7px]"
              initial={{ height: 3 }}
              animate={{ height: b.m ? Math.max(4, (b.m / max) * H) : 3, opacity: on ? 1 : b.m ? 0.42 : 1 }}
              transition={{ duration: 0.55, ease, delay: i * 0.03 }}
              style={{ background: b.m ? color : "rgba(22,32,27,.08)" }}
            />
            <span className={`text-[10.5px] ${on ? "font-bold text-[var(--ink)]" : "text-[var(--faint)]"}`}>{"SMTWTFS"[new Date(b.day + "T00:00:00").getDay()]}</span>
          </Tag>
        );
      })}
    </div>
  );
}

/** The top three categories as soft pills in one row; the rest is in the app list. */
function CatBar({ cats }: { cats: { k: string; m: number }[] }) {
  const top = cats.filter((c) => c.m > 0).slice(0, 3);
  if (!top.length) return null;
  return (
    <div className="mt-4 flex gap-1.5 overflow-hidden">
      {top.map((c, i) => (
        <motion.span key={c.k} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: 0.04 * i }} className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap rounded-full py-1 pl-2 pr-2.5 text-[12.5px]" style={{ background: `${catInfo(c.k).color}17` }}>
          <CatIcon k={c.k} size={13} />
          <span className="truncate text-[var(--soft)]">{catInfo(c.k).label}</span>
          <b className="num font-semibold text-[var(--ink)]">{hm(c.m)}</b>
        </motion.span>
      ))}
    </div>
  );
}

function Apps({ apps }: { apps: { n: string; c: string; m: number }[] }) {
  const max = apps[0]?.m || 1;
  return (
    <ul className="mt-4 space-y-2.5">
      {apps.slice(0, 5).map((a, i) => (
        <li key={a.n} className="flex items-center gap-3 text-[14px]">
          <AppIcon name={a.n} cat={a.c} />
          <span className="w-[104px] truncate font-medium">{a.n}</span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--sunk)]"><motion.span className="block h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${(a.m / max) * 100}%` }} transition={{ duration: 0.6, ease, delay: 0.04 * i }} style={{ background: barColor(a.n, a.c) }} /></span>
          <span className="num w-[54px] text-right text-[13px] font-medium text-[var(--soft)]">{hm(a.m)}</span>
        </li>
      ))}
    </ul>
  );
}

/** An app's strip in its own colour (near-black brands in the brand green). */
const barColor = (n: string, c: string) => { const col = appLook(n, c).color; return isDark(col) ? "#1d5a45" : col; };

/** Opened profiles show at once; the numbers refresh behind them. */
const cache = new Map<string, Data>();

/** The screen-time card on someone's profile. Tap a bar for that day; ‹ for the week before. */
export function ScreenCard({ m, mine, circleId }: { m: Member; mine: boolean; circleId: string }) {
  const [data, setData] = useState<Data | null>(() => cache.get(m.id) ?? null);
  const [sharing, setSharing] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [weekBack, setWeekBack] = useState(0);
  useEffect(() => {
    let live = true;
    api<Data>(`/api/screen-time?user=${m.id}`)
      .then((d) => { cache.set(m.id, d); if (live) setData(d); })
      .catch(() => live && setData((x) => x ?? { shared: false, days: [] }));
    return () => { live = false; };
  }, [m.id]);
  if (!data) return <div className="mt-6 h-[150px] animate-pulse rounded-[22px] bg-white/70" />;
  if (!data.shared || !data.days.length) {
    return (
      <div className="mt-6 flex items-center gap-3 rounded-[22px] border border-dashed border-[var(--line)] px-4 py-4 text-left">
        <Smartphone size={22} className="flex-none text-[var(--faint)]" />
        <p className="text-[14px] leading-snug text-[var(--soft)]">{mine ? "Turn on screen time in the FamCircle app on your phone. You choose whether your family sees it." : `${first(m.name)} hasn't shared screen time yet.`}</p>
      </div>
    );
  }
  const days = data.days.map(fixDay);
  const by = new Map(days.map((d) => [d.day, d]));
  const end = new Date(); end.setDate(end.getDate() - 7 * weekBack);
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(end); d.setDate(d.getDate() - 6 + i); const k = localDay(d); return { day: k, m: by.get(k)?.total ?? 0 }; });
  const fallback = [...week].reverse().find((b) => b.m > 0)?.day;
  const sel = picked && week.some((b) => b.day === picked && b.m > 0) ? picked : fallback;
  const shown = sel ? by.get(sel)! : null;
  const usual = shown ? usualOf(days, shown.day) : null;
  const facts = shown ? [shown.longest ? `Longest stretch ${hm(shown.longest)}` : null, shown.pickups ? `${shown.pickups} pickups` : null, shown.late ? `${hm(shown.late)} after 11 pm` : null].filter(Boolean) : [];
  const older = days.some((d) => d.day < week[0].day);
  const weekTotal = week.reduce((s, b) => s + b.m, 0), weekDays = week.filter((b) => b.m > 0).length;
  return (
    <section className="mt-6 rounded-[22px] bg-white p-4 text-left ring-1 ring-[rgba(22,32,27,.06)]">
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold">Screen time</h3>
        <span className="flex items-center gap-0.5 text-[12.5px] text-[var(--faint)]">
          <button type="button" aria-label="Week before" disabled={!older} onClick={() => { setWeekBack(weekBack + 1); setPicked(null); }} className="press grid h-7 w-7 place-items-center rounded-full hover:bg-[var(--sunk)] disabled:opacity-25"><ChevronLeft size={17} /></button>
          <span className="min-w-[62px] text-center font-medium">{weekBack ? "Last week" : "This week"}</span>
          <button type="button" aria-label="Week after" disabled={!weekBack} onClick={() => { setWeekBack(weekBack - 1); setPicked(null); }} className="press grid h-7 w-7 place-items-center rounded-full hover:bg-[var(--sunk)] disabled:opacity-25"><ChevronRight size={17} /></button>
        </span>
      </header>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={shown?.day ?? "none"} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
          {shown ? (
            <>
              <p className="mt-1 text-[12.5px] font-medium text-[var(--faint)]">{dayName(shown.day)}{shown.approx ? " · iPhone, approximate" : ""}</p>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="num text-[28px] font-bold tracking-[-0.02em]" style={{ color: ZONES[zone(shown.total)] }}>{hm(shown.total, shown.approx)}</span><Diff total={shown.total} usual={usual} /></p>
            </>
          ) : (
            <p className="mt-2 text-[14px] text-[var(--soft)]">Nothing recorded this week.</p>
          )}
        </motion.div>
      </AnimatePresence>
      <Bars bars={week} usual={usual} selected={sel} onPick={setPicked} />
      {weekDays > 1 && <p className="mt-1 text-center text-[11.5px] text-[var(--faint)]">{hm(Math.round(weekTotal / weekDays))} a day on average · tap a day</p>}
      {shown && (
        <div key={shown.day}>
          {shown.cats && <CatBar cats={shown.cats} />}
          {shown.apps ? <Apps apps={shown.apps} /> : shown.approx ? <p className="mt-3 text-[12.5px] text-[var(--faint)]">App details stay on {mine ? "your" : `${first(m.name)}'s`} iPhone. Apple doesn&apos;t let apps share them.</p> : null}
          {facts.length > 0 && <p className="mt-3.5 border-t border-[var(--line)] pt-2.5 text-[12.5px] text-[var(--soft)]">{facts.join(" · ")}</p>}
        </div>
      )}
      {mine && (
        <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 border-t border-[var(--line)] pt-3 text-[14px]">
          <span><span className="block font-medium">Show to my family</span><span className="block text-[12.5px] text-[var(--faint)]">{data.share ? "Everyone in your circles sees your ring and this card" : "Only you can see this. Turn on to share it."}</span></span>
          <Toggle on={data.share === true} onChange={async (share) => { const next = { ...data, share }; setData(next); cache.set(m.id, next); await api("/api/me", { method: "PATCH", body: { screenShare: share } }).catch(() => setData(data)); }} />
        </label>
      )}
      {mine && <button type="button" onClick={() => setSharing(true)} className="press mt-3 flex w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--brand-soft)] py-2.5 text-[14.5px] font-semibold text-[var(--brand-ink)]"><Share2 size={16} />Share to Space</button>}
      {mine && <ShareScreenSheet open={sharing} onClose={() => setSharing(false)} circleId={circleId} days={days} />}
    </section>
  );
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="relative h-[30px] w-[50px] flex-none rounded-full transition-colors" style={{ background: on ? "var(--brand)" : "var(--line)" }}>
      <motion.span className="absolute top-[3px] h-6 w-6 rounded-full bg-white shadow" animate={{ left: on ? 23 : 3 }} transition={spring} />
    </button>
  );
}

/** Freezes a snapshot (today, yesterday or the week) into a Space post. */
export function ShareScreenSheet({ open, onClose, circleId, days, onPosted }: { open: boolean; onClose: () => void; circleId: string; days: ScreenDay[]; onPosted?: () => void }) {
  const [range, setRange] = useState<"today" | "yesterday" | "week">("today");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const snap = preview(days, range);
  const post = async () => {
    setBusy(true); setErr(null);
    try {
      await api(`/api/circles/${circleId}/posts`, { body: { kind: "screen", range, today: localDay(), text } });
      setText(""); onClose(); onPosted?.();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Share your screen time">
      <div className="px-5 pb-5">
        <div className="flex gap-2">
          {(["today", "yesterday", "week"] as const).map((r) => (
            <button key={r} type="button" onClick={() => setRange(r)} className="press flex-1 rounded-full py-2 text-[14px] font-semibold transition-colors" style={{ background: range === r ? "var(--brand)" : "var(--sunk)", color: range === r ? "#fff" : "var(--ink)" }}>{r === "today" ? "Today so far" : r === "yesterday" ? "Yesterday" : "This week"}</button>
          ))}
        </div>
        <div className="mt-4">{snap ? <SnapshotCard s={snap} /> : <p className="rounded-[18px] bg-white p-4 text-[14px] text-[var(--soft)]">Nothing for {range === "week" ? "this week" : range} yet.</p>}</div>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="Add a note (optional)" className="mt-4 w-full rounded-[14px] bg-white px-4 py-3 text-[15px] outline-none ring-1 ring-[var(--line)]" />
        {err && <p className="mt-2 text-[13.5px] text-[var(--sos)]">{err}</p>}
        <button type="button" disabled={!snap || busy} onClick={post} className="btn btn-primary mt-4 w-full">{busy ? "Posting…" : "Post to Space"}</button>
      </div>
    </Sheet>
  );
}

/** What the post will look like, worked out the same way the server does. */
function preview(days: ScreenDay[], range: "today" | "yesterday" | "week"): Snapshot | null {
  const prev = (d: string, n: number) => { const x = new Date(d + "T00:00:00"); x.setDate(x.getDate() - n); return localDay(x); };
  const target = range === "yesterday" ? prev(localDay(), 1) : localDay();
  const week = Array.from({ length: 7 }, (_, i) => prev(target, 6 - i));
  const by = new Map(days.map((d) => [d.day, d]));
  const bars = week.map((day) => ({ day, m: by.get(day)?.total ?? 0 }));
  if (range === "week") {
    const inWeek = week.map((d) => by.get(d)).filter((d): d is ScreenDay => Boolean(d));
    if (!inWeek.length) return null;
    const total = inWeek.reduce((s, d) => s + d.total, 0);
    return { range, day: target, total, avg: Math.round(total / inWeek.length), usual: null, cats: null, apps: null, bars, pickups: null, longest: null, approx: inWeek.some((d) => d.approx) };
  }
  const d = by.get(target);
  return d ? { range, day: target, total: d.total, avg: null, usual: usualOf(days, target), cats: d.cats, apps: d.apps?.slice(0, 3) ?? null, bars, pickups: d.pickups, longest: d.longest, approx: d.approx } : null;
}

/** The snapshot itself, in a post or a preview. */
export function SnapshotCard({ s: raw }: { s: Snapshot }) {
  const s = fixDay(raw);
  const shown = s.range === "week" ? s.avg ?? s.total : s.total;
  const r = 15, c = 2 * Math.PI * r;
  return (
    <div className="mt-3 rounded-[18px] bg-[var(--sunk)] p-3.5">
      <div className="flex items-center gap-3">
        <svg width="40" height="40" className="flex-none -rotate-90" aria-hidden="true">
          <circle cx="20" cy="20" r={r} fill="none" stroke="rgba(22,32,27,.1)" strokeWidth="4.5" />
          <motion.circle cx="20" cy="20" r={r} fill="none" stroke={ZONES[zone(shown)]} strokeWidth="4.5" strokeLinecap="round" initial={{ strokeDasharray: `0 ${c}` }} animate={{ strokeDasharray: `${c * ringFill(shown)} ${c}` }} transition={{ duration: 0.9, ease }} />
        </svg>
        <div className="min-w-0 flex-1">
          <p className="num text-[21px] font-bold leading-tight tracking-[-0.02em]">{hm(s.total, s.approx)}</p>
          <p className="text-[12.5px] text-[var(--soft)]">{s.range === "week" ? `this week · ${hm(s.avg ?? 0)} a day` : s.range === "yesterday" ? "yesterday" : "today so far"}</p>
        </div>
        {s.usual != null && s.range !== "week" && <Diff total={s.total} usual={s.usual} />}
      </div>
      {s.cats && <CatBar cats={s.cats} />}
      {s.apps && (
        <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[13px] text-[var(--soft)]">
          {s.apps.slice(0, 3).map((a) => <span key={a.n} className="inline-flex items-center gap-1.5"><AppIcon name={a.n} cat={a.c} size={20} />{a.n} <b className="num font-semibold text-[var(--ink)]">{hm(a.m)}</b></span>)}
        </p>
      )}
      <Bars bars={s.bars} usual={null} />
    </div>
  );
}

export const screenSnap = (p: Post) => (p.kind === "screen" && p.data ? (p.data as Snapshot) : null);
