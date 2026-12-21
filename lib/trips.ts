/**
 * Drives. The phone records a drive (points every few seconds while it moves
 * faster than about 25 km/h) and sends it when it ends. Here we check it, work
 * out distance, time and top speed, name the ends (a saved place, or the area),
 * keep it two weeks, and tell circles that asked when it was too fast.
 */
import { and, desc, eq, gte, inArray, lt } from "drizzle-orm";
import { db } from "./db";
import { circles, memberships, places, posts, trips, users } from "./db/schema";
import { distance } from "./geo";
import { pushCircle } from "./push";
import { firstName } from "./people";

export type Point = [number, number, number, number]; // lat, lng, km/h, seconds from start

const KEEP_DAYS = 14;
/** Shorter than this isn't a drive: a fast walk, a lift in a car park, a GPS jump. */
const MIN_METRES = 800, MIN_SECONDS = 120;

/** Points as the phone sent them: [lat, lng, km/h, unix ms]. Checked, sorted, deduplicated. */
export function cleanPoints(raw: unknown): { pts: Point[]; start: number } | null {
  if (!Array.isArray(raw)) return null;
  const ok = raw
    .slice(0, 5000)
    .filter((p): p is number[] => Array.isArray(p) && p.length >= 4 && p.slice(0, 4).every((x) => typeof x === "number" && Number.isFinite(x)))
    .filter((p) => Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 && p[2] >= 0 && p[2] < 400 && p[3] > 1.5e12)
    .sort((a, b) => a[3] - b[3]);
  if (ok.length < 3) return null;
  const start = ok[0][3];
  const pts: Point[] = [];
  for (const p of ok) {
    const prev = pts.at(-1);
    const t = Math.round((p[3] - start) / 1000);
    if (prev && t <= prev[3]) continue;
    // A jump faster than ~250 km/h between two points is a bad fix: skip it.
    if (prev && distance({ lat: prev[0], lng: prev[1] }, { lat: p[0], lng: p[1] }) / Math.max(1, t - prev[3]) > 70) continue;
    pts.push([round(p[0], 6), round(p[1], 6), Math.round(p[2]), t]);
  }
  return pts.length >= 3 ? { pts, start } : null;
}

const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

/** Metres along the route. */
export function routeLength(pts: Point[]) {
  let m = 0;
  for (let i = 1; i < pts.length; i++) m += distance({ lat: pts[i - 1][0], lng: pts[i - 1][1] }, { lat: pts[i][0], lng: pts[i][1] });
  return Math.round(m);
}

/**
 * Top speed that held for more than a moment: the highest of the speeds smoothed
 * over three points, so one wild reading doesn't count.
 */
export function topSpeed(pts: Point[]) {
  let top = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const s = [pts[i - 1][2], pts[i][2], pts[i + 1][2]].sort((a, b) => a - b)[1];
    top = Math.max(top, s);
  }
  return Math.min(250, Math.round(top || Math.max(...pts.map((p) => p[2]))));
}

/** Seconds spent above `limit` km/h. */
export function secondsOver(pts: Point[], limit: number) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) if (pts[i][2] > limit && pts[i - 1][2] > limit) s += pts[i][3] - pts[i - 1][3];
  return s;
}

/** Enough points for a smooth line on a map, no more: one every ~40 m, at most 400. */
export function simplify(pts: Point[]) {
  const out: Point[] = [pts[0]];
  for (const p of pts.slice(1, -1)) {
    const last = out.at(-1)!;
    if (distance({ lat: last[0], lng: last[1] }, { lat: p[0], lng: p[1] }) >= 40) out.push(p);
  }
  out.push(pts.at(-1)!);
  if (out.length <= 400) return out;
  const step = out.length / 400;
  return Array.from({ length: 400 }, (_, i) => out[Math.min(out.length - 1, Math.round(i * step))]);
}

/** The area around a point, from Mapbox ("Kukatpally, Hyderabad"), or null. */
async function areaName(lat: number, lng: number): Promise<string | null> {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  if (!token) return null;
  try {
    const r = await fetch(`https://api.mapbox.com/search/geocode/v6/reverse?longitude=${lng}&latitude=${lat}&types=neighborhood,locality,place&language=en&access_token=${token}`, { headers: { referer: "https://www.famcircle.in/" }, signal: AbortSignal.timeout(4000) });
    const f = (await r.json()).features?.[0]?.properties;
    if (!f) return null;
    const ctx = f.context ?? {};
    return ctx.neighborhood?.name ?? ctx.locality?.name ?? f.name ?? ctx.place?.name ?? null;
  } catch {
    return null;
  }
}

/** A saved place (in any of the driver's circles) the point is in, or null. */
function placeAt(all: (typeof places.$inferSelect)[], lat: number, lng: number) {
  return all.find((p) => distance({ lat, lng }, p) <= Math.max(p.radius, 50) + 60) ?? null;
}

/** Saves a finished drive. Returns null if it wasn't really a drive. */
export async function saveTrip(userId: string, raw: unknown) {
  const clean = cleanPoints(raw);
  // Why a drive wasn't kept, for testing (counts only, never places).
  const sent = Array.isArray(raw) ? raw.length : 0;
  if (!clean) { console.log(`drive not kept: user ${userId.slice(0, 8)}, ${sent} points sent, under 3 usable`); return null; }
  const { pts, start } = clean;
  const metres = routeLength(pts), secs = pts.at(-1)![3];
  if (metres < MIN_METRES || secs < MIN_SECONDS) { console.log(`drive not kept: user ${userId.slice(0, 8)}, ${sent} sent, ${pts.length} usable, ${metres} m, ${secs} s`); return null; }
  const a = pts[0], z = pts.at(-1)!;
  const startedAt = new Date(start), endedAt = new Date(start + secs * 1000);
  // Already have it (the phone sent it twice)?
  const [dup] = await db.select({ id: trips.id }).from(trips).where(and(eq(trips.userId, userId), eq(trips.startedAt, startedAt))).limit(1);
  if (dup) return { id: dup.id, duplicate: true };

  const mine = await db.select({ c: memberships.circleId }).from(memberships).where(eq(memberships.userId, userId));
  const saved = mine.length ? await db.select().from(places).where(inArray(places.circleId, mine.map((m) => m.c))) : [];
  const from = placeAt(saved, a[0], a[1]), to = placeAt(saved, z[0], z[1]);
  const [startLabel, endLabel] = await Promise.all([from ? from.name : areaName(a[0], a[1]), to ? to.name : areaName(z[0], z[1])]);
  const top = topSpeed(pts);
  const [t] = await db
    .insert(trips)
    .values({ userId, startedAt, endedAt, startLat: a[0], startLng: a[1], endLat: z[0], endLng: z[1], startLabel, endLabel, endPlaceId: to?.id ?? null, distance: metres, duration: secs, topSpeed: top, points: simplify(pts) })
    .returning();

  // Two weeks, no more.
  await db.delete(trips).where(and(eq(trips.userId, userId), lt(trips.startedAt, new Date(Date.now() - KEEP_DAYS * 864e5))));

  // "Arrived at School" gains "· 14 min drive".
  if (to) {
    const [arr] = await db
      .select({ id: posts.id })
      .from(posts)
      .where(and(eq(posts.authorId, userId), eq(posts.kind, "arrived"), eq(posts.placeId, to.id), gte(posts.createdAt, new Date(endedAt.getTime() - 20 * 60_000))))
      .orderBy(desc(posts.createdAt))
      .limit(1);
    if (arr) await db.update(posts).set({ data: { drive: { min: Math.max(1, Math.round(secs / 60)), km: Math.round(metres / 100) / 10, trip: t.id } } }).where(eq(posts.id, arr.id));
  }

  await speedAlerts(userId, t);
  return { id: t.id };
}

/** Circles that turned speed alerts on and see this person's drives hear about a fast one, once per drive. */
async function speedAlerts(userId: string, t: typeof trips.$inferSelect) {
  if (t.passenger) return;
  const rows = await db
    .select({ circleId: circles.id, name: circles.name, limit: circles.speedAlert })
    .from(memberships)
    .innerJoin(circles, eq(circles.id, memberships.circleId))
    .where(and(eq(memberships.userId, userId), eq(memberships.driveShare, true)));
  const [u] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
  const who = firstName(u?.name ?? null);
  for (const c of rows) {
    if (!c.limit || t.topSpeed <= c.limit) continue;
    const route = [t.startLabel, t.endLabel].filter(Boolean).join(" → ");
    await pushCircle(c.circleId, userId, {
      title: `⚠️ ${who} drove at ${t.topSpeed} km/h`,
      body: `${route ? route + " · " : ""}${c.name}`,
      url: `/?c=${c.circleId}&person=${userId}`,
      tag: `speed-${t.id}`,
      note: { kind: "speed", circleId: c.circleId, actorId: userId, text: `drove at ${t.topSpeed} km/h${route ? ` (${route})` : ""}` },
    });
  }
}

/** Whether `viewer` may see `target`'s drives: themselves, or someone sharing drives with a circle they're both in. */
export async function canSeeDrives(viewer: string, target: string, circleId?: string | null) {
  if (viewer === target) return true;
  const mine = await db.select({ c: memberships.circleId }).from(memberships).where(eq(memberships.userId, viewer));
  const common = mine.map((m) => m.c).filter((c) => !circleId || c === circleId);
  if (!common.length) return false;
  const [both] = await db.select({ c: memberships.circleId }).from(memberships).where(and(eq(memberships.userId, target), eq(memberships.driveShare, true), inArray(memberships.circleId, common))).limit(1);
  return Boolean(both);
}

export async function recentTrips(userId: string) {
  const rows = await db.select().from(trips).where(and(eq(trips.userId, userId), gte(trips.startedAt, new Date(Date.now() - KEEP_DAYS * 864e5)))).orderBy(desc(trips.startedAt)).limit(200);
  return rows.map((t) => ({
    id: t.id,
    startedAt: t.startedAt.toISOString(),
    endedAt: t.endedAt.toISOString(),
    from: t.startLabel,
    to: t.endLabel,
    toPlace: Boolean(t.endPlaceId),
    end: { lat: t.endLat, lng: t.endLng },
    distance: t.distance,
    duration: t.duration,
    topSpeed: t.topSpeed,
    passenger: t.passenger,
    points: t.points,
  }));
}
export type TripView = Awaited<ReturnType<typeof recentTrips>>[number];
