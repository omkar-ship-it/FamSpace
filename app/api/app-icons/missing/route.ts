import { inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { appIcons } from "@/lib/db/schema";
import { body, json, signedIn } from "@/lib/http";
import { PKG } from "@/lib/screenKinds";

export const dynamic = "force-dynamic";

/** Which of these apps' icons we don't have yet, so the phone sends only those. */
export async function POST(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const b = await body<{ pkgs: unknown[] }>(req);
  const pkgs = [...new Set((Array.isArray(b.pkgs) ? b.pkgs : []).filter((p): p is string => typeof p === "string" && p.length <= 150 && PKG.test(p)))].slice(0, 60);
  if (!pkgs.length) return json({ missing: [] });
  const have = new Set((await db.select({ pkg: appIcons.pkg }).from(appIcons).where(inArray(appIcons.pkg, pkgs))).map((r) => r.pkg));
  return json({ missing: pkgs.filter((p) => !have.has(p)) });
}
