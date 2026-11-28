import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { circles, memberships, presence, places } from "@/lib/db/schema";
import { body, inCircle, json, str } from "@/lib/http";

type P = { params: Promise<{ id: string }> };

/** Your settings in this circle: sharing, and what they call you. */
export async function PATCH(req: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const b = await body<{ sharing: boolean; nickname: string; seen: boolean }>(req);
  await db
    .update(memberships)
    .set({
      ...(typeof b.sharing === "boolean" ? { sharing: b.sharing } : {}),
      ...(b.nickname !== undefined ? { nickname: str(b.nickname, 24) || null } : {}),
      ...(b.seen ? { lastSeenSpaceAt: new Date() } : {}),
    })
    .where(and(eq(memberships.circleId, id), eq(memberships.userId, r.me.id)));
  return json({ ok: true });
}

/** Leave. The last person out takes the circle with them. */
export async function DELETE(_: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  await db.delete(presence).where(and(eq(presence.userId, r.me.id), sql`${presence.placeId} in (select ${places.id} from ${places} where ${places.circleId} = ${id})`));
  await db.delete(memberships).where(and(eq(memberships.circleId, id), eq(memberships.userId, r.me.id)));
  const rest = await db.select().from(memberships).where(eq(memberships.circleId, id)).orderBy(memberships.joinedAt);
  if (!rest.length) await db.delete(circles).where(eq(circles.id, id));
  else if (!rest.some((m) => m.role === "admin")) await db.update(memberships).set({ role: "admin" }).where(and(eq(memberships.circleId, id), eq(memberships.userId, rest[0].userId)));
  return json({ ok: true });
}
