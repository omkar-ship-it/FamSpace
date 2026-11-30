import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { otpCodes, users } from "@/lib/db/schema";
import { body, fail, json } from "@/lib/http";
import { MAX_ATTEMPTS, checkCode, normalPhone } from "@/lib/otp";
import { pickHue } from "@/lib/people";
import { startSession } from "@/lib/session";

export async function POST(req: Request) {
  const b = await body<{ phone: string; code: string; app: boolean }>(req);
  const phone = normalPhone(String(b.phone ?? ""));
  const code = String(b.code ?? "").replace(/\D/g, "");
  if (!phone || code.length !== 6) return fail("Enter the 6-digit code.");

  const [row] = await db.select().from(otpCodes).where(and(eq(otpCodes.phone, phone), isNull(otpCodes.consumedAt))).orderBy(desc(otpCodes.createdAt)).limit(1);
  if (!row || row.expiresAt < new Date()) return fail("That code has expired. Send a new one.", 401);
  if (row.attempts >= MAX_ATTEMPTS) return fail("Too many tries. Send a new code.", 429);
  if (!checkCode(code, row.codeHash)) {
    await db.update(otpCodes).set({ attempts: row.attempts + 1 }).where(eq(otpCodes.id, row.id));
    return fail("That code isn't right.", 401);
  }
  await db.update(otpCodes).set({ consumedAt: new Date() }).where(and(eq(otpCodes.phone, phone), isNull(otpCodes.consumedAt)));

  let [user] = await db.select().from(users).where(eq(users.phone, phone)).limit(1);
  if (!user) [user] = await db.insert(users).values({ phone, hue: pickHue() }).returning();
  const token = await startSession(user.id, b.app === true);
  return json({ ok: true, onboarded: Boolean(user.name), ...(token ? { token } : {}) });
}
