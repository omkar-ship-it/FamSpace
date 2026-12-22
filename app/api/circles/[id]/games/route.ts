import { body, fail, inCircle, json } from "@/lib/http";
import { createGame, myGames } from "@/lib/games";
import { PACKS } from "@/lib/gamePacks";
import { triviaPool } from "@/lib/trivia";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

/** Your games in this circle, the packs, and how much trivia is ready. */
export async function GET(_: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const [list, pool] = await Promise.all([myGames(id, r.me.id), triviaPool(id)]);
  return json({
    games: list,
    packs: PACKS.map((p) => ({ id: p.id, title: p.title, emoji: p.emoji, blurb: p.blurb, count: p.questions.length })),
    trivia: { calendar: pool.fromCalendar.length, facts: pool.facts.length },
  });
}

/** Start a game: { kind: quiz|pack|trivia, title?, questions? (quiz), pack? (pack), players, live }. */
export async function POST(req: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const g = await createGame(id, r.me, await body(req));
  if ("error" in g) return fail(g.error, g.status ?? 400);
  return json({ id: g.id });
}
