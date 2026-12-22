# Game Room — design notes

Status: phase 1 built (2026-12-22), not yet pushed. Questions for review: [game-questions.md](game-questions.md) (source: `lib/gameQuestions.ts`).

**How phase 1 works:**
- **Three questions a day,** one of each kind:
  - **pick:** this or that, or would you rather;
  - **who:** who's most likely, choosing someone in the circle;
  - **say:** a few words of your own.
- **No repeats** until a circle has used the whole set; then the oldest come back first.
- **The day** runs from 6 am to 6 am India time.
- **Creating the drop:** a Vercel cron at 00:30 UTC creates each circle's drop and sends one notification. It's safe to run twice. The drop is also created the first time someone opens the game that day.
- **Couple questions** are used only when the circle is set to Couple and has exactly two members.
- **Code:** `lib/game.ts`, `lib/gameKinds.ts`, `app/api/circles/[id]/game`, `app/api/cron/game`, `components/Game.tsx` (and in the app, `src/components/Game.tsx`). Migration `drizzle/0013_game.sql`.

## Why
FamCircle gets opened when people are worried (location, SOS). The Game Room gives a daily, happy reason to open it: habit, connection inside the family or couple, and word of mouth.

## 1. Daily drop
- **6 am:** 3 questions land for the whole circle. The set depends on the circle type.
- **Answer any time** during the day, privately. You see others' answers only after you've answered yourself.
- **Reveal:** when everyone in the circle has played. No scheduled reveal. Known risk: one person who never plays blocks the reveal. If that happens a lot, switch to showing answers one by one (each person's answers appear as they come in, "everyone's in" as a bonus moment).
- **Streak:** one per circle (🔥 N days). A day counts when at least 2 people answer.
- **Where:** a card at the top of Space (answer, reveal, react, comment like any post). No new tab in v1.
- **Notifications:** one at 6 am ("☀️ Today's 3 questions are here"), one when everyone has played (the reveal). No reminders in v1. Never show question text in a notification.
- **No "person of the day"**: questions aren't built around one person.

## 2. Circle type
- **Family** (default) or **Couple**. Anyone in the circle can set it and change it later.
- "Family" covers every family shape: a couple with teens, with teens and grandparents, and so on.
- **Family content:** warm and fun, fine for a 10-year-old and a grandparent to see.
- **Couple content:** warm, playful, a little flirty; **never explicit**. Explicit content would push the app's store age rating to 18+ and clash with families and shared phones.

## Phase 2 (built 2026-12-22)
- **Today's Game:** answers sit behind a "See answers" button instead of showing on the card.
- **Make a quiz:**
  - up to 10 questions, each with 2–4 answers and the right one marked;
  - the maker picks the players and doesn't play;
  - one point per right answer.
- **Festival packs:** New Year only so far (`lib/gamePacks.ts`). A mix of fun and scored questions.
- **Family trivia** (`lib/trivia.ts`):
  - built from the calendar's yearly birthdays and anniversaries that the whole circle can see, plus family facts members add;
  - a fact's answer is visible only to whoever added it;
  - never uses location, screen time or drives.
- **Live play:**
  - host-led, inside the circle only;
  - the host opens a lobby, players join, and the host starts;
  - each question is open for 20 s, or until everyone in the room has answered;
  - after each question, everyone sees the answers and the scores (100 points for a right answer, plus up to 50 for speed);
  - the host taps Next; final scores at the end.
- **Visibility:** each game is seen only by its starter and players.
- **Database:** tables `games`, `game_plays`, `trivia_facts` (migration 0014).
- **Code:**
  - website: `lib/games.ts`, `app/api/games/*`, `components/Games.tsx`;
  - app: `src/components/Games.tsx`.

## 3. Make your own game (original phase 2 notes)
Voting games (this or that, would you rather, who's most likely) are covered by **polls in Space** (next to surprise), so the game room needs no vote format. What remains is a make-your-own **quiz**, planned for phase 2:
- Write quiz questions (e.g. "How well do you know Amma?").
- **Choose who plays:** Everyone, or pick faces from the circle (recent groups as one-tap shortcuts).
- Only the people picked get it and see it. It reveals when all the picked players have played: they were picked on purpose, so waiting for everyone works. Content follows the circle type.
- **Inside the circle only.** No codes, guests or outside sharing for now.

## Content
- **Family:** about 270 questions for 3 months at 3 a day. Indian flavour (festivals, food, cricket, films); Hinglish and Telugu later.
- **Couple:** about 150 questions, inspired by relationship-coaching themes:
  - knowing each other's daily world ("love maps");
  - appreciation and gratitude;
  - dreams and the future;
  - memories;
  - playful this-or-that and most-likely;
  - the "36 questions" research on closeness.
- All questions newly written, not copied from Paired or other apps.
- No questions about appearance, weight, money, exes, religion, politics, or anything sexual. "Most likely" is always kind or playful. Skip any question with one tap; a flagged question is hidden for that circle.

## Data (outline)
- **circles:** add the game type (family or couple, default family).
- **questions:** format, text, options, audience (family, couple or both), tone, tags.
- **drops:** circle, date, 3 question ids, revealed-at time.
- **games:** for user-made games: circle, creator, type, questions, players.
- **answers:** drop or game, question, user, value.
- **Streaks:** worked out from answers.

## Build
- No new native build: an over-the-air update (runtime 1.1.2) plus a website deploy and a database migration. Both the app and the website get the screens.
- **First version, about 1 week:** daily drop, answering, reveal, streak, the Space card, and the questions. Make-your-own quiz comes in phase 2.
- Share cards: shared as a link to a famcircle.in page whose card image shows as the WhatsApp preview. Sharing the card as an image needs native libraries (view-shot and sharing), so that waits for the next build.

## Parked / later
- Live play with a code, and guests (no app needed, warm content only, codes expire).
- Library packs (festivals, road trip, anniversary, grandparents' stories); "Ask the circle".
- Sunday recap; memory-lane questions from the circle's calendar (never from location, screen time or driving data).
- Age bands, private pair games, flirty-level toggle.
