import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships } from "@/lib/db/schema";
import { fail, inCircle, json } from "@/lib/http";
import { leaveCircle } from "@/lib/members";

type P = { params: Promise<{ id: string; userId: string }> };

/** An admin takes someone out of the circle. They stop seeing it, and it stops seeing them. */
export async function DELETE(_: Request, { params }: P) {
  const { id, userId } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  if (r.membership.role !== "admin") return fail("Only an admin can remove someone.", 403);
  if (userId === r.me.id) return fail("Use Leave circle to leave.");
  const [m] = /^[0-9a-f-]{36}$/i.test(userId) ? await db.select().from(memberships).where(and(eq(memberships.circleId, id), eq(memberships.userId, userId))).limit(1) : [];
  if (!m) return fail("They're not in this circle.", 404);
  await leaveCircle(id, userId);
  return json({ ok: true });
}
