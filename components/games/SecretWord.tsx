"use client";

/**
 * Secret Word: lock a five-letter word, then take turns guessing the other's.
 * Every guess gets a colour per letter: green right place, yellow in the word
 * somewhere else, grey not in it. You see the other person's colours, never
 * their letters, until it's over. Mirrors the app's src/components/games/SecretWord.tsx.
 */
import { useEffect, useRef, useState } from "react";
import { letterStates, type Played } from "@/lib/gameKinds";
import { wordIdeas } from "@/lib/wordIdeas";
import type { Person } from "../client";
import { Avatar } from "../ui";
import { Confetti } from "../Confetti";
import { WinParty } from "./WinParty";

const GREEN = "#3f9a5e", YELLOW = "#d9a823", GREY = "#8f969c", INK = "#1f2a24";
const tone = (c: string | undefined) => (c === "g" ? GREEN : c === "y" ? YELLOW : c === "." ? GREY : null);

/** The Secret Word mark: a green letter tile. */
export function WordMark({ size = 40 }: { size?: number }) {
  return (
    <span className="relative grid flex-none select-none place-items-center font-black text-white" style={{ width: size, height: size, borderRadius: size * 0.28, fontSize: size * 0.56, lineHeight: 1, background: `linear-gradient(145deg,#4fb574,#2c7a49)`, boxShadow: `inset 0 -${size * 0.07}px 0 rgba(0,0,0,.2), inset 0 ${size * 0.05}px 0 rgba(255,255,255,.25)` }}>
      W
      <span className="absolute rounded-[3px]" style={{ right: size * 0.1, top: size * 0.1, width: size * 0.18, height: size * 0.18, background: YELLOW }} />
    </span>
  );
}

/** Its picture in the Games grid: four big letter tiles spelling WORD, gently floating, on a deep green. */
export function WordArt() {
  const cells: [string, string][] = [["W", "g"], ["O", "y"], ["R", "."], ["D", "g"]];
  return (
    <span className="relative flex h-full w-full items-center justify-center overflow-hidden [container-type:inline-size]" style={{ background: "radial-gradient(circle at 30% 20%, #5cc184 0, #2f8653 50%, #154a2c 100%)" }}>
      <span className="secret-float grid grid-cols-2" style={{ gap: "4.5cqw" }}>
        {cells.map(([l, c]) => (
          <span key={l} className="grid place-items-center font-black leading-none text-white" style={{ width: "33cqw", height: "33cqw", borderRadius: "7cqw", fontSize: "21cqw", background: c === "." ? "#7d8a83" : tone(c)!, boxShadow: "inset 0 -2.3cqw 0 rgba(0,0,0,.22), 0 1.5cqw 4cqw rgba(0,0,0,.3)" }}>{l}</span>
        ))}
      </span>
    </span>
  );
}

/** Five letter tiles; empty ones are outlined. */
function Tiles({ word, clue, size = 50, faded, flip, gap = 6 }: { word: string; clue?: string; size?: number; faded?: boolean; flip?: boolean; gap?: number }) {
  return (
    <div className="flex justify-center" style={{ gap, opacity: faded ? 0.6 : 1 }}>
      {Array.from({ length: 5 }, (_, i) => {
        const l = word[i] ?? "", bg = tone(clue?.[i]);
        return (
          <span key={i} className={`grid place-items-center font-extrabold ${flip ? "flip-in" : l && !bg ? "pop-in" : ""}`}
            style={{ width: size, height: size, borderRadius: Math.max(4, size * 0.2), fontSize: size * 0.5, animationDelay: flip ? `${i * 110}ms` : undefined, background: bg ?? "#fff", color: bg ? "#fff" : INK, boxShadow: bg ? "none" : `inset 0 0 0 2px ${l ? "#9aa59f" : "var(--line)"}` }}>
            {l}
          </span>
        );
      })}
    </div>
  );
}

/** Typing with the phone's own keyboard: one box for five letters, and the button beside it. */
function Entry({ val, onChange, onSubmit, button, ready, busy, autoFocus }: { val: string; onChange: (v: string) => void; onSubmit: () => void; button: string; ready: boolean; busy: boolean; autoFocus?: boolean }) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="mt-3 flex gap-2">
      <input value={val} onChange={(e) => onChange(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5))} autoFocus={autoFocus}
        autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" placeholder="5 letters" aria-label="Your word"
        className="h-14 min-w-0 flex-1 rounded-[16px] bg-white px-4 text-center text-[26px] font-extrabold tracking-[0.3em] ring-1 ring-[var(--line)] outline-none placeholder:text-[17px] placeholder:font-medium placeholder:tracking-normal focus:ring-2 focus:ring-[#3f9a5e]" />
      <button type="submit" disabled={!ready || busy} className="btn btn-primary h-14 min-w-[104px] px-5 disabled:opacity-40" style={{ background: "#2f8653" }}>{busy ? "…" : button}</button>
    </form>
  );
}

/** The letters my guesses have tried, coloured by what they found (just to look at, not to tap). */
function Letters({ states }: { states: Record<string, string> }) {
  const rank: Record<string, number> = { g: 0, y: 1, ".": 2 };
  const tried = Object.keys(states).sort((a, b) => rank[states[a]] - rank[states[b]] || a.localeCompare(b));
  if (!tried.length) return null;
  return (
    <div className="mt-4">
      <p className="mb-1.5 text-center text-[12px] text-[var(--faint)]">Letters you&apos;ve tried</p>
      <div className="flex flex-wrap justify-center gap-1">
        {tried.map((l) => <span key={l} className="grid h-6 w-6 place-items-center rounded-[5px] text-[12px] font-bold text-white" style={{ background: tone(states[l])! }}>{l}</span>)}
      </div>
    </div>
  );
}

export function WordRoom({ g, me, busy, name, onMove, onCheck, onRematch }: { g: Played; me: Person; busy: boolean; name: (id: string) => string; onMove: (b: { lock: string } | { guess: string }) => Promise<boolean>; onCheck: (w: string) => Promise<string | null>; onRematch: () => void }) {
  const s = g.word!;
  const other = g.players.find((p) => p !== me.id) ?? g.createdBy;
  const person = (id: string) => g.people.find((p) => p.id === id);
  const them = name(other);
  const [val, setVal] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<string[] | null>(null);
  const [sure, setSure] = useState(false);
  const [check, setCheck] = useState<{ w: string; error: string | null } | null>(null);
  const done = Boolean(s.winner) || g.phase === "done";
  const myTurn = s.turn === me.id;
  const picking = !done && s.mySecret === null;
  const tries = (id: string) => s.guesses.filter((x) => x.by === id).length;
  const won = Boolean(s.winner) && s.winner === me.id;
  const mine = s.guesses.filter((x) => x.by === me.id);
  const theirs = s.guesses.filter((x) => x.by === other);
  const states = letterStates(me.id, s.guesses);
  // Rows already there when the game opened sit still; new ones turn over.
  const [seen] = useState(() => ({ me: mine.length, them: theirs.length }));
  const theirCount = theirs.length;
  // Their new guess arrived: a little buzz, so it's noticed while thinking about yours.
  const heard = useRef(theirCount);
  useEffect(() => { if (theirCount > heard.current) navigator.vibrate?.(20); heard.current = theirCount; }, [theirCount]);
  const progressOf = (id: string) => s.progress?.find((p) => p.userId === id) ?? { found: [0, 1, 2, 3, 4].map((i) => s.guesses.some((x) => x.by === id && x.clue[i] === "g")), extra: 0 };
  // Mine by default; theirs one tap away. "New" counts their guesses since I last looked.
  const [view, setView] = useState<"me" | "them">("me");
  const [looked, setLooked] = useState(theirCount);
  const show = (v: "me" | "them") => { setView(v); if (v === "them") setLooked(theirCount); };
  const fresh = view === "them" ? 0 : Math.max(0, theirCount - looked);
  const rows = view === "me" ? mine : theirs;
  const tab = (v: "me" | "them", label: string, badge = 0) => (
    <button type="button" onClick={() => show(v)} aria-pressed={view === v} className="press relative flex-1 rounded-[12px] py-2 text-[13.5px] font-semibold transition-colors"
      style={{ background: view === v ? "#fff" : "transparent", color: view === v ? INK : "var(--soft)", boxShadow: view === v ? "0 1px 4px rgba(0,0,0,.12)" : "none" }}>
      {label}{badge ? <span className="ml-1.5 rounded-full bg-[#d9a823] px-1.5 py-[1px] text-[11px] font-bold text-white">{badge} new</span> : null}
    </button>
  );
  /** One board that grows a row per guess: mine (letters) or theirs (colours; letters once it's over). */
  const board = (
    <div className="mt-4">
      <div className="flex gap-1 rounded-[14px] bg-[var(--sunk)] p-1">
        {tab("me", "Your guesses")}
        {tab("them", `${them}'s guesses`, fresh)}
      </div>
      <div className="mt-3 space-y-1.5">
        {rows.map((x, r) => <Tiles key={`${view}-${r}`} word={x.w ?? ""} clue={x.clue} size={48} flip={r >= (view === "me" ? seen.me : seen.them)} />)}
        {view === "me" && !done && (pending !== null ? <Tiles word={pending} size={48} faded /> : myTurn ? <Tiles word={val} size={48} /> : null)}
        {!rows.length && !(view === "me" && myTurn) && <p className="py-3 text-center text-[13.5px] text-[var(--faint)]">{view === "me" ? "No guesses yet" : `${them} hasn't guessed yet`}</p>}
      </div>
    </div>
  );
  const [error, setError] = useState<string | null>(null);

  // Picking: as soon as five letters are in, ask the server whether it's a fair word.
  useEffect(() => {
    if (!picking || val.length !== 5) return;
    let stop = false;
    onCheck(val).then((e) => { if (!stop) setCheck({ w: val, error: e }); });
    return () => { stop = true; };
  }, [picking, val, onCheck]);
  const verdict = picking && val.length === 5 && check?.w === val ? check : null;

  const submit = async () => {
    if (busy || val.length !== 5) return;
    if (picking) {
      if (!verdict || verdict.error) return;
      if (!sure) { setSure(true); return; }
      if (await onMove({ lock: val })) { setVal(""); setSure(false); }
      return;
    }
    if (!myTurn || pending !== null) return;
    const w = val;
    setPending(w); setVal(""); setError(null);
    const ok = await onMove({ guess: w });
    setPending(null);
    if (!ok) setVal(w);
  };
  const type = (v: string) => { setVal(v); setSure(false); setError(null); };

  const face = (id: string, label: string) => {
    const p = person(id);
    const turn = s.turn === id;
    const pr = progressOf(id), n = pr.found.filter(Boolean).length;
    const playing = g.phase === "open" && !done;
    const body = (
      <>
        <span className={`rounded-full p-[3px] ${turn ? "bg-[#3f9a5e]" : ""}`}>{p ? <Avatar p={p} size={54} /> : null}</span>
        <span className="text-[14px] font-semibold">{label}</span>
        <span className="text-[12px] text-[var(--soft)]">{g.phase === "setup" ? (s.locked.includes(id) ? "🔒 Locked in" : "Picking…") : s.winner === id ? "🏆 Winner" : turn ? "Guessing…" : `${tries(id)} ${tries(id) === 1 ? "guess" : "guesses"}`}</span>
        {playing && <span className="text-[12.5px] font-semibold text-[#2f8653]">{n} of 5 found{pr.extra ? <span className="font-medium text-[#a07a10]"> · +{pr.extra} 🟨</span> : null}</span>}
      </>
    );
    // Tapping a face shows that person's guesses.
    return g.phase === "setup" ? <div className="flex flex-1 flex-col items-center gap-1">{body}</div>
      : <button type="button" onClick={() => show(id === me.id ? "me" : "them")} className="press flex flex-1 flex-col items-center gap-1">{body}</button>;
  };

  return (
    <div className="pt-1">
      <div className="flex items-start gap-2 rounded-[22px] px-2 py-4" style={{ background: "linear-gradient(135deg,#eef7f0,#e0f0e5)" }}>
        {face(me.id, "You")}
        <span className="mt-4 text-[15px] font-black tracking-wider text-[#3f9a5e]">VS</span>
        {face(other, them)}
      </div>
      {g.stake && !done && <p className="mt-2.5 rounded-[14px] bg-[#fff3d6] px-3.5 py-2.5 text-center text-[14px] font-medium text-[#7a5200]">🎁 Playing for: <span className="font-semibold">{g.stake}</span></p>}

      {done ? (
        <div className="mt-4 text-center">
          <WinParty gameId={g.id} won={won} colors={["#4cb877", "#2f8653"]} line={`You cracked ${them}'s word in ${tries(me.id)} ${tries(me.id) === 1 ? "guess" : "guesses"}`} stake={g.stake ? `${them} owes you: ${g.stake}` : null} again={{ label: "Play again 🔁", onClick: onRematch }} busy={busy} />
          {won ? (
            <div className="pop-in relative rounded-[24px] px-5 py-6 text-white" style={{ background: "linear-gradient(145deg,#2f8653,#c79a1c)" }}>
              <p className="text-[56px] leading-none">🏆</p>
              <p className="mt-2 text-[28px] font-extrabold tracking-tight">You won!</p>
              <p className="mt-1 text-[14.5px] text-white/85">You cracked {them}&apos;s word in {tries(me.id)} {tries(me.id) === 1 ? "guess" : "guesses"}</p>
              <p className="mt-3 text-[24px] tracking-[0.3em]">🎉✨🎊</p>
              <Confetti top={52} />
            </div>
          ) : s.winner ? (
            <div className="pop-in rounded-[24px] bg-[#eceef3] px-5 py-6">
              <p className="text-[56px] leading-none">😔</p>
              <p className="mt-2 text-[26px] font-bold tracking-tight">You lost this one</p>
              <p className="mt-1 text-[14.5px] text-[var(--soft)]">{them} cracked your word in {tries(other)} {tries(other) === 1 ? "guess" : "guesses"}</p>
            </div>
          ) : (
            <p className="text-[20px] font-semibold tracking-tight">Game over</p>
          )}
          {g.stake && s.winner && <p className="mt-3 rounded-[14px] bg-[#fff3d6] px-3.5 py-2.5 text-[14.5px] text-[#7a5200]">🎁 {won ? `${them} owes you` : `You owe ${them}`}: <span className="font-semibold">{g.stake}</span></p>}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {[me.id, other].map((id) => (
              <div key={id} className="rounded-[18px] bg-white px-3 py-3 ring-1 ring-[var(--line)]">
                <p className="text-[12px] text-[var(--soft)]">{id === me.id ? "Your word" : `${them}'s word`}</p>
                <p className="text-[24px] font-extrabold tracking-[0.12em]">{s.secrets?.find((x) => x.userId === id)?.w ?? "?"}</p>
              </div>
            ))}
          </div>
          <button type="button" onClick={onRematch} disabled={busy} className="btn btn-primary mt-4 w-full disabled:opacity-50" style={{ background: "#2f8653" }}>{won ? "Play again 🔁" : "Rematch: get your revenge 🔁"}</button>
        </div>
      ) : picking ? (
        <div className="mt-5">
          <p className="text-[17px] font-semibold">Pick your secret word</p>
          <p className="text-[13.5px] text-[var(--soft)]">5 letters. {them} will try to guess it, so make it a tricky one.</p>
          <p className="mt-2 h-5 text-center text-[13.5px] font-medium" style={{ color: verdict?.error ? "#c2413b" : GREEN }}>
            {val.length < 5 ? "" : !verdict ? "Checking…" : verdict.error ?? "✓ Good word"}
          </p>
          {!sure && <Entry val={val} onChange={type} onSubmit={submit} button="Lock 🔒" ready={Boolean(verdict && !verdict.error)} busy={busy} autoFocus />}
          {sure ? (
            <div className="mt-2 rounded-[18px] bg-[#eef7f0] px-4 py-3.5 text-center">
              <p className="text-[15px] font-semibold">Lock {val}? {them} has to guess this.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setSure(false)} className="btn h-12 bg-white ring-1 ring-[var(--line)]">Change</button>
                <button type="button" onClick={submit} disabled={busy} className="btn btn-primary h-12 disabled:opacity-50" style={{ background: "#2f8653" }}>{busy ? "…" : "Lock 🔒"}</button>
              </div>
            </div>
          ) : (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={() => setIdeas(wordIdeas())} className="press rounded-full bg-white px-3.5 py-2 text-[13.5px] font-semibold ring-1 ring-[var(--line)]">💡 {ideas ? "More ideas" : "Give me ideas"}</button>
              {ideas?.map((w) => <button key={w} type="button" onClick={() => { setVal(w.toUpperCase()); setSure(false); }} className="press rounded-full bg-[#eef7f0] px-3.5 py-2 text-[13.5px] font-bold tracking-wider text-[#2f8653]">{w.toUpperCase()}</button>)}
            </div>
          )}
        </div>
      ) : g.phase === "setup" ? (
        <div className="mt-5 rounded-[18px] bg-white px-4 py-4 text-center ring-1 ring-[var(--line)]">
          <p className="text-[13px] text-[var(--soft)]">Your secret word</p>
          <p className="mt-1 text-[30px] font-extrabold tracking-[0.15em]">🔒 {s.mySecret}</p>
          <p className="mt-1 text-[13.5px] text-[var(--soft)]">Waiting for {them} to lock theirs…</p>
        </div>
      ) : (
        <div>
          {board}
          <p className="mt-3 text-center text-[13px] text-[var(--soft)]">{myTurn ? <span className="text-[15px] font-semibold text-[var(--ink)]">Your turn: guess {them}&apos;s word</span> : pending !== null ? "Checking…" : `${them} is guessing your word (${s.mySecret})…`}</p>
          {error && <p className="mt-2 text-center text-[13.5px] text-[#c2413b]">{error}</p>}
          {myTurn && pending === null && (view === "me"
            ? <Entry val={val} onChange={type} onSubmit={submit} button="Guess" ready={val.length === 5} busy={busy} autoFocus />
            : <button type="button" onClick={() => show("me")} className="btn btn-primary mt-3 h-12 w-full" style={{ background: "#2f8653" }}>Back to your guesses</button>)}
          {view === "me" && <Letters states={states} />}
        </div>
      )}

      {done && s.guesses.length > 0 && board}
    </div>
  );
}
