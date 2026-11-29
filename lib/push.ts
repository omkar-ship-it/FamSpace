import * as webpush from "web-push";
import { after } from "next/server";
import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "./db";
import { memberships, notifications, pushSubs } from "./db/schema";

const ready = Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
if (ready) webpush.setVapidDetails("mailto:hello@famcircle.app", process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);

export type Kind = "sos" | "safe" | "checkin" | "post" | "voice" | "photo" | "reply" | "reaction" | "mention" | "joined" | "nudge" | "arrived" | "left" | "test" | "drop" | "opened" | "buzz" | "plan";

/**
 * One thing worth telling someone. `title`/`body` are the phone notification;
 * `text` is the line in the in-app inbox, written as a sentence about the actor.
 */
export type Push = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  urgent?: boolean;
  /** A custom vibration, e.g. a heartbeat. */
  vibrate?: number[];
  /** Also keep it in the in-app inbox. */
  note?: { kind: Kind; circleId: string | null; actorId: string; postId?: string | null; text: string };
};

/**
 * Saves to each person's inbox and sends to their phones, after the
 * response has gone back, so posting, checking in or an SOS never waits.
 */
export async function pushTo(userIds: string[], msg: Push) {
  if (!userIds.length) return;
  after(() => deliver(userIds, msg));
}

/** Everyone in the circle but the sender (and anyone in `skip`, who is told something more specific). */
export async function pushCircle(circleId: string, exceptUserId: string, msg: Push, skip: string[] = []) {
  after(async () => {
    const rows = await db.select({ id: memberships.userId }).from(memberships).where(and(eq(memberships.circleId, circleId), ne(memberships.userId, exceptUserId)));
    await deliver(rows.map((r) => r.id).filter((id) => !skip.includes(id)), msg);
  });
}

async function deliver(userIds: string[], msg: Push) {
  if (!userIds.length) return;
  if (msg.note) {
    const n = msg.note;
    await db.insert(notifications).values(userIds.map((userId) => ({ userId, circleId: n.circleId, actorId: n.actorId, kind: n.kind, postId: n.postId ?? null, text: n.text, url: msg.url ?? null }))).catch((e) => console.error("inbox:", e.message));
  }
  if (!ready) return;
  const subs = await db.select().from(pushSubs).where(inArray(pushSubs.userId, userIds));
  const payload = { title: msg.title, body: msg.body, url: msg.url, tag: msg.tag, urgent: msg.urgent, vibrate: msg.vibrate };
  await Promise.allSettled(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: msg.urgent ? 3600 : 600, urgency: msg.urgent ? "high" : "normal" });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.delete(pushSubs).where(eq(pushSubs.id, s.id));
      }
    })
  );
}
