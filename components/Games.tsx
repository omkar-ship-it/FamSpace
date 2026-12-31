"use client";

/**
 * The Games tab on the website: Today's Game, quizzes (make one from the
 * library, family trivia, play live), the games, and your games. Mirrors the
 * app's src/components/Games.tsx.
 */
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronRight, History, Plus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, first, usePoll, type CircleState, type Person } from "./client";
import { Avatar, Sheet, spring, useToast } from "./ui";
import { Ask, GameCard, Reveal, Stepper } from "./Game";
import { SecretArt, SecretMark, SecretRoom } from "./games/Secret100";
import { MorrisArt, MorrisMark, MorrisRoom, SoundToggle } from "./games/Morris";
import { PuliArt, PuliMark, PuliRoom } from "./games/Puli";
import { WordArt, WordMark, WordRoom } from "./games/SecretWord";
import { type GameRow, type GamesHub, type Played } from "@/lib/gameKinds";

type Start = { kind: "quiz" | "pack" | "trivia" | "secret" | "word" | "morris" | "puli"; pack?: string; title?: string; emoji?: string; questions?: Draft[]; live: boolean };
type Draft = { text: string; options: string[]; answer: number | null };
type Flow = null | { t: "quiz"; live: boolean } | { t: "trivia"; live: boolean } | { t: "live" } | { t: "start"; start: Start };

const STATUS: Record<GameRow["status"], { label: string; tone: string }> = {
  "your-turn": { label: "Your turn", tone: "var(--brand)" },
  waiting: { label: "Waiting", tone: "var(--faint)" },
  results: { label: "Results", tone: "#c2621a" },
  lobby: { label: "Live · join now", tone: "#e0577a" },
  live: { label: "Live now", tone: "#e0577a" },
};

export function GamesTab({ state, me, bell, focusGame, onFocused }: { state: CircleState; me: Person; bell?: React.ReactNode; focusGame?: string | null; onFocused?: () => void }) {
  const { data: hub, refresh } = usePoll<GamesHub>(`/api/circles/${state.circle.id}/games`, 20_000);
  const [flow, setFlow] = useState<Flow>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [past, setPast] = useState(false);
  const say = useToast();
  const remove = async (g: GameRow) => {
    setConfirm(null);
    try { await api(`/api/games/${g.id}`, { method: "DELETE" }); say(g.createdBy === me.id ? "Game deleted for everyone" : "Removed from your games"); } catch (e) { say((e as Error).message); }
    refresh();
  };
  useEffect(() => {
    if (!focusGame) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(focusGame);
    onFocused?.();
  }, [focusGame, onFocused]);
  const triviaReady = (hub?.trivia.calendar ?? 0) + (hub?.trivia.facts ?? 0);
  const quizzes = [
    { e: "✍️", t: "Make a quiz", sub: "Pick questions about you", bg: "linear-gradient(145deg,#fff1e0,#ffd9b0)", go: () => setFlow({ t: "quiz", live: false }) },
    { e: "🧠", t: "Family trivia", sub: triviaReady ? `${triviaReady} questions ready` : "About your family", bg: "linear-gradient(145deg,#ffe8f0,#ffc4d8)", go: () => setFlow({ t: "trivia", live: false }) },
  ];
  const secret100 = (live: boolean) => setFlow({ t: "start", start: { kind: "secret", title: "Secret100", emoji: "❓", live } });
  const secretWord = () => setFlow({ t: "start", start: { kind: "word", title: "Secret Word", emoji: "🔤", live: false } });
  // 9 Men's Morris is played live: both of you, on the board, now.
  const morris = () => setFlow({ t: "start", start: { kind: "morris", title: "9 Men's Morris", emoji: "⚪", live: true } });
  const puli = () => setFlow({ t: "start", start: { kind: "puli", title: "Tigers vs Goats", emoji: "🐯", live: true } });
  // Playing now = not finished, with games waiting on me first. Finished ones live in Past games.
  const MINE: GameRow["status"][] = ["your-turn", "lobby", "live"];
  const playing = (hub?.games ?? []).filter((g) => g.status !== "results").sort((x, y) => Number(MINE.includes(y.status)) - Number(MINE.includes(x.status)));
  const recent = (hub?.games ?? []).filter((g) => g.status === "results");
  const list = (rows: GameRow[]) => (
    <ul className="overflow-hidden rounded-[22px] bg-white ring-1 ring-[rgba(22,32,27,.06)]">
      {rows.map((g, i) => (
        <li key={g.id} className={`flex items-center ${i ? "border-t border-[var(--line)]" : ""}`}>
          <button type="button" onClick={() => { setPast(false); setOpen(g.id); }} className="press flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 pr-2 text-left">
            {g.kind === "secret" ? <SecretMark size={40} /> : g.kind === "word" ? <WordMark size={40} /> : g.kind === "morris" ? <MorrisMark size={40} /> : g.kind === "puli" ? <PuliMark size={40} /> : <span className="grid h-10 w-10 flex-none place-items-center rounded-[13px] bg-[var(--sunk)] text-[20px]">{g.emoji}</span>}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{g.title}</span>
              <span className="block truncate text-[12.5px] text-[var(--soft)]">{g.kind === "secret" || g.kind === "word" || g.kind === "morris" || g.kind === "puli" ? `${g.createdBy === me.id ? "You challenged" : `${first(state.members.find((m) => m.id === g.createdBy)?.name)} challenged you`}${g.waitingForSecrets ? ` · waiting for ${g.kind === "word" ? "words" : "numbers"}` : g.live ? " · live" : ""}` : `${g.createdBy === me.id ? "You started it" : `From ${first(state.members.find((m) => m.id === g.createdBy)?.name)}`} · ${g.live ? "live" : `${g.finished} of ${g.players} played`}`}</span>
            </span>
            {confirm !== g.id && (MINE.includes(g.status)
              ? <span className="flex-none rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-white" style={{ background: g.status === "your-turn" ? "var(--brand)" : "#e0577a" }}>{g.status === "your-turn" ? "Play" : "Join"}</span>
              : <span className="text-[12.5px] font-semibold" style={{ color: STATUS[g.status].tone }}>{(g.kind === "secret" || g.kind === "word" || g.kind === "morris" || g.kind === "puli") && g.status === "waiting" ? "Their turn" : STATUS[g.status].label}</span>)}
          </button>
          {g.status === "results" && (confirm === g.id ? (
            <span className="flex flex-none items-center gap-1.5 pr-3">
              <button type="button" onClick={() => setConfirm(null)} className="press rounded-full px-2.5 py-1.5 text-[12.5px] font-semibold text-[var(--soft)]">Keep</button>
              <button type="button" onClick={() => remove(g)} className="press rounded-full bg-[#fdecea] px-3 py-1.5 text-[12.5px] font-semibold text-[#c0392b]">{g.createdBy === me.id ? "Delete" : "Remove"}</button>
            </span>
          ) : (
            <button type="button" aria-label="Remove game" onClick={() => setConfirm(g.id)} className="press flex-none py-3 pl-1 pr-4 text-[var(--faint)]"><Trash2 size={16} /></button>
          ))}
        </li>
      ))}
    </ul>
  );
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

        {playing.length > 0 && (
          <>
            <h2 className="mb-2.5 mt-7 px-1.5 text-[12px] font-semibold uppercase tracking-[0.09em] text-[var(--faint)]">Playing now</h2>
            {list(playing)}
          </>
        )}

        <div className="mb-2.5 mt-7 flex items-center px-1.5">
          <h2 className="flex-1 text-[12px] font-semibold uppercase tracking-[0.09em] text-[var(--faint)]">Quizzes</h2>
          <button type="button" onClick={() => setFlow({ t: "live" })} className="press flex items-center gap-1 rounded-full bg-[#fde8ee] px-2.5 py-1 text-[12.5px] font-semibold text-[#c23a63]">⚡ Play live</button>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {quizzes.map((x) => (
            <button key={x.t} type="button" onClick={x.go} className="press flex min-w-0 items-center gap-3 rounded-[20px] bg-white p-3 text-left ring-1 ring-[rgba(22,32,27,.06)]">
              <span className="grid h-12 w-12 flex-none place-items-center rounded-[16px] text-[26px]" style={{ background: x.bg }}>{x.e}</span>
              <span className="min-w-0"><span className="block truncate text-[14.5px] font-semibold leading-tight">{x.t}</span><span className="mt-0.5 block line-clamp-2 text-[12px] leading-snug text-[var(--soft)]">{x.sub}</span></span>
            </button>
          ))}
        </div>

        <h2 className="mb-2.5 mt-7 px-1.5 text-[12px] font-semibold uppercase tracking-[0.09em] text-[var(--faint)]">Games</h2>
        {/* Two by two, so every picture is big and every name fits. */}
        <div className="grid grid-cols-2 gap-3 gap-y-4">
          <GameTile art={<SecretArt />} name="Secret100" sub="Guess the number" onClick={() => secret100(false)} />
          <GameTile art={<WordArt />} name="Secret Word" sub="Guess the word" onClick={secretWord} />
          <GameTile art={<MorrisArt />} name="9 Men's Morris" sub="Daadi · strategy" onClick={morris} />
          <GameTile art={<PuliArt />} name="Tigers vs Goats" sub="Puli Meka · strategy" onClick={puli} />
        </div>

        {recent.length > 0 && (
          <button type="button" onClick={() => setPast(true)} className="press mt-5 flex w-full items-center gap-2.5 px-1.5 py-2 text-left">
            <History size={17} className="text-[var(--soft)]" />
            <span className="flex-1 text-[14.5px] font-medium text-[var(--soft)]">Past games</span>
            <span className="text-[13.5px] tabular-nums text-[var(--faint)]">{recent.length}</span>
            <ChevronRight size={17} className="text-[var(--faint)]" />
          </button>
        )}
      </div>

      <Sheet open={past} onClose={() => { setPast(false); setConfirm(null); }} title="Past games">
        <div className="pb-3">{recent.length ? list(recent) : <p className="text-[14px] text-[var(--soft)]">Nothing here yet.</p>}</div>
      </Sheet>
      <QuizSheet circleId={state.circle.id} open={flow?.t === "quiz"} onClose={() => setFlow(null)} onNext={(title, questions) => setFlow({ t: "start", start: { kind: "quiz", title, emoji: "✍️", questions, live: flow?.t === "quiz" && flow.live } })} />
      <TriviaSheet open={flow?.t === "trivia"} onClose={() => setFlow(null)} circleId={state.circle.id} hub={hub} onChanged={refresh} onNext={() => setFlow({ t: "start", start: { kind: "trivia", title: "Family trivia", emoji: "🧠", live: flow?.t === "trivia" && flow.live } })} />
      <Sheet open={flow?.t === "live"} onClose={() => setFlow(null)} title="Play live">
        <p className="pb-3 text-[14px] leading-snug text-[var(--soft)]">Everyone plays at the same time on their own phone, 20 seconds a question, scores after each one. What shall we play?</p>
        <div className="space-y-2 pb-2">
          {[
            { e: "🧠", t: "Family trivia", go: () => setFlow({ t: "trivia", live: true }) },
            { e: "✍️", t: "Make a quiz first", go: () => setFlow({ t: "quiz", live: true }) },
          ].map((x) => (
            <button key={x.t} type="button" onClick={x.go} className="press flex w-full items-center gap-3 rounded-[18px] bg-white px-4 py-3.5 text-left ring-1 ring-[var(--line)]">
              <span className="text-[24px]">{x.e}</span><span className="flex-1 text-[15.5px] font-semibold">{x.t}</span>
            </button>
          ))}
        </div>
      </Sheet>
      <StartSheet open={flow?.t === "start"} start={flow?.t === "start" ? flow.start : null} onClose={() => setFlow(null)} state={state} me={me} onStarted={(id) => { setFlow(null); refresh(); setOpen(id); }} />
      <GameSheet id={open} me={me} onClose={() => { setOpen(null); refresh(); }} onSwitch={(id) => { refresh(); setOpen(id); }} />
    </div>
  );
}

/** A game in the Games grid: its picture, its name underneath. */
function GameTile({ art, name, sub, onClick }: { art: React.ReactNode; name: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press group min-w-0 text-left">
      <span aria-hidden className="block aspect-square overflow-hidden rounded-[24px] shadow-[0_12px_24px_-14px_rgba(20,10,40,.55)] transition-transform group-active:scale-[.97]">{art}</span>
      <span className="mt-2 block truncate px-0.5 text-[14.5px] font-bold tracking-[-0.01em]">{name}</span>
      <span className="block truncate px-0.5 text-[12px] text-[var(--soft)]">{sub}</span>
    </button>
  );
}

type LibItem = { text: string; options: string[] };
type Topic = { id: string; title: string; emoji: string; items: LibItem[] };
const topicsCache = new Map<string, Topic[]>();

/**
 * Make a quiz in two easy steps: pick questions from the library (or let it pick
 * five), then tap your own answer to each. Writing or editing a question is
 * there if you want it, never in the way.
 */
function QuizSheet({ open, onClose, onNext, circleId }: { open: boolean; onClose: () => void; circleId: string; onNext: (title: string, q: Draft[]) => void }) {
  const say = useToast();
  const blank = (): Draft => ({ text: "", options: ["", ""], answer: null });
  const [step, setStep] = useState<"pick" | "answer">("pick");
  const [title, setTitle] = useState("");
  const [qs, setQs] = useState<Draft[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [topics, setTopics] = useState<Topic[] | null>(() => topicsCache.get(circleId) ?? null);
  const [topic, setTopic] = useState<string | null>(null);
  useEffect(() => {
    if (!open || topicsCache.has(circleId)) return;
    api<{ topics: Topic[] }>(`/api/quiz-library?circle=${circleId}`).then((d) => { topicsCache.set(circleId, d.topics); setTopics(d.topics); }).catch(() => {});
  }, [open, circleId]);
  const current = topic ?? topics?.[0]?.id;
  const items = topics?.find((t) => t.id === current)?.items ?? [];
  const picked = new Set(qs.map((q) => q.text));
  const fromLib = (it: LibItem): Draft => ({ text: it.text, options: [...it.options], answer: null });
  const toggle = (it: LibItem) => {
    if (picked.has(it.text)) { setQs((x) => x.filter((q) => q.text !== it.text)); return; }
    if (qs.length >= 10) { say("Up to 10 questions."); return; }
    navigator.vibrate?.(8);
    setQs((x) => [...x, fromLib(it)]);
  };
  const pickFive = () => {
    const left = items.filter((i) => !picked.has(i.text)).map((i) => ({ i, r: Math.random() })).sort((a, b) => a.r - b.r).map((x) => x.i);
    const n = Math.min(5, 10 - qs.length, left.length);
    if (!n) { say(qs.length >= 10 ? "Up to 10 questions." : "You've picked them all here. Try another topic."); return; }
    setQs((x) => [...x, ...left.slice(0, n).map(fromLib)]);
  };
  const writeOwn = () => { if (qs.length >= 10) { say("Up to 10 questions."); return; } setEditing(qs.length); setQs((x) => [...x, blank()]); setStep("answer"); };
  const set = (i: number, d: Partial<Draft>) => setQs((x) => x.map((q, k) => (k === i ? { ...q, ...d } : q)));
  const close = () => { setStep("pick"); setEditing(null); onClose(); };
  const next = () => {
    const ready = qs.filter((q) => q.text.trim() || q.options.some((o) => o.trim()));
    for (const [i, q] of ready.entries()) {
      if (!q.text.trim()) return say(`Question ${i + 1} needs words.`);
      if (q.options.filter((o) => o.trim()).length < 2) return say(`Question ${i + 1} needs at least 2 answers.`);
      if (q.answer === null || !q.options[q.answer]?.trim()) return say(`Tap your answer for question ${i + 1}.`);
    }
    if (!ready.length) return say("Add a question.");
    onNext(title.trim(), ready.map((q) => { const opts = q.options.map((o) => o.trim()); const kept = opts.filter(Boolean); return { text: q.text.trim(), options: kept, answer: kept.indexOf(opts[q.answer!]) }; }));
    setQs([]); setTitle(""); setStep("pick"); setEditing(null);
  };
  const answered = qs.filter((q) => q.answer !== null).length;
  return (
    <Sheet open={open} onClose={close} title={step === "pick" ? "Make a quiz" : "Your answers"}>
      {step === "pick" ? (
        <div>
          <p className="text-[14px] leading-snug text-[var(--soft)]">Pick questions about you. Your family guesses what you&apos;d say.</p>
          <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1">
            {(topics ?? []).map((t) => (
              <button key={t.id} type="button" onClick={() => setTopic(t.id)} className="press flex-none rounded-full px-3 py-1.5 text-[13.5px] font-medium" style={{ background: current === t.id ? "var(--brand)" : "#fff", color: current === t.id ? "#fff" : "var(--ink)", boxShadow: current === t.id ? undefined : "inset 0 0 0 1px var(--line)" }}>{t.emoji} {t.title}</button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={pickFive} className="press flex items-center justify-center gap-1.5 rounded-[16px] bg-[var(--brand-soft)] py-3 text-[14.5px] font-semibold text-[var(--brand-ink)]">🎲 Pick 5 for me</button>
            <button type="button" onClick={writeOwn} className="press flex items-center justify-center gap-1.5 rounded-[16px] py-3 text-[14.5px] font-semibold text-[var(--brand)] ring-1 ring-[var(--line)]">✍️ Write your own</button>
          </div>
          {!topics ? <div className="mt-4 h-40 animate-pulse rounded-[18px] bg-white/70" /> : (
            <ul className="mt-3 space-y-2">
              {items.map((it) => {
                const on = picked.has(it.text);
                return (
                  <li key={it.text}>
                    <button type="button" aria-pressed={on} onClick={() => toggle(it)} className="press flex w-full items-start gap-3 rounded-[16px] px-3.5 py-3 text-left transition-colors" style={{ background: on ? "#e8f5ee" : "#fff", boxShadow: `inset 0 0 0 ${on ? 2 : 1}px ${on ? "#2e9e6e" : "var(--line)"}` }}>
                      <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium leading-snug">{it.text}</span><span className="mt-0.5 block text-[12.5px] leading-snug text-[var(--faint)]">{it.options.join(" · ")}</span></span>
                      <span className="mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full" style={{ background: on ? "#2e9e6e" : "var(--brand-soft)", color: on ? "#fff" : "var(--brand-ink)" }}>{on ? <Check size={14} strokeWidth={3} /> : <Plus size={14} strokeWidth={2.6} />}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="sticky bottom-0 -mx-5 mt-3 bg-[var(--bg)] px-5 pb-1 pt-2">
            <button type="button" disabled={!qs.length} onClick={() => setStep("answer")} className="btn btn-primary w-full disabled:opacity-50">{qs.length ? `Next: your answers · ${qs.length} picked` : "Tap questions to pick them"}</button>
          </div>
        </div>
      ) : (
        <div>
          <button type="button" onClick={() => { setEditing(null); setStep("pick"); }} className="press -ml-1 px-1 text-[14px] font-semibold text-[var(--brand)]">← Pick more questions</button>
          <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 60))} placeholder="Name it (optional), e.g. How well do you know me?" className="field mt-2 w-full" />
          <p className="mt-3 text-[13.5px] text-[var(--soft)]">Tap your answer to each one. That&apos;s what your family has to guess.</p>
          <ul className="mt-2 space-y-2.5">
            {qs.map((q, i) => (
              <li key={i} className="rounded-[20px] bg-white p-3.5 ring-1 ring-[var(--line)]">
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full text-[12px] font-bold" style={{ background: q.answer !== null ? "#2e9e6e" : "var(--sunk)", color: q.answer !== null ? "#fff" : "var(--soft)" }}>{q.answer !== null ? <Check size={13} strokeWidth={3} /> : i + 1}</span>
                  {editing === i ? <input autoFocus value={q.text} onChange={(e) => set(i, { text: e.target.value.slice(0, 140) })} placeholder="e.g. What's my favourite sweet?" className="field min-w-0 flex-1 py-2" /> : <p className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{q.text}</p>}
                  <button type="button" aria-label={editing === i ? "Done editing" : "Edit question"} onClick={() => setEditing(editing === i ? null : i)} className="press flex-none px-1 text-[13px] font-semibold text-[var(--brand)]">{editing === i ? "Done" : "Edit"}</button>
                  <button type="button" aria-label="Remove question" onClick={() => { setEditing(null); setQs((x) => x.filter((_, k) => k !== i)); }} className="press flex-none text-[var(--faint)]"><Trash2 size={16} /></button>
                </div>
                {editing === i ? (
                  <div className="mt-2 space-y-1.5 pl-8">
                    {q.options.map((o, k) => (
                      <div key={k} className="flex items-center gap-2">
                        <button type="button" aria-label="My answer" onClick={() => set(i, { answer: k })} className="grid h-7 w-7 flex-none place-items-center rounded-full border-2" style={{ borderColor: q.answer === k ? "#2e9e6e" : "var(--line)", background: q.answer === k ? "#2e9e6e" : "#fff" }}>{q.answer === k && <Check size={15} className="text-white" strokeWidth={3} />}</button>
                        <input value={o} onChange={(e) => set(i, { options: q.options.map((x, n) => (n === k ? e.target.value.slice(0, 60) : x)) })} placeholder={`Answer ${k + 1}`} className="field min-w-0 flex-1 py-2" />
                        {q.options.length > 2 && <button type="button" aria-label="Remove answer" onClick={() => set(i, { options: q.options.filter((_, n) => n !== k), answer: q.answer === k ? null : q.answer !== null && q.answer > k ? q.answer - 1 : q.answer })} className="text-[var(--faint)]"><X size={16} /></button>}
                      </div>
                    ))}
                    {q.options.length < 4 && <button type="button" onClick={() => set(i, { options: [...q.options, ""] })} className="pl-9 text-[13px] font-medium text-[var(--brand)]">+ Add an answer</button>}
                  </div>
                ) : (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 pl-8">
                    {q.options.map((o, k) => {
                      const on = q.answer === k;
                      return <button key={k} type="button" onClick={() => { navigator.vibrate?.(8); set(i, { answer: k }); }} className="press flex items-center gap-1 rounded-full px-3.5 py-2 text-[14px] font-medium" style={{ background: on ? "#2e9e6e" : "var(--sunk)", color: on ? "#fff" : "var(--ink)" }}>{on && <Check size={14} strokeWidth={3} />}{o}</button>;
                    })}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {qs.length < 10 && <button type="button" onClick={writeOwn} className="press mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-[16px] py-3 text-[14.5px] font-semibold text-[var(--brand)] ring-1 ring-[var(--line)]"><Plus size={16} />Write another question</button>}
          <div className="sticky bottom-0 -mx-5 mt-3 bg-[var(--bg)] px-5 pb-1 pt-2">
            <button type="button" onClick={next} className="btn btn-primary w-full">{answered < qs.length ? `Next · ${answered} of ${qs.length} answered` : "Next: choose who plays"}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/** Family trivia: what's ready, the facts, and adding one. */
function TriviaSheet({ open, onClose, circleId, hub, onChanged, onNext }: { open: boolean; onClose: () => void; circleId: string; hub: GamesHub | null; onChanged: () => void; onNext: () => void }) {
  const say = useToast();
  const [facts, setFacts] = useState<{ id: string; question: string; mine: boolean; answer?: string }[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState(""), [a, setA] = useState(""), [w, setW] = useState(["", "", ""]);
  const load = useCallback(() => api<{ facts: typeof facts }>(`/api/circles/${circleId}/facts`).then((d) => setFacts(d.facts)).catch(() => {}), [circleId]);
  useEffect(() => { if (open) load(); }, [open, load]);
  const add = async () => {
    try {
      await api(`/api/circles/${circleId}/facts`, { body: { question: q, answer: a, wrong: w } });
      say("Fact added"); setQ(""); setA(""); setW(["", "", ""]); setAdding(false); load(); onChanged();
    } catch (e) { say((e as Error).message); }
  };
  const remove = async (id: string) => { await api(`/api/circles/${circleId}/facts/${id}`, { method: "DELETE" }).catch(() => {}); load(); onChanged(); };
  const ready = (hub?.trivia.calendar ?? 0) + (facts?.length ?? hub?.trivia.facts ?? 0);
  return (
    <Sheet open={open} onClose={onClose} title="Family trivia">
      <p className="text-[14px] leading-snug text-[var(--soft)]">Questions about your own family: birthdays and anniversaries from your calendar, and facts anyone adds. <b className="text-[var(--ink)]">{ready} ready.</b></p>
      {adding ? (
        <div className="mt-3 space-y-2 rounded-[20px] bg-white p-3.5 ring-1 ring-[var(--line)]">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} maxLength={140} placeholder="Question, e.g. What was Nanna's first job?" className="field w-full" />
          <input value={a} onChange={(e) => setA(e.target.value)} maxLength={60} placeholder="The right answer" className="field w-full" style={{ boxShadow: "inset 0 0 0 1.5px #2e9e6e" }} />
          {w.map((x, i) => <input key={i} value={x} onChange={(e) => setW(w.map((y, k) => (k === i ? e.target.value : y)))} maxLength={60} placeholder={i ? "Another wrong answer (optional)" : "A wrong answer"} className="field w-full" />)}
          <div className="flex gap-2 pt-1"><button type="button" onClick={() => setAdding(false)} className="btn btn-ghost flex-1">Cancel</button><button type="button" onClick={add} disabled={!q.trim() || !a.trim() || !w.some((x) => x.trim())} className="btn btn-primary flex-1">Add fact</button></div>
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="press mt-3 flex w-full items-center justify-center gap-1.5 rounded-[16px] bg-[var(--brand-soft)] py-3 text-[14.5px] font-semibold text-[var(--brand-ink)]"><Plus size={16} />Add a family fact</button>
      )}
      {facts && facts.length > 0 && (
        <ul className="mt-3 overflow-hidden rounded-[18px] bg-white ring-1 ring-[var(--line)]">
          {facts.map((f, i) => (
            <li key={f.id} className={`flex items-center gap-2 px-3.5 py-2.5 ${i ? "border-t border-[var(--line)]" : ""}`}>
              <span className="min-w-0 flex-1 text-[14px] leading-snug">{f.question}{f.mine && f.answer ? <span className="block text-[12px] text-[var(--faint)]">Answer: {f.answer}</span> : null}</span>
              {f.mine && <button type="button" aria-label="Remove fact" onClick={() => remove(f.id)} className="press text-[var(--faint)]"><Trash2 size={15} /></button>}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[12.5px] leading-snug text-[var(--faint)]">Answers to facts stay hidden from everyone except whoever added them, so nobody&apos;s spoilt.</p>
      <button type="button" onClick={onNext} disabled={ready < 3} className="btn btn-primary mt-3 w-full">{ready < 3 ? `Add ${3 - ready} more to play` : "Next: choose who plays"}</button>
    </Sheet>
  );
}

/** Secret100 bets: the loser owes the winner one of these (or something of their own). */
const STAKES = ["🍦 Ice cream", "☕ Chai", "🍫 Chocolate", "🍽️ Dishes duty"];

/** Who plays, and how: in their own time or live, right now. */
function StartSheet({ open, start, onClose, state, me, onStarted }: { open: boolean; start: Start | null; onClose: () => void; state: CircleState; me: Person; onStarted: (id: string) => void }) {
  const say = useToast();
  const others = state.members.filter((m) => m.id !== me.id);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [live, setLive] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [stake, setStake] = useState("");
  const [own, setOwn] = useState(false);
  const [side, setSide] = useState<"goats" | "tigers" | null>(null);
  const duel = start?.kind === "secret" || start?.kind === "word" || start?.kind === "morris" || start?.kind === "puli";
  const chosen = picked ?? (duel ? (others.length === 1 ? [others[0].id] : []) : others.map((m) => m.id));
  // 9 Men's Morris is live only, so there's nothing to choose.
  const liveOnly = start?.kind === "morris" || start?.kind === "puli";
  const isLive = liveOnly || (live ?? start?.live ?? false);
  const reset = () => { setPicked(null); setLive(null); setStake(""); setOwn(false); setSide(null); };
  const close = () => { reset(); onClose(); };
  const go = async () => {
    if (!start) return;
    setBusy(true);
    try {
      const r = await api<{ id: string }>(`/api/circles/${state.circle.id}/games`, { body: { kind: start.kind, pack: start.pack, title: start.title, questions: start.questions, players: chosen, live: isLive, ...(duel && stake.trim() ? { stake: stake.trim() } : {}), ...(start.kind === "puli" && side ? { side } : {}) } });
      say(start.kind === "morris" || start.kind === "puli" ? "Challenge sent! Waiting for them on the board." : start.kind === "word" ? "Challenge sent! Lock in your secret word." : duel ? "Challenge sent! Lock in your secret number." : isLive ? "Live game ready. Start when everyone's in." : "Sent! Everyone can play whenever they like.");
      reset();
      onStarted(r.id);
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={close} title={start ? `${start.emoji ?? ""} ${start.title ?? ""}`.trim() : "Start"}>
      {start?.kind === "puli" && <p className="pb-4 text-[14px] leading-snug text-[var(--soft)]">Tigers and goats, played live. One of you has 3 tigers, the other 15 goats. Tigers jump goats to catch them; goats work together to trap every tiger. Catch 6 goats, or trap all the tigers, to win.</p>}
      {start?.kind === "morris" && <p className="pb-4 text-[14px] leading-snug text-[var(--soft)]">The classic Daadi board. Take turns placing your 9 pieces, then slide them. Three in a row is a mill: take one of theirs. Leave them with 2 pieces, or no moves, to win.</p>}
      {start?.kind === "word" && <p className="pb-4 text-[14px] leading-snug text-[var(--soft)]">You each lock a secret 5-letter word, then take turns guessing the other&apos;s. Every guess colours each letter: 🟩 right place, 🟨 in the word somewhere else, ⬜ not in it. Crack theirs first to win.</p>}
      {start?.kind === "secret" && <p className="pb-4 text-[14px] leading-snug text-[var(--soft)]">You each lock a secret number from 1 to 100, then take turns guessing the other&apos;s. Every guess gets ⬆️ higher or ⬇️ lower. Crack theirs first to win.</p>}
      <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">{duel ? "Who do you challenge?" : "Who plays"}</p>
      <div className="mt-2 grid grid-cols-4 gap-2">
        {others.map((m) => {
          const on = chosen.includes(m.id);
          return (
            <button key={m.id} type="button" onClick={() => setPicked(duel ? [m.id] : on ? chosen.filter((x) => x !== m.id) : [...chosen, m.id])} className="press flex flex-col items-center gap-1 rounded-[16px] px-1 py-2" style={{ opacity: on ? 1 : 0.45 }}>
              <span className="relative"><Avatar p={m} size={46} />{on && <span className="absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full bg-[var(--brand)] text-white ring-2 ring-[var(--bg)]"><Check size={12} strokeWidth={3} /></span>}</span>
              <span className="max-w-full truncate text-[12.5px] font-medium">{first(m.name)}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-[12.5px] text-[var(--faint)]">{duel ? "Just the two of you: only you two see this game." : `${start?.kind === "quiz" ? "You made it, so you'll watch the answers come in." : "You play too."} Only the people picked see this game.`}</p>
      {start?.kind === "puli" && <>
        <p className="mt-5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">You play as</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {([["goats", "Goats", "15 · move first"], ["tigers", "Tigers", "3 · hunt"], [null, "Surprise me", "Swap from last game"]] as const).map(([v, t, sub]) => (
            <button key={t} type="button" onClick={() => setSide(v)} className="press flex flex-col items-center gap-1 rounded-[16px] border-[1.5px] bg-white px-2 py-3" style={{ borderColor: side === v ? "var(--brand)" : "var(--line)" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {v ? <img src={`/puli/${v === "goats" ? "goat" : "tiger"}.png`} alt="" width={34} height={34} /> : <span className="text-[28px] leading-[34px]">🎲</span>}
              <span className="text-[14px] font-semibold">{t}</span>
              <span className="text-center text-[11.5px] leading-tight text-[var(--soft)]">{sub}</span>
            </button>
          ))}
        </div>
      </>}
      {!liveOnly && <>
      <p className="mt-5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">How</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {(duel ? [{ v: false, t: "Anytime", sub: "Take turns whenever you open the app" }, { v: true, t: "Live now ⚡", sub: "Both of you, right now" }] : [{ v: false, t: "Anytime", sub: "Everyone plays when they like" }, { v: true, t: "Live now ⚡", sub: "Together, 20 s a question" }]).map((o) => (
          <button key={o.t} type="button" onClick={() => setLive(o.v)} className="press rounded-[16px] bg-white px-3 py-3 text-left ring-1" style={{ ["--tw-ring-color" as string]: isLive === o.v ? "var(--brand)" : "var(--line)", boxShadow: isLive === o.v ? "inset 0 0 0 1.5px var(--brand)" : undefined }}>
            <span className="block text-[14.5px] font-semibold">{o.t}</span><span className="block text-[12.5px] leading-snug text-[var(--soft)]">{o.sub}</span>
          </button>
        ))}
      </div>
      </>}
      {duel && (
        <>
          <p className="mt-5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Playing for <span className="normal-case tracking-normal">(optional)</span></p>
          <div className="mt-2 flex flex-wrap gap-2">
            {STAKES.map((x) => {
              const on = !own && stake === x;
              return <button key={x} type="button" onClick={() => { setOwn(false); setStake(on ? "" : x); }} className="press rounded-full px-3.5 py-2 text-[13.5px] font-medium" style={{ background: on ? "#fff3d6" : "#fff", boxShadow: `inset 0 0 0 1.5px ${on ? "#e0a526" : "var(--line)"}` }}>{x}</button>;
            })}
            <button type="button" onClick={() => { setOwn(!own); setStake(""); }} className="press rounded-full px-3.5 py-2 text-[13.5px] font-medium" style={{ background: own ? "#fff3d6" : "#fff", boxShadow: `inset 0 0 0 1.5px ${own ? "#e0a526" : "var(--line)"}` }}>✏️ Your own</button>
          </div>
          {own && <input autoFocus value={stake} onChange={(e) => setStake(e.target.value.slice(0, 40))} placeholder="e.g. Pizza on Friday" aria-label="What you're playing for" className="mt-2 h-12 w-full rounded-[14px] bg-white px-4 text-[15px] ring-1 ring-[var(--line)] outline-none focus:ring-2 focus:ring-[#e0a526]" />}
          <p className="mt-1.5 text-[12.5px] text-[var(--faint)]">{stake.trim() ? `Whoever loses owes the winner: ${stake.trim()}` : "Just for fun, or add a little treat for the winner."}</p>
        </>
      )}
      <button type="button" onClick={go} disabled={busy || !chosen.length} className="btn btn-primary mt-5 w-full">{busy ? "Starting…" : duel ? (chosen.length ? `Challenge ${first(others.find((m) => m.id === chosen[0])?.name)}` : "Pick someone to challenge") : isLive ? "Open the live game" : `Send to ${chosen.length} ${chosen.length === 1 ? "person" : "people"}`}</button>
    </Sheet>
  );
}

/** One game: play it, wait, see results; or the live room. */
function GameSheet({ id, me, onClose, onSwitch }: { id: string | null; me: Person; onClose: () => void; onSwitch: (id: string) => void }) {
  const say = useToast();
  const [g, setG] = useState<Played | null>(null);
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);
  // A reply is used only if nothing newer was shown since it was asked for: a slow
  // refresh can never undo a guess you've just made.
  const shown = useRef(0);
  const take = useCallback((x: Played) => { shown.current++; setOffset(Date.parse(x.serverNow) - Date.now()); setG(x); }, []);
  const asking = useRef(false);
  const moving = useRef(false);
  useEffect(() => { moving.current = busy; }, [busy]);
  // One refresh at a time, none while your own move is on its way, and a failed one is just skipped.
  const load = useCallback(async (now = false) => {
    if (!id || asking.current || (!now && moving.current)) return;
    asking.current = true;
    const at = shown.current;
    try { const x = await api<Played>(`/api/games/${id}`); if (shown.current === at) take(x); } catch { /* the next tick tries again */ } finally { asking.current = false; }
  }, [id, take]);
  // Opening a game: loads once per game, not every time the list behind it redraws.
  const latest = useRef({ say, onClose, meId: me.id });
  useEffect(() => { latest.current = { say, onClose, meId: me.id }; });
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!id) { setG(null); return; }
    let stop = false;
    (async () => {
      // A weak connection gets a few tries; only a game that really isn't there closes the sheet.
      for (let tries = 0; !stop; tries++) {
        try {
          const got = await api<Played>(`/api/games/${id}`);
          if (stop) return;
          const meId = latest.current.meId;
          // Live: you're in the room as soon as you open it.
          if (got.live && got.kind !== "secret" && got.kind !== "word" && got.kind !== "morris" && got.kind !== "puli" && got.players.includes(meId) && !got.joined.includes(meId) && got.phase !== "done") take(await api<Played>(`/api/games/${id}/join`, { body: {} }));
          else take(got);
          return;
        } catch (e) {
          if (stop) return;
          const gone = e instanceof ApiError && (e.status === 404 || e.status === 403);
          if (gone || tries >= 3) { latest.current.say(gone ? "Game not found." : (e as Error).message); latest.current.onClose(); return; }
          await new Promise((r) => setTimeout(r, 1200 * (tries + 1)));
        }
      }
    })();
    return () => { stop = true; };
  }, [id, take]);
  // Secret100: check often while the other person moves; on my own turn nothing changes, so rarely.
  const every = !g || g.phase === "done" ? 0 : g.kind === "secret" ? (g.secret?.turn === me.id ? 15_000 : 2000) : g.kind === "word" ? (g.word?.turn === me.id ? 15_000 : 2000) : g.kind === "morris" ? (g.morris?.turn === me.id ? 15_000 : 1000) : g.kind === "puli" ? (g.puli?.turn === me.id ? 15_000 : 1000) : g.live ? 1500 : 5000;
  useEffect(() => {
    if (!every) return;
    const t = window.setInterval(() => load(), every);
    return () => window.clearInterval(t);
  }, [every, load]);
  const name = (uid: string) => (uid === me.id ? "You" : first(g?.people.find((p) => p.id === uid)?.name ?? "Someone"));
  const host = g?.createdBy === me.id;
  const player = g ? g.players.includes(me.id) : false;
  const [sure, setSure] = useState(false);
  const canRemove = Boolean(g && (host || g.phase === "done"));
  const remove = async () => {
    if (!g) return;
    if (!sure) { setSure(true); return; }
    try { await api(`/api/games/${g.id}`, { method: "DELETE" }); say(host ? "Game deleted for everyone" : "Removed from your games"); onClose(); } catch (e) { say((e as Error).message); }
    setSure(false);
  };

  const sendAll = async (answers: string[]) => {
    if (!g) return;
    setBusy(true);
    try { const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: { answers } }); take(r.game); say(r.game.phase === "done" ? "🎉 Everyone's in! See the results." : "Done! Results open when everyone has played."); } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  const sendOne = async (v: string) => {
    if (!g) return;
    setBusy(true);
    try { const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: { i: g.step, v } }); take(r.game); navigator.vibrate?.(15); } catch (e) { say((e as Error).message); load(true); }
    setBusy(false);
  };
  const secretMove = async (b: { lock: number } | { guess: number }) => {
    if (!g) return false;
    setBusy(true);
    let ok = false;
    try { const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: "guess" in b ? { ...b, at: g.step } : b }); take(r.game); ok = true; navigator.vibrate?.(r.game.secret?.winner ? [30, 60, 30] : 15); } catch (e) { say((e as Error).message); load(true); }
    setBusy(false);
    return ok;
  };
  const wordMove = async (b: { lock: string } | { guess: string }) => {
    if (!g) return false;
    setBusy(true);
    let ok = false;
    try { const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: "guess" in b ? { ...b, at: g.step } : b }); take(r.game); ok = true; navigator.vibrate?.(r.game.word?.winner ? [30, 60, 30] : 15); } catch (e) { say((e as Error).message); load(true); }
    setBusy(false);
    return ok;
  };
  /** Secret Word: would this word be accepted as a secret? (null = yes, else why not). Changes nothing. */
  const gid = g?.id;
  const wordCheck = useCallback(async (w: string) => {
    if (!gid) return "Try again.";
    try { await api(`/api/games/${gid}/answer`, { body: { lock: w, check: true } }); return null; } catch (e) { return (e as Error).message; }
  }, [gid]);
  const morrisMove = async (move: string, at: number) => {
    if (!g) return false;
    setBusy(true);
    let ok = false;
    try { const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: { move, at } }); take(r.game); ok = true; navigator.vibrate?.(r.game.morris?.end || r.game.puli?.end ? [30, 60, 30] : 12); } catch (e) { say((e as Error).message); load(true); }
    setBusy(false);
    return ok;
  };
  const rematch = async (side?: "goats" | "tigers") => {
    if (!g) return;
    setBusy(true);
    try { const r = await api<{ id: string }>(`/api/circles/${g.circleId}/games`, { body: { kind: g.kind === "morris" || g.kind === "puli" || g.kind === "word" ? g.kind : "secret", players: g.players.filter((p) => p !== me.id), live: g.live, stake: g.stake ?? undefined, ...(side ? { side } : {}) } }); say(g.kind === "morris" || g.kind === "puli" ? "Rematch! Fresh board." : g.kind === "word" ? "Rematch sent! Lock in a new word." : "Rematch sent! Lock in a new number."); onSwitch(r.id); } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  const next = async () => { if (!g) return; setBusy(true); await api<Played>(`/api/games/${g.id}/next`, { body: {} }).then(take).catch((e) => say((e as Error).message)); setBusy(false); };

  return (
    <Sheet open={Boolean(id)} onClose={() => { setSure(false); onClose(); }} title={g ? (g.kind === "secret" || g.kind === "word" || g.kind === "morris" || g.kind === "puli" ? g.title : `${g.emoji} ${g.title}`) : "Game"} full={g?.kind === "morris" || g?.kind === "puli"} action={g?.kind === "morris" || g?.kind === "puli" ? <SoundToggle /> : undefined}>
      {!g ? <div className="h-40" /> : g.kind === "secret" && g.secret ? (
        <SecretRoom key={g.id} g={g} me={me} busy={busy} name={name} onMove={secretMove} onRematch={() => rematch()} />
      ) : g.kind === "word" && g.word ? (
        <WordRoom key={g.id} g={g} me={me} busy={busy} name={name} onMove={wordMove} onCheck={wordCheck} onRematch={() => rematch()} />
      ) : g.kind === "puli" && g.puli ? (
        <PuliRoom key={g.id} g={g} me={me} busy={busy} name={name} onMove={morrisMove} onRematch={rematch} />
      ) : g.kind === "morris" && g.morris ? (
        <MorrisRoom key={g.id} g={g} me={me} busy={busy} name={name} onMove={morrisMove} onRematch={() => rematch()} />
      ) : g.live ? (
        <LiveRoom g={g} me={me} host={host} player={player} busy={busy} offset={offset} name={name} onAnswer={sendOne} onNext={next} />
      ) : g.phase === "done" ? (
        <Results g={g} me={me} name={name} />
      ) : player && !g.mine ? (
        <Stepper questions={g.questions} people={g.people} meId={me.id} busy={busy} onDone={sendAll} />
      ) : (
        <Waiting g={g} name={name} host={host} />
      )}
      {g && canRemove && (
        <button type="button" onClick={remove} onBlur={() => setSure(false)} className={`press mt-6 flex w-full items-center justify-center gap-1.5 text-[13px] font-medium ${sure ? "text-[#c0392b]" : "text-[var(--faint)]"}`}>
          <Trash2 size={14} />{sure ? (host ? "Tap again to delete it for everyone" : "Tap again to remove it") : host ? "Delete this game" : "Remove from my games"}
        </button>
      )}
    </Sheet>
  );
}

function Waiting({ g, name, host }: { g: Played; name: (id: string) => string; host: boolean }) {
  const left = g.players.filter((p) => !g.finished.includes(p));
  return (
    <div className="pt-1">
      <p className="flex items-center gap-1.5 text-[15px] font-semibold text-[var(--brand)]"><Check size={17} />{host && g.kind === "quiz" ? "Your quiz is out" : "You're done!"}</p>
      <p className="mt-1 text-[14px] leading-snug text-[var(--soft)]">Results open when everyone has played. Waiting for {left.map(name).join(", ")}.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {g.players.map((p) => { const who = g.people.find((x) => x.id === p); return who ? <span key={p} className="flex flex-col items-center gap-1" style={{ opacity: g.finished.includes(p) ? 1 : 0.45 }}><Avatar p={who} size={40} /><span className="text-[12px]">{g.finished.includes(p) ? "✓ " : ""}{name(p)}</span></span> : null; })}
      </div>
    </div>
  );
}

function Scoreboard({ g, name, big = false }: { g: Played; name: (id: string) => string; big?: boolean }) {
  if (!g.scored || !g.scores?.length) return null;
  const medal = ["🥇", "🥈", "🥉"];
  return (
    <ol className={`overflow-hidden rounded-[18px] bg-white ring-1 ring-[var(--line)] ${big ? "" : "mt-3"}`}>
      {g.scores.map((s, i) => { const who = g.people.find((p) => p.id === s.userId); return (
        <motion.li key={s.userId} layout transition={spring} className={`flex items-center gap-3 px-3.5 py-2.5 ${i ? "border-t border-[var(--line)]" : ""}`}>
          <span className="w-6 text-center text-[16px]">{s.score > 0 && i < 3 ? medal[i] : <span className="text-[13px] text-[var(--faint)]">{i + 1}</span>}</span>
          {who && <Avatar p={who} size={big ? 34 : 28} />}
          <span className="flex-1 text-[14.5px] font-medium">{name(s.userId)}</span>
          <span className="num text-[15px] font-bold">{s.score}</span>
        </motion.li>
      ); })}
    </ol>
  );
}

function Results({ g, me, name }: { g: Played; me: Person; name: (id: string) => string }) {
  return (
    <div>
      <p className="text-[15px] font-semibold">🎉 Everyone played!</p>
      {g.scored && <><p className="mt-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Scores</p><Scoreboard g={g} name={name} /></>}
      <p className="mt-5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Answers</p>
      {g.answers && <Reveal questions={g.questions} answers={g.answers} meId={me.id} members={g.people} name={name} />}
    </div>
  );
}

/** Live: lobby, the open question with its clock, the reveal, the podium. */
function LiveRoom({ g, me, host, player, busy, offset, name, onAnswer, onNext }: { g: Played; me: Person; host: boolean; player: boolean; busy: boolean; offset: number; name: (id: string) => string; onAnswer: (v: string) => void; onNext: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (g.phase !== "question") return;
    const t = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(t);
  }, [g.phase]);
  const hostName = name(g.createdBy);
  const inRoom = g.players.filter((p) => g.joined.includes(p));
  if (g.phase === "lobby") {
    return (
      <div className="pt-2 text-center">
        <p className="text-[54px]">{g.emoji}</p>
        <p className="text-[15px] text-[var(--soft)]">{g.count} questions · 20 seconds each</p>
        <p className="mt-5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">In the room · {inRoom.length} of {g.players.length}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-3">
          {g.players.map((p) => { const who = g.people.find((x) => x.id === p); return who ? <motion.span key={p} animate={{ opacity: g.joined.includes(p) ? 1 : 0.35, scale: g.joined.includes(p) ? 1 : 0.92 }} className="flex flex-col items-center gap-1"><Avatar p={who} size={44} /><span className="text-[12px]">{name(p)}</span></motion.span> : null; })}
        </div>
        {host ? (
          <button type="button" onClick={onNext} disabled={busy || !inRoom.some((p) => p !== me.id)} className="btn btn-primary mt-6 w-full">{inRoom.some((p) => p !== me.id) ? "Start the game" : "Waiting for someone to join…"}</button>
        ) : (
          <p className="mt-6 text-[14.5px] font-medium text-[var(--soft)]">Waiting for {hostName} to start…</p>
        )}
      </div>
    );
  }
  if (g.phase === "done") {
    return (
      <div>
        <p className="pt-1 text-center text-[17px] font-semibold">{g.scored ? "🏆 Final scores" : "🎉 That's the game!"}</p>
        {g.scored && <div className="mt-3"><Scoreboard g={g} name={name} big /></div>}
        <p className="mt-5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">All answers</p>
        {g.answers && <Reveal questions={g.questions} answers={g.answers} meId={me.id} members={g.people} name={name} />}
      </div>
    );
  }
  const q = g.questions[g.step];
  const left = Math.max(0, (Date.parse(g.stepAt ?? g.serverNow) + g.liveSecs * 1000 - (now + offset)) / 1000);
  const mineNow = g.mine?.[g.step] != null;
  const last = g.step >= g.count - 1;
  return (
    <div>
      <div className="flex items-center gap-2">
        <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Question {g.step + 1} of {g.count}</span>
        <span className="flex-1" />
        {g.phase === "question" && <span className="num text-[15px] font-bold" style={{ color: left < 5 ? "#e0453f" : "var(--ink)" }}>{Math.ceil(left)}s</span>}
      </div>
      {g.phase === "question" && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--line)]"><div className="h-full rounded-full transition-[width] duration-200 ease-linear" style={{ width: `${(left / g.liveSecs) * 100}%`, background: left < 5 ? "#e0453f" : "var(--brand)" }} /></div>}
      <AnimatePresence mode="wait">
        <motion.div key={`${g.step}-${g.phase}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring}>
          {g.phase === "question" ? (
            <>
              <h3 className="mt-3 text-[21px] font-semibold leading-snug tracking-[-0.01em]">{q?.text}</h3>
              {player && !mineNow && q ? (
                <Ask key={g.step} q={q} people={g.people} meId={me.id} busy={busy} onAnswer={onAnswer} />
              ) : (
                <div className="mt-5 rounded-[18px] bg-white px-4 py-4 text-center ring-1 ring-[var(--line)]">
                  <p className="text-[15px] font-semibold">{player ? "✓ Locked in" : "Answers are coming in…"}</p>
                  <p className="mt-0.5 text-[13.5px] text-[var(--soft)]">{g.answeredNow.length} of {inRoom.length} answered</p>
                </div>
              )}
            </>
          ) : (
            <>
              {g.answers && q && <Reveal questions={[q]} from={g.step} answers={g.answers} meId={me.id} members={g.people} name={name} />}
              {g.questions.slice(0, g.step + 1).some((x) => x.answer !== undefined) && <><p className="mt-5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Scores</p><Scoreboard g={g} name={name} /></>}
              {host ? <button type="button" onClick={onNext} disabled={busy} className="btn btn-primary mt-5 w-full">{last ? "See final scores" : "Next question"}</button> : <p className="mt-5 text-center text-[14px] text-[var(--soft)]">{hostName} will move on in a moment…</p>}
            </>
          )}
        </motion.div>
      </AnimatePresence>
      {host && g.phase === "question" && <button type="button" onClick={onNext} disabled={busy} className="press mt-4 w-full text-center text-[13px] font-medium text-[var(--faint)]">Skip this question</button>}
    </div>
  );
}
