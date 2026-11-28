import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships, posts } from "@/lib/db/schema";
import { body, fail, inCircle, json, num, str } from "@/lib/http";
import { feed } from "@/lib/feed";
import { todaysPrompt } from "@/lib/prompts";
import { pushCircle, pushTo } from "@/lib/push";
import { validMentions } from "@/lib/mentions";
import { firstName } from "@/lib/people";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const before = new URL(req.url).searchParams.get("before");
  const [list] = await Promise.all([
    feed(id, before ? new Date(before) : undefined),
    before ? null : db.update(memberships).set({ lastSeenSpaceAt: new Date() }).where(and(eq(memberships.circleId, id), eq(memberships.userId, r.me.id))),
  ]);
  return json({ posts: list, prompt: todaysPrompt() });
}

export async function POST(req: Request, { params }: P) {
  const { id } = await params;
  const r = await inCircle(id);
  if ("error" in r) return r.error;
  const b = await body<{ mentions: string[]; kind: string; text: string; photoUrl: string; audioUrl: string; audioSeconds: number; audioPeaks: string; lat: number; lng: number; placeName: string }>(req);
  const kind = b.kind === "answer" ? "answer" : b.kind === "checkin" ? "checkin" : "moment";
  const text = str(b.text, 1000), photoUrl = str(b.photoUrl, 600), audioUrl = str(b.audioUrl, 600);
  if (kind !== "checkin" && !text && !photoUrl && !audioUrl) return fail("Add a photo, a voice note or a few words.");
  const audioSeconds = audioUrl ? Math.max(1, Math.min(300, Math.round(num(b.audioSeconds) ?? 1))) : null;
  const audioPeaks = audioUrl ? str(b.audioPeaks, 400).replace(/[^0-9,]/g, "") || null : null;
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
    })
    .returning();
  const who = firstName(r.me.name);
  const msg =
    kind === "checkin"
      ? `${who} checked in${p.placeName ? ` at ${p.placeName}` : ""}. All good.`
      : kind === "answer"
        ? `${who} answered today's question`
        : audioUrl
          ? `${who} sent a voice note${audioSeconds ? ` (${Math.floor(audioSeconds / 60)}:${String(audioSeconds % 60).padStart(2, "0")})` : ""}`
        : photoUrl
          ? `${who} shared a moment${text ? `: ${text.slice(0, 80)}` : ""}`
          : `${who}: ${text.slice(0, 100)}`;
  const url = `/?c=${id}&tab=space&post=${p.id}`;
  const kindOf = kind === "checkin" ? "checkin" : audioUrl ? "voice" : photoUrl ? "photo" : "post";
  const line =
    kind === "checkin" ? `checked in${p.placeName ? ` at ${p.placeName}` : ""}${text ? `: “${text.slice(0, 80)}”` : ""}`
    : audioUrl ? "sent a voice note"
    : photoUrl ? `shared a photo${text ? `: “${text.slice(0, 80)}”` : ""}`
    : `posted: “${text.slice(0, 100)}”`;
  // People who were tagged hear "mentioned you"; everyone else hears the usual.
  const mentioned = await validMentions(id, b.mentions, r.me.id);
  await pushCircle(id, r.me.id, { title: r.circleName ?? "SafeFam", body: msg, url, tag: `post-${id}`, note: { kind: kindOf, circleId: id, actorId: r.me.id, postId: p.id, text: line } }, mentioned);
  if (mentioned.length) await pushTo(mentioned, { title: `${who} mentioned you`, body: text ? text.slice(0, 140) : msg, url, tag: `mention-${p.id}`, note: { kind: "mention", circleId: id, actorId: r.me.id, postId: p.id, text: `mentioned you${text ? `: “${text.slice(0, 100)}”` : ""}` } });
  return json({ id: p.id });
}
