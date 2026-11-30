import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { eventRsvps, events } from "@/lib/db/schema";
import { body, fail, inCircle, json } from "@/lib/http";
import { pushTo } from "@/lib/push";
import { firstName } from "@/lib/people";

/** "I'm in" / "Can't make it" / clear. The plan's creator hears about it. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Not found.", 404);
  const [e] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  if (!e) return fail("Not found.", 404);
  const r = await inCircle(e.circleId);
  if ("error" in r) return r.error;
  if (e.audience && e.createdBy !== r.me.id && !e.audience.includes(r.me.id)) return fail("Not found.", 404);
  const { status } = await body<{ status: "going" | "no" | null }>(req);
  await db.delete(eventRsvps).where(and(eq(eventRsvps.eventId, id), eq(eventRsvps.userId, r.me.id)));
  if (status === "going" || status === "no") {
    await db.insert(eventRsvps).values({ eventId: id, userId: r.me.id, status });
    if (e.createdBy !== r.me.id) await pushTo([e.createdBy], { title: `${e.emoji} ${e.title}`, body: `${firstName(r.me.name)} ${status === "going" ? "is in 🙌" : "can't make it"}`, url: `/?c=${e.circleId}&tab=calendar&event=${e.id}`, tag: `rsvp-${e.id}-${r.me.id}`, quiet: true, note: { kind: "plan", circleId: e.circleId, actorId: r.me.id, text: status === "going" ? `is in for ${e.emoji} ${e.title} 🙌` : `can't make ${e.emoji} ${e.title}` } });
  }
  return json({ ok: true });
}
