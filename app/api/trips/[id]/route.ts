import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { trips } from "@/lib/db/schema";
import { body, fail, json, signedIn } from "@/lib/http";

type P = { params: Promise<{ id: string }> };

/** Your own drive: "I was a passenger" (or not). */
export async function PATCH(req: Request, { params }: P) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Not found.", 404);
  const b = await body<{ passenger: boolean }>(req);
  if (typeof b.passenger !== "boolean") return fail("Nothing to change.");
  const r = await db.update(trips).set({ passenger: b.passenger }).where(and(eq(trips.id, id), eq(trips.userId, me.id))).returning();
  if (!r.length) return fail("Not found.", 404);
  return json({ ok: true });
}

/** Delete one of your drives. */
export async function DELETE(_: Request, { params }: P) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Not found.", 404);
  const r = await db.delete(trips).where(and(eq(trips.id, id), eq(trips.userId, me.id))).returning();
  if (!r.length) return fail("Not found.", 404);
  return json({ ok: true });
}
