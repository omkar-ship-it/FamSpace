/**
 * Screen time on the server: checks what phones send, reads it back for the
 * people who can see it, and freezes a snapshot for a Space post.
 */
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db } from "./db";
import { memberships, screenTime } from "./db/schema";
import { CATS, fixDay, PKG, type ScreenDay } from "./screenKinds";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const mins = (v: unknown, max = 1440) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : null);
const cat = (v: unknown) => (typeof v === "string" && (CATS as readonly string[]).includes(v) ? v : "other");

/** One day as a phone sent it, cleaned up. Null if it doesn't make sense. */
export function cleanDay(raw: unknown): Omit<ScreenDay, "updatedAt"> | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  if (typeof d.day !== "string" || !DAY.test(d.day)) return null;
  const total = mins(d.total);
  if (total === null) return null;
  const cats = Array.isArray(d.cats)
    ? d.cats.slice(0, 12).map((c) => ({ k: cat((c as { k?: unknown }).k), m: mins((c as { m?: unknown }).m) ?? 0 })).filter((c) => c.m > 0)
    : null;
  const apps = Array.isArray(d.apps)
    ? d.apps
        .slice(0, 12)
        .map((a) => {
          const x = a as { n?: unknown; c?: unknown; m?: unknown; p?: unknown };
          const p = typeof x.p === "string" && x.p.length <= 150 && PKG.test(x.p) ? x.p : undefined;
          return { n: typeof x.n === "string" ? x.n.trim().slice(0, 40) : "", c: cat(x.c), m: mins(x.m) ?? 0, ...(p ? { p } : {}) };
        })
        .filter((a) => a.n && a.m > 0)
    : null;
  return fixDay({
    day: d.day,
    total,
    cats: cats?.length ? cats : null,
    apps: apps?.length ? apps : null,
    pickups: mins(d.pickups, 5000),
    longest: mins(d.longest),
    late: mins(d.late, 600),
    approx: d.approx === true,
  });
}

/**
 * Whether `viewer` may see `target`'s screen time: themselves, or someone who shares it
 * with a circle they're both in (with `circleId`, that circle in particular).
 */
export async function canSee(viewer: string, target: string, circleId?: string | null) {
  if (viewer === target) return true;
  const mine = await db.select({ c: memberships.circleId }).from(memberships).where(eq(memberships.userId, viewer));
  const common = mine.map((m) => m.c).filter((c) => !circleId || c === circleId);
  if (!common.length) return false;
  const [both] = await db
    .select({ c: memberships.circleId })
    .from(memberships)
    .where(and(eq(memberships.userId, target), eq(memberships.screenShare, true), inArray(memberships.circleId, common)))
    .limit(1);
  return Boolean(both);
}

/** Your own switch for one circle. */
export async function sharesWith(userId: string, circleId: string) {
  const [m] = await db.select({ s: memberships.screenShare }).from(memberships).where(and(eq(memberships.userId, userId), eq(memberships.circleId, circleId))).limit(1);
  return m?.s ?? false;
}

/** The last two weeks for one person, newest first. */
export async function recentDays(userId: string): Promise<ScreenDay[]> {
  const since = new Date(Date.now() - 15 * 864e5).toISOString().slice(0, 10);
  const rows = await db.select().from(screenTime).where(and(eq(screenTime.userId, userId), gte(screenTime.day, since))).orderBy(desc(screenTime.day)).limit(15);
  return rows.map((r) => ({ day: r.day, total: r.total, cats: r.cats, apps: r.apps, pickups: r.pickups, longest: r.longest, late: r.late, approx: r.approx, updatedAt: r.updatedAt.toISOString(), platform: r.platform }));
}

/** Each person's latest day, for the rings on the map and profile. */
export async function latestFor(userIds: string[]) {
  if (!userIds.length) return new Map<string, { day: string; total: number; approx: boolean; updatedAt: Date }>();
  const since = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  const rows = await db
    .select({ userId: screenTime.userId, day: screenTime.day, total: screenTime.total, approx: screenTime.approx, updatedAt: screenTime.updatedAt })
    .from(screenTime)
    .where(and(inArray(screenTime.userId, userIds), gte(screenTime.day, since)))
    .orderBy(desc(screenTime.day));
  const out = new Map<string, { day: string; total: number; approx: boolean; updatedAt: Date }>();
  for (const r of rows) if (!out.has(r.userId)) out.set(r.userId, r);
  return out;
}

export type Snapshot = {
  /** When the numbers were last sent by the phone. */
  updatedAt?: string;
  range: "today" | "yesterday" | "week";
  /** The phone's own date (today/yesterday) or the last day of the week. */
  day: string;
  total: number;
  /** Week only: average per day with data. */
  avg: number | null;
  /** The person's usual day (average of the days before), for "↓ 1h vs usual". */
  usual: number | null;
  cats: { k: string; m: number }[] | null;
  apps: { n: string; c: string; m: number; p?: string }[] | null;
  bars: { day: string; m: number }[];
  pickups: number | null;
  longest: number | null;
  approx: boolean;
};

const add = <T extends { m: number }>(lists: (T[] | null)[], key: (x: T) => string) => {
  const sum = new Map<string, T>();
  for (const l of lists) for (const x of l ?? []) {
    const k = key(x), had = sum.get(k);
    sum.set(k, had ? { ...had, m: had.m + x.m } : { ...x });
  }
  return [...sum.values()].sort((a, b) => b.m - a.m);
};

/** Freezes the numbers for a Space post. `today` is the phone's date, so "yesterday" is the day before it. */
export function snapshot(days: ScreenDay[], range: Snapshot["range"], today: string): Snapshot | null {
  const prev = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") - n * 864e5).toISOString().slice(0, 10);
  const target = range === "yesterday" ? prev(today, 1) : today;
  const week = Array.from({ length: 7 }, (_, i) => prev(target, 6 - i));
  const by = new Map(days.map((d) => [d.day, d]));
  const bars = week.map((day) => ({ day, m: by.get(day)?.total ?? 0 }));
  const before = days.filter((d) => d.day < (range === "week" ? week[0] : target) && d.day >= prev(target, 13)).slice(0, 7);
  const usual = before.length >= 3 ? Math.round(before.reduce((s, d) => s + d.total, 0) / before.length) : null;
  if (range === "week") {
    const inWeek = week.map((d) => by.get(d)).filter((d): d is ScreenDay => Boolean(d));
    if (!inWeek.length) return null;
    const total = inWeek.reduce((s, d) => s + d.total, 0);
    return {
      range,
      day: target,
      total,
      avg: Math.round(total / inWeek.length),
      usual,
      cats: inWeek.some((d) => d.cats) ? add(inWeek.map((d) => d.cats), (c) => c.k) : null,
      apps: inWeek.some((d) => d.apps) ? add(inWeek.map((d) => d.apps), (a) => a.n).slice(0, 5) : null,
      bars,
      pickups: null,
      longest: Math.max(0, ...inWeek.map((d) => d.longest ?? 0)) || null,
      approx: inWeek.some((d) => d.approx),
    };
  }
  const d = by.get(target);
  if (!d) return null;
  return { range, day: target, total: d.total, avg: null, usual, cats: d.cats, apps: d.apps?.slice(0, 5) ?? null, bars, pickups: d.pickups, longest: d.longest, approx: d.approx, updatedAt: d.updatedAt };
}

/**
 * Everyone in a circle whose screen time `viewer` may see there (those sharing with
 * this circle, and the viewer), last two weeks each, in one query. Lets the app show
 * a card the moment someone is tapped.
 */
export async function circleDays(circleId: string, viewer: string) {
  const ms = await db.select({ userId: memberships.userId, share: memberships.screenShare }).from(memberships).where(eq(memberships.circleId, circleId));
  const ids = ms.filter((m) => m.share || m.userId === viewer).map((m) => m.userId);
  const out: Record<string, { shared: true; share?: boolean; days: ScreenDay[] }> = {};
  for (const id of ids) out[id] = { shared: true, days: [], ...(id === viewer ? { share: ms.find((m) => m.userId === viewer)?.share ?? false } : {}) };
  if (!ids.length) return out;
  const since = new Date(Date.now() - 15 * 864e5).toISOString().slice(0, 10);
  const rows = await db.select().from(screenTime).where(and(inArray(screenTime.userId, ids), gte(screenTime.day, since))).orderBy(desc(screenTime.day));
  for (const r of rows) out[r.userId].days.push({ day: r.day, total: r.total, cats: r.cats, apps: r.apps, pickups: r.pickups, longest: r.longest, late: r.late, approx: r.approx, updatedAt: r.updatedAt.toISOString(), platform: r.platform });
  return out;
}
