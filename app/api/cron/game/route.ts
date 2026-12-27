import { json } from "@/lib/http";
import { morningDrops } from "@/lib/game";
import { pruneTrips } from "@/lib/trips";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 6 am India time (Vercel cron): every circle's Today's Game, and one
 * notification each; and drives older than two weeks are deleted for everyone.
 * Running it again does nothing new, so it needs no secret.
 */
export async function GET() {
  const drops = await morningDrops();
  const pruned = await pruneTrips().catch(() => 0);
  return json({ ...(drops as object), prunedTrips: pruned });
}
