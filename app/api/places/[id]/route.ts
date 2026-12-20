import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { locations, memberships, places, presence } from "@/lib/db/schema";
import { distance } from "@/lib/geo";
import { body, fail, inCircle, json, num, str } from "@/lib/http";

type P = { params: Promise<{ id: string }> };
const KINDS = ["home", "school", "work", "gym", "other"] as const;

async function find(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [p] = await db.select().from(places).where(eq(places.id, id)).limit(1);
  return p ?? null;
}

/** Anyone in the circle can rename, resize or move a place. */
export async function PATCH(req: Request, { params }: P) {
  const p = await find((await params).id);
  if (!p) return fail("Not found.", 404);
  const r = await inCircle(p.circleId);
  if ("error" in r) return r.error;
  const b = await body<{ name: string; kind: string; lat: number; lng: number; radius: number }>(req);
  const set: Partial<typeof places.$inferInsert> = {};
  if (b.name !== undefined) {
    const name = str(b.name, 40);
    if (!name) return fail("Name the place.");
    set.name = name;
  }
  if (b.kind !== undefined) set.kind = (KINDS as readonly string[]).includes(String(b.kind)) ? (b.kind as (typeof KINDS)[number]) : "other";
  if (b.radius !== undefined) set.radius = Math.max(50, Math.min(1000, Math.round(num(b.radius) ?? p.radius)));
  if (b.lat !== undefined || b.lng !== undefined) {
    const lat = num(b.lat), lng = num(b.lng);
    if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return fail("Pick a spot on the map.");
    set.lat = lat; set.lng = lng;
  }
  if (!Object.keys(set).length) return json({ ok: true });
  const [after] = await db.update(places).set(set).where(eq(places.id, p.id)).returning();
  // Moved or resized: quietly work out who is inside now, with no "arrived" or "left" for an edit.
  if (set.lat !== undefined || set.radius !== undefined) {
    const here = await db.select({ userId: locations.userId, lat: locations.lat, lng: locations.lng }).from(locations).innerJoin(memberships, and(eq(memberships.userId, locations.userId), eq(memberships.circleId, p.circleId), eq(memberships.sharing, true)));
    await db.delete(presence).where(eq(presence.placeId, p.id));
    const inside = here.filter((h) => distance(h, after) <= Math.max(after.radius, 50));
    if (inside.length) await db.insert(presence).values(inside.map((h) => ({ placeId: p.id, userId: h.userId }))).onConflictDoNothing();
  }
  return json({ ok: true });
}

export async function DELETE(_: Request, { params }: P) {
  const p = await find((await params).id);
  if (!p) return fail("Not found.", 404);
  const r = await inCircle(p.circleId);
  if ("error" in r) return r.error;
  await db.delete(places).where(eq(places.id, p.id));
  return json({ ok: true });
}
