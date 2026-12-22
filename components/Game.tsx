"use client";

/**
 * Today's Game on the website: the card at the top of Space (play, waiting,
 * reveal), the three-question sheet, and Family / Couple. Mirrors the app's
 * src/components/Game.tsx.
 */
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronRight } from "lucide-react";
import { useState } from "react";
import { api, first, usePoll, type CircleState, type Person } from "./client";
import { Avatar, Sheet, spring, useToast } from "./ui";
import { joinNames, pickTally, sameAs, whoTally, type Game, type GameQuestion } from "@/lib/gameKinds";

type Members = CircleState["members"];
const LABEL: Record<GameQuestion["kind"], string> = { pick: "Pick one", who: "Who's it going to be?", say: "In your own words" };

/** Today's Game for a circle, shared by the Games tab, the Space teaser and the tab badge. */
export const useGame = (circleId: string) => usePoll<Game>(`/api/circles/${circleId}/game`, 60_000);
/** Today's game is out and you haven't played. */
export const gameWaiting = (g: Game | null) => Boolean(g?.drop && !g.drop.mine);

/** The Games tab: Today's Game, and what's coming. */
export function GamesTab({ state, me, bell }: { state: CircleState; me: Person; bell?: React.ReactNode }) {
  return (
    <div className="scroll h-full">
      <header className="sticky top-0 z-20 border-b border-[var(--line)]/70 bg-[var(--bg)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[620px] items-center gap-3 px-5 pb-3 pt-[max(env(safe-area-inset-top),14px)]">
          <div className="min-w-0 flex-1">
            <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.03em]">Games</h1>
            <p className="truncate text-[13.5px] text-[var(--soft)]">{state.circle.emoji} {state.circle.name} · play together, every day</p>
          </div>
          {bell}
        </div>
      </header>
      <div className="mx-auto max-w-[620px] px-3 pb-28 pt-3">
        <GameCard state={state} me={me} />
        <h2 className="mb-2.5 mt-7 px-1.5 text-[12px] font-semibold uppercase tracking-[0.09em] text-[var(--faint)]">Coming soon</h2>
        <div className="grid grid-cols-2 gap-2.5">
          {[["✍️", "Make your own quiz", "How well do they know you?"], ["🪔", "Festival packs", "Special games for festivals"], ["⚡", "Play live together", "Everyone at once, at dinner"], ["🧠", "Family trivia", "Your family's own story"]].map(([e, t, sub]) => (
            <div key={t} className="rounded-[20px] bg-white/70 p-3.5 ring-1 ring-[var(--line)]">
              <span className="text-[24px]">{e}</span>
              <p className="mt-1.5 text-[14px] font-semibold leading-tight">{t}</p>
              <p className="mt-0.5 text-[12.5px] leading-snug text-[var(--faint)]">{sub}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** One line in Space that leads to the Games tab. */
export function GameTeaser({ state, onOpen }: { state: CircleState; onOpen: () => void }) {
  const { data: g } = useGame(state.circle.id);
  const d = g?.drop;
  if (!d) return null;
  const line = !d.mine ? `3 questions waiting · ${d.played.length} of ${state.members.length} played` : d.revealed ? "Everyone played · see the answers" : `You're in · ${d.played.length} of ${state.members.length} played`;
  return (
    <button type="button" onClick={onOpen} className="press mb-3 flex w-full items-center gap-3 rounded-[20px] bg-white px-4 py-3 text-left ring-1 ring-[rgba(22,32,27,.06)]">
      <span className="grid h-10 w-10 flex-none place-items-center rounded-[14px] text-[20px]" style={{ background: "linear-gradient(135deg,#fde3cf,#f8d0dc)" }}>{d.revealed && d.mine ? "🎉" : "🎲"}</span>
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">Today&apos;s Game</span><span className="block truncate text-[13px] text-[var(--soft)]">{line}</span></span>
      <span className="text-[14px] font-semibold text-[var(--brand)]">{!d.mine ? "Play" : "Open"}</span>
      <ChevronRight size={16} className="text-[var(--brand)]" />
    </button>
  );
}

export function GameCard({ state, me }: { state: CircleState; me: Person }) {
  const url = `/api/circles/${state.circle.id}/game`;
  const { data: g, setData, refresh } = useGame(state.circle.id);
  const [playing, setPlaying] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  if (!g) return null;
  const members = state.members;
  const name = (id: string) => (id === me.id ? "You" : first(members.find((m) => m.id === id)?.name ?? "Someone"));
  const d = g.drop;

  return (
    <section className="mb-3 overflow-hidden rounded-[24px] bg-white ring-1 ring-[rgba(22,32,27,.06)]">
      <div className="h-1.5" style={{ background: "linear-gradient(90deg,#f6a26b,#e0577a,#7b5bd6)" }} />
      <div className="p-4">
        <header className="flex items-center gap-2">
          <span className="text-[20px]">🎲</span>
          <h3 className="flex-1 text-[16px] font-semibold tracking-[-0.01em]">Today&apos;s Game</h3>
          {g.streak > 0 && <span className="num rounded-full bg-[#fff1e6] px-2 py-0.5 text-[12.5px] font-semibold text-[#c2621a]">🔥 {g.streak}</span>}
          <button type="button" onClick={() => setTypeOpen(true)} className="press flex items-center gap-0.5 rounded-full bg-[var(--sunk)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--soft)]">
            {g.type === "couple" ? "Couple" : "Family"}<ChevronRight size={13} />
          </button>
        </header>

        {!d ? (
          <p className="mt-2 text-[14px] leading-snug text-[var(--soft)]">Three fun questions every morning, for everyone in {state.circle.name}. Invite someone to start playing together.</p>
        ) : !d.mine ? (
          <>
            <p className="mt-2 text-[14px] leading-snug text-[var(--soft)]">3 quick questions. Play to see what everyone said.</p>
            <Faces members={members} played={d.played} />
            <button type="button" onClick={() => setPlaying(true)} className="btn btn-primary mt-3 w-full">Play</button>
          </>
        ) : !d.revealed || !d.answers ? (
          <>
            <p className="mt-2 flex items-center gap-1.5 text-[14px] font-medium text-[var(--brand)]"><Check size={16} />You&apos;re in!</p>
            <p className="mt-0.5 text-[13.5px] leading-snug text-[var(--soft)]">Answers open when everyone plays. Waiting for {joinNames(d.waiting.map(name))}.</p>
            <Faces members={members} played={d.played} />
          </>
        ) : (
          <Reveal questions={d.questions} answers={d.answers} meId={me.id} members={members} name={name} />
        )}
      </div>
      <PlaySheet open={playing} onClose={() => setPlaying(false)} game={g} members={members} me={me} url={url} onDone={(fresh) => { setData(fresh); setPlaying(false); }} />
      <TypeSheet open={typeOpen} onClose={() => setTypeOpen(false)} game={g} circleId={state.circle.id} size={members.length} onChanged={async () => { await refresh(); setTypeOpen(false); }} />
    </section>
  );
}

/** Everyone's faces; a tick on those who've played. */
function Faces({ members, played }: { members: Members; played: string[] }) {
  return (
    <div className="mt-3 flex items-center gap-2">
      <div className="flex -space-x-2">
        {members.slice(0, 8).map((m) => (
          <span key={m.id} className="relative" style={{ opacity: played.includes(m.id) ? 1 : 0.45 }}>
            <Avatar p={m} size={30} ring={2} />
            {played.includes(m.id) && <span className="absolute -bottom-0.5 -right-0.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-[var(--brand)] text-white ring-2 ring-white"><Check size={9} strokeWidth={3.5} /></span>}
          </span>
        ))}
      </div>
      <span className="text-[12.5px] text-[var(--faint)]">{played.length} of {members.length} played</span>
    </div>
  );
}

function Reveal({ questions, answers, meId, members, name }: { questions: GameQuestion[]; answers: NonNullable<NonNullable<Game["drop"]>["answers"]>; meId: string; members: Members; name: (id: string) => string }) {
  const person = (id: string) => members.find((m) => m.id === id);
  return (
    <div className="mt-2 space-y-4">
      <p className="text-[13.5px] font-medium text-[var(--brand)]">🎉 Everyone played! Here&apos;s what you all said.</p>
      {questions.map((q, i) => (
        <div key={q.id}>
          <p className="text-[14.5px] font-semibold leading-snug">{q.text}</p>
          {q.kind === "pick" && (
            <div className="mt-2 space-y-1.5">
              {pickTally(q, i, answers).filter((o) => o.by.length).sort((a, b) => b.by.length - a.by.length).map((o) => (
                <div key={o.label} className="relative overflow-hidden rounded-[12px] bg-[var(--sunk)] px-3 py-2">
                  <motion.div className="absolute inset-y-0 left-0 bg-[#f6a26b]/25" initial={{ width: 0 }} animate={{ width: `${o.share * 100}%` }} transition={{ duration: 0.7, ease: "easeOut" }} />
                  <div className="relative flex items-center gap-2">
                    <span className="flex-1 text-[14px] font-medium">{o.label}</span>
                    <span className="flex -space-x-1.5">{o.by.map((id) => person(id) && <Avatar key={id} p={person(id)!} size={22} ring={1.5} />)}</span>
                  </div>
                </div>
              ))}
              {(() => { const same = sameAs(meId, i, answers); return same.length ? <p className="text-[12.5px] text-[var(--soft)]">✨ You matched with {joinNames(same.map(name))}</p> : null; })()}
            </div>
          )}
          {q.kind === "who" && (
            <div className="mt-2 flex flex-wrap gap-2">
              {whoTally(i, answers).map((w, k, all) => (
                <span key={w.id} className="flex items-center gap-1.5 rounded-full bg-[var(--sunk)] py-1 pl-1 pr-2.5">
                  {person(w.id) ? <Avatar p={person(w.id)!} size={24} /> : null}
                  <span className="text-[13.5px] font-medium">{k === 0 && w.votes > (all[1]?.votes ?? 0) ? "🏆 " : ""}{name(w.id)}</span>
                  <span className="num text-[12.5px] text-[var(--faint)]">{w.votes} {w.votes === 1 ? "vote" : "votes"}</span>
                </span>
              ))}
            </div>
          )}
          {q.kind === "say" && (
            <ul className="mt-2 space-y-2">
              {answers.map((a) => (
                <li key={a.userId} className="flex items-start gap-2">
                  {person(a.userId) ? <Avatar p={person(a.userId)!} size={26} /> : null}
                  <p className="min-w-0 flex-1 rounded-[14px] rounded-tl-[4px] bg-[var(--sunk)] px-3 py-2 text-[14px] leading-snug"><span className="font-semibold">{name(a.userId)}</span> {a.answers[i]}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

/** The three questions, one at a time. */
function PlaySheet({ open, onClose, game, members, me, url, onDone }: { open: boolean; onClose: () => void; game: Game; members: Members; me: Person; url: string; onDone: (g: Game) => void }) {
  const say = useToast();
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const d = game.drop;
  if (!d) return null;
  const q = d.questions[step];
  const close = () => { setStep(0); setPicked([]); setText(""); onClose(); };
  const answer = async (v: string) => {
    const next = [...picked.slice(0, step), v];
    setPicked(next);
    if (step < d.questions.length - 1) { setStep(step + 1); return; }
    setBusy(true);
    try {
      const r = await api<{ game: Game; revealed: boolean }>(url, { body: { dropId: d.id, answers: next } });
      navigator.vibrate?.(20);
      say(r.revealed ? "🎉 Everyone's in! See the answers." : "You're in! Answers open when everyone plays.");
      setStep(0); setPicked([]); setText("");
      onDone(r.game);
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={close} title="Today's Game">
      <div className="flex gap-1.5 pb-4">
        {d.questions.map((x, i) => <span key={x.id} className="h-1.5 flex-1 rounded-full" style={{ background: i <= step ? "var(--brand)" : "var(--line)" }} />)}
      </div>
      <AnimatePresence mode="wait">
        {q && (
          <motion.div key={q.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={spring}>
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">{LABEL[q.kind]}</p>
            <h3 className="mt-1 text-[21px] font-semibold leading-snug tracking-[-0.01em]">{q.text}</h3>
            {q.kind === "pick" && (
              <div className="mt-4 space-y-2">
                {(q.options ?? []).map((o, i) => (
                  <button key={o} type="button" disabled={busy} onClick={() => answer(String(i))} className="press w-full rounded-[16px] bg-white px-4 py-3.5 text-left text-[15.5px] font-medium ring-1 ring-[var(--line)] hover:ring-[var(--brand)]">{o}</button>
                ))}
              </div>
            )}
            {q.kind === "who" && (
              <div className="mt-4 grid grid-cols-3 gap-3">
                {members.map((m) => (
                  <button key={m.id} type="button" disabled={busy} onClick={() => answer(m.id)} className="press flex flex-col items-center gap-1.5 rounded-[16px] bg-white px-2 py-3 ring-1 ring-[var(--line)] hover:ring-[var(--brand)]">
                    <Avatar p={m} size={48} />
                    <span className="max-w-full truncate text-[13.5px] font-medium">{m.id === me.id ? "Me" : first(m.name)}</span>
                  </button>
                ))}
              </div>
            )}
            {q.kind === "say" && (
              <div className="mt-4">
                <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={200} rows={3} placeholder="Type your answer…" className="field w-full resize-none" />
                <button type="button" disabled={busy || !text.trim()} onClick={() => answer(text.trim())} className="btn btn-primary mt-3 w-full">{busy ? "Sending…" : "Done"}</button>
              </div>
            )}
            {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="press mt-4 text-[13.5px] font-medium text-[var(--soft)]">‹ Back</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}

/** Family or Couple: anyone can switch it. Couple questions need a circle of exactly two. */
function TypeSheet({ open, onClose, game, circleId, size, onChanged }: { open: boolean; onClose: () => void; game: Game; circleId: string; size: number; onChanged: () => void }) {
  const say = useToast();
  const set = async (gameType: "family" | "couple") => {
    if (gameType === game.type) { onClose(); return; }
    await api(`/api/circles/${circleId}`, { method: "PATCH", body: { gameType } }).then(() => say(gameType === "couple" ? "Couple questions from tomorrow's game" : "Family questions from tomorrow's game")).catch((e) => say(e.message));
    onChanged();
  };
  const opts = [
    { v: "family" as const, emoji: "👨‍👩‍👧‍👦", title: "Family", sub: "Warm, fun questions for all ages" },
    { v: "couple" as const, emoji: "💛", title: "Couple", sub: size === 2 ? "Playful questions about the two of you" : "For a circle of just two. You're " + size + ", so it stays Family." },
  ];
  return (
    <Sheet open={open} onClose={onClose} title="Who plays here?">
      <div className="space-y-2 pb-2">
        {opts.map((o) => (
          <button key={o.v} type="button" onClick={() => set(o.v)} className="press flex w-full items-center gap-3 rounded-[18px] bg-white px-4 py-3.5 text-left ring-1" style={{ boxShadow: "none", outline: "none", borderColor: "transparent", ["--tw-ring-color" as string]: game.type === o.v ? "var(--brand)" : "var(--line)" }}>
            <span className="text-[26px]">{o.emoji}</span>
            <span className="min-w-0 flex-1"><span className="block text-[15.5px] font-semibold">{o.title}</span><span className="block text-[13px] leading-snug text-[var(--soft)]">{o.sub}</span></span>
            {game.type === o.v && <Check size={18} className="text-[var(--brand)]" />}
          </button>
        ))}
        <p className="px-1 pt-1 text-[12.5px] leading-snug text-[var(--faint)]">Anyone in the circle can change this. It applies from the next morning&apos;s game.</p>
      </div>
    </Sheet>
  );
}
