import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { appIcons } from "@/lib/db/schema";
import { PKG } from "@/lib/screenKinds";

type P = { params: Promise<{ pkg: string }> };

/** An app's icon as a PNG. Public and cached: it's the same icon for everyone. */
export async function GET(_: Request, { params }: P) {
  const { pkg } = await params;
  if (!PKG.test(pkg)) return new Response("Not found", { status: 404 });
  const [row] = await db.select({ png: appIcons.png }).from(appIcons).where(eq(appIcons.pkg, pkg)).limit(1);
  if (!row) return new Response("Not found", { status: 404, headers: { "cache-control": "public, max-age=3600" } });
  return new Response(new Uint8Array(Buffer.from(row.png, "base64")), { headers: { "content-type": "image/png", "cache-control": "public, max-age=604800, stale-while-revalidate=2592000" } });
}
