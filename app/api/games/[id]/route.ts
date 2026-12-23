import { fail, json, signedIn } from "@/lib/http";
import { deleteGame, fetchGame, gameFor } from "@/lib/games";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };
const ok = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

/** A game as you see it (polled every second or two while live). */
export async function GET(_: Request, { params }: P) {
  const { id } = await params;
  if (!ok(id)) return fail("Game not found.", 404);
  // Who you are and the game, at the same time: one wait instead of two.
  const [me, pre] = await Promise.all([signedIn(), fetchGame(id)]);
  if (me instanceof Response) return me;
  const g = await gameFor(id, me.id, pre);
  return g ? json(g) : fail("Game not found.", 404);
}

export async function DELETE(_: Request, { params }: P) {
  const { id } = await params;
  const me = await signedIn();
  if (me instanceof Response) return me;
  if (!ok(id)) return fail("Game not found.", 404);
  const r = await deleteGame(id, me.id);
  return "error" in r ? fail(r.error, r.status ?? 400) : json(r);
}
