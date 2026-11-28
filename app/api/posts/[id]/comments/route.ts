import { db } from "@/lib/db";
import { comments } from "@/lib/db/schema";
import { body, fail, json, str } from "@/lib/http";
import { postFor } from "@/lib/postAccess";
import { pushTo } from "@/lib/push";
import { firstName } from "@/lib/people";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await postFor((await params).id);
  if ("error" in r) return r.error;
  const text = str((await body<{ text: string }>(req)).text, 500);
  if (!text) return fail("Write something first.");
  const [c] = await db.insert(comments).values({ postId: r.post.id, authorId: r.me.id, text }).returning();
  if (r.post.authorId !== r.me.id) await pushTo([r.post.authorId], { title: r.circleName, body: `${firstName(r.me.name)}: ${text.slice(0, 100)}`, url: `/?c=${r.post.circleId}&tab=space` });
  return json({ id: c.id });
}
