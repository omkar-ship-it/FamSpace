import { and, eq, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships, reports } from "@/lib/db/schema";
import { body, fail, json, str } from "@/lib/http";
import { postFor } from "@/lib/postAccess";
import { pushTo } from "@/lib/push";

/** Report a post. It disappears for you at once; the circle's admins hear about it. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await postFor((await params).id);
  if ("error" in r) return r.error;
  if (r.post.authorId === r.me.id) return fail("You can delete your own post instead.");
  const b = await body<{ reason: string }>(req);
  const reason = str(b.reason, 300) || null;
  await db.insert(reports).values({ postId: r.post.id, reporterId: r.me.id, reason }).onConflictDoNothing();
  const admins = await db
    .select({ id: memberships.userId })
    .from(memberships)
    .where(and(eq(memberships.circleId, r.post.circleId), eq(memberships.role, "admin"), ne(memberships.userId, r.me.id), ne(memberships.userId, r.post.authorId)));
  const who = r.me.name?.split(" ")[0] ?? "Someone";
  await pushTo(
    admins.map((a) => a.id),
    { title: `${who} reported a post in ${r.circleName}`, body: reason ?? "Take a look and remove it if needed.", quiet: true, note: { kind: "report", circleId: r.post.circleId, actorId: r.me.id, postId: r.post.id, text: `reported a post${reason ? `: ${reason}` : ""}` } }
  );
  return json({ ok: true });
}
