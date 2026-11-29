import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { events } from "@/lib/db/schema";
import { body, fail, inCircle, json } from "@/lib/http";
import { readPlan, type PlanInput } from "@/lib/plans";

type P = { params: Promise<{ id: string }> };

/** The plan, and whether the caller may change it (its creator, or a circle admin). */
async function planFor(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: fail("Not found.", 404) } as const;
  const [e] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  if (!e) return { error: fail("Not found.", 404) } as const;
  const r = await inCircle(e.circleId);
  if ("error" in r) return { error: r.error } as const;
  if (e.audience && e.createdBy !== r.me.id && !e.audience.includes(r.me.id)) return { error: fail("Not found.", 404) } as const;
  return { ...r, plan: e, canEdit: e.createdBy === r.me.id || r.membership.role === "admin" } as const;
}

export async function PATCH(req: Request, { params }: P) {
  const r = await planFor((await params).id);
  if ("error" in r) return r.error;
  if (!r.canEdit) return fail("Only whoever made it can change it.", 403);
  const read = await readPlan(r.plan.circleId, r.me.id, await body<PlanInput>(req));
  if ("error" in read) return fail(read.error!);
  await db.update(events).set(read.plan).where(eq(events.id, r.plan.id));
  return json({ ok: true });
}

export async function DELETE(_: Request, { params }: P) {
  const r = await planFor((await params).id);
  if ("error" in r) return r.error;
  if (!r.canEdit) return fail("Only whoever made it can delete it.", 403);
  await db.delete(events).where(eq(events.id, r.plan.id));
  return json({ ok: true });
}

