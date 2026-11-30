import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { reactions } from "@/lib/db/schema";
import { body, fail, json } from "@/lib/http";
import { postFor } from "@/lib/postAccess";
import { pushTo } from "@/lib/push";
import { firstName } from "@/lib/people";

const OK = ["❤️", "😂", "😮", "🙏", "🔥"];

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await postFor((await params).id);
  if ("error" in r) return r.error;
  if (r.sealed) return fail("This surprise drop hasn't opened yet.", 403);
  const { emoji } = await body<{ emoji: string | null }>(req);
  await db.delete(reactions).where(and(eq(reactions.postId, r.post.id), eq(reactions.userId, r.me.id)));
  if (emoji && OK.includes(emoji)) {
    await db.insert(reactions).values({ postId: r.post.id, userId: r.me.id, emoji });
    if (r.post.authorId !== r.me.id) await pushTo([r.post.authorId], { title: `${firstName(r.me.name)} reacted ${emoji}`, body: r.post.text ? `To “${r.post.text.slice(0, 80)}”` : `To your post in ${r.circleName}`, quiet: true, url: `/?c=${r.post.circleId}&tab=space&post=${r.post.id}`, tag: `rx-${r.post.id}`, note: { kind: "reaction", circleId: r.post.circleId, actorId: r.me.id, postId: r.post.id, text: `reacted ${emoji} to your post` } });
  }
  return json({ ok: true });
}
