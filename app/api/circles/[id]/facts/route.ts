import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { triviaFacts } from "@/lib/db/schema";
import { body, fail, inCircle, json, str } from "@/lib/http";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

/** The circle's family facts for trivia. */
export async function GET(_: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const facts = await db.select().from(triviaFacts).where(eq(triviaFacts.circleId, id)).orderBy(desc(triviaFacts.createdAt)).limit(200);
  // Answers stay with whoever added them, so trivia isn't spoiled for everyone else.
  return json({ facts: facts.map((f) => ({ id: f.id, question: f.question, mine: f.createdBy === r.me.id, ...(f.createdBy === r.me.id ? { answer: f.answer, wrong: f.wrong } : {}) })) });
}

/** Add one: { question, answer, wrong: [1–3 wrong answers] }. */
export async function POST(req: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const b = await body<{ question: string; answer: string; wrong: unknown }>(req);
  const question = str(b.question, 140), answer = str(b.answer, 60);
  const wrong = Array.isArray(b.wrong) ? [...new Set(b.wrong.map((w) => str(w, 60)).filter((w) => w && w.toLowerCase() !== answer.toLowerCase()))].slice(0, 3) : [];
  if (!question) return fail("Write the question.");
  if (!answer) return fail("Write the right answer.");
  if (!wrong.length) return fail("Add at least one wrong answer.");
  const [f] = await db.insert(triviaFacts).values({ circleId: id, createdBy: r.me.id, question, answer, wrong }).returning();
  return json({ id: f.id });
}
