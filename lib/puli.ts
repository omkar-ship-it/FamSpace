/**
 * Puli Meka (Aadu Puli Attam), tigers and goats, decided here on the server:
 * the phone only draws the board and sends a tap. Each update hands the phone
 * the legal moves, so highlighting is instant with no rules on the phone.
 *
 * 3 tigers start on the peak and the two points below it; 15 goats come on one
 * per turn. Goats move first. Everyone slides one point along a line; a tiger
 * may instead jump a goat in a straight line onto the empty point behind it,
 * taking it. Tigers win with 6 goats taken; goats win when no tiger can move.
 * 60 turns with every goat placed and nothing taken: a draw. Live only.
 *
 * Stored like 9 Men's Morris: players[0] plays the goats (goes first),
 * players[1] the tigers; turn k is players[k % 2]'s answers[k / 2].
 */
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { gamePlays, games } from "./db/schema";
import { pushTo } from "./push";
import { firstName } from "./people";
import { ADJ, CATCH_TO_WIN, DRAW_AFTER, GOATS, JUMPS, POINTS, TIGERS_START, applyMove, moveText, parseMove, type Move } from "./puliBoard";

type Game = typeof games.$inferSelect;
type Play = typeof gamePlays.$inferSelect;
type Loaded = { g: Game; plays: Play[]; people: { id: string; name: string | null; photoUrl: string | null; hue: number }[] };
type Err = { error: string; status?: number };

export const PULI = { title: "Tigers vs Goats", emoji: "🐯" };
const GOAT = 0, TIGER = 1;
const link = (g: Game) => `/?c=${g.circleId}&tab=games&game=${g.id}`;
const nameIn = (f: Loaded, id: string) => firstName(f.people.find((p) => p.id === id)?.name ?? null);

/* ------------------------------------------------------------------ rules */

export type PuliState = {
  board: number[]; toPlace: number; caught: number; turn: number; quiet: number;
  last: (Move & { over: number | null }) | null;
  winner: number | null; end: null | "caught" | "trapped" | "stuck" | "draw";
};
export function freshPuli(): PuliState {
  const board = Array(POINTS.length).fill(-1);
  for (const p of TIGERS_START) board[p] = TIGER;
  return { board, toPlace: GOATS, caught: 0, turn: GOAT, quiet: 0, last: null, winner: null, end: null };
}

/** Every legal move for whoever's turn it is, as move text. */
export function legalMoves(s: PuliState): string[] {
  if (s.end) return [];
  const out: string[] = [];
  const empty = (p: number) => s.board[p] === -1;
  if (s.turn === GOAT) {
    if (s.toPlace > 0) { for (let p = 0; p < s.board.length; p++) if (empty(p)) out.push(`p${p}`); return out; }
    for (let p = 0; p < s.board.length; p++) if (s.board[p] === GOAT) for (const q of ADJ[p]) if (empty(q)) out.push(`m${p}-${q}`);
    return out;
  }
  for (let p = 0; p < s.board.length; p++) {
    if (s.board[p] !== TIGER) continue;
    for (const q of ADJ[p]) if (empty(q)) out.push(`m${p}-${q}`);
    for (const [a, o, b] of JUMPS) if (a === p && s.board[o] === GOAT && empty(b)) out.push(`j${p}-${b}`);
  }
  return out;
}

/** Plays one move for whoever's turn it is, or says why not. */
export function playPuli(s: PuliState, raw: unknown): { s: PuliState } | { error: string } {
  if (s.end) return { error: "This game is over." };
  const m = parseMove(raw);
  if (!m || !legalMoves(s).includes(moveText(m))) {
    if (s.turn === GOAT && s.toPlace > 0 && m?.kind !== "place") return { error: "Place all your goats first." };
    return { error: "That move isn't allowed." };
  }
  const board = applyMove(s.board, m);
  const jumped = m.kind === "jump" ? JUMPS.find((j) => j[0] === m.from && j[2] === m.to)![1] : null;
  const caught = s.caught + (jumped !== null ? 1 : 0);
  const toPlace = s.toPlace - (m.kind === "place" ? 1 : 0);
  const quiet = jumped !== null || toPlace > 0 ? 0 : s.quiet + 1;
  const next: PuliState = { board, toPlace, caught, turn: 1 - s.turn, quiet, last: { ...m, over: jumped }, winner: null, end: null };
  if (caught >= CATCH_TO_WIN) return { s: { ...next, winner: TIGER, end: "caught" } };
  if (!legalMoves(next).length) return { s: { ...next, winner: next.turn === TIGER ? GOAT : TIGER, end: next.turn === TIGER ? "trapped" : "stuck" } };
  if (quiet >= DRAW_AFTER) return { s: { ...next, end: "draw" } };
  return { s: next };
}

export function replayPuli(turns: string[]) {
  let s = freshPuli();
  for (const t of turns) { const r = playPuli(s, t); if ("error" in r) break; s = r.s; }
  return s;
}

/* ------------------------------------------------------------------ the game */

function turnsOf(g: Game, plays: Play[]) {
  const of = g.players.map((uid) => plays.find((p) => p.userId === uid)?.answers ?? []);
  const out: string[] = [];
  for (let k = 0; k < g.step; k++) { const v = of[k % 2][Math.floor(k / 2)]?.v; if (v === undefined) break; out.push(v); }
  return out;
}

/** What both players see: the board, whose turn, and that player's legal moves (nothing here is secret). */
export function puliView(g: Game, plays: Play[]) {
  const turns = turnsOf(g, plays);
  const s = replayPuli(turns);
  return {
    turns: turns.length, board: s.board, toPlace: s.toPlace, caught: s.caught, quiet: s.quiet,
    goat: g.players[GOAT], tiger: g.players[TIGER],
    turn: s.end ? null : g.players[s.turn], legal: legalMoves(s), last: s.last,
    winner: s.winner === null ? null : g.players[s.winner], end: s.end,
    need: CATCH_TO_WIN, drawAfter: DRAW_AFTER,
  };
}
export type PuliView = ReturnType<typeof puliView>;

export function puliStatus(g: Game, plays: Play[], meId: string): "your-turn" | "waiting" | "results" | "live" {
  const v = puliView(g, plays);
  if (g.phase === "done" || v.end) return "results";
  return v.turn === meId ? "your-turn" : "live";
}

/**
 * You and one other person, live. You can pick your side ("goats" or "tigers");
 * without a pick, sides swap from your last game together, and the first is down to chance.
 */
export async function startPuli(circleId: string, me: { id: string; name: string | null }, others: string[], rawStake?: unknown, rawSide?: unknown): Promise<Game | Err> {
  if (others.length !== 1) return { error: "Pick one person to challenge." };
  const them = others[0];
  const stake = typeof rawStake === "string" ? rawStake.replace(/\s+/g, " ").trim().slice(0, 40) || null : null;
  const pairKey = `puli:${[me.id, them].sort().join(":")}`;
  // Whoever had the goats last time takes the tigers now.
  const [prev] = await db.select({ players: games.players }).from(games)
    .where(and(eq(games.circleId, circleId), eq(games.kind, "puli"), sql`${games.players} ? ${me.id}`, sql`${games.players} ? ${them}`))
    .orderBy(desc(games.createdAt)).limit(1);
  const side = rawSide === "goats" ? GOAT : rawSide === "tigers" ? TIGER : null;
  const players = side === GOAT ? [me.id, them] : side === TIGER ? [them, me.id]
    : prev ? [prev.players[TIGER], prev.players[GOAT]] : Math.random() < 0.5 ? [me.id, them] : [them, me.id];
  const create = () => db.insert(games).values({ circleId, createdBy: me.id, kind: "puli", title: PULI.title, emoji: PULI.emoji, questions: [], players, live: true, phase: "open", step: 0, stepAt: new Date(), stake, pairKey }).onConflictDoNothing().returning();
  const waiting = () => db.select().from(games).where(and(eq(games.circleId, circleId), eq(games.pairKey, pairKey))).limit(1);
  let [g] = await create();
  if (!g) {
    const [w] = await waiting();
    if (w && w.phase === "open" && w.step === 0 && w.createdAt.getTime() > Date.now() - 10 * 60_000) return w;
    if (w) await db.update(games).set({ pairKey: null }).where(eq(games.id, w.id));
    [g] = await create();
    if (!g) { const [again] = await waiting(); if (again) return again; return { error: "Try again." }; }
  }
  await db.insert(gamePlays).values(players.map((userId) => ({ gameId: g.id, userId, answers: [] }))).onConflictDoNothing();
  const who = firstName(me.name);
  const theirSide = players[GOAT] === them ? "the goats 🐐 (you go first)" : "the tigers 🐯";
  await pushTo([them], {
    title: `⚡ ${who} challenged you to Tigers vs Goats`,
    body: `${stake ? `🎁 Playing for: ${stake}. ` : ""}You're ${theirSide}. Join now`,
    url: link(g), tag: `game-${g.id}`,
    note: { kind: "game", circleId, actorId: me.id, text: "challenged you to Tigers vs Goats" },
  });
  return g;
}

/** Your move (`at` = the turn it's for, so a resend after a stalled connection counts once). */
export async function movePuli(f: Loaded, meId: string, raw: unknown, at: unknown): Promise<Err | { ok: true; loaded: Loaded }> {
  const { g } = f;
  const side = g.players.indexOf(meId);
  if (side < 0) return { error: "You're not playing this one." };
  const turns = turnsOf(g, f.plays);
  if (typeof at === "number" && Number.isInteger(at) && at >= 0 && at < turns.length && at % 2 === side && turns[at] === raw) return { ok: true, loaded: f };
  if (g.phase === "done") return { error: "This game is over." };
  if (typeof at === "number" && at !== g.step) return { error: "That turn has passed." };
  const s = replayPuli(turns);
  if (s.end) return { error: "This game is over." };
  if (s.turn !== side) return { error: "It's not your turn yet." };
  const r = playPuli(s, raw);
  if ("error" in r) return r;
  const v = moveText(parseMove(raw)!);
  const over = r.s.end !== null;
  const now = new Date();
  const res = await db.execute(sql`
    with t as (update games set step = step + 1, step_at = ${now}, pair_key = null${over ? sql`, phase = 'done', done_at = ${now}` : sql``} where id = ${g.id} and step = ${g.step} and phase = 'open' returning id)
    update game_plays set answers = answers || ${JSON.stringify([{ v, at: now.getTime() }])}::jsonb
    where game_id = (select id from t) and user_id = ${meId} returning user_id`);
  if (!res.rows.length) return { error: "It's not your turn yet." };
  if (over) {
    const other = g.players[1 - side];
    const won = r.s.winner === side;
    const words = r.s.end === "draw" ? `${DRAW_AFTER} turns without a catch` : r.s.end === "caught" ? "The tigers caught 6 goats" : r.s.end === "trapped" ? "The goats trapped every tiger" : "The goats had nowhere to go";
    await pushTo([other], { title: r.s.end === "draw" ? "🐯 Tigers vs Goats: it's a draw" : won ? `🐯 ${nameIn(f, meId)} won Tigers vs Goats` : "🐯 You won Tigers vs Goats!", body: `${words}.${g.stake && won ? ` You owe them: ${g.stake} 🎁` : ""} Rematch?`, url: link(g), tag: `game-${g.id}` });
  }
  const plays = f.plays.map((p) => (p.userId === meId ? { ...p, answers: [...p.answers, { v, at: now.getTime() }] } : p));
  return { ok: true, loaded: { ...f, g: { ...g, step: g.step + 1, stepAt: now, pairKey: null, ...(over ? { phase: "done", doneAt: now } : {}) }, plays } };
}
