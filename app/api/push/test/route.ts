import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { appDevices, pushSubs } from "@/lib/db/schema";
import { fail, json, signedIn } from "@/lib/http";
import { pushTo } from "@/lib/push";

/** "Send me a test alert": proves this device will hear an SOS. */
export async function POST() {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const [subs, apps] = await Promise.all([
    db.select({ id: pushSubs.id }).from(pushSubs).where(and(eq(pushSubs.userId, me.id))).limit(1),
    db.select({ id: appDevices.id }).from(appDevices).where(eq(appDevices.userId, me.id)).limit(1),
  ]);
  if (!subs.length && !apps.length) return fail("Alerts aren't on for this device yet.");
  await pushTo([me.id], { title: "FamCircle", body: "Alerts are working. You'll hear about SOS, check-ins and new posts here.", url: "/", tag: "test", note: { kind: "test", circleId: null, actorId: me.id, text: "sent a test alert. Alerts are working." } });
  return json({ ok: true });
}
