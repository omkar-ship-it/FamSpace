"use client";

/**
 * Screen time on the website: the ring around someone's face, the card on
 * their profile, the snapshot posted in Space, and the sheet to share one.
 * The website only shows it; phones running the app collect it.
 */
import { useEffect, useState } from "react";
import { Share2, Smartphone } from "lucide-react";
import { api, first, type Member, type Post } from "./client";
import { Sheet } from "./ui";
import { catInfo, hm, localDay, ringFill, ZONES, zone, type ScreenDay } from "@/lib/screenKinds";
import type { Snapshot } from "@/lib/screen";

type Latest = { day: string; total: number; approx: boolean } | null | undefined;

/** Today's numbers, or nothing if the latest day isn't today on this device. */
export const today = (s: Latest) => (s && s.day === localDay() ? s : null);

/** A coloured ring around a face. Green under 2 h, amber to 4 h, red beyond; full at 6 h. */
export function UsageRing({ screen, size, width = 3, gap = 2, children }: { screen: Latest; size: number; width?: number; gap?: number; children: React.ReactNode }) {
  const t = today(screen);
  if (!t) return <>{children}</>;
  const outer = size + 2 * (width + gap);
  const r = (outer - width) / 2, c = 2 * Math.PI * r;
  return (
    <span className="relative inline-grid flex-none place-items-center" style={{ width: outer, height: outer }} aria-label={`Screen time today ${hm(t.total, t.approx)}`}>
      <svg width={outer} height={outer} className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx={outer / 2} cy={outer / 2} r={r} fill="none" stroke="rgba(22,32,27,.09)" strokeWidth={width} />
        <circle cx={outer / 2} cy={outer / 2} r={r} fill="none" stroke={ZONES[zone(t.total)]} strokeWidth={width} strokeLinecap="round" strokeDasharray={`${c * ringFill(t.total)} ${c}`} />
      </svg>
      {children}
    </span>
  );
}

const usualOf = (days: ScreenDay[], day: string) => {
  const before = days.filter((d) => d.day < day).slice(0, 7);
  return before.length >= 3 ? Math.round(before.reduce((s, d) => s + d.total, 0) / before.length) : null;
};

function Diff({ total, usual }: { total: number; usual: number | null }) {
  if (usual == null || Math.abs(total - usual) < 10) return null;
  const up = total > usual;
  return <span className="text-[13px] font-medium" style={{ color: up ? "#b4532a" : "var(--brand)" }}>{up ? "↑" : "↓"} {hm(Math.abs(total - usual))} vs usual</span>;
}

/** Seven bars, the last one darker, with a dashed line at the usual day. */
function Bars({ bars, usual }: { bars: { day: string; m: number }[]; usual: number | null }) {
  const max = Math.max(60, usual ?? 0, ...bars.map((b) => b.m));
  return (
    <div className="relative mt-1 flex h-[76px] items-end gap-[7px]">
      {usual != null && <span className="absolute inset-x-0 border-t border-dashed border-[var(--faint)]/60" style={{ bottom: `${(usual / max) * 100}%` }} aria-hidden="true" />}
      {bars.map((b, i) => (
        <span key={b.day} className="flex flex-1 flex-col items-center gap-1">
          <span className="w-full rounded-[6px]" style={{ height: `${Math.max(3, (b.m / max) * 62)}px`, background: i === bars.length - 1 ? ZONES[zone(b.m)] : "rgba(22,32,27,.14)" }} title={`${b.day}: ${hm(b.m)}`} />
          <span className="text-[10.5px] text-[var(--faint)]">{"SMTWTFS"[new Date(b.day + "T00:00:00").getDay()]}</span>
        </span>
      ))}
    </div>
  );
}

function CatBar({ cats }: { cats: { k: string; m: number }[] }) {
  const sum = cats.reduce((s, c) => s + c.m, 0) || 1;
  return (
    <>
      <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-[var(--sunk)]">
        {cats.map((c) => <span key={c.k} style={{ width: `${(c.m / sum) * 100}%`, background: catInfo(c.k).color }} />)}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-[var(--soft)]">
        {cats.slice(0, 4).map((c) => <span key={c.k} className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: catInfo(c.k).color }} />{catInfo(c.k).label} {hm(c.m)}</span>)}
      </p>
    </>
  );
}

function Apps({ apps }: { apps: { n: string; c: string; m: number }[] }) {
  const max = apps[0]?.m || 1;
  return (
    <ul className="mt-3 space-y-2">
      {apps.slice(0, 5).map((a) => (
        <li key={a.n} className="flex items-center gap-2.5 text-[14px]">
          <span className="grid h-7 w-7 flex-none place-items-center rounded-[9px] text-[14px]" style={{ background: catInfo(a.c).color + "22" }}>{catInfo(a.c).emoji}</span>
          <span className="w-[110px] truncate font-medium">{a.n}</span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--sunk)]"><span className="block h-full rounded-full" style={{ width: `${(a.m / max) * 100}%`, background: catInfo(a.c).color }} /></span>
          <span className="num w-[58px] text-right text-[13px] text-[var(--soft)]">{hm(a.m)}</span>
        </li>
      ))}
    </ul>
  );
}

/** The screen-time card on someone's profile. */
export function ScreenCard({ m, mine, circleId }: { m: Member; mine: boolean; circleId: string }) {
  const [data, setData] = useState<{ shared: boolean; share?: boolean; days: ScreenDay[] } | null>(null);
  const [sharing, setSharing] = useState<"open" | null>(null);
  useEffect(() => {
    let live = true;
    api<{ shared: boolean; share?: boolean; days: ScreenDay[] }>(`/api/screen-time?user=${m.id}`).then((d) => live && setData(d)).catch(() => live && setData({ shared: false, days: [] }));
    return () => { live = false; };
  }, [m.id]);
  if (!data) return <div className="mt-6 h-[120px] animate-pulse rounded-[22px] bg-white/70" />;
  const t = data.days.find((d) => d.day === localDay());
  if (!data.shared || !data.days.length) {
    return (
      <div className="mt-6 flex items-center gap-3 rounded-[22px] border border-dashed border-[var(--line)] px-4 py-4 text-left">
        <Smartphone size={22} className="flex-none text-[var(--faint)]" />
        <p className="text-[14px] leading-snug text-[var(--soft)]">{mine ? "Turn on screen time in the FamCircle app on your phone. You choose whether your family sees it." : `${first(m.name)} hasn't shared screen time yet.`}</p>
      </div>
    );
  }
  const shown = t ?? data.days[0];
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); const k = localDay(d); return { day: k, m: data.days.find((x) => x.day === k)?.total ?? 0 }; });
  const usual = usualOf(data.days, shown.day);
  const facts = [shown.longest ? `Longest stretch ${hm(shown.longest)}` : null, shown.pickups ? `${shown.pickups} pickups` : null, shown.late ? `${hm(shown.late)} after 11 pm` : null].filter(Boolean);
  return (
    <section className="mt-6 rounded-[22px] bg-white p-4 text-left ring-1 ring-[rgba(22,32,27,.06)]">
      <header className="flex items-baseline justify-between">
        <h3 className="text-[15px] font-semibold">Screen time</h3>
        <span className="text-[12.5px] text-[var(--faint)]">{t ? "Today" : "Latest"}{shown.approx ? " · iPhone, approximate" : ""}</span>
      </header>
      <p className="mt-1 flex items-baseline gap-2"><span className="num text-[26px] font-bold tracking-[-0.02em]" style={{ color: ZONES[zone(shown.total)] }}>{hm(shown.total, shown.approx)}</span><Diff total={shown.total} usual={usual} /></p>
      <Bars bars={week} usual={usual} />
      {shown.cats && <CatBar cats={shown.cats} />}
      {shown.apps ? <Apps apps={shown.apps} /> : shown.approx ? <p className="mt-3 text-[12.5px] text-[var(--faint)]">App details stay on {mine ? "your" : `${first(m.name)}'s`} iPhone. Apple doesn&apos;t let apps share them.</p> : null}
      {facts.length > 0 && <p className="mt-3 border-t border-[var(--line)] pt-2.5 text-[12.5px] text-[var(--soft)]">{facts.join(" · ")}</p>}
      {mine && (
        <label className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3 text-[14px]">
          <span><span className="block font-medium">Show to my family</span><span className="block text-[12.5px] text-[var(--faint)]">{data.share ? "Everyone in your circles sees your ring and this card" : "Only you can see this. Turn on to share it."}</span></span>
          <input type="checkbox" className="h-5 w-5 accent-[var(--brand)]" checked={data.share === true} onChange={async (e) => { const share = e.target.checked; setData({ ...data, share }); await api("/api/me", { method: "PATCH", body: { screenShare: share } }).catch(() => setData({ ...data })); }} />
        </label>
      )}
      {mine && <button type="button" onClick={() => setSharing("open")} className="press mt-3 flex w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--brand-soft)] py-2.5 text-[14.5px] font-semibold text-[var(--brand-ink)]"><Share2 size={16} />Share to Space</button>}
      {mine && <ShareScreenSheet open={sharing === "open"} onClose={() => setSharing(null)} circleId={circleId} days={data.days} />}
    </section>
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
            <button key={r} type="button" onClick={() => setRange(r)} className="press flex-1 rounded-full py-2 text-[14px] font-semibold" style={{ background: range === r ? "var(--brand)" : "var(--sunk)", color: range === r ? "#fff" : "var(--ink)" }}>{r === "today" ? "Today so far" : r === "yesterday" ? "Yesterday" : "This week"}</button>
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
export function SnapshotCard({ s }: { s: Snapshot }) {
  const shown = s.range === "week" ? s.avg ?? s.total : s.total;
  const r = 15, c = 2 * Math.PI * r;
  return (
    <div className="mt-3 rounded-[18px] bg-[var(--sunk)] p-3.5">
      <div className="flex items-center gap-3">
        <svg width="40" height="40" className="-rotate-90 flex-none" aria-hidden="true">
          <circle cx="20" cy="20" r={r} fill="none" stroke="rgba(22,32,27,.1)" strokeWidth="4.5" />
          <circle cx="20" cy="20" r={r} fill="none" stroke={ZONES[zone(shown)]} strokeWidth="4.5" strokeLinecap="round" strokeDasharray={`${c * ringFill(shown)} ${c}`} />
        </svg>
        <div className="min-w-0 flex-1">
          <p className="num text-[21px] font-bold leading-tight tracking-[-0.02em]">{hm(s.total, s.approx)}</p>
          <p className="text-[12.5px] text-[var(--soft)]">{s.range === "week" ? `this week · ${hm(s.avg ?? 0)} a day` : s.range === "yesterday" ? "yesterday" : "today so far"}</p>
        </div>
        {s.usual != null && s.range !== "week" && <Diff total={s.total} usual={s.usual} />}
      </div>
      {s.cats && <CatBar cats={s.cats} />}
      {s.apps && <p className="mt-2 text-[13px] text-[var(--soft)]">{s.apps.slice(0, 3).map((a) => `${catInfo(a.c).emoji} ${a.n} ${hm(a.m)}`).join(" · ")}</p>}
      <Bars bars={s.bars} usual={null} />
    </div>
  );
}

export const screenSnap = (p: Post) => (p.kind === "screen" && p.data ? (p.data as Snapshot) : null);
