import { and, eq, gt, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { circles, memberships, posts, users } from "@/lib/db/schema";
import { body, fail, json, signedIn, str } from "@/lib/http";
import { testMode } from "@/lib/otp";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await signedIn();
  if (me instanceof Response) return json({ me: null, testMode: testMode() });
  const mine = await db
    .select({
      id: circles.id,
      name: circles.name,
      emoji: circles.emoji,
      role: memberships.role,
      sharing: memberships.sharing,
      lastSeen: memberships.lastSeenSpaceAt,
      members: sql<number>`(select count(*)::int from memberships m where m.circle_id = ${circles.id})`,
    })
    .from(memberships)
    .innerJoin(circles, eq(circles.id, memberships.circleId))
    .where(eq(memberships.userId, me.id))
    .orderBy(memberships.joinedAt);
  const withUnread = await Promise.all(
    mine.map(async (c) => {
      const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(posts).where(and(eq(posts.circleId, c.id), gt(posts.createdAt, c.lastSeen), ne(posts.authorId, me.id)));
      return { ...c, unread: n };
    })
  );
  return json({ me: { id: me.id, phone: me.phone, name: me.name, photoUrl: me.photoUrl, hue: me.hue, pausedUntil: me.pausedUntil }, circles: withUnread, testMode: testMode() });
}

export async function PATCH(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = await body<{ name: string; photoUrl: string | null; pauseMinutes: number | null }>(req);
  const set: Partial<typeof users.$inferInsert> = {};
  if (b.name !== undefined) {
    const name = str(b.name, 40);
    if (!name) return fail("Tell us your name.");
    set.name = name;
  }
  if (b.photoUrl !== undefined) set.photoUrl = b.photoUrl ? str(b.photoUrl, 600) : null;
  if (b.pauseMinutes !== undefined) set.pausedUntil = b.pauseMinutes ? new Date(Date.now() + Math.min(b.pauseMinutes, 1440) * 60e3) : null;
  if (Object.keys(set).length) await db.update(users).set(set).where(eq(users.id, me.id));
  return json({ ok: true });
}
