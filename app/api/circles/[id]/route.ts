import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { circles } from "@/lib/db/schema";
import { body, fail, inCircle, json, str } from "@/lib/http";
import { circleState, liveInvite } from "@/lib/circle";
import { releaseDue } from "@/lib/drops";
import { remindDue } from "@/lib/plans";
import { deleteCircle } from "@/lib/members";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  releaseDue();
  remindDue();
  const [state, invite] = await Promise.all([circleState(id, r.me.id), liveInvite(id, r.me.id)]);
  return json({ ...state, invite });
}

export async function PATCH(req: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const b = await body<{ name: string; emoji: string; speedAlert: number | null; gameType: string }>(req);
  // Today's Game: anyone in the circle can set Family or Couple.
  if (b.gameType !== undefined) {
    if (b.gameType !== "family" && b.gameType !== "couple") return fail("Pick Family or Couple.");
    await db.update(circles).set({ gameType: b.gameType }).where(eq(circles.id, id));
    if (b.name === undefined && b.emoji === undefined && b.speedAlert === undefined) return json({ ok: true });
  }
  // Driving alerts: anyone in the circle can set the speed (or turn them off).
  if (b.speedAlert !== undefined) {
    const v = b.speedAlert === null ? null : Math.max(40, Math.min(200, Math.round(Number(b.speedAlert))));
    if (v !== null && !Number.isFinite(v)) return fail("Pick a speed.");
    await db.update(circles).set({ speedAlert: v }).where(eq(circles.id, id));
    if (b.name === undefined && b.emoji === undefined) return json({ ok: true });
  }
  if (r.membership.role !== "admin") return fail("Only an admin can rename the circle.", 403);
  const name = str(b.name, 40), emoji = str(b.emoji, 8);
  await db.update(circles).set({ ...(name ? { name } : {}), ...(emoji ? { emoji } : {}) }).where(eq(circles.id, id));
  return json({ ok: true });
}

/** An admin deletes the whole circle and everything in it, for everyone. */
export async function DELETE(req: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  if (r.membership.role !== "admin") return fail("Only an admin can delete the circle.", 403);
  const b = await body<{ confirm: string }>(req);
  if (b.confirm !== "DELETE") return fail("Confirm to delete the circle.");
  await deleteCircle(id, r.me);
  return json({ ok: true });
}
