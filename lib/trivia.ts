/**
 * Family trivia: questions about the family itself, from the circle's
 * calendar (birthdays, anniversaries the whole circle can see) and facts
 * members add. Never from location, screen time or drives.
 */
import { and, eq, isNull } from "drizzle-orm";
import { db } from "./db";
import { events, triviaFacts, type GameQ } from "./db/schema";

const IST = 5.5 * 3600_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A yearly birthday or anniversary visible to the whole circle. */
const celebration = (e: { emoji: string; title: string; repeat: string }) => e.repeat === "yearly" && (e.emoji === "🎂" || e.emoji === "💍" || /birthday|anniversary|bday/i.test(e.title));

function shuffle<T>(a: T[], rnd = Math.random) {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}

/** Right answer among wrong ones, shuffled: the question with `answer` pointing at the right one. */
export function withChoices(text: string, right: string, wrong: string[], rnd = Math.random): GameQ {
  const options = shuffle([right, ...[...new Set(wrong.filter((w) => w && w !== right))].slice(0, 3)], rnd);
  return { text, kind: "pick", options, answer: options.indexOf(right) };
}

const dayMonth = (d: Date) => { const x = new Date(d.getTime() + IST); return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`; };

/** Questions from the calendar's celebrations. */
export function calendarQuestions(cel: { title: string; startsAt: Date }[], rnd = Math.random): GameQ[] {
  const out: GameQ[] = [];
  const dates = cel.map((c) => dayMonth(c.startsAt));
  for (const c of cel) {
    const right = dayMonth(c.startsAt);
    // Wrong dates: other celebrations first, then nearby made-up ones.
    const near = [-17, -9, 6, 12, 23].map((d) => dayMonth(new Date(c.startsAt.getTime() + d * 864e5)));
    out.push(withChoices(`When is ${c.title.replace(/[?!.]+$/, "")}?`, right, shuffle([...dates.filter((d) => d !== right), ...near], rnd), rnd));
    const year = new Date(c.startsAt.getTime() + IST).getUTCFullYear();
    if (/anniversary/i.test(c.title) && year > 1940 && year < new Date().getFullYear()) {
      out.push(withChoices(`Which year was the first ${c.title.replace(/[?!.]+$/, "")}?`, String(year), [year - 3, year + 2, year - 1, year + 4].map(String), rnd));
    }
  }
  if (cel.length >= 2) {
    const c = cel[Math.floor(rnd() * cel.length)];
    out.push(withChoices(`Whose celebration is on ${dayMonth(c.startsAt)}?`, c.title, cel.map((x) => x.title), rnd));
  }
  return out;
}

/** Everything trivia can ask this circle right now. */
export async function triviaPool(circleId: string) {
  const [evs, facts] = await Promise.all([
    db.select({ title: events.title, emoji: events.emoji, repeat: events.repeat, startsAt: events.startsAt }).from(events).where(and(eq(events.circleId, circleId), isNull(events.audience))),
    db.select().from(triviaFacts).where(eq(triviaFacts.circleId, circleId)),
  ]);
  const cel = evs.filter(celebration);
  const fromCalendar = calendarQuestions(cel);
  const fromFacts = facts.map((f) => withChoices(f.question, f.answer, f.wrong));
  return { fromCalendar, fromFacts, facts };
}

/** A trivia game: up to 8 questions, facts and calendar mixed. */
export async function triviaGame(circleId: string) {
  const { fromCalendar, fromFacts } = await triviaPool(circleId);
  return shuffle([...shuffle(fromFacts).slice(0, 5), ...shuffle(fromCalendar)]).slice(0, 8);
}
