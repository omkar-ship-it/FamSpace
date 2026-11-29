import { and, eq, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { after } from "next/server";
import { db } from "./db";
import { circles, eventRsvps, events, users } from "./db/schema";
import { nextOccurrence, type Repeat } from "./occur";
import { pushCircle, pushTo } from "./push";
import { firstName } from "./people";
import { num, str } from "./http";
import { validMentions } from "./mentions";

export const REPEATS = ["none", "weekly", "monthly", "yearly"] as const;

/** When to remind next: the next start that's still ahead, minus the lead time. */
export function nextRemind(startsAt: Date, repeat: Repeat, remindMinutes: number | null, after = new Date()) {
  if (remindMinutes == null) return null;
  const occ = nextOccurrence(startsAt, repeat, new Date(after.getTime() + remindMinutes * 60_000));
  return occ ? new Date(occ.getTime() - remindMinutes * 60_000) : null;
}

/** "Sat 6 Dec, 7:00 pm" or "Sat 6 Dec" for all-day, in India time. */
export function whenLabel(at: Date, allDay: boolean) {
  const day = at.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  return allDay ? day : `${day}, ${at.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}`;
}

const lead = (m: number) => (m < 0 ? "today" : m === 0 ? "now" : m < 60 ? `in ${m} min` : m < 1440 ? `in ${m / 60} hour${m === 60 ? "" : "s"}` : m === 1440 ? "tomorrow" : `in ${m / 1440} days`);

/**
 * Reminders that are due. Like surprise drops, this rides along with
 * requests the app makes all the time, so no server clock is needed.
 * Each reminder is claimed by moving next_remind_at on first, so two
 * requests can't both send it.
 */
export function remindDue() {
  after(async () => {
    const due = await db.select().from(events).where(and(isNotNull(events.nextRemindAt), lte(events.nextRemindAt, new Date()))).limit(20);
    for (const e of due) {
      const occ = new Date(e.nextRemindAt!.getTime() + (e.remindMinutes ?? 0) * 60_000);
      const following = nextRemind(e.startsAt, e.repeat as Repeat, e.remindMinutes, new Date(occ.getTime() + 60_000));
      const claimed = await db.update(events).set({ nextRemindAt: following }).where(and(eq(events.id, e.id), eq(events.nextRemindAt, e.nextRemindAt!))).returning();
      if (!claimed.length) continue;
      // Skip anyone who said they can't make it.
      const no = await db.select({ u: eventRsvps.userId }).from(eventRsvps).where(and(eq(eventRsvps.eventId, e.id), eq(eventRsvps.status, "no")));
      const skip = new Set(no.map((r) => r.u));
      const msg = { title: `${e.emoji} ${e.title}`, body: e.allDay ? `${(e.remindMinutes ?? 0) > 0 ? "Tomorrow" : "Today"}${e.placeName ? ` · ${e.placeName}` : ""}` : `${lead(e.remindMinutes ?? 0) === "now" ? "Starting now" : `Starts ${lead(e.remindMinutes ?? 0)}`} · ${whenLabel(occ, false).split(", ")[1]}${e.placeName ? ` · ${e.placeName}` : ""}`, url: `/?c=${e.circleId}&tab=calendar&event=${e.id}`, tag: `plan-${e.id}`, note: { kind: "plan" as const, circleId: e.circleId, actorId: e.createdBy, text: `'s plan ${e.emoji} ${e.title} ${lead(e.remindMinutes ?? 0) === "now" ? "is starting" : `starts ${lead(e.remindMinutes ?? 0)}`}` } };
      if (e.audience) await pushTo([...new Set([...e.audience, e.createdBy])].filter((x) => !skip.has(x)), msg);
      else {
        const all = await db.select({ id: sql<string>`m.user_id` }).from(sql`memberships m`).where(sql`m.circle_id = ${e.circleId}`);
        await pushTo(all.map((r) => r.id).filter((x) => !skip.has(x)), msg);
      }
    }
  });
}

/** Tell the people involved that a plan was added. */
export async function announcePlan(e: typeof events.$inferSelect, creator: { id: string; name: string | null }) {
  const [c] = await db.select({ name: circles.name }).from(circles).where(eq(circles.id, e.circleId)).limit(1);
  const who = firstName(creator.name);
  const msg = { title: c?.name ?? "FamCircle", body: `${who} added ${e.emoji} ${e.title} · ${whenLabel(e.startsAt, e.allDay)}`, url: `/?c=${e.circleId}&tab=calendar&event=${e.id}`, tag: `plan-new-${e.id}`, note: { kind: "plan" as const, circleId: e.circleId, actorId: creator.id, text: `added ${e.emoji} ${e.title} · ${whenLabel(e.startsAt, e.allDay)}` } };
  if (e.audience) await pushTo(e.audience.filter((x) => x !== creator.id), msg);
  else await pushCircle(e.circleId, creator.id, msg);
}

export async function plansFor(circleId: string, meId: string) {
  const rows = await db
    .select({ e: events, u: { id: users.id, name: users.name, photoUrl: users.photoUrl, hue: users.hue } })
    .from(events)
    .innerJoin(users, eq(users.id, events.createdBy))
    .where(and(eq(events.circleId, circleId), sql`(${events.audience} is null or ${events.createdBy} = ${meId} or ${meId}::uuid = any(${events.audience}))`));
  const ids = rows.map((r) => r.e.id);
  const rsvps = ids.length ? await db.select().from(eventRsvps).where(inArray(eventRsvps.eventId, ids)) : [];
  return rows.map(({ e, u }) => ({
    id: e.id, title: e.title, emoji: e.emoji, startsAt: e.startsAt, endsAt: e.endsAt, allDay: e.allDay, repeat: e.repeat,
    placeName: e.placeName, notes: e.notes, audience: e.audience, remindMinutes: e.remindMinutes, createdBy: u,
    rsvps: rsvps.filter((r) => r.eventId === e.id).map((r) => ({ userId: r.userId, status: r.status })),
  }));
}

export type PlanInput = { title: string; emoji: string; startsAt: string; endsAt: string | null; allDay: boolean; repeat: string; placeName: string; notes: string; audience: string[] | null; remindMinutes: number | null };

/** Checks a plan from the app; shared by create and edit. */
export async function readPlan(circleId: string, meId: string, b: Partial<PlanInput>) {
  const title = str(b.title, 80);
  if (!title) return { error: "Give the plan a name." } as const;
  const startsAt = new Date(String(b.startsAt));
  if (Number.isNaN(startsAt.getTime())) return { error: "Pick a date." } as const;
  const endsAt = b.endsAt ? new Date(String(b.endsAt)) : null;
  if (endsAt && (Number.isNaN(endsAt.getTime()) || endsAt < startsAt)) return { error: "It can't end before it starts." } as const;
  const repeat = (REPEATS as readonly string[]).includes(String(b.repeat)) ? (b.repeat as Repeat) : "none";
  const audience = b.audience === null || b.audience === undefined ? null : await validMentions(circleId, b.audience, meId);
  if (audience && !audience.length) return { error: "Pick who it's for, or make it for everyone." } as const;
  const rm = num(b.remindMinutes);
  const remindMinutes = rm === null ? null : Math.max(-720, Math.min(10080, Math.round(rm)));
  return {
    plan: {
      title,
      emoji: Array.from(str(b.emoji, 16) || "📅").slice(0, 2).join(""),
      startsAt,
      endsAt,
      allDay: Boolean(b.allDay),
      repeat,
      placeName: str(b.placeName, 80) || null,
      notes: str(b.notes, 500) || null,
      audience,
      remindMinutes,
      nextRemindAt: nextRemind(startsAt, repeat, remindMinutes),
    },
  } as const;
}

