/**
 * Secret100: two people each lock a secret number from 1 to 100, then take
 * turns guessing the other's. Every guess gets "higher" or "lower"; the first
 * to crack the other's number wins.
 *
 * Stored on the usual game rows: games.players is the turn order (shuffled at
 * the start, players[0] guesses first), games.step counts the guesses made,
 * and each person's game_plays.answers is [their secret, ...their guesses].
 * phase: "setup" (locking numbers) → "open" (guessing) → "done".
 */
import { and, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { gamePlays, games } from "./db/schema";
import { pushTo } from "./push";
import { firstName } from "./people";

type Game = typeof games.$inferSelect;
type Play = typeof gamePlays.$inferSelect;
export type Hint = "higher" | "lower" | "right";

/** A whole number from 1 to 100, or null. */
export function secretNum(v: unknown): number | null {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isInteger(n) && n >= 1 && n <= 100 ? n : null;
}

/** Every guess so far, in turn order, with its hint. */
function history(g: Game, plays: Play[]) {
  const secretOf = (uid: string) => secretNum(plays.find((p) => p.userId === uid)?.answers[0]?.v);
  const guessesOf = g.players.map((uid) => (plays.find((p) => p.userId === uid)?.answers.slice(1) ?? []).map((a) => Number(a?.v)));
  const out: { by: string; n: number; hint: Hint }[] = [];
  for (let k = 0; k < g.step; k++) {
    const who = k % 2;
    const n = guessesOf[who][Math.floor(k / 2)];
    if (n === undefined) break;
    const s = secretOf(g.players[1 - who]);
    out.push({ by: g.players[who], n, hint: n === s ? "right" : (s ?? 0) > n ? "higher" : "lower" });
    if (n === s) break;
  }
  return out;
}

/** What one person sees: their own number always, the other's only once it's over. */
export function secretView(g: Game, plays: Play[], meId: string) {
  const guesses = history(g, plays);
  const winner = guesses.find((x) => x.hint === "right")?.by ?? null;
  const done = Boolean(winner) || g.phase === "done";
  const locked = plays.filter((p) => p.answers[0]).map((p) => p.userId);
  const mine = plays.find((p) => p.userId === meId)?.answers[0]?.v;
  return {
    locked,
    mySecret: mine ? Number(mine) : null,
    turn: !done && g.phase === "open" ? g.players[g.step % 2] : null,
    guesses,
    winner,
    secrets: done ? plays.filter((p) => p.answers[0]).map((p) => ({ userId: p.userId, n: Number(p.answers[0]!.v) })) : null,
  };
}
export type SecretView = ReturnType<typeof secretView>;

/** Where you stand, for the games list. */
export function secretStatus(g: Game, plays: Play[], meId: string): "your-turn" | "waiting" | "results" | "live" {
  if (g.phase === "done") return "results";
  if (g.phase === "setup") return plays.some((p) => p.userId === meId) ? (g.live ? "live" : "waiting") : "your-turn";
  return g.players[g.step % 2] === meId ? "your-turn" : g.live ? "live" : "waiting";
}

const link = (g: Game) => `/?c=${g.circleId}&tab=games&game=${g.id}`;
type Loaded = { g: Game; plays: Play[]; people: { id: string; name: string | null; photoUrl: string | null; hue: number }[] };
const nameIn = (f: Loaded, id: string) => firstName(f.people.find((p) => p.id === id)?.name ?? null);

/** Lock your secret number. Once both are locked, guessing opens. */
export async function lockSecret(f: Loaded, meId: string, raw: unknown) {
  const { g } = f;
  const n = secretNum(raw);
  // The same lock sent again (a retry after a stalled connection): it's already done.
  const mine = f.plays.find((p) => p.userId === meId)?.answers[0]?.v;
  if (n !== null && mine === String(n)) return { ok: true as const, loaded: f };
  if (g.phase !== "setup") return { error: "Numbers are already locked." };
  if (n === null) return { error: "Pick a number from 1 to 100." };
  const [ins] = await db.insert(gamePlays).values({ gameId: g.id, userId: meId, answers: [{ v: String(n) }] }).onConflictDoNothing().returning();
  if (!ins) return { error: "You've already locked your number." };
  // Opens only once both numbers are in (safe even if you both lock at the same moment).
  const [open] = await db.update(games).set({ phase: "open", step: 0, stepAt: new Date(), pairKey: null })
    .where(and(eq(games.id, g.id), eq(games.phase, "setup"), sql`(select count(*) from game_plays where game_id = ${g.id}) >= 2`)).returning();
  const other = g.players.find((p) => p !== meId)!;
  const plays = [...f.plays.filter((p) => p.userId !== meId), ins];
  // In your own time, tell the other person (whoever just locked is looking at the screen).
  if (open && !g.live) {
    const goesFirst = open.players[0] === other;
    const me = nameIn(f, meId);
    await pushTo([other], goesFirst
      ? { title: "❓ Secret100: you go first", body: `Both numbers are locked. Guess ${me}'s number!`, url: link(g), tag: `game-${g.id}` }
      : { title: "❓ Secret100 has started", body: `Both numbers are locked. ${me} guesses first.`, url: link(g), tag: `game-${g.id}` });
  }
  // If they locked at the very same moment, their row isn't in what we loaded: let the caller fetch afresh.
  if (open && !plays.some((p) => p.userId === other)) return { ok: true as const };
  return { ok: true as const, loaded: { ...f, g: open ?? g, plays } };
}

/** Guess the other's number, on your turn. */
export async function guessSecret(f: Loaded, meId: string, raw: unknown, at?: unknown) {
  const { g } = f;
  const n = secretNum(raw);
  // The same guess sent again (a retry after a stalled connection, `at` = the turn it was made on):
  // if that turn already holds this guess from you, it went through the first time.
  if (n !== null && typeof at === "number" && Number.isInteger(at) && at >= 0 && at < g.step && g.players[at % 2] === meId) {
    const sent = f.plays.find((p) => p.userId === meId)?.answers[1 + Math.floor(at / 2)]?.v;
    if (sent === String(n)) return { ok: true as const, loaded: f };
  }
  if (g.phase === "done") return { error: "This game is over." };
  if (g.phase !== "open") return { error: "Wait until both numbers are locked." };
  // Sent for a turn that has already gone (a stale screen): don't count it as this turn's guess.
  if (typeof at === "number" && at !== g.step) return { error: "That turn has passed." };
  if (n === null) return { error: "Guess a number from 1 to 100." };
  if (g.players[g.step % 2] !== meId) return { error: "It's not your turn yet." };
  const other = g.players.find((p) => p !== meId)!;
  const mine = f.plays.find((p) => p.userId === meId);
  // Their locked number never changes, and it's already loaded.
  const secret = secretNum(f.plays.find((p) => p.userId === other)?.answers[0]?.v);
  if (!mine || secret === null) return { error: "Wait until both numbers are locked." };
  const won = n === secret;
  const now = new Date();
  // One statement: take the turn (only if nobody moved since), record the guess and, if it's right, end the game.
  const r = await db.execute(sql`
    with t as (update games set step = step + 1${won ? sql`, phase = 'done', done_at = ${now}` : sql``} where id = ${g.id} and step = ${g.step} and phase = 'open' returning id)
    update game_plays set answers = answers || ${JSON.stringify([{ v: String(n), at: now.getTime() }])}::jsonb${won ? sql`, finished_at = ${now}` : sql``}
    where game_id = (select id from t) and user_id = ${meId} returning user_id`);
  if (!r.rows.length) return { error: "It's not your turn yet." };
  // No alert for every turn (too many); only when someone cracks it.
  if (won) {
    const tries = Math.floor(g.step / 2) + 1;
    await pushTo([other], { title: `❓ ${nameIn(f, meId)} cracked your number`, body: `${secret} in ${tries} ${tries === 1 ? "guess" : "guesses"}.${g.stake ? ` You owe them: ${g.stake} 🎁` : ""} Rematch?`, url: link(g), tag: `game-${g.id}` });
  }
  const plays = f.plays.map((p) => (p.userId === meId ? { ...p, answers: [...p.answers, { v: String(n), at: now.getTime() }], finishedAt: won ? now : p.finishedAt } : p));
  return { ok: true as const, loaded: { ...f, g: { ...g, step: g.step + 1, ...(won ? { phase: "done", doneAt: now } : {}) }, plays } };
}
