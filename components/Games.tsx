"use client";

/**
 * The Games tab on the website: Today's Game, games to start together (make a
 * quiz, festival packs, family trivia, play live), and your games. Mirrors the
 * app's src/components/Games.tsx.
 */
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Check, ChevronRight, Plus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, first, usePoll, type CircleState, type Person } from "./client";
import { Avatar, Sheet, spring, useToast } from "./ui";
import { Ask, GameCard, Reveal, Stepper } from "./Game";
import { secretRange, type GameRow, type GamesHub, type Played } from "@/lib/gameKinds";

type Start = { kind: "quiz" | "pack" | "trivia" | "secret"; pack?: string; title?: string; emoji?: string; questions?: Draft[]; live: boolean };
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
  const pack = hub?.packs[0];
  const triviaReady = (hub?.trivia.calendar ?? 0) + (hub?.trivia.facts ?? 0);
  const tiles = [
    { e: "✍️", t: "Make a quiz", sub: "Your own questions", go: () => setFlow({ t: "quiz", live: false }) },
    { e: pack?.emoji ?? "🎆", t: pack?.title ?? "Festival pack", sub: pack ? `${pack.count} questions` : "", go: () => pack && setFlow({ t: "start", start: { kind: "pack", pack: pack.id, title: pack.title, emoji: pack.emoji, live: false } }) },
    { e: "🧠", t: "Family trivia", sub: triviaReady ? `${triviaReady} questions` : "About your family", go: () => setFlow({ t: "trivia", live: false }) },
  ];
  const secret100 = (live: boolean) => setFlow({ t: "start", start: { kind: "secret", title: "Secret100", emoji: "❓", live } });
  // Games waiting on me go to the top; everything else sits under Recent.
  const MINE: GameRow["status"][] = ["your-turn", "lobby", "live"];
  const yourMove = hub?.games.filter((g) => MINE.includes(g.status)) ?? [];
  const recent = hub?.games.filter((g) => !MINE.includes(g.status)) ?? [];
  const list = (rows: GameRow[]) => (
    <ul className="overflow-hidden rounded-[22px] bg-white ring-1 ring-[rgba(22,32,27,.06)]">
      {rows.map((g, i) => (
        <li key={g.id} className={`flex items-center ${i ? "border-t border-[var(--line)]" : ""}`}>
          <button type="button" onClick={() => setOpen(g.id)} className="press flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 pr-2 text-left">
            {g.kind === "secret" ? <SecretMark size={40} /> : <span className="grid h-10 w-10 flex-none place-items-center rounded-[13px] bg-[var(--sunk)] text-[20px]">{g.emoji}</span>}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{g.title}</span>
              <span className="block truncate text-[12.5px] text-[var(--soft)]">{g.kind === "secret" ? `${g.createdBy === me.id ? "You challenged" : `${first(state.members.find((m) => m.id === g.createdBy)?.name)} challenged you`}${g.live ? " · live" : ""}` : `${g.createdBy === me.id ? "You started it" : `From ${first(state.members.find((m) => m.id === g.createdBy)?.name)}`} · ${g.live ? "live" : `${g.finished} of ${g.players} played`}`}</span>
            </span>
            {confirm !== g.id && (MINE.includes(g.status)
              ? <span className="flex-none rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-white" style={{ background: g.status === "your-turn" ? "var(--brand)" : "#e0577a" }}>{g.status === "your-turn" ? "Play" : "Join"}</span>
              : <span className="text-[12.5px] font-semibold" style={{ color: STATUS[g.status].tone }}>{STATUS[g.status].label}</span>)}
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

        {yourMove.length > 0 && (
          <>
            <h2 className="mb-2.5 mt-6 flex items-center gap-1.5 px-1.5 text-[12px] font-semibold uppercase tracking-[0.09em] text-[var(--faint)]">Your move <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[var(--brand)] px-1 text-[11px] font-bold tracking-normal text-white tabular-nums">{yourMove.length}</span></h2>
            {list(yourMove)}
          </>
        )}

        <h2 className="mb-2.5 mt-7 px-1.5 text-[12px] font-semibold uppercase tracking-[0.09em] text-[var(--faint)]">Games</h2>
        <motion.button type="button" onClick={() => secret100(false)} whileTap={{ scale: 0.97 }} className="relative flex min-h-[108px] w-full items-center gap-3.5 overflow-hidden rounded-[24px] p-4 text-left text-white shadow-[0_10px_30px_-12px_rgba(74,47,134,.65)]" style={{ background: ARENA }}>
          <span aria-hidden className="pointer-events-none absolute -right-2 -top-11 select-none text-[150px] font-black leading-none text-white/[.08]">?</span>
          <motion.span aria-hidden animate={{ y: [0, -5, 0] }} transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }} className="absolute right-[9%] top-[18%] rotate-[10deg] rounded-[9px] bg-white/15 px-2 py-0.5 text-[13px] font-bold">37</motion.span>
          <motion.span aria-hidden animate={{ y: [0, 4, 0] }} transition={{ duration: 3.1, repeat: Infinity, ease: "easeInOut" }} className="absolute bottom-[16%] right-[23%] -rotate-[8deg] rounded-[9px] bg-white/10 px-2 py-0.5 text-[12px] font-bold text-white/80">82</motion.span>
          <span className="relative flex-none"><SecretMark size={52} glow /></span>
          <span className="relative min-w-0 flex-1">
            <span className="block text-[19px] font-extrabold tracking-[-0.02em]">Secret100</span>
            <span className="block text-[12.5px] leading-snug text-white/75">Crack their number first</span>
            <span className="mt-[7px] inline-flex items-center rounded-full bg-[#facc15] px-2 py-0.5 text-[11px] font-bold text-[#2a1f4d]">1 vs 1</span>
          </span>
        </motion.button>

        <h2 className="mb-2.5 mt-7 px-1.5 text-[12px] font-semibold uppercase tracking-[0.09em] text-[var(--faint)]">Quizzes</h2>
        <div className="grid grid-cols-3 gap-2.5">
          {tiles.map((x) => (
            <button key={x.t} type="button" onClick={x.go} className="press min-w-0 rounded-[20px] bg-white p-3 text-left ring-1 ring-[rgba(22,32,27,.06)]">
              <span className="text-[24px]">{x.e}</span>
              <p className="mt-1.5 line-clamp-2 text-[14px] font-semibold leading-tight">{x.t}</p>
              <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-[var(--soft)]">{x.sub}</p>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setFlow({ t: "live" })} className="press mt-2.5 flex w-full items-center gap-3 rounded-[20px] bg-white px-3.5 py-3 text-left ring-1 ring-[rgba(22,32,27,.06)]">
          <span className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[12px] bg-[#fde8ee] text-[20px]">⚡</span>
          <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-semibold">Play live</span><span className="block truncate text-[12.5px] text-[var(--soft)]">Any quiz, everyone at once, right now</span></span>
          <ChevronRight size={18} className="text-[var(--faint)]" />
        </button>

        {recent.length > 0 && (
          <>
            <h2 className="mb-2.5 mt-7 px-1.5 text-[12px] font-semibold uppercase tracking-[0.09em] text-[var(--faint)]">Recent</h2>
            {list(recent)}
          </>
        )}
      </div>

      <QuizSheet circleId={state.circle.id} open={flow?.t === "quiz"} onClose={() => setFlow(null)} onNext={(title, questions) => setFlow({ t: "start", start: { kind: "quiz", title, emoji: "✍️", questions, live: flow?.t === "quiz" && flow.live } })} />
      <TriviaSheet open={flow?.t === "trivia"} onClose={() => setFlow(null)} circleId={state.circle.id} hub={hub} onChanged={refresh} onNext={() => setFlow({ t: "start", start: { kind: "trivia", title: "Family trivia", emoji: "🧠", live: flow?.t === "trivia" && flow.live } })} />
      <Sheet open={flow?.t === "live"} onClose={() => setFlow(null)} title="Play live">
        <p className="pb-3 text-[14px] leading-snug text-[var(--soft)]">Everyone plays at the same time on their own phone, 20 seconds a question, scores after each one. What shall we play?</p>
        <div className="space-y-2 pb-2">
          {[
            ...(pack ? [{ e: pack.emoji, t: pack.title, go: () => setFlow({ t: "start", start: { kind: "pack", pack: pack.id, title: pack.title, emoji: pack.emoji, live: true } }) }] : []),
            { e: "🧠", t: "Family trivia", go: () => setFlow({ t: "trivia", live: true }) },
            { e: "✍️", t: "Make a quiz first", go: () => setFlow({ t: "quiz", live: true }) },
            { e: "❓", t: "Secret100 (1 vs 1)", go: () => secret100(true) },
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

/** Write a quiz: up to 10 questions, 2–4 answers, tap the right one. */
function QuizSheet({ open, onClose, onNext, circleId }: { open: boolean; onClose: () => void; circleId: string; onNext: (title: string, q: Draft[]) => void }) {
  const say = useToast();
  const blank = (): Draft => ({ text: "", options: ["", ""], answer: null });
  const [title, setTitle] = useState("");
  const [qs, setQs] = useState<Draft[]>([blank()]);
  const [browsing, setBrowsing] = useState(false);
  const set = (i: number, d: Partial<Draft>) => setQs((x) => x.map((q, k) => (k === i ? { ...q, ...d } : q)));
  /** From the library: fills an empty question first, else adds one (up to 10). */
  const addFromLibrary = (item: LibItem) => {
    const d: Draft = { text: item.text, options: [...item.options], answer: null };
    setQs((x) => {
      const empty = x.findIndex((q) => !q.text.trim() && q.options.every((o) => !o.trim()));
      if (empty >= 0) return x.map((q, k) => (k === empty ? d : q));
      return x.length >= 10 ? x : [...x, d];
    });
  };
  const added = new Set(qs.map((q) => q.text.trim()).filter(Boolean));
  const next = () => {
    const ready = qs.filter((q) => q.text.trim() || q.options.some((o) => o.trim()));
    for (const [i, q] of ready.entries()) {
      if (!q.text.trim()) return say(`Question ${i + 1} needs words.`);
      if (q.options.filter((o) => o.trim()).length < 2) return say(`Question ${i + 1} needs at least 2 answers.`);
      if (q.answer === null || !q.options[q.answer]?.trim()) return say(`Tap the right answer for question ${i + 1}.`);
    }
    if (!ready.length) return say("Add a question.");
    onNext(title.trim(), ready.map((q) => { const opts = q.options.map((o) => o.trim()); const kept = opts.filter(Boolean); return { text: q.text.trim(), options: kept, answer: kept.indexOf(opts[q.answer!]) }; }));
  };
  return (
    <Sheet open={open} onClose={() => { setBrowsing(false); onClose(); }} title={browsing ? "Add from library" : "Make a quiz"}>
      {browsing ? <Library circleId={circleId} added={added} full={qs.length >= 10 && !qs.some((q) => !q.text.trim())} onAdd={addFromLibrary} onDone={() => setBrowsing(false)} /> : <>
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Name it, e.g. How well do you know me?" className="field w-full" />
      <div className="mt-3 space-y-3">
        {qs.map((q, i) => (
          <div key={i} className="rounded-[20px] bg-white p-3.5 ring-1 ring-[var(--line)]">
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Question {i + 1}</span>
              <span className="flex-1" />
              {qs.length > 1 && <button type="button" aria-label="Remove question" onClick={() => setQs((x) => x.filter((_, k) => k !== i))} className="press text-[var(--faint)]"><Trash2 size={16} /></button>}
            </div>
            <input value={q.text} onChange={(e) => set(i, { text: e.target.value })} maxLength={140} placeholder="e.g. What's my favourite sweet?" className="field mt-2 w-full" />
            <div className="mt-2 space-y-1.5">
              {q.options.map((o, k) => (
                <div key={k} className="flex items-center gap-2">
                  <button type="button" aria-label="Right answer" onClick={() => set(i, { answer: k })} className="press grid h-7 w-7 flex-none place-items-center rounded-full ring-2" style={{ background: q.answer === k ? "#2e9e6e" : "#fff", ["--tw-ring-color" as string]: q.answer === k ? "#2e9e6e" : "var(--line)" }}>{q.answer === k && <Check size={15} className="text-white" strokeWidth={3} />}</button>
                  <input value={o} onChange={(e) => set(i, { options: q.options.map((x, n) => (n === k ? e.target.value : x)) })} maxLength={60} placeholder={`Answer ${k + 1}`} className="field min-w-0 flex-1 !py-2" />
                  {q.options.length > 2 && <button type="button" aria-label="Remove answer" onClick={() => set(i, { options: q.options.filter((_, n) => n !== k), answer: q.answer === k ? null : q.answer !== null && q.answer > k ? q.answer - 1 : q.answer })} className="press text-[var(--faint)]"><X size={16} /></button>}
                </div>
              ))}
              {q.options.length < 4 && <button type="button" onClick={() => set(i, { options: [...q.options, ""] })} className="press pl-9 text-[13px] font-medium text-[var(--brand)]">+ Add an answer</button>}
            </div>
            <p className="mt-1.5 pl-9 text-[12px] text-[var(--faint)]">Tap the circle next to the right answer.</p>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setBrowsing(true)} className="press flex items-center justify-center gap-1.5 rounded-[16px] bg-[var(--brand-soft)] py-3 text-[14.5px] font-semibold text-[var(--brand-ink)]"><BookOpen size={16} />Add from library</button>
        <button type="button" disabled={qs.length >= 10} onClick={() => setQs((x) => [...x, blank()])} className="press flex items-center justify-center gap-1.5 rounded-[16px] py-3 text-[14.5px] font-semibold text-[var(--brand)] ring-1 ring-[var(--line)] disabled:opacity-40"><Plus size={16} />Write my own</button>
      </div>
      <button type="button" onClick={next} className="btn btn-primary mt-3 w-full">Next: choose who plays</button>
      </>}
    </Sheet>
  );
}

type LibItem = { text: string; options: string[] };
type Topic = { id: string; title: string; emoji: string; items: LibItem[] };
const topicsCache = new Map<string, Topic[]>();

/** The question library: pick a topic, tap questions to add them to your quiz. */
function Library({ circleId, added, full, onAdd, onDone }: { circleId: string; added: Set<string>; full: boolean; onAdd: (item: LibItem) => void; onDone: () => void }) {
  const [topics, setTopics] = useState<Topic[] | null>(() => topicsCache.get(circleId) ?? null);
  const [topic, setTopic] = useState<string | null>(null);
  useEffect(() => {
    if (topicsCache.has(circleId)) return;
    api<{ topics: Topic[] }>(`/api/quiz-library?circle=${circleId}`).then((d) => { topicsCache.set(circleId, d.topics); setTopics(d.topics); }).catch(() => {});
  }, [circleId]);
  const current = topic ?? topics?.[0]?.id;
  const items = topics?.find((t) => t.id === current)?.items ?? [];
  return (
    <div>
      <p className="text-[13.5px] leading-snug text-[var(--soft)]">Tap questions to add them. You can change the answers, then mark the right one.</p>
      <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1">
        {(topics ?? []).map((t) => (
          <button key={t.id} type="button" onClick={() => setTopic(t.id)} className="press flex-none rounded-full px-3 py-1.5 text-[13.5px] font-medium" style={{ background: current === t.id ? "var(--brand)" : "#fff", color: current === t.id ? "#fff" : "var(--ink)", boxShadow: current === t.id ? undefined : "inset 0 0 0 1px var(--line)" }}>{t.emoji} {t.title}</button>
        ))}
      </div>
      {!topics ? <div className="mt-4 h-40 animate-pulse rounded-[18px] bg-white/70" /> : (
        <ul className="mt-3 space-y-2">
          {items.map((it) => {
            const on = added.has(it.text);
            return (
              <li key={it.text}>
                <button type="button" disabled={on || full} onClick={() => onAdd(it)} className="press flex w-full items-start gap-3 rounded-[16px] bg-white px-3.5 py-3 text-left ring-1 ring-[var(--line)] disabled:cursor-default" style={{ opacity: !on && full ? 0.5 : 1 }}>
                  <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium leading-snug">{it.text}</span><span className="mt-0.5 block text-[12.5px] leading-snug text-[var(--faint)]">{it.options.join(" · ")}</span></span>
                  <span className="mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full" style={{ background: on ? "#2e9e6e" : "var(--brand-soft)", color: on ? "#fff" : "var(--brand-ink)" }}>{on ? <Check size={14} strokeWidth={3} /> : <Plus size={14} strokeWidth={2.6} />}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="sticky bottom-0 -mx-5 mt-3 bg-[var(--bg)] px-5 pb-1 pt-2">
        <button type="button" onClick={onDone} className="btn btn-primary w-full">{added.size ? `Done · ${added.size} in your quiz` : "Back to my quiz"}</button>
      </div>
    </div>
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

/** Who plays, and how: in their own time or live, right now. */
function StartSheet({ open, start, onClose, state, me, onStarted }: { open: boolean; start: Start | null; onClose: () => void; state: CircleState; me: Person; onStarted: (id: string) => void }) {
  const say = useToast();
  const others = state.members.filter((m) => m.id !== me.id);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [live, setLive] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const duel = start?.kind === "secret";
  const chosen = picked ?? (duel ? (others.length === 1 ? [others[0].id] : []) : others.map((m) => m.id));
  const isLive = live ?? start?.live ?? false;
  const close = () => { setPicked(null); setLive(null); onClose(); };
  const go = async () => {
    if (!start) return;
    setBusy(true);
    try {
      const r = await api<{ id: string }>(`/api/circles/${state.circle.id}/games`, { body: { kind: start.kind, pack: start.pack, title: start.title, questions: start.questions, players: chosen, live: isLive } });
      say(duel ? "Challenge sent! Lock in your secret number." : isLive ? "Live game ready. Start when everyone's in." : "Sent! Everyone can play whenever they like.");
      setPicked(null); setLive(null);
      onStarted(r.id);
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={close} title={start ? `${start.emoji ?? ""} ${start.title ?? ""}`.trim() : "Start"}>
      {duel && <p className="pb-4 text-[14px] leading-snug text-[var(--soft)]">You each lock a secret number from 1 to 100, then take turns guessing the other&apos;s. Every guess gets ⬆️ higher or ⬇️ lower. Crack theirs first to win.</p>}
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
      <p className="mt-5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">How</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {(duel ? [{ v: false, t: "Anytime", sub: "Take turns whenever. We'll tell you when it's yours" }, { v: true, t: "Live now ⚡", sub: "Both of you, right now" }] : [{ v: false, t: "Anytime", sub: "Everyone plays when they like" }, { v: true, t: "Live now ⚡", sub: "Together, 20 s a question" }]).map((o) => (
          <button key={o.t} type="button" onClick={() => setLive(o.v)} className="press rounded-[16px] bg-white px-3 py-3 text-left ring-1" style={{ ["--tw-ring-color" as string]: isLive === o.v ? "var(--brand)" : "var(--line)", boxShadow: isLive === o.v ? "inset 0 0 0 1.5px var(--brand)" : undefined }}>
            <span className="block text-[14.5px] font-semibold">{o.t}</span><span className="block text-[12.5px] leading-snug text-[var(--soft)]">{o.sub}</span>
          </button>
        ))}
      </div>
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
  const take = useCallback((x: Played) => { setOffset(Date.parse(x.serverNow) - Date.now()); setG(x); }, []);
  const load = useCallback(async () => { if (!id) return; await api<Played>(`/api/games/${id}`).then(take).catch((e) => { say((e as Error).message); onClose(); }); }, [id, take, say, onClose]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!id) { setG(null); return; }
    let stop = false;
    (async () => {
      const first = await api<Played>(`/api/games/${id}`).catch(() => null);
      if (stop) return;
      if (!first) { say("Game not found."); onClose(); return; }
      // Live: you're in the room as soon as you open it.
      if (first.live && first.kind !== "secret" && first.players.includes(me.id) && !first.joined.includes(me.id) && first.phase !== "done") take(await api<Played>(`/api/games/${id}/join`, { body: {} }));
      else take(first);
    })();
    return () => { stop = true; };
  }, [id, me.id, take, say, onClose]);
  // Live rooms refresh every second and a half; others every few seconds.
  useEffect(() => {
    if (!id || !g || g.phase === "done") return;
    const t = window.setInterval(load, g.kind === "secret" ? 2000 : g.live ? 1500 : 5000);
    return () => window.clearInterval(t);
  }, [id, g, load]);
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
    try { const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: { i: g.step, v } }); take(r.game); navigator.vibrate?.(15); } catch (e) { say((e as Error).message); load(); }
    setBusy(false);
  };
  const secretMove = async (b: { lock: number } | { guess: number }) => {
    if (!g) return false;
    setBusy(true);
    let ok = false;
    try { const r = await api<{ game: Played }>(`/api/games/${g.id}/answer`, { body: b }); take(r.game); ok = true; navigator.vibrate?.(r.game.secret?.winner ? [30, 60, 30] : 15); } catch (e) { say((e as Error).message); load(); }
    setBusy(false);
    return ok;
  };
  const rematch = async () => {
    if (!g) return;
    setBusy(true);
    try { const r = await api<{ id: string }>(`/api/circles/${g.circleId}/games`, { body: { kind: "secret", players: g.players.filter((p) => p !== me.id), live: g.live } }); say("Rematch sent! Lock in a new number."); onSwitch(r.id); } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  const next = async () => { if (!g) return; setBusy(true); await api<Played>(`/api/games/${g.id}/next`, { body: {} }).then(take).catch((e) => say((e as Error).message)); setBusy(false); };

  return (
    <Sheet open={Boolean(id)} onClose={() => { setSure(false); onClose(); }} title={g ? (g.kind === "secret" ? g.title : `${g.emoji} ${g.title}`) : "Game"}>
      {!g ? <div className="h-40" /> : g.kind === "secret" && g.secret ? (
        <SecretRoom key={g.id} g={g} me={me} busy={busy} name={name} onMove={secretMove} onRematch={rematch} />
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

const ARENA = "linear-gradient(150deg,#211843 0%,#45297f 55%,#8456e0 100%)";
const PURPLE = "#7b4fc9";

/** The Secret100 mark: a glossy purple square with a big question mark. */
function SecretMark({ size = 40, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <span className="relative grid flex-none select-none place-items-center font-black text-white" style={{ width: size, height: size, borderRadius: size * 0.32, fontSize: size * 0.62, lineHeight: 1, background: "linear-gradient(145deg,#8b5cf6,#4c2a99)", boxShadow: `inset 0 -${size * 0.07}px 0 rgba(0,0,0,.22), inset 0 ${size * 0.05}px 0 rgba(255,255,255,.25)${glow ? ", 0 6px 18px -4px rgba(250,204,21,.45)" : ""}` }}>
      ?
    </span>
  );
}

/** Same every time for a piece (no randomness during render). */
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const CONFETTI = ["#facc15", "#8b5cf6", "#f472b6", "#34d399", "#60a5fa", "#fb923c"];

/** A burst of confetti from the middle of the screen. */
function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[80] overflow-hidden">
      {Array.from({ length: 56 }, (_, i) => {
        const dx = (rnd(i, 1) * 2 - 1) * 210;
        const up = 160 + rnd(i, 2) * 220;
        return (
          <motion.span
            key={i}
            className="absolute left-1/2 top-[38%]"
            style={{ width: 6 + rnd(i, 3) * 6, height: 9 + rnd(i, 4) * 8, background: CONFETTI[i % CONFETTI.length], borderRadius: i % 3 ? 2 : 999 }}
            initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
            animate={{ x: [0, dx * 0.7, dx], y: [0, -up, 700], rotate: (rnd(i, 5) * 2 - 1) * 720, opacity: [1, 1, 0] }}
            transition={{ duration: 2.2 + rnd(i, 6) * 0.9, delay: rnd(i, 7) * 0.25, ease: [0.15, 0.6, 0.4, 1], times: [0, 0.3, 1] }}
          />
        );
      })}
    </div>
  );
}

const HINT = {
  higher: { t: "↑ Higher", cls: "bg-[#efe8fd] text-[#6a3fc4]" },
  lower: { t: "↓ Lower", cls: "bg-[#fff0e3] text-[#c2621a]" },
  right: { t: "🎯 Cracked", cls: "bg-[var(--brand)] text-white" },
} as const;

/** Secret100: lock a number, then take turns guessing the other's, with higher/lower hints. */
function SecretRoom({ g, me, busy, name, onMove, onRematch }: { g: Played; me: Person; busy: boolean; name: (id: string) => string; onMove: (b: { lock: number } | { guess: number }) => Promise<boolean>; onRematch: () => void }) {
  const s = g.secret!;
  const other = g.players.find((p) => p !== me.id) ?? g.createdBy;
  const person = (id: string) => g.people.find((p) => p.id === id);
  const them = name(other);
  const [val, setVal] = useState("");
  const n = Number(val);
  const valid = Number.isInteger(n) && n >= 1 && n <= 100 && val.trim() !== "";
  const { lo, hi } = secretRange(me.id, s.guesses);
  const myTurn = s.turn === me.id;
  const done = Boolean(s.winner) || g.phase === "done";
  const iWon = s.winner === me.id;
  const tries = (id: string) => s.guesses.filter((x) => x.by === id).length;
  const myLast = [...s.guesses].reverse().find((x) => x.by === me.id);
  const submit = async () => {
    if (!valid || busy) return;
    if (await onMove(s.mySecret === null ? { lock: n } : { guess: n })) setVal("");
  };

  const face = (id: string, label: string) => {
    const p = person(id);
    const turn = s.turn === id;
    const won = s.winner === id;
    const status = g.phase === "setup" ? (s.locked.includes(id) ? "🔒 Locked" : "Picking…") : won ? "🏆 Winner" : turn ? (id === me.id ? "Your turn" : "Guessing…") : `${tries(id)} ${tries(id) === 1 ? "guess" : "guesses"}`;
    return (
      <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
        <motion.span
          className="relative rounded-full p-[3px]"
          style={{ background: won ? "linear-gradient(135deg,#fde68a,#f59e0b)" : turn ? "#facc15" : "rgba(255,255,255,.18)" }}
          animate={won ? { y: [0, -16, 0, -9, 0], rotate: [0, -12, 12, -8, 0], scale: [1, 1.08, 1, 1.05, 1] } : turn ? { boxShadow: ["0 0 0 0 rgba(250,204,21,.55)", "0 0 0 10px rgba(250,204,21,0)"] } : {}}
          transition={won ? { duration: 1.1, repeat: Infinity, repeatDelay: 0.25 } : { duration: 1.4, repeat: Infinity }}
        >
          {p ? <Avatar p={p} size={58} /> : null}
          {won && <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: -14 }} transition={{ ...spring, delay: 0.2 }} className="absolute -right-2 -top-3 text-[24px]">👑</motion.span>}
        </motion.span>
        <span className="max-w-full truncate text-[14.5px] font-bold">{label}</span>
        <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${turn || won ? "bg-[#facc15] text-[#2a1f4d]" : "bg-white/12 text-white/80"}`}>{status}</span>
      </div>
    );
  };

  const pad = (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="mt-3 flex gap-2">
      <input value={val} onChange={(e) => setVal(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" autoFocus placeholder={s.mySecret === null ? "?" : `${lo}–${hi}`} aria-label="Number" className="h-16 min-w-0 flex-1 rounded-[18px] bg-white px-4 text-center text-[32px] font-black tracking-tight tabular-nums ring-2 ring-[#e4dcf7] outline-none placeholder:text-[#c9bdea] focus:ring-[#8b5cf6]" />
      {s.mySecret === null && <motion.button whileTap={{ rotate: 180, scale: 0.9 }} type="button" aria-label="Random number" onClick={() => setVal(String(1 + Math.floor(Math.random() * 100)))} className="grid h-16 w-16 place-items-center rounded-[18px] bg-white text-[26px] ring-2 ring-[#e4dcf7]">🎲</motion.button>}
      <button type="submit" disabled={!valid || busy} className="press h-16 rounded-[18px] px-5 text-[16px] font-bold text-white disabled:opacity-40" style={{ background: "linear-gradient(145deg,#8b5cf6,#4c2a99)" }}>{s.mySecret === null ? "Lock 🔒" : "Guess"}</button>
    </form>
  );

  return (
    <div className="pt-1">
      {done && iWon && <Confetti key={`c-${s.guesses.length}`} />}
      <div className="relative overflow-hidden rounded-[26px] px-3 pb-4 pt-5 text-white" style={{ background: ARENA }}>
        <span aria-hidden className="pointer-events-none absolute -left-3 -top-10 select-none text-[130px] font-black leading-none text-white/[.06]">?</span>
        <span aria-hidden className="pointer-events-none absolute -bottom-12 -right-2 select-none text-[130px] font-black leading-none text-white/[.06]">?</span>
        <div className="relative flex items-start gap-1">
          {face(me.id, "You")}
          <span className="mt-[18px] grid h-11 w-11 flex-none place-items-center rounded-full bg-white/12 text-[13px] font-black tracking-wider text-[#facc15] ring-1 ring-white/20">VS</span>
          {face(other, them)}
        </div>
      </div>

      {done ? (
        <div className="mt-5 text-center">
          <motion.p initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring} className="text-[26px] font-extrabold tracking-[-0.03em]" style={iWon ? { background: "linear-gradient(90deg,#7b4fc9,#e0577a,#f59e0b)", WebkitBackgroundClip: "text", color: "transparent" } : undefined}>
            {iWon ? "You cracked it! 🎉" : `${them} cracked your number`}
          </motion.p>
          <p className="mt-0.5 text-[14px] text-[var(--soft)]">{iWon ? `in ${tries(me.id)} ${tries(me.id) === 1 ? "guess" : "guesses"}. Brilliant!` : `in ${tries(other)} ${tries(other) === 1 ? "guess" : "guesses"}. Get them back!`}</p>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {[me.id, other].map((id, k) => (
              <motion.div key={id} initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ ...spring, delay: 0.25 + k * 0.15 }} className="rounded-[20px] bg-white px-3 py-3 ring-1 ring-[var(--line)]">
                <p className="truncate text-[12px] text-[var(--soft)]">{id === me.id ? "Your number" : `${them}'s number`}</p>
                <p className="text-[34px] font-black tracking-tight tabular-nums" style={{ color: PURPLE }}>{s.secrets?.find((x) => x.userId === id)?.n ?? "?"}</p>
              </motion.div>
            ))}
          </div>
          <motion.button whileTap={{ scale: 0.97 }} type="button" onClick={onRematch} disabled={busy} className="mt-4 h-14 w-full rounded-full text-[16px] font-bold text-white shadow-[0_10px_24px_-10px_rgba(74,47,134,.7)] disabled:opacity-50" style={{ background: "linear-gradient(145deg,#8b5cf6,#4c2a99)" }}>Rematch 🔁</motion.button>
        </div>
      ) : s.mySecret === null ? (
        <div className="mt-5">
          <p className="text-[18px] font-bold tracking-tight">Pick your secret number</p>
          <p className="text-[13.5px] text-[var(--soft)]">1 to 100. {them} will try to guess it, so make it a tricky one.</p>
          {pad}
        </div>
      ) : g.phase === "setup" ? (
        <div className="mt-5 rounded-[22px] bg-white px-4 py-5 text-center ring-1 ring-[var(--line)]">
          <p className="text-[13px] text-[var(--soft)]">Your secret number</p>
          <p className="text-[40px] font-black tracking-tight tabular-nums" style={{ color: PURPLE }}>🔒 {s.mySecret}</p>
          <p className="mt-1 text-[13.5px] text-[var(--soft)]">Waiting for {them} to lock theirs{g.live ? "…" : ". We'll tell you when it starts."}</p>
        </div>
      ) : (
        <div className="mt-4">
          <div className="rounded-[22px] bg-white px-4 py-3.5 ring-1 ring-[var(--line)]">
            <div className="flex items-baseline justify-between gap-2"><p className="truncate text-[13px] text-[var(--soft)]">{them}&apos;s number is between</p><p className="flex-none text-[12px] text-[var(--faint)]">yours: <b className="text-[var(--soft)]">{s.mySecret}</b></p></div>
            <p className="text-[28px] font-black tracking-tight tabular-nums">{lo} <span className="text-[15px] font-medium text-[var(--faint)]">and</span> {hi}</p>
            <div className="relative mt-2 h-3 rounded-full bg-[#f1ecfa]">
              <motion.div className="absolute inset-y-0 rounded-full" style={{ background: "linear-gradient(90deg,#8b5cf6,#e0577a)" }} animate={{ left: `${lo - 1}%`, width: `${Math.max(1.5, hi - lo + 1)}%` }} transition={spring} />
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-[var(--faint)]"><span>1</span><span>100</span></div>
          </div>
          {myLast && (
            <motion.div key={s.guesses.length} initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring} className={`mx-auto mt-3 w-fit rounded-full px-4 py-1.5 text-[14px] font-bold ${HINT[myLast.hint].cls}`}>
              {myLast.n}? {myLast.hint === "higher" ? "Go higher ↑" : "Go lower ↓"}
            </motion.div>
          )}
          {myTurn ? (
            <div className="mt-3"><p className="text-[15.5px] font-bold">Your turn: guess {them}&apos;s number</p>{pad}</div>
          ) : (
            <p className="mt-4 rounded-[18px] bg-[#f3effb] px-4 py-3 text-center text-[14px] text-[#5b3f8f]">🤔 {them} is guessing your number…{g.live ? "" : " We'll tell you when it's your turn."}</p>
          )}
        </div>
      )}

      {s.guesses.length > 0 && (
        <>
          <p className="mb-2 mt-6 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Guesses</p>
          <ul className="space-y-1.5">
            <AnimatePresence initial={false}>
              {[...s.guesses].reverse().map((x, i) => (
                <motion.li key={s.guesses.length - i} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2.5 rounded-[16px] bg-white px-3 py-2 ring-1 ring-[var(--line)]">
                  {person(x.by) ? <Avatar p={person(x.by)!} size={28} /> : null}
                  <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{x.by === me.id ? "You" : them}</span>
                  <span className="grid h-8 min-w-[46px] place-items-center rounded-[10px] bg-[#f5f2fb] px-2 text-[17px] font-black tabular-nums">{x.n}</span>
                  <span className={`w-[92px] rounded-full py-1 text-center text-[12.5px] font-bold ${HINT[x.hint].cls}`}>{HINT[x.hint].t}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </>
      )}
    </div>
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
