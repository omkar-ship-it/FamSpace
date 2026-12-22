import { body, fail, json, signedIn } from "@/lib/http";
import { answerGame, gameFor } from "@/lib/games";

export const dynamic = "force-dynamic";

/** In your own time: { answers: [...] }. Live: { i, v } for the open question. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await signedIn();
  if (me instanceof Response) return me;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Game not found.", 404);
  const r = await answerGame(id, me, await body(req));
  if ("error" in r) return fail(r.error as string, (r as { status?: number }).status ?? 409);
  return json({ ok: true, game: await gameFor(id, me.id) });
}
