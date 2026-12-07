import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { fail, json } from "@/lib/http";
import { postFor } from "@/lib/postAccess";

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await postFor((await params).id);
  if ("error" in r) return r.error;
  // The writer, or a circle admin acting on a report.
  if (r.post.authorId !== r.me.id && r.membership.role !== "admin") return fail("Only the person who shared it can delete it.", 403);
  await db.delete(posts).where(eq(posts.id, r.post.id));
  return json({ ok: true });
}
