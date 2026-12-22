import { body, inCircle, json, fail } from "@/lib/http";
import { gameView, playDrop } from "@/lib/game";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

/** Today's Game for this circle, as this person sees it. */
export async function GET(_: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  return json(await gameView(id, r.me.id));
}

/** Play: { dropId, answers: [pick option number, person id, your words] }. */
export async function POST(req: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const b = await body<{ dropId: string; answers: unknown }>(req);
  if (typeof b.dropId !== "string") return fail("Pull to refresh.");
  const res = await playDrop(id, r.me, b.dropId, b.answers);
  if ("error" in res) return fail(res.error as string, 409);
  return json({ ...res, game: await gameView(id, r.me.id) });
}
