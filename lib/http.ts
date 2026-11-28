import { NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import { db } from "./db";
import { circles, memberships, sessions, users } from "./db/schema";
import { currentUser, sessionId, type Me } from "./session";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Everything behind sign-in goes through here. */
export async function signedIn(): Promise<Me | Response> {
  const me = await currentUser();
  return me ?? fail("Sign in first.", 401);
}

/**
 * The caller, and proof they belong to this circle, in one round trip:
 * session, person and membership are joined in a single query, because
 * every request from India to the US pays for each extra trip.
 */
export async function inCircle(circleId: string) {
  const sid = await sessionId();
  if (!sid) return { error: fail("Sign in first.", 401) } as const;
  if (!/^[0-9a-f-]{36}$/i.test(circleId)) return { error: fail("Not found.", 404) } as const;
  const [row] = await db
    .select({ me: users, m: memberships, name: circles.name })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(memberships, and(eq(memberships.userId, sessions.userId), eq(memberships.circleId, circleId)))
    .leftJoin(circles, eq(circles.id, memberships.circleId))
    .where(and(eq(sessions.id, sid), gt(sessions.expiresAt, new Date())))
    .limit(1);
  if (!row) return { error: fail("Sign in first.", 401) } as const;
  if (!row.m || !row.name) return { error: fail("You're not in this circle.", 403) } as const;
  return { me: row.me as Me, membership: row.m, circleName: row.name } as const;
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<Partial<T>> {
  return ((await req.json().catch(() => null)) ?? {}) as Partial<T>;
}
export const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
