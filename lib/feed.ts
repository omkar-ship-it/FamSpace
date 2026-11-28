import { and, desc, eq, inArray, lt } from "drizzle-orm";
import { db } from "./db";
import { comments, posts, reactions, users } from "./db/schema";

export async function feed(circleId: string, before?: Date, limit = 30) {
  const rows = await db
    .select({ p: posts, u: { id: users.id, name: users.name, photoUrl: users.photoUrl, hue: users.hue } })
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .where(before ? and(eq(posts.circleId, circleId), lt(posts.createdAt, before)) : eq(posts.circleId, circleId))
    .orderBy(desc(posts.createdAt))
    .limit(limit);
  const ids = rows.map((r) => r.p.id);
  const [rx, cm] = ids.length
    ? await Promise.all([
        db.select().from(reactions).where(inArray(reactions.postId, ids)),
        db
          .select({ c: comments, u: { id: users.id, name: users.name, photoUrl: users.photoUrl, hue: users.hue } })
          .from(comments)
          .innerJoin(users, eq(users.id, comments.authorId))
          .where(inArray(comments.postId, ids))
          .orderBy(comments.createdAt),
      ])
    : [[], []];
  return rows.map(({ p, u }) => ({
    id: p.id,
    kind: p.kind,
    text: p.text,
    photoUrl: p.photoUrl,
    audioUrl: p.audioUrl,
    audioSeconds: p.audioSeconds,
    audioPeaks: p.audioPeaks,
    prompt: p.prompt,
    placeName: p.placeName,
    lat: p.lat,
    lng: p.lng,
    resolvedAt: p.resolvedAt,
    createdAt: p.createdAt,
    author: u,
    reactions: rx.filter((r) => r.postId === p.id).map((r) => ({ userId: r.userId, emoji: r.emoji })),
    comments: cm.filter((c) => c.c.postId === p.id).map((c) => ({ id: c.c.id, text: c.c.text, createdAt: c.c.createdAt, author: c.u })),
  }));
}
export type FeedPost = Awaited<ReturnType<typeof feed>>[number];
