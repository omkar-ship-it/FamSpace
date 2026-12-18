import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships, posts } from "@/lib/db/schema";
import { fail, inCircle, json, num, str } from "@/lib/http";
import { feed } from "@/lib/feed";
import { todaysPrompt } from "@/lib/prompts";
import { pushCircle, pushTo } from "@/lib/push";
import { validMentions } from "@/lib/mentions";
import { opensLabel } from "@/lib/drops";
import { unfurl } from "@/lib/unfurl";
import { firstName } from "@/lib/people";
import { recentDays, snapshot } from "@/lib/screen";
import { hm } from "@/lib/screenKinds";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const before = new URL(req.url).searchParams.get("before");
  const [list] = await Promise.all([
    feed(id, r.me.id, before ? new Date(before) : undefined),
    before ? null : db.update(memberships).set({ lastSeenSpaceAt: new Date() }).where(and(eq(memberships.circleId, id), eq(memberships.userId, r.me.id))),
  ]);
  return json({ posts: list, prompt: todaysPrompt() });
}

export async function POST(req: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const raw = await req.json().catch(() => null);
  if (raw?.kind === "screen") return shareScreen(id, r, raw);
  const b = ((raw ?? {}) as Partial<{ link: string; audience: string[] | null; unlockAt: string | null; mentions: string[]; kind: string; text: string; photoUrl: string; audioUrl: string; audioSeconds: number; audioPeaks: string; lat: number; lng: number; placeName: string }>);
  const kind = b.kind === "answer" ? "answer" : b.kind === "checkin" ? "checkin" : "moment";
  const text = str(b.text, 1000), photoUrl = str(b.photoUrl, 600), audioUrl = str(b.audioUrl, 600);
  const link = b.link ? await unfurl(String(b.link).slice(0, 600)) : null;
  if (b.link && !link) return fail("That link doesn't look right.");
  if (kind !== "checkin" && !text && !photoUrl && !audioUrl && !link) return fail("Add a photo, a link, a voice note or a few words.");
  const audioSeconds = audioUrl ? Math.max(1, Math.min(300, Math.round(num(b.audioSeconds) ?? 1))) : null;
  const audioPeaks = audioUrl ? str(b.audioPeaks, 400).replace(/[^0-9,]/g, "") || null : null;

  // Who can see it: chosen people in this circle, or (null) everyone.
  const chosen = b.audience === null || b.audience === undefined ? null : await validMentions(id, b.audience, r.me.id);
  if (chosen && !chosen.length) return fail("Pick at least one person, or share with everyone.");
  // A surprise drop: opens between a minute and a year from now.
  let unlockAt: Date | null = null;
  if (b.unlockAt) {
    const t = new Date(String(b.unlockAt));
    if (Number.isNaN(t.getTime()) || t.getTime() < Date.now() + 50_000) return fail("Pick a time at least a minute from now.");
    if (t.getTime() > Date.now() + 366 * 864e5) return fail("Pick a time within a year.");
    if (kind === "checkin") return fail("Check-ins can't be scheduled.");
    unlockAt = t;
  }

  const [p] = await db
    .insert(posts)
    .values({
      circleId: id,
      authorId: r.me.id,
      kind,
      text: text || null,
      photoUrl: photoUrl || null,
      audioUrl: audioUrl || null,
      audioSeconds,
      audioPeaks,
      prompt: kind === "answer" ? todaysPrompt() : null,
      lat: num(b.lat),
      lng: num(b.lng),
      placeName: str(b.placeName, 80) || null,
      audience: chosen,
      unlockAt,
      linkUrl: link?.url ?? null,
      linkTitle: link?.title ?? null,
      linkImage: link?.image ?? null,
      linkSite: link?.site ?? null,
    })
    .returning();
  const who = firstName(r.me.name);
  // On the lock screen: who, in which circle, and what, the way a message reads.
  const title = kind === "checkin" ? `✅ ${who} is okay` : `${who} · ${r.circleName ?? "FamCircle"}`;
  const msg =
    kind === "checkin"
      ? `${p.placeName ? `At ${p.placeName}` : "Checked in"}${text ? ` · “${text.slice(0, 80)}”` : ""}`
      : kind === "answer"
        ? `Answered today's question`
        : audioUrl
          ? `🎙 Voice note${audioSeconds ? ` · ${Math.floor(audioSeconds / 60)}:${String(audioSeconds % 60).padStart(2, "0")}` : ""}`
        : photoUrl
          ? `📷 ${text ? text.slice(0, 100) : "Shared a photo"}`
        : link && !text
          ? `🔗 ${link.title ?? link.site}`
          : text.slice(0, 160);
  const url = `/?c=${id}&tab=space&post=${p.id}`;
  const kindOf = kind === "checkin" ? "checkin" : audioUrl ? "voice" : photoUrl ? "photo" : "post";
  const line =
    kind === "checkin" ? `checked in${p.placeName ? ` at ${p.placeName}` : ""}${text ? `: “${text.slice(0, 80)}”` : ""}`
    : audioUrl ? "sent a voice note"
    : photoUrl ? `shared a photo${text ? `: “${text.slice(0, 80)}”` : ""}`
    : `posted: “${text.slice(0, 100)}”`;
  const tell = (m: Parameters<typeof pushTo>[1], skip: string[] = []) =>
    chosen ? pushTo(chosen.filter((x) => !skip.includes(x)), m) : pushCircle(id, r.me.id, m, skip);

  // A surprise drop: say something is coming and when, never what.
  if (unlockAt) {
    const when = opensLabel(unlockAt);
    await tell({ title: `🎁 ${who} left ${chosen?.length === 1 ? "you" : "the family"} a surprise drop`, body: `It opens ${when}.`, url, tag: `drop-${p.id}`, note: { kind: "drop", circleId: id, actorId: r.me.id, postId: p.id, text: `left ${chosen?.length === 1 ? "you" : "everyone"} a surprise drop. It opens ${when}.` } });
    return json({ id: p.id });
  }

  // People who were tagged hear "mentioned you"; everyone else hears the usual.
  const mentioned = (await validMentions(id, b.mentions, r.me.id)).filter((m) => !chosen || chosen.includes(m));
  await tell({ title, body: msg, url, tag: `post-${p.id}`, note: { kind: kindOf, circleId: id, actorId: r.me.id, postId: p.id, text: line } }, mentioned);
  if (mentioned.length) await pushTo(mentioned, { title: `${who} mentioned you`, body: text ? text.slice(0, 140) : msg, url, tag: `mention-${p.id}`, note: { kind: "mention", circleId: id, actorId: r.me.id, postId: p.id, text: `mentioned you${text ? `: “${text.slice(0, 100)}”` : ""}` } });
  return json({ id: p.id });
}

/** A screen-time snapshot: the numbers frozen now, from what the phone has already sent. */
async function shareScreen(id: string, r: { me: { id: string; name: string | null }; circleName: string | null }, b: { range?: unknown; today?: unknown; text?: unknown }) {
  const range = b.range === "yesterday" || b.range === "week" ? b.range : "today";
  const today = typeof b.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.today) ? b.today : new Date().toISOString().slice(0, 10);
  const snap = snapshot(await recentDays(r.me.id), range, today);
  if (!snap) return fail("No screen time to share yet. Open the app on your phone first.");
  const text = str(b.text, 300);
  const [p] = await db.insert(posts).values({ circleId: id, authorId: r.me.id, kind: "screen", text: text || null, data: snap }).returning();
  const who = firstName(r.me.name);
  const when = range === "week" ? "this week" : range;
  const line = `shared screen time: ${hm(snap.total, snap.approx)} ${when}`;
  await pushCircle(id, r.me.id, { title: `${who} · ${r.circleName ?? "FamCircle"}`, body: `📱 ${hm(snap.total, snap.approx)} of screen time ${when}${text ? ` · “${text.slice(0, 80)}”` : ""}`, url: `/?c=${id}&tab=space&post=${p.id}`, tag: `post-${p.id}`, note: { kind: "post", circleId: id, actorId: r.me.id, postId: p.id, text: line } });
  return json({ id: p.id });
}
