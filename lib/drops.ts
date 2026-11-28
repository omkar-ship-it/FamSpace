import { and, eq, isNotNull, lte } from "drizzle-orm";
import { after } from "next/server";
import { db } from "./db";
import { circles, posts, users } from "./db/schema";
import { pushCircle, pushTo } from "./push";
import { firstName } from "./people";

/** "tonight at 9:00 pm", "tomorrow at 7:30 am", "on Sat 6 Dec at 8:00 pm", in India time. */
export function opensLabel(at: Date, now = new Date()) {
  const ist = (d: Date) => new Date(d.getTime() + 330 * 60_000);
  const a = ist(at), n = ist(now);
  const day = (d: Date) => Math.floor(d.getTime() / 864e5);
  const time = at.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const diff = day(a) - day(n);
  if (at.getTime() - now.getTime() < 3600e3) return `in ${Math.max(1, Math.round((at.getTime() - now.getTime()) / 60_000))} min`;
  if (diff === 0) return `${a.getUTCHours() >= 17 ? "tonight" : "today"} at ${time}`;
  if (diff === 1) return `tomorrow at ${time}`;
  return `on ${at.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} at ${time}`;
}

/**
 * Surprise drops whose moment has come: tell their people "it just opened".
 *
 * There's no clock running on the server, so this rides along with requests
 * the app makes all the time (the map refresh, location updates). Anyone in
 * the family having FamCircle open is enough for the alert to go out on time.
 * Marking `opened_notified` first means two requests can't both send it.
 */
export function releaseDue() {
  after(async () => {
    const due = await db
      .update(posts)
      .set({ openedNotified: true })
      .where(and(isNotNull(posts.unlockAt), lte(posts.unlockAt, new Date()), eq(posts.openedNotified, false)))
      .returning();
    for (const p of due.slice(0, 20)) {
      const [[author], [circle]] = await Promise.all([
        db.select({ name: users.name }).from(users).where(eq(users.id, p.authorId)).limit(1),
        db.select({ name: circles.name }).from(circles).where(eq(circles.id, p.circleId)).limit(1),
      ]);
      const who = firstName(author?.name);
      const msg = { title: `🎁 ${who}'s surprise drop just opened`, body: p.audioUrl ? "A voice note. Tap to listen." : p.photoUrl ? "A photo. Tap to see it." : p.linkUrl && !p.text ? "A link. Tap to open it." : (p.text ?? "").slice(0, 120), url: `/?c=${p.circleId}&tab=space&post=${p.id}`, tag: `drop-${p.id}`, note: { kind: "opened" as const, circleId: p.circleId, actorId: p.authorId, postId: p.id, text: `'s surprise drop just opened${circle ? ` in ${circle.name}` : ""}` } };
      if (p.audience) await pushTo(p.audience.filter((x) => x !== p.authorId), msg);
      else await pushCircle(p.circleId, p.authorId, msg);
      // And the writer hears that it landed.
      await pushTo([p.authorId], { title: "🎁 Your surprise drop just opened", body: p.audience?.length === 1 ? "They can see it now." : "Everyone can see it now.", url: msg.url, tag: `drop-${p.id}`, note: { kind: "opened", circleId: p.circleId, actorId: p.authorId, postId: p.id, text: "Your surprise drop just opened." } });
    }
  });
}
