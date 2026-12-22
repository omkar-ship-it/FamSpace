import { json, signedIn } from "@/lib/http";
import { TOPICS } from "@/lib/quizLibrary";

export const dynamic = "force-dynamic";

/** Ready-made questions for Make a quiz, by topic. */
export async function GET() {
  const me = await signedIn();
  if (me instanceof Response) return me;
  return json({ topics: TOPICS });
}
