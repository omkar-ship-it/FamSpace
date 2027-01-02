"use client";

/**
 * Puli Meka (tigers and goats) on the website. The server decides everything
 * (lib/puli.ts) and sends the legal moves with each update, so this only draws
 * the board, shows what you can do, and sends your tap. Same quiet look as
 * 9 Men's Morris: pastel mint board on the light page, round smooth pieces.
 * Mirrors the app's src/components/games/Puli.tsx.
 */
import { memo, useEffect, useRef, useState } from "react";
import { BOX, LINES, POINTS, applyMove, parseMove } from "@/lib/puliBoard";
import type { Played } from "@/lib/gameKinds";
import type { Person } from "../client";
import { Avatar } from "../ui";
import { Confetti } from "../Confetti";
import { WinParty } from "./WinParty";
import { useSounds } from "./Morris";

const PIECE = ["/puli/goat.png", "/puli/tiger.png"];
const Piece = ({ who, size }: { who: number; size?: number }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={PIECE[who]} alt="" draggable={false} className="block select-none" style={size ? { width: size, height: size } : { width: "100%", height: "100%" }} />
);
const MINT = { a: "#e4f2e9", b: "#cde6d6", line: "#86a490" };
const at = (p: number) => ({ left: `${(POINTS[p].x / BOX.w) * 100}%`, top: `${(POINTS[p].y / BOX.h) * 100}%` });

/** Its small mark in game lists: a tiger on mint. */
export function PuliMark({ size = 40 }: { size?: number }) {
  return (
    <span className="relative grid flex-none place-items-center" style={{ width: size, height: size, borderRadius: size * 0.32, background: `linear-gradient(145deg,${MINT.a},${MINT.b})` }}>
      <Piece who={1} size={size * 0.78} />
    </span>
  );
}

/** Its picture in the Games grid: the triangle board, a tiger at the peak and goats below. */
export function PuliArt() {
  const sx = (x: number) => 10 + (x / BOX.w) * 80, sy = (y: number) => 16 + (y / BOX.h) * 76;
  return (
    <span className="relative block h-full w-full" style={{ background: `radial-gradient(circle at 50% 40%, ${MINT.a}, ${MINT.b})` }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
        <g stroke={MINT.line} strokeWidth="1.6" strokeLinecap="round" fill="none">
          {LINES.map((l, i) => <polyline key={i} points={l.map((p) => `${sx(POINTS[p].x)},${sy(POINTS[p].y)}`).join(" ")} />)}
        </g>
      </svg>
      {([[0, 1], [9, 0], [16, 0], [20, 0]] as const).map(([p, w], i) => (
        <span key={i} className={`absolute h-[23%] w-[23%] -translate-x-1/2 -translate-y-1/2 ${i === 0 ? "morris-hop" : ""}`} style={{ left: `${sx(POINTS[p].x)}%`, top: `${sy(POINTS[p].y)}%` }}><Piece who={w} /></span>
      ))}
    </span>
  );
}

/** The board: pastel mint, thin sage lines, small dots. Drawn once. */
const Board = memo(function Board() {
  return (
    <svg viewBox={`0 0 ${BOX.w} ${BOX.h}`} className="absolute inset-0 h-full w-full" aria-hidden>
      <defs><radialGradient id="pm" cx=".5" cy=".55" r=".8"><stop offset="0" stopColor={MINT.a} /><stop offset="1" stopColor={MINT.b} /></radialGradient></defs>
      <rect width={BOX.w} height={BOX.h} rx="40" fill="url(#pm)" />
      <g stroke={MINT.line} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {LINES.map((l, i) => <polyline key={i} points={l.map((p) => `${POINTS[p].x},${POINTS[p].y}`).join(" ")} />)}
      </g>
      {POINTS.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="10" fill={MINT.line} />)}
    </svg>
  );
});

type Props = { g: Played; me: Person; busy: boolean; name: (id: string) => string; onMove: (move: string, at: number) => Promise<boolean>; onRematch: (side: "goats" | "tigers") => void };

export function PuliRoom({ g, me, busy, name, onMove, onRematch }: Props) {
  const v = g.puli!;
  const sound = useSounds();
  const mySide = me.id === v.goat ? 0 : me.id === v.tiger ? 1 : -1;
  const other = mySide === 0 ? v.tiger : v.goat;
  const themName = name(other);
  const person = (id: string) => g.people.find((p) => p.id === id);
  // A move shows straight away while the server checks it.
  const [sending, setSending] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const done = Boolean(v.end) || g.phase === "done";
  const myTurn = !done && !sending && v.turn === me.id;
  const board = sending ? applyMove(v.board, parseMove(sending)!) : v.board;
  const legal = myTurn ? v.legal : [];
  const placing = legal.some((m) => m.startsWith("p"));
  const movable = new Set(legal.filter((m) => !m.startsWith("p")).map((m) => Number(m.slice(1).split("-")[0])));
  // Where you can go: empty points while placing, or where the picked piece can slide or jump.
  const targets = placing
    ? legal.map((m) => ({ to: Number(m.slice(1)), move: m, jump: false }))
    : sel !== null ? legal.filter((m) => !m.startsWith("p") && Number(m.slice(1).split("-")[0]) === sel).map((m) => ({ to: Number(m.split("-")[1]), move: m, jump: m.startsWith("j") })) : [];

  // Sounds for the other player's moves and the ending (not on first open).
  const seen = useRef(v.turns);
  const ended = useRef(done);
  useEffect(() => {
    if (v.turns > seen.current && v.last && v.turn === me.id) {
      sound.play(v.last.kind === "place" ? "their" : "slide");
      if (v.last.kind === "jump") setTimeout(() => sound.play("take"), 240);
    }
    seen.current = v.turns;
    if (done && !ended.current) setTimeout(() => sound.play(v.winner === me.id ? "win" : "lose"), 450);
    ended.current = done;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.turns, done]);

  const send = async (move: string) => {
    setSending(move); setSel(null);
    navigator.vibrate?.(move.startsWith("j") ? [20, 40, 60] : 10);
    sound.play(move.startsWith("p") ? "place" : "slide");
    if (move.startsWith("j")) setTimeout(() => sound.play("take"), 220);
    const ok = await onMove(move, v.turns);
    setSending(null);
    if (!ok) sound.play("nope");
  };
  // A tap anywhere on the board goes to the nearest point, so the closer points near the peak are easy to hit.
  const boardRef = useRef<HTMLDivElement>(null);
  const tapAt = (clientX: number, clientY: number) => {
    const r = boardRef.current?.getBoundingClientRect();
    if (!r || !myTurn || busy) return;
    const x = ((clientX - r.left) / r.width) * BOX.w, y = ((clientY - r.top) / r.height) * BOX.h;
    let best = -1, d = Infinity;
    POINTS.forEach((p, i) => { const dd = Math.hypot(p.x - x, p.y - y); if (dd < d) { d = dd; best = i; } });
    if (best < 0 || d > 95) return;
    tap(best);
  };
  const tap = (p: number) => {
    const t = targets.find((x) => x.to === p);
    if (t) return void send(t.move);
    if (!placing && movable.has(p)) { navigator.vibrate?.(6); setSel(sel === p ? null : p); return; }
    sound.play("nope");
  };

  const goatsOn = board.filter((x) => x === 0).length;
  const won = done && v.winner === me.id;
  const reason = v.end === "caught" ? (mySide === 1 ? `You caught ${v.need} goats!` : `The tigers caught ${v.need} goats`)
    : v.end === "trapped" ? (mySide === 0 ? "You trapped every tiger!" : "Your tigers were trapped")
    : v.end === "stuck" ? (mySide === 1 ? "The goats had nowhere to go" : "Your goats had nowhere to go") : "";
  const status = done ? null
    : sending ? "Sending your move…"
    : myTurn ? (mySide === 0 ? (placing ? `Your turn: place a goat (${v.toPlace} left)` : sel !== null ? "Now tap where it goes" : "Your turn: tap a goat to move it") : sel !== null ? "Tap where to go, or a goat to jump" : "Your turn: tap a tiger")
    : `${themName} is thinking…`;

  const side = (s: number) => {
    const id = s === 0 ? v.goat : v.tiger;
    const p = person(id);
    const turn = !done && v.turn === id;
    const sub = s === 0 ? (v.toPlace > 0 ? `Goats · ${v.toPlace} to place` : `Goats · ${goatsOn} left`) : `Tigers · caught ${v.caught} of ${v.need}`;
    return (
      <div className={`flex min-w-0 flex-1 items-center gap-2 rounded-[18px] px-2.5 py-2 transition-colors ${turn ? "bg-white shadow-[0_2px_10px_rgba(60,90,70,.12)] ring-2 ring-[#f08a3c]" : "bg-white/50"}`}>
        <span className="relative flex-none">{p ? <Avatar p={p} size={36} /> : null}<span className="absolute -bottom-1.5 -right-1.5"><Piece who={s} size={22} /></span></span>
        <span className="min-w-0">
          <span className="block truncate text-[13.5px] font-semibold">{id === me.id ? "You" : name(id)}</span>
          <span className="block truncate text-[11.5px] text-[var(--soft)]">{sub}</span>
        </span>
      </div>
    );
  };
  const last = v.last;

  return (
    <div className="flex flex-1 flex-col pt-1">
      <div className="flex items-center gap-2">
        {side(0)}
        <span className="flex-none text-[12px] font-black tracking-wider text-[var(--faint)]">VS</span>
        {side(1)}
      </div>
      {g.stake && !done && <p className="mt-2.5 rounded-[14px] bg-[#fff3d6] px-3.5 py-2 text-center text-[13.5px] font-medium text-[#7a5200]">🎁 Playing for: <span className="font-semibold">{g.stake}</span></p>}

      {done && (
        <div className="mt-3 text-center">
          <WinParty gameId={g.id} won={won} emoji={mySide === 1 ? "🐯" : "🐐"} colors={["#f59e42", "#d9457f"]} line={reason} stake={g.stake ? `${themName} owes you: ${g.stake}` : null} again={{ label: mySide === 0 ? "Rematch as the tigers 🐯" : "Rematch as the goats 🐐", onClick: () => onRematch(mySide === 0 ? "tigers" : "goats") }} busy={busy} />
          {won ? (
            <div className="pop-in relative rounded-[24px] px-5 py-5 text-white" style={{ background: "linear-gradient(145deg,#f59e42,#e2508a)" }}>
              <p className="text-[48px] leading-none">{mySide === 1 ? "🐯" : "🐐"}</p>
              <p className="mt-1.5 text-[26px] font-extrabold tracking-tight">You won!</p>
              <p className="mt-0.5 text-[14px] text-white/85">{reason}</p>
              <Confetti top={44} />
            </div>
          ) : v.end === "draw" ? (
            <div className="pop-in rounded-[24px] bg-[#eef5f0] px-5 py-5">
              <p className="text-[44px] leading-none">🤝</p>
              <p className="mt-1.5 text-[24px] font-bold tracking-tight">It&apos;s a draw</p>
              <p className="mt-0.5 text-[14px] text-[var(--soft)]">{v.drawAfter} turns without a catch</p>
            </div>
          ) : (
            <div className="pop-in rounded-[24px] bg-[#eceef3] px-5 py-5">
              <p className="text-[44px] leading-none">😔</p>
              <p className="mt-1.5 text-[24px] font-bold tracking-tight">You lost this one</p>
              <p className="mt-0.5 text-[14px] text-[var(--soft)]">{reason}</p>
            </div>
          )}
          {g.stake && v.winner && <p className="mt-2.5 rounded-[14px] bg-[#fff3d6] px-3.5 py-2.5 text-[14px] text-[#7a5200]">🎁 {won ? `${themName} owes you` : `You owe ${themName}`}: <span className="font-semibold">{g.stake}</span></p>}
        </div>
      )}

      {/* The board, as wide as the screen, in the middle of the space left */}
      <div className="flex flex-1 items-center py-3">
        <div ref={boardRef} onPointerUp={(e) => tapAt(e.clientX, e.clientY)} className="relative mx-auto w-full max-w-[520px] select-none rounded-[22px] shadow-[0_10px_28px_rgba(63,107,80,.18)] [touch-action:manipulation]" style={{ aspectRatio: `${BOX.w} / ${BOX.h}` }}>
          <Board />
          {last?.kind === "jump" && last.over !== null && <span key={`gone${v.turns}`} className="morris-poof pointer-events-none absolute h-[10.5%] w-[10.5%]" style={at(last.over)}><Piece who={0} /></span>}
          {last && last.from !== null && v.turn === me.id && <span className="pointer-events-none absolute h-[4%] w-[4%] -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[#f08a3c]/50" style={at(last.from)} />}
          {targets.map((t) => <span key={`t${t.to}`} className="morris-target pointer-events-none absolute h-[6%] w-[6%] rounded-full" style={{ ...at(t.to), ...(t.jump ? { filter: "hue-rotate(-28deg) saturate(1.4)" } : {}) }} />)}
          {board.map((w, p) => w === -1 ? null : (
            <span key={`p${p}`} className={`morris-piece pointer-events-none absolute h-[10.5%] w-[10.5%] ${last && last.to === p && v.turns > 0 ? "morris-drop" : ""}`} style={{ ...at(p), ["--lift" as string]: sel === p ? "1.15" : "1", filter: sel === p ? "drop-shadow(0 8px 8px rgba(0,0,0,.35))" : undefined }}>
              {(sel === p || (movable.has(p) && sel === null && !placing)) && <span className="absolute inset-[-7%] rounded-full" style={{ border: `3px solid ${sel === p ? "#f08a3c" : "rgba(240,138,60,.35)"}` }} />}
              <Piece who={w} />
            </span>
          ))}
        </div>
      </div>

      {status && <p className={`rounded-[16px] px-4 py-3 text-center text-[14.5px] font-semibold ${myTurn ? "bg-[#fff1e6] text-[#9a4a12]" : "bg-[var(--sunk)] text-[var(--soft)]"}`}>{status}</p>}
      {!done && v.toPlace === 0 && v.quiet >= v.drawAfter - 20 && <p className="mt-2 text-center text-[12.5px] text-[var(--faint)]">{v.drawAfter - v.quiet} turns left without a catch before it&apos;s a draw</p>}
      {done && <>
        <button type="button" onClick={() => onRematch(mySide === 0 ? "tigers" : "goats")} disabled={busy} className="btn btn-primary mt-4 w-full disabled:opacity-50" style={{ background: "#ea7a2c" }}>{mySide === 0 ? "Rematch as the tigers 🐯" : "Rematch as the goats 🐐"}</button>
        <button type="button" onClick={() => onRematch(mySide === 0 ? "goats" : "tigers")} disabled={busy} className="press mt-2 w-full py-2 text-[14px] font-semibold text-[var(--soft)] disabled:opacity-50">{mySide === 0 ? "Or stay the goats" : "Or stay the tigers"}</button>
      </>}
    </div>
  );
}
