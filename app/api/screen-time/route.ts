import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships, screenTime } from "@/lib/db/schema";
import { body, fail, inCircle, json, signedIn } from "@/lib/http";
import { canSee, circleDays, cleanDay, recentDays, sharesWith } from "@/lib/screen";

export const dynamic = "force-dynamic";

/** A phone sends its last few days of screen time. Later sends replace earlier ones for the same day. */
export async function POST(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = await body<{ days: unknown[]; platform: string }>(req);
  const platform = b.platform === "ios" ? "ios" : b.platform === "android" ? "android" : null;
  if (!platform || !Array.isArray(b.days)) return fail("Nothing to save.");
  const days = b.days.slice(0, 8).map(cleanDay).filter((d): d is NonNullable<typeof d> => Boolean(d));
  if (!days.length) return fail("Nothing to save.");
  await db
    .insert(screenTime)
    .values(days.map((d) => ({ ...d, userId: me.id, platform, updatedAt: new Date() })))
    .onConflictDoUpdate({
      target: [screenTime.userId, screenTime.day],
      set: {
        total: sql`excluded.total`,
        cats: sql`excluded.cats`,
        apps: sql`excluded.apps`,
        pickups: sql`excluded.pickups`,
        longest: sql`excluded.longest`,
        late: sql`excluded.late`,
        approx: sql`excluded.approx`,
        platform: sql`excluded.platform`,
        updatedAt: sql`now()`,
      },
    });
  // Only the last two weeks are kept (as the privacy policy says).
  await db.delete(screenTime).where(and(eq(screenTime.userId, me.id), lt(screenTime.day, new Date(Date.now() - 15 * 864e5).toISOString().slice(0, 10))));
  return json({ ok: true, saved: days.length });
}

/** Someone's recent days, for their profile. Only for themselves, or family they share with. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  // Everyone in a circle at once: ?circle=…&all=1.
  if (q.get("all") && q.get("circle")) {
    const r = await inCircle(q.get("circle")!);
    if ("error" in r) return r.error;
    return json({ people: await circleDays(q.get("circle")!, r.me.id) });
  }
  const me = await signedIn();
  if (me instanceof Response) return me;
  const user = q.get("user") ?? me.id;
  const circle = q.get("circle");
  if (!/^[0-9a-f-]{36}$/i.test(user) || (circle && !/^[0-9a-f-]{36}$/i.test(circle))) return fail("Not found.", 404);
  if (!(await canSee(me.id, user, circle))) return json({ shared: false, days: [] });
  // `share`: for your own card, whether this circle (or, without one, any circle) sees it.
  const share = user === me.id ? (circle ? await sharesWith(me.id, circle) : (await db.select({ c: memberships.circleId }).from(memberships).where(and(eq(memberships.userId, me.id), eq(memberships.screenShare, true))).limit(1)).length > 0) : true;
  return json({ shared: true, share, days: await recentDays(user) });
}
