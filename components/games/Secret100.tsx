"use client";

/**
 * Secret100: lock a number from 1 to 100, then take turns guessing the other's
 * with higher/lower hints. Kept plain on purpose: no looping animations (the
 * win confetti plays once), so the
 * room stays quick on any phone. Each game lives in its own file like this one.
 * Mirrors the app's src/components/games/Secret100.tsx.
 */
import { useState } from "react";
import { secretRange, type Played } from "@/lib/gameKinds";
import type { Person } from "../client";
import { Avatar } from "../ui";
import { Confetti } from "../Confetti";
import { WinParty } from "./WinParty";

/** The Secret100 mark: a purple square with a big question mark. */
export function SecretMark({ size = 40 }: { size?: number }) {
  return (
    <span className="relative grid flex-none select-none place-items-center font-black text-white" style={{ width: size, height: size, borderRadius: size * 0.32, fontSize: size * 0.62, lineHeight: 1, background: "linear-gradient(145deg,#8b5cf6,#4c2a99)", boxShadow: `inset 0 -${size * 0.07}px 0 rgba(0,0,0,.22), inset 0 ${size * 0.05}px 0 rgba(255,255,255,.25)` }}>
      ?
    </span>
  );
}

/** Its picture in the Games grid: two secret numbers floating on a violet night, little question marks around. */
export function SecretArt() {
  return (
    <span className="relative block h-full w-full overflow-hidden" style={{ background: "radial-gradient(circle at 28% 22%, #a487ff 0, #6a45e0 45%, #2c1a72 100%)" }}>
      {[["12%", "62%", 14, 0.25], ["70%", "14%", 12, 0.3], ["80%", "70%", 16, 0.2], ["40%", "40%", 11, 0.18]].map(([l, t, f, o], i) => (
        <span key={i} className="absolute font-black text-white" style={{ left: l as string, top: t as string, fontSize: f as number, opacity: o as number }}>?</span>
      ))}
      <span className="secret-float absolute left-[10%] top-[14%] rounded-[12px] bg-white px-[0.32em] py-[0.08em] text-[clamp(22px,7vw,38px)] font-black leading-tight tracking-tight text-[#5b36c9] shadow-[0_6px_14px_rgba(20,8,60,.45)]">27</span>
      <span className="secret-float2 absolute bottom-[13%] right-[9%] rounded-[12px] bg-[#ffd65a] px-[0.32em] py-[0.08em] text-[clamp(22px,7vw,38px)] font-black leading-tight tracking-tight text-[#4a2a99] shadow-[0_6px_14px_rgba(20,8,60,.45)]">84</span>
    </span>
  );
}

const hintText = (h: string) => (h === "higher" ? "⬆️ Higher" : h === "lower" ? "⬇️ Lower" : "🎯 Cracked it");

export function SecretRoom({ g, me, busy, name, onMove, onRematch }: { g: Played; me: Person; busy: boolean; name: (id: string) => string; onMove: (b: { lock: number } | { guess: number }) => Promise<boolean>; onRematch: () => void }) {
  const s = g.secret!;
  const other = g.players.find((p) => p !== me.id) ?? g.createdBy;
  const person = (id: string) => g.people.find((p) => p.id === id);
  const them = name(other);
  const [val, setVal] = useState("");
  // The guess shows straight away while the server checks it.
  const [pending, setPending] = useState<number | null>(null);
  const n = Number(val);
  const valid = Number.isInteger(n) && n >= 1 && n <= 100 && val.trim() !== "";
  const { lo, hi } = secretRange(me.id, s.guesses);
  const myTurn = s.turn === me.id;
  const done = Boolean(s.winner) || g.phase === "done";
  const tries = (id: string) => s.guesses.filter((x) => x.by === id).length;
  const myLast = [...s.guesses].reverse().find((x) => x.by === me.id);
  const won = Boolean(s.winner) && s.winner === me.id;
  const submit = async () => {
    if (!valid || busy || pending !== null) return;
    if (s.mySecret === null) { if (await onMove({ lock: n })) setVal(""); return; }
    setPending(n); setVal("");
    const ok = await onMove({ guess: n });
    setPending(null);
    if (!ok) setVal(String(n));
  };
  const face = (id: string, label: string) => {
    const p = person(id);
    const turn = s.turn === id;
    return (
      <div className="flex flex-1 flex-col items-center gap-1.5">
        <span className={`rounded-full p-[3px] ${turn ? "bg-[#7b5cc4]" : ""}`}>{p ? <Avatar p={p} size={54} /> : null}</span>
        <span className="text-[14px] font-semibold">{label}</span>
        <span className="text-[12px] text-[var(--soft)]">{g.phase === "setup" ? (s.locked.includes(id) ? "🔒 Locked in" : "Picking…") : s.winner === id ? "🏆 Winner" : turn ? "Guessing…" : `${tries(id)} ${tries(id) === 1 ? "guess" : "guesses"}`}</span>
      </div>
    );
  };
  const pad = (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="mt-3 flex gap-2">
      <input value={val} onChange={(e) => setVal(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" placeholder={s.mySecret === null ? "1 – 100" : `${lo} – ${hi}`} aria-label="Number" className="h-14 min-w-0 flex-1 rounded-[16px] bg-white px-4 text-center text-[26px] font-bold tracking-tight ring-1 ring-[var(--line)] outline-none focus:ring-2 focus:ring-[#7b5cc4]" />
      {s.mySecret === null && <button type="button" aria-label="Random number" onClick={() => setVal(String(1 + Math.floor(Math.random() * 100)))} className="press grid h-14 w-14 place-items-center rounded-[16px] bg-white text-[24px] ring-1 ring-[var(--line)]">🎲</button>}
      <button type="submit" disabled={!valid || busy} className="btn btn-primary h-14 min-w-[96px] px-5 disabled:opacity-50" style={{ background: "#5b3f8f" }}>{busy ? "…" : s.mySecret === null ? "Lock 🔒" : "Guess"}</button>
    </form>
  );
  return (
    <div className="pt-1">
      <div className="flex items-start gap-2 rounded-[22px] px-2 py-4" style={{ background: "linear-gradient(135deg,#f3effb,#ebe4f8)" }}>
        {face(me.id, "You")}
        <span className="mt-4 text-[15px] font-black tracking-wider text-[#7b5cc4]">VS</span>
        {face(other, them)}
      </div>
      {g.stake && !done && <p className="mt-2.5 rounded-[14px] bg-[#fff3d6] px-3.5 py-2.5 text-center text-[14px] font-medium text-[#7a5200]">🎁 Playing for: <span className="font-semibold">{g.stake}</span></p>}

      {done ? (
        <div className="mt-4 text-center">
          <WinParty gameId={g.id} won={won} colors={["#8a63e0", "#5b3f8f"]} line={`You cracked ${them}'s number in ${tries(me.id)} ${tries(me.id) === 1 ? "guess" : "guesses"}`} stake={g.stake ? `${them} owes you: ${g.stake}` : null} again={{ label: "Play again 🔁", onClick: onRematch }} busy={busy} />
          {won ? (
            <div className="pop-in relative rounded-[24px] px-5 py-6 text-white" style={{ background: "linear-gradient(145deg,#6a45c4,#c2417a)" }}>
              <p className="text-[56px] leading-none">🏆</p>
              <p className="mt-2 text-[28px] font-extrabold tracking-tight">You won!</p>
              <p className="mt-1 text-[14.5px] text-white/85">You cracked {them}&apos;s number in {tries(me.id)} {tries(me.id) === 1 ? "guess" : "guesses"}</p>
              <p className="mt-3 text-[24px] tracking-[0.3em]">🎉✨🎊</p>
              <Confetti top={52} />
            </div>
          ) : s.winner ? (
            <div className="pop-in rounded-[24px] bg-[#eceef3] px-5 py-6">
              <p className="text-[56px] leading-none">😔</p>
              <p className="mt-2 text-[26px] font-bold tracking-tight">You lost this one</p>
              <p className="mt-1 text-[14.5px] text-[var(--soft)]">{them} cracked your number in {tries(other)} {tries(other) === 1 ? "guess" : "guesses"}</p>
              {lo < hi && <p className="mt-1 text-[13.5px] text-[var(--faint)]">You had theirs down to {lo}–{hi}</p>}
            </div>
          ) : (
            <p className="text-[20px] font-semibold tracking-tight">Game over</p>
          )}
          {g.stake && s.winner && <p className="mt-3 rounded-[14px] bg-[#fff3d6] px-3.5 py-2.5 text-[14.5px] text-[#7a5200]">🎁 {won ? `${them} owes you` : `You owe ${them}`}: <span className="font-semibold">{g.stake}</span></p>}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {[me.id, other].map((id) => (
              <div key={id} className="rounded-[18px] bg-white px-3 py-3 ring-1 ring-[var(--line)]">
                <p className="text-[12px] text-[var(--soft)]">{id === me.id ? "Your number" : `${them}'s number`}</p>
                <p className="text-[28px] font-bold tracking-tight">{s.secrets?.find((x) => x.userId === id)?.n ?? "?"}</p>
              </div>
            ))}
          </div>
          <button type="button" onClick={onRematch} disabled={busy} className="btn btn-primary mt-4 w-full disabled:opacity-50" style={{ background: "#5b3f8f" }}>{won ? "Play again 🔁" : "Rematch: get your revenge 🔁"}</button>
        </div>
      ) : s.mySecret === null ? (
        <div className="mt-5">
          <p className="text-[17px] font-semibold">Pick your secret number</p>
          <p className="text-[13.5px] text-[var(--soft)]">1 to 100. {them} will try to guess it, so make it a tricky one.</p>
          {pad}
        </div>
      ) : g.phase === "setup" ? (
        <div className="mt-5 rounded-[18px] bg-white px-4 py-4 text-center ring-1 ring-[var(--line)]">
          <p className="text-[13px] text-[var(--soft)]">Your secret number</p>
          <p className="text-[34px] font-bold tracking-tight">🔒 {s.mySecret}</p>
          <p className="mt-1 text-[13.5px] text-[var(--soft)]">Waiting for {them} to lock theirs…</p>
        </div>
      ) : (
        <div className="mt-4">
          <div className="rounded-[18px] bg-white px-4 py-3.5 ring-1 ring-[var(--line)]">
            <div className="flex items-baseline justify-between gap-2"><p className="truncate text-[13px] text-[var(--soft)]">{them}&apos;s number is between</p><p className="flex-none text-[12px] text-[var(--faint)]">yours: {s.mySecret}</p></div>
            <p className="text-[24px] font-bold tracking-tight">{lo} <span className="text-[16px] font-medium text-[var(--faint)]">and</span> {hi}</p>
            <div className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--sunk)]">
              <div className="absolute inset-y-0 rounded-full bg-[#7b5cc4]" style={{ left: `${lo - 1}%`, width: `${Math.max(1, hi - lo + 1)}%` }} />
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-[var(--faint)]"><span>1</span><span>100</span></div>
          </div>
          {myLast && <p className="mt-3 text-center text-[14.5px] font-semibold">Your last guess {myLast.n}: <span className="text-[#7b5cc4]">{hintText(myLast.hint)}</span></p>}
          {pending !== null ? (
            <p className="mt-4 rounded-[16px] bg-[#f3effb] px-4 py-3 text-center text-[14.5px] font-semibold text-[#5b3f8f]">Checking {pending}…</p>
          ) : myTurn ? (
            <div className="mt-3"><p className="text-[15px] font-semibold">Your turn: guess {them}&apos;s number</p>{pad}</div>
          ) : (
            <p className="mt-4 rounded-[16px] bg-[var(--sunk)] px-4 py-3 text-center text-[14px] text-[var(--soft)]">{them} is guessing your number…</p>
          )}
        </div>
      )}

      {(s.guesses.length > 0 || pending !== null) && (
        <>
          <p className="mb-2 mt-6 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Guesses</p>
          <ul className="space-y-1.5">
            {pending !== null && (
              <li className="flex items-center gap-2.5 rounded-[14px] bg-white px-3 py-2 opacity-70 ring-1 ring-[var(--line)]">
                {person(me.id) ? <Avatar p={person(me.id)!} size={26} /> : null}
                <span className="flex-1 text-[13.5px] text-[var(--soft)]">You guessed</span>
                <span className="w-9 text-right text-[17px] font-bold">{pending}</span>
                <span className="w-[104px] text-right text-[13px] font-semibold text-[var(--faint)]">checking…</span>
              </li>
            )}
            {[...s.guesses].reverse().map((x, i) => (
              <li key={s.guesses.length - i} className="flex items-center gap-2.5 rounded-[14px] bg-white px-3 py-2 ring-1 ring-[var(--line)]">
                {person(x.by) ? <Avatar p={person(x.by)!} size={26} /> : null}
                <span className="flex-1 text-[13.5px] text-[var(--soft)]">{x.by === me.id ? "You" : them} guessed</span>
                <span className="w-9 text-right text-[17px] font-bold">{x.n}</span>
                <span className={`w-[104px] text-right text-[13px] font-semibold ${x.hint === "right" ? "text-[var(--brand)]" : "text-[#7b5cc4]"}`}>{hintText(x.hint)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
