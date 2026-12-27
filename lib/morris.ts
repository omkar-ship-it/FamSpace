/**
 * 9 Men's Morris on the usual game rows: games.players is the turn order
 * (shuffled at the start, players[0] goes first), games.step counts the turns
 * played, and each player's game_plays.answers is their own turns in order
 * ("p5", "m3-4x12": see morrisRules). Turn k is players[k % 2]'s
 * answers[k / 2]. A player who gives up gets finished_at set and the game ends.
 * phase: "open" → "done". The rules themselves live in morrisRules.
 */
import { and, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { gamePlays, games } from "./db/schema";
import { pushTo } from "./push";
import { firstName } from "./people";
import { parseTurn, play, replay, turnText, type MorrisState } from "./morrisRules";

type Game = typeof games.$inferSelect;
type Play = typeof gamePlays.$inferSelect;
type Loaded = { g: Game; plays: Play[]; people: { id: string; name: string | null; photoUrl: string | null; hue: number }[] };
type Err = { error: string; status?: number };

export const MORRIS = { title: "9 Men's Morris", emoji: "⚪" };
const link = (g: Game) => `/?c=${g.circleId}&tab=games&game=${g.id}`;
const nameIn = (f: Loaded, id: string) => firstName(f.people.find((p) => p.id === id)?.name ?? null);

/** Every turn played, in order. */
export function turnsOf(g: Game, plays: Play[]) {
  const of = g.players.map((uid) => plays.find((p) => p.userId === uid)?.answers ?? []);
  const out: string[] = [];
  for (let k = 0; k < g.step; k++) {
    const v = of[k % 2][Math.floor(k / 2)]?.v;
    if (v === undefined) break;
    out.push(v);
  }
  return out;
}

/** Who gave up, if anyone. */
const quitter = (g: Game, plays: Play[]) => (g.phase === "done" ? plays.find((p) => p.finishedAt && g.players.includes(p.userId))?.userId ?? null : null);

/** What both players see (nothing is hidden in this game). */
export function morrisView(g: Game, plays: Play[]) {
  const turns = turnsOf(g, plays);
  const s = replay(turns);
  const gaveUp = quitter(g, plays);
  const winner = gaveUp ? g.players.find((p) => p !== gaveUp)! : s.winner !== null ? g.players[s.winner] : null;
  const end = gaveUp ? "resign" : s.end;
  return { turns, turn: end ? null : g.players[s.turn], winner, end, gaveUp };
}
export type MorrisView = ReturnType<typeof morrisView>;

export function morrisStatus(g: Game, plays: Play[], meId: string): "your-turn" | "waiting" | "results" | "live" {
  const v = morrisView(g, plays);
  if (g.phase === "done" || v.end) return "results";
  return v.turn === meId ? "your-turn" : g.live ? "live" : "waiting";
}

/** You and one other person; who goes first is down to chance. Both are in from the start. */
export async function startMorris(circleId: string, me: { id: string; name: string | null }, others: string[], live: boolean, rawStake?: unknown): Promise<Game | Err> {
  if (others.length !== 1) return { error: "Pick one person to challenge." };
  const stake = typeof rawStake === "string" ? rawStake.replace(/\s+/g, " ").trim().slice(0, 40) || null : null;
  // One untouched game per pair: a double-tapped Rematch or a resent Start lands in the same one.
  const pairKey = `morris:${[me.id, others[0]].sort().join(":")}`;
  const players = Math.random() < 0.5 ? [me.id, others[0]] : [others[0], me.id];
  // Played live only (both on the board at once): quick and focused.
  live = true;
  const create = () => db.insert(games).values({ circleId, createdBy: me.id, kind: "morris", title: MORRIS.title, emoji: MORRIS.emoji, questions: [], players, live, phase: "open", step: 0, stepAt: new Date(), stake, pairKey }).onConflictDoNothing().returning();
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
  const theyStart = players[0] === others[0];
  await pushTo(others, {
    title: `${live ? "⚡" : "⚪"} ${who} challenged you to 9 Men's Morris`,
    body: `${stake ? `🎁 Playing for: ${stake}. ` : ""}${theyStart ? "You go first!" : `${who} goes first.`}`,
    url: link(g),
    tag: `game-${g.id}`,
    note: { kind: "game", circleId, actorId: me.id, text: "challenged you to 9 Men's Morris" },
  });
  return g;
}

/** Your turn (`at` = the turn number it's for, so a resend after a stalled connection counts once). */
export async function playMorris(f: Loaded, meId: string, raw: unknown, at: unknown): Promise<Err | { ok: true; loaded: Loaded }> {
  const { g } = f;
  const me = g.players.indexOf(meId);
  if (me < 0) return { error: "You're not playing this one." };
  const turns = turnsOf(g, f.plays);
  // Sent again after a stall: that turn already holds exactly this move from you.
  if (typeof at === "number" && Number.isInteger(at) && at >= 0 && at < turns.length && at % 2 === me && turns[at] === raw) return { ok: true, loaded: f };
  if (g.phase === "done") return { error: "This game is over." };
  if (typeof at === "number" && at !== g.step) return { error: "That turn has passed." };
  const t = parseTurn(raw);
  if (!t) return { error: "That move isn't on the board." };
  const s: MorrisState = replay(turns);
  if (s.end) return { error: "This game is over." };
  if (s.turn !== me) return { error: "It's not your turn yet." };
  const r = play(s, t, turns.length);
  if ("error" in r) return r;
  const over = r.s.end !== null;
  const now = new Date();
  const v = turnText(t);
  const res = await db.execute(sql`
    with t as (update games set step = step + 1, step_at = ${now}, pair_key = null${over ? sql`, phase = 'done', done_at = ${now}` : sql``} where id = ${g.id} and step = ${g.step} and phase = 'open' returning id)
    update game_plays set answers = answers || ${JSON.stringify([{ v, at: now.getTime() }])}::jsonb
    where game_id = (select id from t) and user_id = ${meId} returning user_id`);
  if (!res.rows.length) return { error: "It's not your turn yet." };
  const other = g.players[1 - me];
  const who = nameIn(f, meId);
  if (over) {
    const won = r.s.winner === me;
    await pushTo([other], r.s.end === "draw"
      ? { title: "⚪ 9 Men's Morris: it's a draw", body: `50 moves without a capture. Rematch ${who}?`, url: link(g), tag: `game-${g.id}` }
      : { title: won ? `⚪ ${who} won 9 Men's Morris` : `⚪ You won 9 Men's Morris!`, body: won ? `${r.s.end === "blocked" ? "You were boxed in." : "You're down to 2 pieces."}${g.stake ? ` You owe them: ${g.stake} 🎁` : ""} Rematch?` : "🎉", url: link(g), tag: `game-${g.id}` });
  } else if (!g.live) {
    // Anytime games: a nudge each turn, replacing the last one.
    await pushTo([other], { title: "⚪ Your move", body: `${who} ${t.take !== null ? "made a mill and took a piece! 😮" : "has played"}. 9 Men's Morris`, url: link(g), tag: `game-${g.id}` });
  }
  const plays = f.plays.map((p) => (p.userId === meId ? { ...p, answers: [...p.answers, { v, at: now.getTime() }] } : p));
  return { ok: true, loaded: { ...f, g: { ...g, step: g.step + 1, stepAt: now, pairKey: null, ...(over ? { phase: "done", doneAt: now } : {}) }, plays } };
}

/** Give up: the other player wins. */
export async function resignMorris(f: Loaded, meId: string): Promise<Err | { ok: true; loaded: Loaded }> {
  const { g } = f;
  if (!g.players.includes(meId)) return { error: "You're not playing this one." };
  if (g.phase === "done") return { ok: true, loaded: f };
  const now = new Date();
  const [d] = await db.update(games).set({ phase: "done", doneAt: now, pairKey: null }).where(and(eq(games.id, g.id), eq(games.phase, "open"))).returning();
  if (!d) return { error: "This game is over." };
  await db.update(gamePlays).set({ finishedAt: now }).where(and(eq(gamePlays.gameId, g.id), eq(gamePlays.userId, meId)));
  const other = g.players.find((p) => p !== meId)!;
  await pushTo([other], { title: "⚪ You won 9 Men's Morris!", body: `${nameIn(f, meId)} gave up.${g.stake ? ` They owe you: ${g.stake} 🎁` : ""}`, url: link(g), tag: `game-${g.id}` });
  return { ok: true, loaded: { ...f, g: d, plays: f.plays.map((p) => (p.userId === meId ? { ...p, finishedAt: now } : p)) } };
}
