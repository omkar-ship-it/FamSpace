import { fail, json, signedIn } from "@/lib/http";
import { unfurl } from "@/lib/unfurl";

/** Preview for the composer, before posting. Signed-in only. */
export async function GET(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const url = new URL(req.url).searchParams.get("url") ?? "";
  const u = await unfurl(url);
  return u ? json(u) : fail("That doesn't look like a link.");
}
