import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { appDevices } from "@/lib/db/schema";
import { body, fail, json, signedIn, str } from "@/lib/http";

const TOKEN = /^(ExponentPushToken|ExpoPushToken)\[[\w-]+\]$/;

/** The phone app registers its push token after sign-in (and again whenever it changes). */
export async function POST(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = await body<{ token: string; platform: string }>(req);
  const token = str(b.token, 200);
  if (!TOKEN.test(token)) return fail("Bad push token.");
  const platform = b.platform === "ios" ? "ios" : "android";
  await db.insert(appDevices).values({ userId: me.id, token, platform }).onConflictDoUpdate({ target: appDevices.token, set: { userId: me.id, platform } });
  return json({ ok: true });
}

/** Signing out: this phone stops hearing about the family. */
export async function DELETE(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = await body<{ token: string }>(req);
  if (b.token) await db.delete(appDevices).where(eq(appDevices.token, str(b.token, 200)));
  return json({ ok: true });
}
