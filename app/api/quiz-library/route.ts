import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { circles, memberships } from "@/lib/db/schema";
import { inCircle, json, signedIn } from "@/lib/http";
import { usesCouple } from "@/lib/game";
import { TOPICS } from "@/lib/quizLibrary";

export const dynamic = "force-dynamic";

/** Ready-made questions for Make a quiz, by topic. ?circle=: couple topics only for a couple circle. */
export async function GET(req: Request) {
  const circle = new URL(req.url).searchParams.get("circle");
  let couple = false;
  if (circle) {
    const r = await inCircle(circle);
    if ("error" in r) return r.error;
    const [c] = await db.select({ type: circles.gameType }).from(circles).where(eq(circles.id, circle)).limit(1);
    const n = (await db.select({ u: memberships.userId }).from(memberships).where(eq(memberships.circleId, circle))).length;
    couple = usesCouple(c?.type ?? "family", n);
  } else {
    const me = await signedIn();
    if (me instanceof Response) return me;
  }
  // A couple circle sees its couple topics first.
  const topics = couple ? [...TOPICS.filter((t) => t.couple), ...TOPICS.filter((t) => !t.couple)] : TOPICS.filter((t) => !t.couple);
  return json({ topics: topics.map((t) => ({ id: t.id, title: t.title, emoji: t.emoji, items: t.items })) });
}
