import { fail, json, signedIn } from "@/lib/http";
import { gameFor, joinGame } from "@/lib/games";

export const dynamic = "force-dynamic";

/** Live: you're in the room. */
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await signedIn();
  if (me instanceof Response) return me;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Game not found.", 404);
  await joinGame(id, me.id);
  const g = await gameFor(id, me.id);
  return g ? json(g) : fail("Game not found.", 404);
}
