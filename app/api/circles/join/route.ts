import { and, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db";
import { circles, invites, memberships, posts } from "@/lib/db/schema";
import { body, fail, json, signedIn, str } from "@/lib/http";
import { pushCircle } from "@/lib/push";
import { firstName } from "@/lib/people";

/** Look before you join: who's in there. */
export async function GET(req: Request) {
  const code = str(new URL(req.url).searchParams.get("code"), 12).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const [inv] = await db.select({ c: circles }).from(invites).innerJoin(circles, eq(circles.id, invites.circleId)).where(and(eq(invites.code, code), gt(invites.expiresAt, new Date()))).limit(1);
  if (!inv) return fail("That code isn't valid any more. Ask for a new one.", 404);
  return json({ circle: { id: inv.c.id, name: inv.c.name, emoji: inv.c.emoji } });
}

export async function POST(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const code = str((await body<{ code: string }>(req)).code, 12).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const [inv] = await db.select().from(invites).where(and(eq(invites.code, code), gt(invites.expiresAt, new Date()))).limit(1);
  if (!inv) return fail("That code isn't valid any more. Ask for a new one.", 404);
  const [already] = await db.select().from(memberships).where(and(eq(memberships.circleId, inv.circleId), eq(memberships.userId, me.id))).limit(1);
  if (!already) {
    await db.insert(memberships).values({ circleId: inv.circleId, userId: me.id });
    await db.insert(posts).values({ circleId: inv.circleId, authorId: me.id, kind: "joined", text: "joined the circle" });
    const [c] = await db.select().from(circles).where(eq(circles.id, inv.circleId)).limit(1);
    await pushCircle(inv.circleId, me.id, { title: c.name, body: `${firstName(me.name)} joined the circle. Say hello.`, url: `/?c=${c.id}&tab=space`, note: { kind: "joined", circleId: c.id, actorId: me.id, text: `joined ${c.name}` } });
  }
  return json({ id: inv.circleId });
}
