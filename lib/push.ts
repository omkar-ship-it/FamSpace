import * as webpush from "web-push";
import { after } from "next/server";
import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "./db";
import { memberships, pushSubs } from "./db/schema";

const ready = Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
if (ready) webpush.setVapidDetails("mailto:hello@safefam.app", process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);

export type Push = { title: string; body: string; url?: string; tag?: string; urgent?: boolean };

/**
 * Sends after the response has gone back, so posting, checking in or an
 * SOS never waits on the push services.
 */
export async function pushTo(userIds: string[], msg: Push) {
  if (!ready || !userIds.length) return;
  after(() => deliver(userIds, msg));
}

async function deliver(userIds: string[], msg: Push) {
  const subs = await db.select().from(pushSubs).where(inArray(pushSubs.userId, userIds));
  await Promise.allSettled(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: msg.urgent ? 3600 : 600, urgency: msg.urgent ? "high" : "normal" });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.delete(pushSubs).where(eq(pushSubs.id, s.id));
      }
    })
  );
}

/** Everyone in the circle but the sender. */
export async function pushCircle(circleId: string, exceptUserId: string, msg: Push) {
  if (!ready) return;
  after(async () => {
    const rows = await db.select({ id: memberships.userId }).from(memberships).where(and(eq(memberships.circleId, circleId), ne(memberships.userId, exceptUserId)));
    await deliver(rows.map((r) => r.id), msg);
  });
}
