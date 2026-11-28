import { and, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { memberships } from "./db/schema";

/** The ids the client says were tagged, kept only if they're really in this circle (and aren't the writer). */
export async function validMentions(circleId: string, raw: unknown, writerId: string): Promise<string[]> {
  if (!Array.isArray(raw)) return [];
  const ids = [...new Set(raw.filter((x): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x) && x !== writerId))].slice(0, 20);
  if (!ids.length) return [];
  const rows = await db.select({ id: memberships.userId }).from(memberships).where(and(eq(memberships.circleId, circleId), inArray(memberships.userId, ids)));
  return rows.map((r) => r.id);
}
