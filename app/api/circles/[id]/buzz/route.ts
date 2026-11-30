import { and, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships, notifications } from "@/lib/db/schema";
import { body, fail, inCircle, json, str } from "@/lib/http";
import { pushTo } from "@/lib/push";
import { firstName } from "@/lib/people";

/** What can be sent. */
const LOVE = ["❤️", "💛", "🤗", "😘", "🥹", "🙏", "☕", "🌙"];

/** Two soft beats, a pause, two more: what "thinking of you" feels like in the hand. */
const HEARTBEAT = [90, 110, 160, 650, 90, 110, 160];

/** "Thinking of you": a buzz to one person, with a feeling and, if they like, a few words. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const b = await body<{ userId: string; emoji: string; text: string }>(req);
  const to = str(b.userId, 40);
  const emoji = LOVE.includes(String(b.emoji)) ? String(b.emoji) : "❤️";
  const note = str(b.text, 80).replace(/\s+/g, " ");
  if (to === r.me.id) return fail("Send it to someone else.");
  const [m] = await db.select().from(memberships).where(and(eq(memberships.circleId, id), eq(memberships.userId, to))).limit(1);
  if (!m) return fail("They're not in this circle.");
  // Quick hearts: one every 10 seconds to the same person, so a held finger can't spam. Notes always go.
  if (!note) {
    const [recent] = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.userId, to), eq(notifications.actorId, r.me.id), eq(notifications.kind, "buzz"), gt(notifications.createdAt, new Date(Date.now() - 10_000))))
      .limit(1);
    if (recent) return json({ ok: true, again: true });
  }
  const who = firstName(r.me.name);
  const url = `/?c=${id}&buzz=${r.me.id}&e=${encodeURIComponent(emoji)}${note ? `&m=${encodeURIComponent(note)}` : ""}`;
  await pushTo([to], {
    title: note ? `${emoji} ${who}` : `${emoji} ${who} is thinking of you`,
    body: note || "Open FamCircle to send one back.",
    url,
    // Each note is its own notification: a second one never replaces the first.
    tag: `buzz-${r.me.id}-${Date.now().toString(36)}`,
    from: { id: r.me.id, name: r.me.name, photoUrl: r.me.photoUrl, hue: r.me.hue },
    vibrate: HEARTBEAT,
    note: { kind: "buzz", circleId: id, actorId: r.me.id, text: note ? `sent ${emoji} “${note}”` : `is thinking of you ${emoji}` },
  });
  return json({ ok: true });
}
