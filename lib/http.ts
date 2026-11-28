import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { circles, memberships } from "./db/schema";
import { currentUser, type Me } from "./session";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Everything behind sign-in goes through here. */
export async function signedIn(): Promise<Me | Response> {
  const me = await currentUser();
  return me ?? fail("Sign in first.", 401);
}

/** The caller, and proof they belong to this circle. */
export async function inCircle(circleId: string) {
  const me = await currentUser();
  if (!me) return { error: fail("Sign in first.", 401) } as const;
  if (!/^[0-9a-f-]{36}$/i.test(circleId)) return { error: fail("Not found.", 404) } as const;
  const [row] = await db
    .select({ m: memberships, name: circles.name })
    .from(memberships)
    .innerJoin(circles, eq(circles.id, memberships.circleId))
    .where(and(eq(memberships.circleId, circleId), eq(memberships.userId, me.id)))
    .limit(1);
  if (!row) return { error: fail("You're not in this circle.", 403) } as const;
  return { me, membership: row.m, circleName: row.name } as const;
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<Partial<T>> {
  return ((await req.json().catch(() => null)) ?? {}) as Partial<T>;
}
export const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
