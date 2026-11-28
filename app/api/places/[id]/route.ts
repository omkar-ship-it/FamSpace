import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { places } from "@/lib/db/schema";
import { fail, inCircle, json } from "@/lib/http";

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Not found.", 404);
  const [p] = await db.select().from(places).where(eq(places.id, id)).limit(1);
  if (!p) return fail("Not found.", 404);
  const r = await inCircle(p.circleId);
  if ("error" in r) return r.error;
  await db.delete(places).where(eq(places.id, id));
  return json({ ok: true });
}
