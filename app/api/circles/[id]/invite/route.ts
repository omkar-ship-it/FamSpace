import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { invites } from "@/lib/db/schema";
import { inCircle, json } from "@/lib/http";
import { newInvite } from "@/lib/circle";

/** A fresh code; the old ones stop working. */
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  await db.delete(invites).where(eq(invites.circleId, id));
  return json({ code: await newInvite(id, r.me.id) });
}
