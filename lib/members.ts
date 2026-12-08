import { and, eq, sql } from "drizzle-orm";
import { del } from "@vercel/blob";
import { db } from "./db";
import { circles, invites, memberships, otpCodes, places, posts, presence, users } from "./db/schema";
import { firstName } from "./people";
import { pushTo } from "./push";

/**
 * Takes someone out of a circle. The last person out takes the circle with
 * them; otherwise the circle always keeps an admin, and anything they made
 * that the circle still uses (the circle itself, its places) passes to that admin.
 */
export async function leaveCircle(circleId: string, userId: string) {
  await db.delete(presence).where(and(eq(presence.userId, userId), sql`${presence.placeId} in (select ${places.id} from ${places} where ${places.circleId} = ${circleId})`));
  await db.delete(memberships).where(and(eq(memberships.circleId, circleId), eq(memberships.userId, userId)));
  await db.delete(invites).where(and(eq(invites.circleId, circleId), eq(invites.createdBy, userId)));
  const rest = await db.select().from(memberships).where(eq(memberships.circleId, circleId)).orderBy(memberships.joinedAt);
  if (!rest.length) {
    await db.delete(circles).where(eq(circles.id, circleId));
    return;
  }
  let admin = rest.find((m) => m.role === "admin");
  if (!admin) {
    admin = rest[0];
    await db.update(memberships).set({ role: "admin" }).where(and(eq(memberships.circleId, circleId), eq(memberships.userId, admin.userId)));
  }
  await db.update(circles).set({ createdBy: admin.userId }).where(and(eq(circles.id, circleId), eq(circles.createdBy, userId)));
  await db.update(places).set({ createdBy: admin.userId }).where(and(eq(places.circleId, circleId), eq(places.createdBy, userId)));
}

/**
 * Deletes a person and everything that is theirs: their posts, photos and
 * voice notes, replies, reactions, plans, location history, devices and
 * sessions. Circles they shared carry on for everyone else.
 */
export async function deleteAccount(userId: string) {
  const [me] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!me) return;
  const media = await db.select({ photo: posts.photoUrl, audio: posts.audioUrl }).from(posts).where(eq(posts.authorId, userId));
  const mine = await db.select({ id: memberships.circleId }).from(memberships).where(eq(memberships.userId, userId));
  for (const c of mine) await leaveCircle(c.id, userId);
  // Anything left pointing at them in circles they've already left.
  const stuck = await db.select({ id: circles.id }).from(circles).where(eq(circles.createdBy, userId));
  for (const c of stuck) await leaveCircle(c.id, userId);
  const stuckPlaces = await db.select({ circleId: places.circleId }).from(places).where(eq(places.createdBy, userId));
  for (const circleId of new Set(stuckPlaces.map((p) => p.circleId))) await leaveCircle(circleId, userId);
  await db.delete(invites).where(eq(invites.createdBy, userId));
  await db.delete(otpCodes).where(eq(otpCodes.phone, me.phone));
  // Everything else of theirs goes with them (cascades).
  await db.delete(users).where(eq(users.id, userId));
  // Their uploaded files, last: the account is gone even if storage is slow.
  const urls = [me.photoUrl, ...media.flatMap((m) => [m.photo, m.audio])].filter((u): u is string => Boolean(u && u.includes(".blob.vercel-storage.com")));
  if (urls.length && process.env.BLOB_READ_WRITE_TOKEN) await del(urls).catch((e) => console.error("blob delete:", e.message));
}

/**
 * Deletes a whole circle: its Space (posts, photos, voice notes, replies,
 * reactions), places, plans, invites and notifications. Everyone else in it
 * is told quietly. Each person's account and their other circles are untouched.
 */
export async function deleteCircle(circleId: string, by: { id: string; name: string | null }) {
  const [c] = await db.select().from(circles).where(eq(circles.id, circleId)).limit(1);
  if (!c) return;
  const others = (await db.select({ id: memberships.userId }).from(memberships).where(eq(memberships.circleId, circleId))).map((m) => m.id).filter((id) => id !== by.id);
  const media = await db.select({ photo: posts.photoUrl, audio: posts.audioUrl }).from(posts).where(eq(posts.circleId, circleId));
  // Everything hangs off the circle and goes with it (cascades).
  await db.delete(circles).where(eq(circles.id, circleId));
  await pushTo(others, { title: `${c.emoji} ${c.name} was deleted`, body: `${firstName(by.name)} deleted the circle.`, quiet: true, note: { kind: "left", circleId: null, actorId: by.id, text: `deleted ${c.name}` } });
  const urls = media.flatMap((m) => [m.photo, m.audio]).filter((u): u is string => Boolean(u && u.includes(".blob.vercel-storage.com")));
  if (urls.length && process.env.BLOB_READ_WRITE_TOKEN) await del(urls).catch((e) => console.error("blob delete:", e.message));
}
