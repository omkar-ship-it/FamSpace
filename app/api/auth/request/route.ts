import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { otpCodes } from "@/lib/db/schema";
import { body, fail, json } from "@/lib/http";
import { OTP_MINUTES, hashCode, newCode, normalPhone, reviewLogin, sendSms, smsConfigured, testMode } from "@/lib/otp";

export async function POST(req: Request) {
  const { phone: raw } = await body<{ phone: string }>(req);
  const phone = normalPhone(String(raw ?? ""));
  if (!phone) return fail("Enter a 10-digit mobile number.");

  // Store reviewers: a fixed code, nothing sent.
  const review = reviewLogin(phone);
  if (review) {
    await db.insert(otpCodes).values({ phone, codeHash: hashCode(review), expiresAt: new Date(Date.now() + OTP_MINUTES * 60e3) });
    return json({ ok: true, phone });
  }

  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(otpCodes)
    .where(and(eq(otpCodes.phone, phone), gt(otpCodes.createdAt, new Date(Date.now() - 3600e3))));
  if (n >= 5) return fail("Too many codes for this number. Try again in an hour.", 429);

  const code = newCode();
  await db.insert(otpCodes).values({ phone, codeHash: hashCode(code), expiresAt: new Date(Date.now() + OTP_MINUTES * 60e3) });

  if (smsConfigured()) {
    if (!(await sendSms(phone, code))) return fail("We couldn't send the SMS. Try again in a moment.", 502);
    return json({ ok: true, phone });
  }
  if (testMode()) return json({ ok: true, phone, testCode: code });
  return fail("Sign-in by SMS isn't set up yet.", 503);
}
