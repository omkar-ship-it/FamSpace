import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships } from "@/lib/db/schema";
import { leaveCircle } from "@/lib/members";
import { body, inCircle, json, str } from "@/lib/http";

type P = { params: Promise<{ id: string }> };

/** Your settings in this circle: location and screen-time sharing, and what they call you. */
export async function PATCH(req: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const b = await body<{ sharing: boolean; screenShare: boolean; driveShare: boolean; nickname: string; seen: boolean }>(req);
  await db
    .update(memberships)
    .set({
      ...(typeof b.sharing === "boolean" ? { sharing: b.sharing } : {}),
      ...(typeof b.screenShare === "boolean" ? { screenShare: b.screenShare } : {}),
      ...(typeof b.driveShare === "boolean" ? { driveShare: b.driveShare } : {}),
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
  await leaveCircle(id, r.me.id);
  return json({ ok: true });
}
