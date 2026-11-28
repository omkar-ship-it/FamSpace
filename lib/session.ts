import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { db } from "./db";
import { sessions, users } from "./db/schema";

const COOKIE = "sf_session";
const DAYS = 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Me = typeof users.$inferSelect;

export async function startSession(userId: string) {
  const [s] = await db.insert(sessions).values({ userId, expiresAt: new Date(Date.now() + DAYS * 864e5) }).returning();
  (await cookies()).set(COOKIE, s.id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DAYS * 86400,
  });
}

export async function endSession() {
  const jar = await cookies();
  const sid = jar.get(COOKIE)?.value;
  if (sid && UUID.test(sid)) await db.delete(sessions).where(eq(sessions.id, sid));
  jar.delete(COOKIE);
}

/** The session id from the cookie, if it looks like one of ours. */
export async function sessionId(): Promise<string | null> {
  const sid = (await cookies()).get(COOKIE)?.value;
  return sid && UUID.test(sid) ? sid : null;
}

export async function currentUser(): Promise<Me | null> {
  const sid = (await cookies()).get(COOKIE)?.value;
  if (!sid || !UUID.test(sid)) return null;
  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sid), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return row?.user ?? null;
}
