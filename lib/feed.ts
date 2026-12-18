import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { db } from "./db";
import { comments, posts, reactions, reports, users } from "./db/schema";
import { sealed, visibleTo } from "./visibility";

export async function feed(circleId: string, meId: string, before?: Date, limit = 30) {
  const rows = await db
    .select({ p: posts, u: { id: users.id, name: users.name, photoUrl: users.photoUrl, hue: users.hue } })
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .where(and(eq(posts.circleId, circleId), visibleTo(meId), sql`not exists (select 1 from ${reports} where ${reports.postId} = ${posts.id} and ${reports.reporterId} = ${meId})`, before ? lt(posts.createdAt, before) : undefined))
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
  const now = new Date();
  return rows.map(({ p, u }) => {
    // A sealed surprise drop shows who it's from and when it opens. Nothing else leaves the server.
    const locked = sealed(p, meId, now);
    return {
      id: p.id,
      kind: p.kind,
      text: locked ? null : p.text,
      photoUrl: locked ? null : p.photoUrl,
      audioUrl: locked ? null : p.audioUrl,
      audioSeconds: locked ? null : p.audioSeconds,
      audioPeaks: locked ? null : p.audioPeaks,
      prompt: p.prompt,
      placeName: locked ? null : p.placeName,
      lat: locked ? null : p.lat,
      lng: locked ? null : p.lng,
      resolvedAt: p.resolvedAt,
      data: locked ? null : p.data,
      createdAt: p.createdAt,
      unlockAt: p.unlockAt,
      link: locked || !p.linkUrl ? null : { url: p.linkUrl, title: p.linkTitle, image: p.linkImage, site: p.linkSite },
      locked,
      audience: p.audience,
      author: u,
      reactions: locked ? [] : rx.filter((r) => r.postId === p.id).map((r) => ({ userId: r.userId, emoji: r.emoji })),
      comments: locked ? [] : cm.filter((c) => c.c.postId === p.id).map((c) => ({ id: c.c.id, text: c.c.text, createdAt: c.c.createdAt, author: c.u })),
    };
  });
}
export type FeedPost = Awaited<ReturnType<typeof feed>>[number];
