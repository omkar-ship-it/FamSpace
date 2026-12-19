import { db } from "@/lib/db";
import { appIcons } from "@/lib/db/schema";
import { body, fail, json, signedIn } from "@/lib/http";
import { PKG } from "@/lib/screenKinds";

export const dynamic = "force-dynamic";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** A phone sends icons for apps we didn't have: { icons: { "com.linkedin.android": "<base64 png>" } }. */
export async function POST(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = await body<{ icons: Record<string, unknown> }>(req);
  const rows = Object.entries(b.icons && typeof b.icons === "object" ? b.icons : {})
    .slice(0, 30)
    .filter(([pkg, png]) => pkg.length <= 150 && PKG.test(pkg) && typeof png === "string" && png.length <= 60_000)
    .map(([pkg, png]) => ({ pkg, png: png as string, bytes: Buffer.from(png as string, "base64") }))
    // A real PNG, and small: these are 96×96 icons.
    .filter((r) => r.bytes.length > 60 && r.bytes.length <= 40_000 && r.bytes.subarray(0, 8).equals(PNG));
  if (!rows.length) return fail("No icons.");
  await db.insert(appIcons).values(rows.map(({ pkg, png }) => ({ pkg, png }))).onConflictDoNothing();
  return json({ ok: true, saved: rows.length });
}
