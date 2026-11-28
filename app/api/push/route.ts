import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { pushSubs } from "@/lib/db/schema";
import { body, fail, json, signedIn } from "@/lib/http";

export async function POST(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = await body<{ endpoint: string; keys: { p256dh: string; auth: string } }>(req);
  if (!b.endpoint?.startsWith("https://") || !b.keys?.p256dh || !b.keys?.auth) return fail("Bad subscription.");
  await db
    .insert(pushSubs)
    .values({ userId: me.id, endpoint: b.endpoint, p256dh: b.keys.p256dh, auth: b.keys.auth })
    .onConflictDoUpdate({ target: pushSubs.endpoint, set: { userId: me.id, p256dh: b.keys.p256dh, auth: b.keys.auth } });
  return json({ ok: true });
}

export async function DELETE(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = await body<{ endpoint: string }>(req);
  if (b.endpoint) await db.delete(pushSubs).where(eq(pushSubs.endpoint, b.endpoint));
  return json({ ok: true });
}
