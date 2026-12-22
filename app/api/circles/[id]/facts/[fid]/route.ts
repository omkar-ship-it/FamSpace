import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { triviaFacts } from "@/lib/db/schema";
import { fail, inCircle, json } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Remove a fact: whoever added it, or a circle admin. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string; fid: string }> }) {
  const { id, fid } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  if (!/^[0-9a-f-]{36}$/i.test(fid)) return fail("Not found.", 404);
  const [f] = await db.select().from(triviaFacts).where(and(eq(triviaFacts.id, fid), eq(triviaFacts.circleId, id))).limit(1);
  if (!f) return fail("Not found.", 404);
  if (f.createdBy !== r.me.id && r.membership.role !== "admin") return fail("Only whoever added it can remove it.", 403);
  await db.delete(triviaFacts).where(eq(triviaFacts.id, fid));
  return json({ ok: true });
}
