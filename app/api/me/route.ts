import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { circles, memberships, users } from "@/lib/db/schema";
import { body, fail, json, signedIn, str } from "@/lib/http";
import { testMode } from "@/lib/otp";
import { deleteAccount } from "@/lib/members";
import { endSession } from "@/lib/session";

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
      unread: sql<number>`(select count(*)::int from posts p where p.circle_id = ${circles.id} and p.created_at > ${memberships.lastSeenSpaceAt} and p.author_id <> ${me.id} and (p.audience is null or ${me.id}::uuid = any(p.audience)))`,
    })
    .from(memberships)
    .innerJoin(circles, eq(circles.id, memberships.circleId))
    .where(eq(memberships.userId, me.id))
    .orderBy(memberships.joinedAt);
  const withUnread = mine;
  return json({ me: { id: me.id, phone: me.phone, name: me.name, photoUrl: me.photoUrl, hue: me.hue, pausedUntil: me.pausedUntil, screenShare: me.screenShare }, circles: withUnread, testMode: testMode() });
}

export async function PATCH(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = await body<{ name: string; photoUrl: string | null; pauseMinutes: number | null; screenShare: boolean }>(req);
  const set: Partial<typeof users.$inferInsert> = {};
  if (b.name !== undefined) {
    const name = str(b.name, 40);
    if (!name) return fail("Tell us your name.");
    set.name = name;
  }
  if (b.photoUrl !== undefined) set.photoUrl = b.photoUrl ? str(b.photoUrl, 600) : null;
  if (b.pauseMinutes !== undefined) set.pausedUntil = b.pauseMinutes ? new Date(Date.now() + Math.min(b.pauseMinutes, 1440) * 60e3) : null;
  // Older apps flip screen time for every circle at once.
  if (typeof b.screenShare === "boolean") { set.screenShare = b.screenShare; await db.update(memberships).set({ screenShare: b.screenShare }).where(eq(memberships.userId, me.id)); }
  if (Object.keys(set).length) await db.update(users).set(set).where(eq(users.id, me.id));
  return json({ ok: true });
}

/** Deletes your account and everything that's yours, for good. */
export async function DELETE(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = await body<{ confirm: string }>(req);
  if (b.confirm !== "DELETE") return fail("Confirm to delete your account.");
  await endSession();
  await deleteAccount(me.id);
  return json({ ok: true });
}
