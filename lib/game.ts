/**
 * Today's Game. Every morning at 6 (India time) each circle of two or more
 * gets three questions: one pick, one who, one say. Everyone answers on their
 * own; answers stay hidden until everyone in the circle has played, then the
 * whole circle sees them together.
 */
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "./db";
import { circles, gameAnswers, gameDrops, memberships } from "./db/schema";
import { COUPLE, FAMILY, type QKind, type Question } from "./gameQuestions";
import { pushCircle, pushTo } from "./push";

const ALL = new Map([...FAMILY, ...COUPLE].map((q) => [q.id, q]));
const KINDS: QKind[] = ["pick", "who", "say"];
const IST = 5.5 * 3600_000;
export const DROP_HOUR = 6;
export const SAY_MAX = 200;

/** The game day: India date, where a day starts at 6 am (before 6 it's still yesterday's game). */
export function gameDay(now = Date.now()) {
  return new Date(now + IST - DROP_HOUR * 3600_000).toISOString().slice(0, 10);
}

/** Couple questions only while the circle is set to Couple and is exactly two people. */
export const usesCouple = (type: string, size: number) => type === "couple" && size === 2;

function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/**
 * Three questions, one of each kind, that this circle hasn't had. When a kind
 * runs out, the one asked longest ago comes back.
 */
export function chooseQuestions(pool: Question[], usedNewestFirst: string[], seed: string) {
  const usedAt = new Map<string, number>();
  usedNewestFirst.forEach((id, i) => { if (!usedAt.has(id)) usedAt.set(id, i); });
  return KINDS.map((kind, k) => {
    const of = pool.filter((q) => q.kind === kind);
    const fresh = of.filter((q) => !usedAt.has(q.id));
    if (fresh.length) return fresh[hash(seed + k) % fresh.length].id;
    // All used: the one asked longest ago (largest index in newest-first order).
    return of.reduce((a, b) => ((usedAt.get(b.id) ?? 0) > (usedAt.get(a.id) ?? 0) ? b : a)).id;
  });
}

async function circleInfo(circleId: string) {
  const [c] = await db.select({ type: circles.gameType, name: circles.name, emoji: circles.emoji }).from(circles).where(eq(circles.id, circleId)).limit(1);
  const members = await db.select({ id: memberships.userId }).from(memberships).where(eq(memberships.circleId, circleId));
  return { type: c?.type ?? "family", name: c?.name ?? "", emoji: c?.emoji ?? "🏡", members: members.map((m) => m.id) };
}

/** Today's drop for the circle, made the first time anyone (or the morning job) asks. Null for a circle of one. */
export async function ensureDrop(circleId: string, day = gameDay()) {
  const [have] = await db.select().from(gameDrops).where(and(eq(gameDrops.circleId, circleId), eq(gameDrops.day, day))).limit(1);
  if (have) return have;
  const info = await circleInfo(circleId);
  if (info.members.length < 2) return null;
  const past = await db.select({ q: gameDrops.questions }).from(gameDrops).where(eq(gameDrops.circleId, circleId)).orderBy(desc(gameDrops.day)).limit(400);
  const pool = usesCouple(info.type, info.members.length) ? COUPLE : FAMILY;
  const questions = chooseQuestions(pool, past.flatMap((p) => p.q), `${circleId}:${day}`);
  await db.insert(gameDrops).values({ circleId, day, questions }).onConflictDoNothing();
  const [made] = await db.select().from(gameDrops).where(and(eq(gameDrops.circleId, circleId), eq(gameDrops.day, day))).limit(1);
  return made ?? null;
}

/** Days in a row (ending today, or yesterday if today isn't counted yet) when at least two people played. */
export async function streak(circleId: string, today = gameDay()) {
  const rows = await db
    .select({ day: gameDrops.day, n: sql<number>`count(${gameAnswers.userId})::int` })
    .from(gameDrops)
    .leftJoin(gameAnswers, eq(gameAnswers.dropId, gameDrops.id))
    .where(eq(gameDrops.circleId, circleId))
    .groupBy(gameDrops.day)
    .orderBy(desc(gameDrops.day))
    .limit(400);
  const played = new Set(rows.filter((r) => r.n >= 2).map((r) => r.day));
  const prev = (d: string) => new Date(Date.parse(d + "T00:00:00Z") - 864e5).toISOString().slice(0, 10);
  let d = played.has(today) ? today : prev(today), n = 0;
  while (played.has(d)) { n++; d = prev(d); }
  return n;
}

export type GameView = {
  type: "family" | "couple";
  couple: boolean;
  streak: number;
  drop: null | {
    id: string;
    day: string;
    questions: { id: string; kind: QKind; text: string; options?: string[] }[];
    played: string[];
    waiting: string[];
    mine: string[] | null;
    revealed: boolean;
    answers: { userId: string; answers: string[] }[] | null;
  };
};

/** What one person sees: the questions, who has played, their own answers, and everyone's once revealed. */
export async function gameView(circleId: string, meId: string): Promise<GameView> {
  const info = await circleInfo(circleId);
  const drop = await ensureDrop(circleId);
  const type = info.type === "couple" ? "couple" : "family";
  const base = { type, couple: usesCouple(info.type, info.members.length), streak: await streak(circleId) } as const;
  if (!drop) return { ...base, drop: null };
  const rows = await db.select({ userId: gameAnswers.userId, answers: gameAnswers.answers }).from(gameAnswers).where(eq(gameAnswers.dropId, drop.id));
  const played = rows.map((r) => r.userId);
  const waiting = info.members.filter((m) => !played.includes(m));
  let revealed = Boolean(drop.revealedAt);
  // Someone left the circle and now everyone remaining has played: open it (quietly).
  if (!revealed && rows.length >= 2 && waiting.length === 0) {
    await db.update(gameDrops).set({ revealedAt: new Date() }).where(and(eq(gameDrops.id, drop.id), isNull(gameDrops.revealedAt)));
    revealed = true;
  }
  const mine = rows.find((r) => r.userId === meId)?.answers ?? null;
  return {
    ...base,
    drop: {
      id: drop.id,
      day: drop.day,
      questions: drop.questions.map((id) => ALL.get(id)).filter((q): q is Question => Boolean(q)).map((q) => ({ id: q.id, kind: q.kind, text: q.text, options: q.options })),
      played,
      waiting,
      mine,
      revealed,
      // Others' answers only once everyone has played (and only to someone who played).
      answers: revealed && mine ? rows : null,
    },
  };
}

/** Checks one person's answers against the drop. Returns them cleaned, or an error. */
export function checkAnswers(questionIds: string[], raw: unknown, members: string[]): string[] | { error: string } {
  if (!Array.isArray(raw) || raw.length !== questionIds.length) return { error: "Answer all three." };
  const out: string[] = [];
  for (let i = 0; i < questionIds.length; i++) {
    const q = ALL.get(questionIds[i]);
    const v = typeof raw[i] === "string" ? (raw[i] as string).trim() : "";
    if (!q) return { error: "That game has changed. Pull to refresh." };
    if (q.kind === "pick") {
      const n = Number(v);
      if (!/^\d+$/.test(v) || n >= (q.options?.length ?? 0)) return { error: "Pick an answer." };
    } else if (q.kind === "who") {
      if (!members.includes(v)) return { error: "Pick someone in the circle." };
    } else if (!v) return { error: "Write a few words." };
    out.push(q.kind === "say" ? v.slice(0, SAY_MAX) : v);
  }
  return out;
}

/** Saves someone's answers; when they're the last to play, the circle is told. */
export async function playDrop(circleId: string, me: { id: string; name: string | null }, dropId: string, raw: unknown) {
  const [drop] = await db.select().from(gameDrops).where(and(eq(gameDrops.id, dropId), eq(gameDrops.circleId, circleId))).limit(1);
  if (!drop) return { error: "That game is over. A new one is here." };
  if (drop.day !== gameDay()) return { error: "That game is over. A new one is here." };
  const info = await circleInfo(circleId);
  const clean = checkAnswers(drop.questions, raw, info.members);
  if (!Array.isArray(clean)) return clean;
  const ins = await db.insert(gameAnswers).values({ dropId, userId: me.id, answers: clean }).onConflictDoNothing().returning();
  if (!ins.length) return { error: "You've already played today." };
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(gameAnswers).where(eq(gameAnswers.dropId, dropId));
  const answered = await db.select({ u: gameAnswers.userId }).from(gameAnswers).where(and(eq(gameAnswers.dropId, dropId), inArray(gameAnswers.userId, info.members)));
  if (n >= 2 && answered.length >= info.members.length) {
    const [opened] = await db.update(gameDrops).set({ revealedAt: new Date() }).where(and(eq(gameDrops.id, dropId), isNull(gameDrops.revealedAt))).returning();
    if (opened) {
      await pushCircle(circleId, me.id, {
        title: `${info.emoji} ${info.name}`,
        body: "🎉 Everyone played today's game. See what everyone said!",
        url: `/?c=${circleId}&tab=space`,
        tag: `game-${circleId}`,
        note: { kind: "game", circleId, actorId: me.id, text: `finished today's game. Everyone's in, see the answers` },
      });
    }
    return { ok: true, revealed: true };
  }
  return { ok: true, revealed: false };
}

/** The 6 am job: make every circle's drop and tell everyone, once per day. Safe to run twice. */
export async function morningDrops() {
  const day = gameDay();
  const rows = await db
    .select({ c: memberships.circleId, n: sql<number>`count(*)::int` })
    .from(memberships)
    .groupBy(memberships.circleId)
    .having(sql`count(*) >= 2`);
  let told = 0;
  for (const r of rows) {
    const drop = await ensureDrop(r.c, day);
    if (!drop || drop.notifiedAt) continue;
    const [mark] = await db.update(gameDrops).set({ notifiedAt: new Date() }).where(and(eq(gameDrops.id, drop.id), isNull(gameDrops.notifiedAt))).returning();
    if (!mark) continue;
    const info = await circleInfo(r.c);
    await pushTo(info.members, { title: `${info.emoji} ${info.name}`, body: "☀️ Today's 3 questions are here. Play to see everyone's answers.", url: `/?c=${r.c}&tab=space`, tag: `game-${r.c}` });
    told++;
  }
  return { day, circles: rows.length, told };
}
