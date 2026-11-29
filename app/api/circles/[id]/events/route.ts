import { db } from "@/lib/db";
import { events } from "@/lib/db/schema";
import { body, fail, inCircle, json } from "@/lib/http";
import { announcePlan, plansFor, readPlan, type PlanInput } from "@/lib/plans";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  return json({ plans: await plansFor(id, r.me.id) });
}

export async function POST(req: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const read = await readPlan(id, r.me.id, await body<PlanInput>(req));
  if ("error" in read) return fail(read.error!);
  const [e] = await db.insert(events).values({ circleId: id, createdBy: r.me.id, ...read.plan }).returning();
  await announcePlan(e, r.me);
  return json({ id: e.id });
}
