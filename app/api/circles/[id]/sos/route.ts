import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { body, inCircle, json, num, str } from "@/lib/http";
import { pushCircle } from "@/lib/push";
import { firstName } from "@/lib/people";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const b = await body<{ lat: number; lng: number; placeName: string }>(req);
  const [open] = await db.select().from(posts).where(and(eq(posts.circleId, id), eq(posts.authorId, r.me.id), eq(posts.kind, "sos"), isNull(posts.resolvedAt))).limit(1);
  const values = { lat: num(b.lat), lng: num(b.lng), placeName: str(b.placeName, 80) || null };
  let postId: string;
  if (open) {
    await db.update(posts).set(values).where(eq(posts.id, open.id));
    postId = open.id;
  } else {
    const [made] = await db.insert(posts).values({ circleId: id, authorId: r.me.id, kind: "sos", text: "needs help", ...values }).returning();
    postId = made.id;
  }
  // One alarm per SOS. The follow-up with a fresher location just updates it.
  if (!open) await pushCircle(id, r.me.id, { title: `🚨 ${firstName(r.me.name)} needs help`, body: values.placeName ? `Near ${values.placeName}. Tap to see where.` : "Tap to see where they are.", url: `/?c=${id}`, tag: `sos-${id}`, urgent: true, note: { kind: "sos", circleId: id, actorId: r.me.id, postId, text: values.placeName ? `needs help, near ${values.placeName}` : "needs help" } });
  return json({ id: postId });
}
