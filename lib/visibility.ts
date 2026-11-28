import { sql, type SQL } from "drizzle-orm";
import { posts } from "./db/schema";

/** A post is visible to the whole circle, or to its chosen people and the writer. */
export const visibleTo = (userId: string): SQL =>
  sql`(${posts.audience} is null or ${posts.authorId} = ${userId} or ${userId}::uuid = any(${posts.audience}))`;

export function canSee(p: { audience: string[] | null; authorId: string }, userId: string) {
  return !p.audience || p.authorId === userId || p.audience.includes(userId);
}

/** Still sealed for this person: a surprise drop that hasn't opened, written by someone else. */
export function sealed(p: { unlockAt: Date | null; authorId: string }, userId: string, now = new Date()) {
  return Boolean(p.unlockAt && p.unlockAt > now && p.authorId !== userId);
}
