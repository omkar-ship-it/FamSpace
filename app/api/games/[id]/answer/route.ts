import { body, fail, json, signedIn } from "@/lib/http";
import { answerGame, fetchGame, gameFor, viewOf } from "@/lib/games";

export const dynamic = "force-dynamic";

/** In your own time: { answers: [...] }. Live: { i, v } for the open question. Secret100: { lock } or { guess }. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Game not found.", 404);
  // Who you are and the game itself, at the same time: one wait instead of two.
  const [me, pre, b] = await Promise.all([signedIn(), fetchGame(id), body(req)]);
  if (me instanceof Response) return me;
  const r = await answerGame(id, me, b, pre);
  if ("error" in r) return fail(r.error, r.status ?? 409);
  // Secret100 moves hand back the game as it now stands, so there's nothing more to fetch.
  return json({ ok: true, game: r.loaded ? viewOf(r.loaded, me.id) : await gameFor(id, me.id) });
}
