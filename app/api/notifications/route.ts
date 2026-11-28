import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/lib/db";
import { circles, notifications, users } from "@/lib/db/schema";
import { json, signedIn } from "@/lib/http";

export const dynamic = "force-dynamic";
const actor = alias(users, "actor");

/** Your inbox: newest first, with who did it. `?count=1` for just the unread number. */
export async function GET(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const [{ unread }] = await db.select({ unread: sql<number>`count(*)::int` }).from(notifications).where(and(eq(notifications.userId, me.id), isNull(notifications.readAt)));
  const latest = await db
    .select({ n: notifications, a: { id: actor.id, name: actor.name, photoUrl: actor.photoUrl, hue: actor.hue }, circle: { name: circles.name, emoji: circles.emoji } })
    .from(notifications)
    .leftJoin(actor, eq(actor.id, notifications.actorId))
    .leftJoin(circles, eq(circles.id, notifications.circleId))
    .where(eq(notifications.userId, me.id))
    .orderBy(desc(notifications.createdAt))
    .limit(new URL(req.url).searchParams.get("count") ? 1 : 60);
  return json({
    unread,
    items: latest.map(({ n, a, circle }) => ({ id: n.id, kind: n.kind, text: n.text, url: n.url, circleId: n.circleId, postId: n.postId, read: Boolean(n.readAt), createdAt: n.createdAt, actor: a, circle })),
  });
}

/** Mark everything read (opening the inbox), or one item (tapping it). */
export async function POST(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = (await req.json().catch(() => ({}))) as { id?: string };
  const where = b.id && /^[0-9a-f-]{36}$/i.test(b.id) ? and(eq(notifications.userId, me.id), eq(notifications.id, b.id)) : and(eq(notifications.userId, me.id), isNull(notifications.readAt));
  await db.update(notifications).set({ readAt: new Date() }).where(where);
  return json({ ok: true });
}
