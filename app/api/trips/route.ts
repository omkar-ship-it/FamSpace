import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships } from "@/lib/db/schema";
import { body, fail, json, signedIn } from "@/lib/http";
import { canSeeDrives, recentTrips, saveTrip } from "@/lib/trips";

export const dynamic = "force-dynamic";

/** A phone sends a finished drive: { points: [[lat, lng, km/h, unix ms], …] }. */
export async function POST(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = await body<{ points: unknown }>(req);
  const saved = await saveTrip(me.id, b.points);
  return json({ ok: true, saved });
}

/** Someone's drives for the last two weeks: yours, or someone who shares drives with this circle. */
export async function GET(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const q = new URL(req.url).searchParams;
  const user = q.get("user") ?? me.id, circle = q.get("circle");
  if (!/^[0-9a-f-]{36}$/i.test(user) || (circle && !/^[0-9a-f-]{36}$/i.test(circle))) return fail("Not found.", 404);
  if (!(await canSeeDrives(me.id, user, circle))) return json({ shared: false, trips: [] });
  let share: boolean | undefined;
  if (user === me.id && circle) {
    const [m] = await db.select({ s: memberships.driveShare }).from(memberships).where(and(eq(memberships.userId, me.id), eq(memberships.circleId, circle))).limit(1);
    share = m?.s ?? false;
  }
  return json({ shared: true, share, trips: await recentTrips(user, circle) });
}
