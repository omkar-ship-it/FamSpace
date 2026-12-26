import { and, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships, notifications } from "@/lib/db/schema";
import { body, fail, inCircle, json, str } from "@/lib/http";
import { pushTo } from "@/lib/push";
import { firstName } from "@/lib/people";
import { GESTURES, fromEmoji, gesture } from "@/lib/gestures";

/** Send Love: a gesture (hug, punch, flowers…) to one person, with a few words if they like. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const b = await body<{ userId: string; emoji: string; text: string; gesture: string }>(req);
  const to = str(b.userId, 40);
  // Newer apps name the gesture; older ones send just an emoji.
  const g = GESTURES.some((x) => x.id === b.gesture) ? gesture(String(b.gesture)) : fromEmoji(String(b.emoji ?? ""));
  const emoji = g.emoji;
  const note = str(b.text, 80).replace(/\s+/g, " ");
  if (to === r.me.id) return fail("Send it to someone else.");
  const [m] = await db.select().from(memberships).where(and(eq(memberships.circleId, id), eq(memberships.userId, to))).limit(1);
  if (!m) return fail("They're not in this circle.");
  // The same gesture without words: once every 10 seconds to the same person, so a held finger
  // can't spam (a punch then a sorry both go). Notes always go.
  if (!note) {
    const [recent] = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.userId, to), eq(notifications.actorId, r.me.id), eq(notifications.kind, "buzz"), eq(notifications.text, g.inbox), gt(notifications.createdAt, new Date(Date.now() - 10_000))))
      .limit(1);
    if (recent) return json({ ok: true, again: true });
  }
  const who = firstName(r.me.name);
  // `e` is the emoji older apps show; `g` the gesture newer ones show.
  const url = `/?c=${id}&buzz=${r.me.id}&g=${g.id}&e=${encodeURIComponent(emoji)}${note ? `&m=${encodeURIComponent(note)}` : ""}`;
  await pushTo([to], {
    title: g.title(who),
    body: note || g.body,
    url,
    // Each note is its own notification: a second one never replaces the first.
    tag: `buzz-${r.me.id}-${Date.now().toString(36)}`,
    from: { id: r.me.id, name: r.me.name, photoUrl: r.me.photoUrl, hue: r.me.hue },
    vibrate: g.vibrate,
    note: { kind: "buzz", circleId: id, actorId: r.me.id, text: note ? `${g.inbox} “${note}”` : g.inbox },
  });
  return json({ ok: true });
}
