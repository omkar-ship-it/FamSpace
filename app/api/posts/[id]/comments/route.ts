import { db } from "@/lib/db";
import { comments } from "@/lib/db/schema";
import { body, fail, json, str } from "@/lib/http";
import { postFor } from "@/lib/postAccess";
import { pushTo } from "@/lib/push";
import { validMentions } from "@/lib/mentions";
import { canSee } from "@/lib/visibility";
import { firstName } from "@/lib/people";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await postFor((await params).id);
  if ("error" in r) return r.error;
  if (r.sealed) return fail("This surprise drop hasn't opened yet.", 403);
  const b = await body<{ text: string; mentions: string[] }>(req);
  const text = str(b.text, 500);
  if (!text) return fail("Write something first.");
  const [c] = await db.insert(comments).values({ postId: r.post.id, authorId: r.me.id, text }).returning();
  const url = `/?c=${r.post.circleId}&tab=space&post=${r.post.id}`;
  const who = firstName(r.me.name);
  const mentioned = (await validMentions(r.post.circleId, b.mentions, r.me.id)).filter((m) => canSee(r.post, m));
  if (mentioned.length) await pushTo(mentioned, { title: `${who} mentioned you`, body: text.slice(0, 140), url, tag: `mention-${r.post.id}`, note: { kind: "mention", circleId: r.post.circleId, actorId: r.me.id, postId: r.post.id, text: `mentioned you in a reply: “${text.slice(0, 100)}”` } });
  if (r.post.authorId !== r.me.id && !mentioned.includes(r.post.authorId)) await pushTo([r.post.authorId], { title: `💬 ${who} replied`, body: text.slice(0, 160), url, tag: `reply-${r.post.id}`, note: { kind: "reply", circleId: r.post.circleId, actorId: r.me.id, postId: r.post.id, text: `replied to your post: “${text.slice(0, 100)}”` } });
  return json({ id: c.id });
}
