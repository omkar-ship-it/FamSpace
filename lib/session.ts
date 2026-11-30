import { cookies, headers } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { db } from "./db";
import { sessions, users } from "./db/schema";

const COOKIE = "sf_session";
const DAYS = 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Me = typeof users.$inferSelect;

/**
 * Starts a session. The website keeps it in a cookie; the phone app asks for
 * it back as a token (`app`) and sends it as `Authorization: Bearer …`.
 */
export async function startSession(userId: string, app = false) {
  const [s] = await db.insert(sessions).values({ userId, expiresAt: new Date(Date.now() + DAYS * 864e5) }).returning();
  if (app) return s.id;
  (await cookies()).set(COOKIE, s.id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DAYS * 86400,
  });
  return null;
}

export async function endSession() {
  const sid = await sessionId();
  if (sid) await db.delete(sessions).where(eq(sessions.id, sid));
  (await cookies()).delete(COOKIE);
}

/** The session id from the app's bearer token or the website's cookie, if it looks like one of ours. */
export async function sessionId(): Promise<string | null> {
  const bearer = /^Bearer\s+(\S+)$/i.exec((await headers()).get("authorization") ?? "")?.[1];
  const sid = bearer ?? (await cookies()).get(COOKIE)?.value;
  return sid && UUID.test(sid) ? sid : null;
}

export async function currentUser(): Promise<Me | null> {
  const sid = await sessionId();
  if (!sid) return null;
  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sid), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return row?.user ?? null;
}
