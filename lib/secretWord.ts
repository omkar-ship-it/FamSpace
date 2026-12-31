/**
 * Secret Word: two people each lock a secret five-letter word, then take turns
 * guessing the other's. Every guess gets a colour per letter: right place
 * (green), in the word somewhere else (yellow), not in the word (grey). The
 * first to crack the other's word wins. Who guesses first is down to chance;
 * no limit on guesses.
 *
 * Built like Secret100 (lib/secret100.ts): games.players is the turn order
 * (players[0] guesses first), games.step counts the guesses made, and each
 * person's game_plays.answers is [their secret, ...their guesses].
 * phase: "setup" (locking words) → "open" (guessing) → "done".
 * The other person's word never leaves the server until the game is over.
 */
import { and, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { gamePlays, games } from "./db/schema";
import { pushTo } from "./push";
import { firstName } from "./people";
import { EVERYDAY, GUESSABLE } from "./words5";

type Game = typeof games.$inferSelect;
type Play = typeof gamePlays.$inferSelect;

export const WORD = { title: "Secret Word", emoji: "🔤" };

/** Five letters, lower case, or null. */
const five = (v: unknown) => (typeof v === "string" && /^[a-z]{5}$/i.test(v.trim()) ? v.trim().toLowerCase() : null);

/** Why a word can't be a secret, or null when it can. */
export function secretWordProblem(v: unknown): string | null {
  const w = five(v);
  if (!w) return "Type a 5-letter word.";
  if (!GUESSABLE.has(w)) return "That's not a word we know.";
  if (!EVERYDAY.has(w)) return "Pick a more everyday word, so it's fair to guess.";
  return null;
}

/**
 * One letter each: "g" right place, "y" in the word elsewhere, "." not in it.
 * Repeated letters count once per copy in the secret: greens first, then
 * yellows from what's left (secret APPLE, guess PAPER → y y g . .).
 */
export function clue(guess: string, secret: string) {
  const out = [".", ".", ".", ".", "."];
  const left = new Map<string, number>();
  for (let i = 0; i < 5; i++) {
    if (guess[i] === secret[i]) out[i] = "g";
    else left.set(secret[i], (left.get(secret[i]) ?? 0) + 1);
  }
  for (let i = 0; i < 5; i++) {
    if (out[i] === "g") continue;
    const n = left.get(guess[i]) ?? 0;
    if (n > 0) { out[i] = "y"; left.set(guess[i], n - 1); }
  }
  return out.join("");
}

/** Every guess so far, in turn order, with its clue. */
function history(g: Game, plays: Play[]) {
  const secretOf = (uid: string) => five(plays.find((p) => p.userId === uid)?.answers[0]?.v) ?? "";
  const guessesOf = g.players.map((uid) => (plays.find((p) => p.userId === uid)?.answers.slice(1) ?? []).map((a) => a?.v ?? ""));
  const out: { by: string; w: string; clue: string }[] = [];
  for (let k = 0; k < g.step; k++) {
    const who = k % 2;
    const w = guessesOf[who][Math.floor(k / 2)];
    if (w === undefined) break;
    const c = clue(w, secretOf(g.players[1 - who]));
    out.push({ by: g.players[who], w, clue: c });
    if (c === "ggggg") break;
  }
  return out;
}

/**
 * What one person sees: their own word, their own guesses with letters, the
 * other person's guesses as colours only (letters hidden), and both words once it's over.
 */
export function wordView(g: Game, plays: Play[], meId: string) {
  const all = history(g, plays);
  const winner = all.find((x) => x.clue === "ggggg")?.by ?? null;
  const done = Boolean(winner) || g.phase === "done";
  const mine = five(plays.find((p) => p.userId === meId)?.answers[0]?.v);
  return {
    locked: plays.filter((p) => p.answers[0]).map((p) => p.userId),
    mySecret: mine ? mine.toUpperCase() : null,
    turn: !done && g.phase === "open" ? g.players[g.step % 2] : null,
    guesses: all.map((x) => ({ by: x.by, w: x.by === meId || done ? x.w.toUpperCase() : null, clue: x.clue })),
    winner,
    progress: g.players.map((uid) => progressOf(uid, all)),
    secrets: done ? plays.filter((p) => p.answers[0]).map((p) => ({ userId: p.userId, w: (five(p.answers[0]!.v) ?? "").toUpperCase() })) : null,
  };
}

/**
 * How close someone is to the other's word, safe to show both players: which
 * positions they've found (green in any guess) and how many more letters they
 * know are in the word but haven't placed yet. No letters.
 */
function progressOf(uid: string, all: { by: string; w: string; clue: string }[]) {
  const mine = all.filter((x) => x.by === uid);
  const found = [0, 1, 2, 3, 4].map((i) => mine.some((x) => x.clue[i] === "g"));
  const placed = new Set<string>(), known = new Set<string>();
  for (const x of mine) for (let i = 0; i < 5; i++) {
    if (x.clue[i] === "g") placed.add(x.w[i]);
    if (x.clue[i] !== ".") known.add(x.w[i]);
  }
  return { userId: uid, found, extra: [...known].filter((l) => !placed.has(l)).length };
}

/** Where you stand, for the games list. */
export function wordStatus(g: Game, plays: Play[], meId: string): "your-turn" | "waiting" | "results" | "live" {
  if (g.phase === "done") return "results";
  if (g.phase === "setup") return plays.some((p) => p.userId === meId) ? (g.live ? "live" : "waiting") : "your-turn";
  return g.players[g.step % 2] === meId ? "your-turn" : g.live ? "live" : "waiting";
}

const link = (g: Game) => `/?c=${g.circleId}&tab=games&game=${g.id}`;
type Loaded = { g: Game; plays: Play[]; people: { id: string; name: string | null; photoUrl: string | null; hue: number }[] };
const nameIn = (f: Loaded, id: string) => firstName(f.people.find((p) => p.id === id)?.name ?? null);

/** Lock your secret word (or, with `check`, only say whether it would be accepted). Once both are locked, guessing opens. */
export async function lockWord(f: Loaded, meId: string, raw: unknown, check = false) {
  const { g } = f;
  const w = five(raw);
  // The same lock sent again (a retry after a stalled connection): it's already done.
  const mine = f.plays.find((p) => p.userId === meId)?.answers[0]?.v;
  if (!check && w && mine === w) return { ok: true as const, loaded: f };
  if (g.phase !== "setup") return { error: "Words are already locked." };
  const problem = secretWordProblem(raw);
  if (problem) return { error: problem };
  if (check) return { ok: true as const, loaded: f };
  const [ins] = await db.insert(gamePlays).values({ gameId: g.id, userId: meId, answers: [{ v: w! }] }).onConflictDoNothing().returning();
  if (!ins) return { error: "You've already locked your word." };
  // Opens only once both words are in (safe even if you both lock at the same moment).
  const [open] = await db.update(games).set({ phase: "open", step: 0, stepAt: new Date(), pairKey: null })
    .where(and(eq(games.id, g.id), eq(games.phase, "setup"), sql`(select count(*) from game_plays where game_id = ${g.id}) >= 2`)).returning();
  const other = g.players.find((p) => p !== meId)!;
  const plays = [...f.plays.filter((p) => p.userId !== meId), ins];
  if (open && !g.live) {
    const goesFirst = open.players[0] === other;
    const me = nameIn(f, meId);
    await pushTo([other], goesFirst
      ? { title: "🔤 Secret Word: you go first", body: `Both words are locked. Guess ${me}'s word!`, url: link(g), tag: `game-${g.id}` }
      : { title: "🔤 Secret Word has started", body: `Both words are locked. ${me} guesses first.`, url: link(g), tag: `game-${g.id}` });
  }
  if (open && !plays.some((p) => p.userId === other)) return { ok: true as const };
  return { ok: true as const, loaded: { ...f, g: open ?? g, plays } };
}

/** Guess the other's word, on your turn. */
export async function guessWord(f: Loaded, meId: string, raw: unknown, at?: unknown) {
  const { g } = f;
  const w = five(raw);
  // The same guess sent again (a retry; `at` = the turn it was made on): it went through the first time.
  if (w && typeof at === "number" && Number.isInteger(at) && at >= 0 && at < g.step && g.players[at % 2] === meId) {
    const sent = f.plays.find((p) => p.userId === meId)?.answers[1 + Math.floor(at / 2)]?.v;
    if (sent === w) return { ok: true as const, loaded: f };
  }
  if (g.phase === "done") return { error: "This game is over." };
  if (g.phase !== "open") return { error: "Wait until both words are locked." };
  if (typeof at === "number" && at !== g.step) return { error: "That turn has passed." };
  if (!w) return { error: "Type a 5-letter word." };
  if (!GUESSABLE.has(w)) return { error: "That's not a word we know." };
  if (g.players[g.step % 2] !== meId) return { error: "It's not your turn yet." };
  const other = g.players.find((p) => p !== meId)!;
  const mine = f.plays.find((p) => p.userId === meId);
  const secret = five(f.plays.find((p) => p.userId === other)?.answers[0]?.v);
  if (!mine || !secret) return { error: "Wait until both words are locked." };
  const won = w === secret;
  const now = new Date();
  // One statement: take the turn (only if nobody moved since), record the guess and, if it's right, end the game.
  const r = await db.execute(sql`
    with t as (update games set step = step + 1${won ? sql`, phase = 'done', done_at = ${now}` : sql``} where id = ${g.id} and step = ${g.step} and phase = 'open' returning id)
    update game_plays set answers = answers || ${JSON.stringify([{ v: w, at: now.getTime() }])}::jsonb${won ? sql`, finished_at = ${now}` : sql``}
    where game_id = (select id from t) and user_id = ${meId} returning user_id`);
  if (!r.rows.length) return { error: "It's not your turn yet." };
  if (won) {
    const tries = Math.floor(g.step / 2) + 1;
    await pushTo([other], { title: `🔤 ${nameIn(f, meId)} cracked your word`, body: `${secret.toUpperCase()} in ${tries} ${tries === 1 ? "guess" : "guesses"}.${g.stake ? ` You owe them: ${g.stake} 🎁` : ""} Rematch?`, url: link(g), tag: `game-${g.id}` });
  }
  const plays = f.plays.map((p) => (p.userId === meId ? { ...p, answers: [...p.answers, { v: w, at: now.getTime() }], finishedAt: won ? now : p.finishedAt } : p));
  return { ok: true as const, loaded: { ...f, g: { ...g, step: g.step + 1, ...(won ? { phase: "done", doneAt: now } : {}) }, plays } };
}
