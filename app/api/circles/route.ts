import { db } from "@/lib/db";
import { circles, memberships, posts } from "@/lib/db/schema";
import { body, fail, json, signedIn, str } from "@/lib/http";
import { newInvite } from "@/lib/circle";

export async function POST(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = await body<{ name: string; emoji: string }>(req);
  const name = str(b.name, 40);
  if (!name) return fail("Give your circle a name.");
  const emoji = str(b.emoji, 8) || "🏡";
  const [c] = await db.insert(circles).values({ name, emoji, createdBy: me.id }).returning();
  await db.insert(memberships).values({ circleId: c.id, userId: me.id, role: "admin" });
  await db.insert(posts).values({ circleId: c.id, authorId: me.id, kind: "joined", text: "started the circle" });
  await newInvite(c.id, me.id);
  return json({ id: c.id });
}
