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

/**
 * The App Store and Play Store reviewers' sign-in: one fixed number whose code
 * never changes and is never texted. Both are set only in the server's settings.
 */
export function reviewLogin(phone: string): string | null {
  const num = process.env.REVIEW_PHONE ? normalPhone(process.env.REVIEW_PHONE) : null;
  const code = process.env.REVIEW_CODE ?? "";
  return num && num === phone && /^\d{6}$/.test(code) ? code : null;
}

export const smsConfigured = () => Boolean(process.env.MSG91_AUTH_KEY && process.env.MSG91_SMS_TEMPLATE_ID);
/** Test mode puts the code on screen. Never on once SMS is configured. */
export const testMode = () => !smsConfigured() && process.env.OTP_TEST_MODE === "on";

/**
 * Sends the code through MSG91.
 *
 * Templates made under SMS → Templates go out through the Flow API, with
 * the code passed as the template's variable. The variable's name is
 * whatever was typed when the template was made, so the common names are
 * all filled in; MSG91 uses the one the template has and ignores the rest.
 * MSG91_SMS_VAR names it exactly, once known. Templates made in the OTP
 * section use the OTP API instead (MSG91_SMS_API=otp).
 */
export async function sendSms(phone: string, code: string): Promise<boolean> {
  if (!smsConfigured()) return false;
  const mobile = phone.replace("+", "");
  const headers = { authkey: process.env.MSG91_AUTH_KEY!, "content-type": "application/json", accept: "application/json" };
  try {
    let res: Response;
    if (process.env.MSG91_SMS_API === "otp") {
      const url = new URL("https://control.msg91.com/api/v5/otp");
      url.searchParams.set("template_id", process.env.MSG91_SMS_TEMPLATE_ID!);
      url.searchParams.set("mobile", mobile);
      url.searchParams.set("otp", code);
      url.searchParams.set("otp_expiry", String(OTP_MINUTES));
      res = await fetch(url, { method: "POST", headers, body: "{}" });
    } else {
      const names = process.env.MSG91_SMS_VAR ? [process.env.MSG91_SMS_VAR] : ["numeric", "OTP", "otp", "var", "var1", "VAR1", "code", "number", "OTP_CODE"];
      const recipient: Record<string, string> = { mobiles: mobile };
      for (const n of names) recipient[n] = code;
      res = await fetch("https://control.msg91.com/api/v5/flow", {
        method: "POST",
        headers,
        body: JSON.stringify({ template_id: process.env.MSG91_SMS_TEMPLATE_ID, short_url: "0", recipients: [recipient] }),
      });
    }
    const data = (await res.json().catch(() => ({}))) as { type?: string; message?: string };
    console.log(`msg91 ${process.env.MSG91_SMS_API === "otp" ? "otp" : "flow"}: ${res.status} ${data.type ?? ""} ${data.message ?? ""}`.trim());
    return res.ok && data.type === "success";
  } catch (e) {
    console.error("msg91:", (e as Error).message);
    return false;
  }
}
