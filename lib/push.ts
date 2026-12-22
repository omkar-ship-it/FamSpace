import * as webpush from "web-push";
import { after } from "next/server";
import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "./db";
import { appDevices, memberships, notifications, pushSubs } from "./db/schema";

const ready = Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
if (ready) webpush.setVapidDetails("mailto:hello@famcircle.app", process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);

export type Kind = "sos" | "safe" | "checkin" | "post" | "voice" | "photo" | "reply" | "reaction" | "mention" | "joined" | "nudge" | "arrived" | "left" | "test" | "drop" | "opened" | "buzz" | "plan" | "report" | "speed" | "game";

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
  /** Not worth a sound: a reaction, an RSVP, someone leaving a place. Shows silently. */
  quiet?: boolean;
  /** Who sent it, so the phone can show their face at once without asking the server. */
  from?: { id: string; name: string | null; photoUrl: string | null; hue: number };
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
  // Phones first, the in-app inbox alongside: nobody waits on the other.
  const inbox = async () => {
    if (!msg.note) return;
    const n = msg.note;
    await db.insert(notifications).values(userIds.map((userId) => ({ userId, circleId: n.circleId, actorId: n.actorId, kind: n.kind, postId: n.postId ?? null, text: n.text, url: msg.url ?? null }))).catch((e) => console.error("inbox:", e.message));
  };
  await Promise.allSettled([toApps(userIds, msg), toBrowsers(userIds, msg), inbox()]);
}

/** Web push, for FamCircle on the web and installed as a PWA. */
async function toBrowsers(userIds: string[], msg: Push) {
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

/**
 * The phone apps, through Expo's push service (APNs and FCM underneath).
 * SOS and buzzes go on their own Android channels: SOS loud and urgent,
 * a buzz with the heartbeat vibration.
 */
async function toApps(userIds: string[], msg: Push) {
  const devices = await db.select().from(appDevices).where(inArray(appDevices.userId, userIds));
  if (!devices.length) return;
  const kind = msg.note?.kind;
  const channelId = kind === "sos" ? "sos" : kind === "buzz" ? "buzz" : msg.quiet ? "quiet" : "default";
  const messages = devices.map((d) => ({
    to: d.token,
    title: msg.title,
    body: msg.body,
    data: { url: msg.url ?? "/", kind: kind ?? null, tag: msg.tag ?? null, circleId: msg.note?.circleId ?? null, actorId: msg.note?.actorId ?? null, postId: msg.note?.postId ?? null, from: msg.from ?? null },
    sound: msg.quiet ? null : "default",
    priority: msg.quiet ? "normal" : "high",
    channelId,
    ttl: msg.urgent ? 3600 : 600,
    ...(kind === "sos" || kind === "buzz" ? { interruptionLevel: "time-sensitive" } : {}),
    ...(msg.tag ? { collapseId: msg.tag.slice(0, 64) } : {}),
  }));
  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  if (process.env.EXPO_ACCESS_TOKEN) headers.authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    try {
      const res = await fetch("https://exp.host/--/api/v2/push/send", { method: "POST", headers, body: JSON.stringify(batch) });
      const out = (await res.json().catch(() => null)) as { data?: { status: string; details?: { error?: string } }[] } | null;
      // Uninstalled apps: forget their tokens.
      const gone = (out?.data ?? []).flatMap((t, j) => (t.status === "error" && t.details?.error === "DeviceNotRegistered" ? [batch[j].to] : []));
      if (gone.length) await db.delete(appDevices).where(inArray(appDevices.token, gone));
    } catch (e) {
      console.error("expo push:", (e as Error).message);
    }
  }
}
