import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships } from "@/lib/db/schema";
import { body, fail, inCircle, json, str } from "@/lib/http";
import { pushTo } from "@/lib/push";
import { firstName } from "@/lib/people";

/** "Are you okay?": a gentle ask that one tap answers with a check-in. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const to = str((await body<{ userId: string }>(req)).userId, 40);
  const [m] = await db.select().from(memberships).where(and(eq(memberships.circleId, id), eq(memberships.userId, to))).limit(1);
  if (!m || to === r.me.id) return fail("They're not in this circle.");
  await pushTo([to], { title: `${firstName(r.me.name)} is checking on you`, body: "Tap to let them know you're okay.", url: `/?c=${id}&checkin=1`, tag: `nudge-${id}`, note: { kind: "nudge", circleId: id, actorId: r.me.id, text: "is checking on you. Tap to check in." } });
  return json({ ok: true });
}
