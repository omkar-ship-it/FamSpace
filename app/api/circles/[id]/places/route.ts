import { db } from "@/lib/db";
import { and, eq } from "drizzle-orm";
import { locations, memberships, places, presence } from "@/lib/db/schema";
import { distance } from "@/lib/geo";
import { body, fail, inCircle, json, num, str } from "@/lib/http";

const KINDS = ["home", "school", "work", "gym", "other"] as const;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const b = await body<{ name: string; kind: string; lat: number; lng: number; radius: number }>(req);
  const name = str(b.name, 40), lat = num(b.lat), lng = num(b.lng);
  if (!name) return fail("Name the place.");
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return fail("Pick a spot on the map.");
  const kind = (KINDS as readonly string[]).includes(String(b.kind)) ? (b.kind as (typeof KINDS)[number]) : "other";
  // From a house (50 m: phones drift that much indoors) to a whole campus (1 km).
  const radius = Math.max(50, Math.min(1000, Math.round(num(b.radius) ?? 150)));
  const [p] = await db.insert(places).values({ circleId: id, name, kind, lat, lng, radius, createdBy: r.me.id }).returning();
  // Whoever is already standing inside counts as there, quietly: no "arrived" for a place that didn't exist a second ago.
  const here = await db.select({ userId: locations.userId, lat: locations.lat, lng: locations.lng }).from(locations).innerJoin(memberships, and(eq(memberships.userId, locations.userId), eq(memberships.circleId, id), eq(memberships.sharing, true)));
  const inside = here.filter((h) => distance(h, p) <= p.radius);
  if (inside.length) await db.insert(presence).values(inside.map((h) => ({ placeId: p.id, userId: h.userId }))).onConflictDoNothing();
  return json({ id: p.id });
}
