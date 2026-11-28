import { randomInt, scryptSync, timingSafeEqual, randomBytes } from "crypto";

export const OTP_MINUTES = 10;
export const MAX_ATTEMPTS = 5;

export const newCode = () => randomInt(0, 1_000_000).toString().padStart(6, "0");

export function hashCode(code: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(code, salt, 32).toString("hex")}`;
}
export function checkCode(code: string, stored: string) {
  const [salt, hash] = stored.split(":");
  const a = Buffer.from(hash, "hex");
  const b = scryptSync(code, salt, 32);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Indian mobile numbers only for now: ten digits starting 6-9, stored as +91XXXXXXXXXX. */
export function normalPhone(input: string): string | null {
  const d = input.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}

export const smsConfigured = () => Boolean(process.env.MSG91_AUTH_KEY && process.env.MSG91_SMS_TEMPLATE_ID);
/** Test mode puts the code on screen. Never on once SMS is configured. */
export const testMode = () => !smsConfigured() && process.env.OTP_TEST_MODE === "on";

/** Sends our own code through MSG91's OTP API, against a DLT-approved template. */
export async function sendSms(phone: string, code: string): Promise<boolean> {
  if (!smsConfigured()) return false;
  const url = new URL("https://control.msg91.com/api/v5/otp");
  url.searchParams.set("template_id", process.env.MSG91_SMS_TEMPLATE_ID!);
  url.searchParams.set("mobile", phone.replace("+", ""));
  url.searchParams.set("otp", code);
  url.searchParams.set("otp_expiry", String(OTP_MINUTES));
  try {
    const res = await fetch(url, { method: "POST", headers: { authkey: process.env.MSG91_AUTH_KEY!, "content-type": "application/json" }, body: "{}" });
    const data = (await res.json().catch(() => ({}))) as { type?: string; message?: string };
    if (data.type !== "success") console.error("msg91:", data.message ?? res.status);
    return data.type === "success";
  } catch (e) {
    console.error("msg91:", (e as Error).message);
    return false;
  }
}
