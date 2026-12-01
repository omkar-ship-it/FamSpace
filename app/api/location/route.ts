import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { circles, locations, memberships, places, posts, presence } from "@/lib/db/schema";
import { body, fail, json, num, signedIn } from "@/lib/http";
import { distance } from "@/lib/geo";
import { pushCircle } from "@/lib/push";
import { firstName } from "@/lib/people";
import { releaseDue } from "@/lib/drops";
import { remindDue } from "@/lib/plans";

/** Metres past the edge before someone counts as having left, so a wobbly fix at the gate doesn't flap. */
const HYSTERESIS = 60;
/** Fixes vaguer than this don't move anyone in or out of a place. */
const TRUST = 200;

export async function POST(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = await body<{ lat: number; lng: number; accuracy: number; speed: number; battery: number; charging: boolean }>(req);
  const lat = num(b.lat), lng = num(b.lng);
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return fail("Bad location.");
  const v = {
    lat,
    lng,
    accuracy: num(b.accuracy),
    speed: num(b.speed),
    battery: num(b.battery) === null ? null : Math.round(Math.max(0, Math.min(100, num(b.battery)!))),
    charging: typeof b.charging === "boolean" ? b.charging : null,
    updatedAt: new Date(),
  };
  await db.insert(locations).values({ userId: me.id, ...v }).onConflictDoUpdate({ target: locations.userId, set: v });
  releaseDue();
  remindDue();

  const paused = me.pausedUntil && me.pausedUntil > new Date();
  if (paused || (v.accuracy !== null && v.accuracy > TRUST)) return json({ ok: true });

  // Arrivals and departures, in every circle that can see you.
  const mine = await db.select({ circleId: memberships.circleId, name: circles.name }).from(memberships).innerJoin(circles, eq(circles.id, memberships.circleId)).where(and(eq(memberships.userId, me.id), eq(memberships.sharing, true)));
  if (!mine.length) return json({ ok: true });
  const all = await db.select().from(places).where(inArray(places.circleId, mine.map((m) => m.circleId)));
  if (!all.length) return json({ ok: true });
  const inside = await db.select().from(presence).where(and(eq(presence.userId, me.id), inArray(presence.placeId, all.map((p) => p.id))));
  const who = firstName(me.name);

  // A phone's position wobbles by a few metres. For small places, give arrivals some of that
  // margin (at most 25 m), so a 20 m place isn't missed by a fix that lands just outside it.
  const slack = Math.min(25, (v.accuracy ?? 15) * 0.5);
  for (const p of all) {
    const d = distance(v, p);
    const was = inside.some((x) => x.placeId === p.id);
    const circleName = mine.find((m) => m.circleId === p.circleId)!.name;
    if (!was && d <= p.radius + (p.radius < 100 ? slack : 0)) {
      await db.insert(presence).values({ placeId: p.id, userId: me.id }).onConflictDoNothing();
      await db.insert(posts).values({ circleId: p.circleId, authorId: me.id, kind: "arrived", placeId: p.id, placeName: p.name, lat, lng });
      await pushCircle(p.circleId, me.id, { title: `📍 ${who} arrived at ${p.name}`, body: circleName, url: `/?c=${p.circleId}`, tag: `place-${me.id}`, note: { kind: "arrived", circleId: p.circleId, actorId: me.id, text: `arrived at ${p.name}` } });
    } else if (was && d > p.radius + HYSTERESIS) {
      await db.delete(presence).where(and(eq(presence.placeId, p.id), eq(presence.userId, me.id)));
      await db.insert(posts).values({ circleId: p.circleId, authorId: me.id, kind: "left", placeId: p.id, placeName: p.name, lat, lng });
      await pushCircle(p.circleId, me.id, { title: `${who} left ${p.name}`, body: circleName, quiet: true, url: `/?c=${p.circleId}`, tag: `place-${me.id}`, note: { kind: "left", circleId: p.circleId, actorId: me.id, text: `left ${p.name}` } });
    }
  }
  return json({ ok: true });
}
