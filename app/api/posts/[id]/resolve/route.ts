import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { fail, json } from "@/lib/http";
import { postFor } from "@/lib/postAccess";
import { pushCircle } from "@/lib/push";
import { firstName } from "@/lib/people";

/** "I'm safe now": anyone in the circle can close an SOS, the sender usually does. */
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await postFor((await params).id);
  if ("error" in r) return r.error;
  if (r.post.kind !== "sos") return fail("Not an alert.");
  if (!r.post.resolvedAt) {
    await db.update(posts).set({ resolvedAt: new Date() }).where(eq(posts.id, r.post.id));
    const mine = r.post.authorId === r.me.id;
    await pushCircle(r.post.circleId, r.me.id, { title: r.circleName, body: mine ? `${firstName(r.me.name)} is safe now.` : `${firstName(r.me.name)} marked the alert as handled.`, note: { kind: "safe", circleId: r.post.circleId, actorId: r.me.id, postId: r.post.id, text: mine ? "is safe now" : "marked the SOS as handled" }, url: `/?c=${r.post.circleId}`, tag: `sos-${r.post.circleId}` });
  }
  return json({ ok: true });
}
