import { fail, json, signedIn } from "@/lib/http";
import { gameFor, nextStep } from "@/lib/games";

export const dynamic = "force-dynamic";

/** Live, the host: start, next question, or finish. */
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await signedIn();
  if (me instanceof Response) return me;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Game not found.", 404);
  const r = await nextStep(id, me.id);
  if ("error" in r) return fail(r.error, r.status ?? 400);
  return json(await gameFor(id, me.id));
}
