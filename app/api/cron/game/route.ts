import { json } from "@/lib/http";
import { morningDrops } from "@/lib/game";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 6 am India time (Vercel cron): every circle's Today's Game, and one
 * notification each. Running it again does nothing new, so it needs no secret.
 */
export async function GET() {
  return json(await morningDrops());
}
