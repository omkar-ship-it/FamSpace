import { eq } from "drizzle-orm";
import { db } from "./db";
import { posts } from "./db/schema";
import { fail, inCircle } from "./http";
import { canSee, sealed } from "./visibility";

/** A post, and proof the caller is in its circle. */
export async function postFor(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: fail("Not found.", 404) } as const;
  const [p] = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
  if (!p) return { error: fail("Not found.", 404) } as const;
  const r = await inCircle(p.circleId);
  if ("error" in r) return { error: r.error } as const;
  // Not for you: indistinguishable from not existing.
  if (!canSee(p, r.me.id)) return { error: fail("Not found.", 404) } as const;
  return { ...r, post: p, sealed: sealed(p, r.me.id) } as const;
}
