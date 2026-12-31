/**
 * Games people start for chosen people in their circle: their own quiz, a
 * festival pack, or family trivia; in their own time or live.
 *
 * In your own time: everyone answers when they like; results open when all
 * the players have finished.
 * Live: the host starts; each question is open for 20 seconds (or until all
 * who joined have answered), then everyone sees the answer and the scores,
 * and the host moves on.
 *
 * Only the creator and the players ever see a game.
 */
import { and, desc, eq, gte, inArray, or, sql } from "drizzle-orm";
import { db } from "./db";
import { circles, gamePlays, games, memberships, users, type GameQ } from "./db/schema";
import { packById } from "./gamePacks";
import { triviaGame } from "./trivia";
import { pushTo } from "./push";
import { firstName } from "./people";
import { guessSecret, lockSecret, secretStatus, secretView } from "./secret100";
import { WORD, guessWord, lockWord, wordStatus, wordView } from "./secretWord";
import { morrisStatus, morrisView, playMorris, resignMorris, startMorris } from "./morris";
import { PULI, movePuli, puliStatus, puliView, startPuli } from "./puli";

export const LIVE_SECS = 20;
const GRACE = 2_000;
const MAX_Q = 10;

type Game = typeof games.$inferSelect;
type Play = typeof gamePlays.$inferSelect;
type Err = { error: string; status?: number };

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Checks a quiz someone wrote: 1–10 questions, 2–4 options, the right one marked. */
export function checkQuiz(raw: unknown): GameQ[] | Err {
  if (!Array.isArray(raw) || !raw.length) return { error: "Add at least one question." };
  if (raw.length > MAX_Q) return { error: `Up to ${MAX_Q} questions.` };
  const out: GameQ[] = [];
  for (const [i, q] of raw.entries()) {
    const text = clean(q?.text, 140);
    const options = Array.isArray(q?.options) ? q.options.map((o: unknown) => clean(o, 60)).filter(Boolean) : [];
    const answer = Number(q?.answer);
    if (!text) return { error: `Question ${i + 1} needs words.` };
    if (options.length < 2 || options.length > 4) return { error: `Question ${i + 1} needs 2 to 4 answers.` };
    if (new Set(options.map((o: string) => o.toLowerCase())).size !== options.length) return { error: `Question ${i + 1} has the same answer twice.` };
    if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) return { error: `Mark the right answer for question ${i + 1}.` };
    out.push({ text, kind: "pick", options, answer });
  }
  return out;
}

async function members(circleId: string) {
  return (await db.select({ id: memberships.userId }).from(memberships).where(eq(memberships.circleId, circleId))).map((m) => m.id);
}

/** Starts a game. Players get a notification ("Join now" for live). */
export async function createGame(circleId: string, me: { id: string; name: string | null }, b: { kind?: unknown; title?: unknown; emoji?: unknown; questions?: unknown; pack?: unknown; players?: unknown; live?: unknown; stake?: unknown; side?: unknown }): Promise<Game | Err> {
  const kind = b.kind === "quiz" || b.kind === "pack" || b.kind === "trivia" || b.kind === "secret" || b.kind === "word" || b.kind === "morris" || b.kind === "puli" ? b.kind : null;
  if (!kind) return { error: "Pick a game." };
  const inCircle = await members(circleId);
  const picked = Array.isArray(b.players) ? [...new Set(b.players.filter((p): p is string => typeof p === "string" && inCircle.includes(p)))] : [];
  if (kind === "secret" || kind === "word") return startSecret(circleId, me, picked.filter((p) => p !== me.id), b.live === true, b.stake, kind);
  if (kind === "puli") return startPuli(circleId, me, picked.filter((p) => p !== me.id), b.stake, b.side);
  if (kind === "morris") return startMorris(circleId, me, picked.filter((p) => p !== me.id), b.live === true, b.stake);
  // You don't play your own quiz (you know the answers); you do play packs and trivia.
  const players = kind === "quiz" ? picked.filter((p) => p !== me.id) : [...new Set([me.id, ...picked])];
  if (!players.some((p) => p !== me.id)) return { error: "Pick at least one person to play with." };
  let title: string, emoji: string, questions: GameQ[];
  if (kind === "quiz") {
    const q = checkQuiz(b.questions);
    if (!Array.isArray(q)) return q;
    questions = q;
    title = clean(b.title, 60) || `${firstName(me.name)}'s quiz`;
    emoji = clean(b.emoji, 8) || "✍️";
  } else if (kind === "pack") {
    const p = packById(typeof b.pack === "string" ? b.pack : "");
    if (!p) return { error: "That pack isn't here." };
    ({ title, emoji, questions } = p);
  } else {
    questions = await triviaGame(circleId);
    if (questions.length < 3) return { error: "Trivia needs a few questions first. Add family facts or birthdays." };
    title = "Family trivia";
    emoji = "🧠";
  }
  const live = b.live === true;
  const [g] = await db.insert(games).values({ circleId, createdBy: me.id, kind, title, emoji, questions, players, live, phase: live ? "lobby" : "open" }).returning();
  const [c] = await db.select({ name: circles.name }).from(circles).where(eq(circles.id, circleId)).limit(1);
  const who = firstName(me.name);
  await pushTo(players.filter((p) => p !== me.id), {
    title: live ? `⚡ ${who} is starting a live game` : `${emoji} ${who} sent you a game`,
    body: live ? `${title} · Join now in ${c?.name ?? "your circle"}` : `${title} · Play whenever you like`,
    url: `/?c=${circleId}&tab=games&game=${g.id}`,
    tag: `game-${g.id}`,
    note: { kind: "game", circleId, actorId: me.id, text: live ? `is starting a live game: ${title}. Join now` : `sent you a game: ${title}` },
  });
  return g;
}

/** Secret100 and Secret Word: you and one other person; who guesses first is down to chance. */
async function startSecret(circleId: string, me: { id: string; name: string | null }, others: string[], live: boolean, rawStake?: unknown, kind: "secret" | "word" = "secret"): Promise<Game | Err> {
  if (others.length !== 1) return { error: "Pick one person to challenge." };
  // Optional bet: one short line, single spaces, no line breaks.
  const stake = typeof rawStake === "string" ? rawStake.replace(/\s+/g, " ").trim().slice(0, 40) || null : null;
  // One game waiting for numbers per pair (the database enforces it): if you both tap Rematch at
  // once, or "Start" is sent again after a stalled connection, you land in the same game.
  const pair = [me.id, others[0]].sort().join(":");
  const pairKey = kind === "word" ? `word:${pair}` : pair;
  const players = Math.random() < 0.5 ? [me.id, others[0]] : [others[0], me.id];
  const create = () => db.insert(games).values({ circleId, createdBy: me.id, kind, title: kind === "word" ? WORD.title : "Secret100", emoji: kind === "word" ? WORD.emoji : "❓", questions: [], players, live, phase: "setup", stake, pairKey }).onConflictDoNothing().returning();
  const waiting = () => db.select().from(games).where(and(eq(games.circleId, circleId), eq(games.pairKey, pairKey))).limit(1);
  let [g] = await create();
  if (!g) {
    const [w] = await waiting();
    if (w && w.phase === "setup" && w.createdAt.getTime() > Date.now() - 10 * 60_000) return w;
    // Left waiting over 10 minutes: the fresh challenge replaces it (so the list doesn't show two).
    // Already under way: let it be and start a fresh one.
    if (w && w.phase === "setup") await db.delete(games).where(and(eq(games.id, w.id), eq(games.phase, "setup")));
    else if (w) await db.update(games).set({ pairKey: null }).where(eq(games.id, w.id));
    [g] = await create();
    if (!g) { const [again] = await waiting(); if (again) return again; return { error: "Try again." }; }
  }
  const who = firstName(me.name);
  const word = kind === "word";
  const name = word ? WORD.title : "Secret100";
  await pushTo(others, {
    title: live ? `⚡ ${who} challenged you to ${name}` : `${word ? WORD.emoji : "❓"} ${who} challenged you to ${name}`,
    body: `${stake ? `🎁 Playing for: ${stake}. ` : ""}${live ? `Join now: lock in your secret ${word ? "word" : "number"}` : word ? "Lock in a secret 5-letter word and start guessing" : "Lock in your secret number (1 to 100) and start guessing"}`,
    url: `/?c=${circleId}&tab=games&game=${g.id}`,
    tag: `game-${g.id}`,
    note: { kind: "game", circleId, actorId: me.id, text: `challenged you to ${name}` },
  });
  return g;
}

/** Live: the question that's open right now has closed (time's up, or everyone who joined answered). */
function closed(g: Game, plays: Play[], now: number) {
  if (g.phase !== "question" || !g.stepAt) return false;
  if (now > g.stepAt.getTime() + LIVE_SECS * 1000) return true;
  const joined = plays.filter((p) => g.players.includes(p.userId));
  return joined.length > 0 && joined.every((p) => p.answers[g.step] != null);
}

/** Points: in your own time 1 per right answer; live 100 plus up to 50 for speed. */
export function points(q: GameQ, a: { v: string; ms?: number } | null, live: boolean) {
  if (q.answer === undefined || !a || a.v !== String(q.answer)) return 0;
  return live ? 100 + Math.round(50 * Math.max(0, 1 - (a.ms ?? LIVE_SECS * 1000) / (LIVE_SECS * 1000))) : 1;
}

type People = { id: string; name: string | null; photoUrl: string | null; hue: number }[];
/** A game, its plays and its people, all in one round trip to the database. */
export type Loaded = { g: Game; plays: Play[]; people: People };
export async function fetchGame(id: string): Promise<Loaded | null> {
  const [[g], plays, people] = await Promise.all([
    db.select().from(games).where(eq(games.id, id)).limit(1),
    db.select().from(gamePlays).where(eq(gamePlays.gameId, id)),
    db.select({ id: users.id, name: users.name, photoUrl: users.photoUrl, hue: users.hue }).from(users)
      .where(sql`${users.id} in (select jsonb_array_elements_text(players)::uuid from games where id = ${id} union select created_by from games where id = ${id})`),
  ]);
  return g ? { g, plays, people } : null;
}

/** Everything one person may see of a game. */
export async function gameFor(id: string, meId: string, pre?: Loaded | null) {
  const f = pre === undefined ? await fetchGame(id) : pre;
  return f ? viewOf(f, meId) : null;
}

/** What one person sees, from what's already loaded (no database). */
export function viewOf({ g, plays: rows, people }: Loaded, meId: string) {
  // A steady order, so nothing on screen reshuffles between refreshes.
  const plays = [...rows].sort((a, b) => a.userId.localeCompare(b.userId));
  if (g.createdBy !== meId && !g.players.includes(meId)) return null;
  const now = Date.now();
  const secret = g.kind === "secret" ? secretView(g, plays, meId) : null;
  const word = g.kind === "word" ? wordView(g, plays, meId) : null;
  const morris = g.kind === "morris" ? morrisView(g, plays) : null;
  const puli = g.kind === "puli" ? puliView(g, plays) : null;
  const isClosed = closed(g, plays, now);
  const phase = secret?.winner || word?.winner || morris?.end || puli?.end ? "done" : g.phase === "question" && isClosed ? "reveal" : g.phase;
  // How many questions' answers are open to see.
  const open = g.phase === "done" ? g.questions.length : g.live && phase === "reveal" ? g.step + 1 : g.live && g.phase === "question" ? g.step : 0;
  const quizMaker = g.kind === "quiz" && g.createdBy === meId;
  const mine = plays.find((p) => p.userId === meId);
  const shown = g.live ? Math.min(g.phase === "lobby" ? 0 : g.step + 1, g.questions.length) : g.questions.length;
  const scores = plays
    .filter((p) => g.players.includes(p.userId))
    .map((p) => ({ userId: p.userId, score: g.questions.slice(0, open).reduce((s, q, i) => s + points(q, p.answers[i], g.live), 0) }))
    .sort((a, b) => b.score - a.score);
  return {
    id: g.id,
    circleId: g.circleId,
    kind: g.kind,
    title: g.kind === "puli" ? PULI.title : g.title,
    emoji: g.emoji,
    createdBy: g.createdBy,
    live: g.live,
    phase,
    step: g.step,
    stepAt: g.stepAt?.toISOString() ?? null,
    serverNow: new Date(now).toISOString(),
    liveSecs: LIVE_SECS,
    people,
    players: g.players,
    joined: plays.map((p) => p.userId),
    finished: plays.filter((p) => p.finishedAt).map((p) => p.userId),
    /** Live: who has answered the open question. */
    answeredNow: g.live && g.phase === "question" ? plays.filter((p) => p.answers[g.step] != null).map((p) => p.userId) : [],
    // Live: only the questions reached so far. Right answers only once revealed (or to the quiz's maker).
    questions: g.questions.slice(0, shown).map((q, i) => ({ text: q.text, kind: q.kind, options: q.options, ...(q.answer !== undefined && (i < open || quizMaker) ? { answer: q.answer } : {}) })),
    count: g.questions.length,
    mine: mine ? mine.answers.map((a) => a?.v ?? null) : null,
    answers: open ? plays.filter((p) => g.players.includes(p.userId)).map((p) => ({ userId: p.userId, answers: p.answers.slice(0, open).map((a) => a?.v ?? "") })) : null,
    scores: open ? scores : null,
    scored: g.questions.some((q) => q.answer !== undefined),
    secret,
    word,
    morris,
    puli,
    stake: g.stake,
  };
}
export type GameFor = NonNullable<Awaited<ReturnType<typeof gameFor>>>;

function checkOne(q: GameQ, raw: unknown, people: string[]): string | null {
  const v = typeof raw === "string" ? raw.trim() : "";
  if (q.kind === "pick") return /^\d+$/.test(v) && Number(v) < (q.options?.length ?? 0) ? v : null;
  if (q.kind === "who") return people.includes(v) ? v : null;
  return v ? v.slice(0, 200) : null;
}

async function load(id: string, meId: string, pre?: Loaded | null) {
  const g = pre !== undefined ? pre?.g : (await db.select().from(games).where(eq(games.id, id)).limit(1))[0];
  if (!g || (g.createdBy !== meId && !g.players.includes(meId))) return { error: "Game not found.", status: 404 } as Err;
  return g;
}

/** In your own time: all answers at once. Live: one answer, to the open question. */
export async function answerGame(id: string, me: { id: string; name: string | null }, b: { answers?: unknown; i?: unknown; v?: unknown; lock?: unknown; check?: unknown; guess?: unknown; at?: unknown; move?: unknown; resign?: unknown }, pre?: Loaded | null): Promise<Err | { ok: true; loaded?: Loaded }> {
  const g = await load(id, me.id, pre);
  if ("error" in g) return g;
  if (g.kind === "secret" && pre) return b.lock !== undefined ? lockSecret(pre, me.id, b.lock) : guessSecret(pre, me.id, b.guess, b.at);
  if (g.kind === "word" && pre) return b.lock !== undefined ? lockWord(pre, me.id, b.lock, b.check === true) : guessWord(pre, me.id, b.guess, b.at);
  if (g.kind === "puli" && pre) return movePuli(pre, me.id, b.move, b.at);
  if (g.kind === "morris" && pre) return b.resign === true ? resignMorris(pre, me.id) : playMorris(pre, me.id, b.move, b.at);
  if (g.kind === "secret" || g.kind === "word" || g.kind === "morris" || g.kind === "puli") return { error: "Try again." };
  if (!g.players.includes(me.id)) return { error: "You made this quiz, so you can't play it." };
  const people = [g.createdBy, ...g.players];
  if (!g.live) {
    if (g.phase === "done") return { error: "This game is over." };
    if (!Array.isArray(b.answers) || b.answers.length !== g.questions.length) return { error: "Answer every question." };
    const ans = g.questions.map((q, i) => checkOne(q, (b.answers as unknown[])[i], people));
    if (ans.some((a) => a === null)) return { error: "Answer every question." };
    const ins = await db.insert(gamePlays).values({ gameId: id, userId: me.id, answers: ans.map((v) => ({ v: v! })), finishedAt: new Date() }).onConflictDoNothing().returning();
    if (!ins.length) return { error: "You've already played this one." };
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(gamePlays).where(and(eq(gamePlays.gameId, id), sql`${gamePlays.finishedAt} is not null`));
    if (n >= g.players.length) {
      const [d] = await db.update(games).set({ phase: "done", doneAt: new Date() }).where(and(eq(games.id, id), eq(games.phase, "open"))).returning();
      if (d) await pushTo([g.createdBy, ...g.players].filter((p) => p !== me.id), { title: `${g.emoji} ${g.title}`, body: "🎉 Everyone played. See the results!", url: `/?c=${g.circleId}&tab=games&game=${id}`, tag: `game-${id}` });
    }
    return { ok: true };
  }
  // Live.
  const i = Number(b.i);
  if (g.phase !== "question" || i !== g.step || !g.stepAt) return { error: "That question has closed." };
  const now = Date.now();
  if (now > g.stepAt.getTime() + LIVE_SECS * 1000 + GRACE) return { error: "Time's up for that one." };
  const v = checkOne(g.questions[i], b.v, people);
  if (v === null) return { error: "Pick an answer." };
  await joinGame(id, me.id);
  const [p] = await db.select().from(gamePlays).where(and(eq(gamePlays.gameId, id), eq(gamePlays.userId, me.id))).limit(1);
  if (p.answers[i] != null) return { ok: true };
  const answers = [...p.answers];
  answers[i] = { v, ms: now - g.stepAt.getTime() };
  await db.update(gamePlays).set({ answers, ...(i === g.questions.length - 1 ? { finishedAt: new Date() } : {}) }).where(and(eq(gamePlays.gameId, id), eq(gamePlays.userId, me.id)));
  return { ok: true };
}

/** Live: in the room (shows in the lobby, counts for "everyone answered"). */
export async function joinGame(id: string, meId: string) {
  const [g] = await db.select({ q: games.questions, players: games.players, kind: games.kind }).from(games).where(eq(games.id, id)).limit(1);
  if (!g || !g.players.includes(meId) || g.kind === "secret" || g.kind === "word" || g.kind === "morris" || g.kind === "puli") return;
  await db.insert(gamePlays).values({ gameId: id, userId: meId, answers: g.q.map(() => null) }).onConflictDoNothing();
}

/** Live, the host: start, next question, or finish. */
export async function nextStep(id: string, meId: string): Promise<{ ok: true } | Err> {
  const g = await load(id, meId);
  if ("error" in g) return g;
  if (!g.live) return { error: "Not a live game." };
  if (g.createdBy !== meId) return { error: "Only the host can move on.", status: 403 };
  const now = new Date();
  if (g.phase === "lobby") await db.update(games).set({ phase: "question", step: 0, stepAt: now }).where(eq(games.id, id));
  else if (g.phase === "question") {
    if (g.step >= g.questions.length - 1) await db.update(games).set({ phase: "done", doneAt: now }).where(eq(games.id, id));
    else await db.update(games).set({ step: g.step + 1, stepAt: now }).where(and(eq(games.id, id), eq(games.step, g.step)));
  }
  return { ok: true };
}

/**
 * Whoever started a game deletes it for everyone. Anyone else can remove a
 * finished game from their own list (it stays for the others).
 */
export async function deleteGame(id: string, meId: string): Promise<{ ok: true; forEveryone: boolean } | Err> {
  const g = await load(id, meId);
  if ("error" in g) return g;
  if (g.createdBy === meId) {
    await db.delete(games).where(eq(games.id, id));
    return { ok: true, forEveryone: true };
  }
  if (g.phase !== "done") return { error: "You can remove it once everyone has played.", status: 400 };
  if (!g.hiddenFor.includes(meId)) await db.update(games).set({ hiddenFor: [...g.hiddenFor, meId] }).where(eq(games.id, id));
  return { ok: true, forEveryone: false };
}

/** The games in this circle you made or play in (last 30 days), newest first, with where you stand. */
export async function myGames(circleId: string, meId: string) {
  const rows = await db
    .select()
    .from(games)
    .where(and(eq(games.circleId, circleId), gte(games.createdAt, new Date(Date.now() - 30 * 864e5)), or(eq(games.createdBy, meId), sql`${games.players} ? ${meId}`), sql`not (${games.hiddenFor} ? ${meId})`))
    .orderBy(desc(games.createdAt))
    .limit(30);
  const mine = rows.length ? await db.select().from(gamePlays).where(and(eq(gamePlays.userId, meId), inArray(gamePlays.gameId, rows.map((r) => r.id)))) : [];
  const duels = rows.filter((r) => r.kind === "secret" || r.kind === "word" || r.kind === "morris" || r.kind === "puli").map((r) => r.id);
  const secretPlays = duels.length ? await db.select().from(gamePlays).where(inArray(gamePlays.gameId, duels)) : [];
  const done = rows.length ? await db.select({ g: gamePlays.gameId, n: sql<number>`count(*) filter (where ${gamePlays.finishedAt} is not null)::int` }).from(gamePlays).where(inArray(gamePlays.gameId, rows.map((r) => r.id))).groupBy(gamePlays.gameId) : [];
  // A challenge nobody finished setting up within a day has gone stale: leave it out.
  const stale = (g: (typeof rows)[number]) => (g.kind === "secret" || g.kind === "word") && g.phase === "setup" && g.createdAt.getTime() < Date.now() - 864e5;
  return rows.filter((g) => !stale(g)).map((g) => {
    const p = mine.find((m) => m.gameId === g.id);
    const finished = done.find((d) => d.g === g.id)?.n ?? 0;
    const status = g.kind === "secret" ? secretStatus(g, secretPlays.filter((x) => x.gameId === g.id), meId) : g.kind === "word" ? wordStatus(g, secretPlays.filter((x) => x.gameId === g.id), meId) : g.kind === "morris" ? morrisStatus(g, secretPlays.filter((x) => x.gameId === g.id), meId) : g.kind === "puli" ? puliStatus(g, secretPlays.filter((x) => x.gameId === g.id), meId) : g.phase === "done" ? "results" : g.live ? (g.phase === "lobby" ? "lobby" : "live") : g.players.includes(meId) && !p?.finishedAt ? "your-turn" : "waiting";
    return { id: g.id, kind: g.kind, title: g.kind === "puli" ? PULI.title : g.title, emoji: g.emoji, createdBy: g.createdBy, live: g.live, status, players: g.players.length, finished, createdAt: g.createdAt.toISOString(), waitingForSecrets: (g.kind === "secret" || g.kind === "word") && g.phase === "setup" };
  });
}
