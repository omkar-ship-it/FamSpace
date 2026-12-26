"use client";

/**
 * 9 Men's Morris (Daadi): a wooden board, ivory and ebony pieces that slide
 * from point to point, a golden glow on every mill, and little wooden sounds.
 * Rules live in lib/morrisRules (the server checks every move with the same
 * code). Mirrors the app's src/components/games/Morris.tsx.
 */
import { memo, useEffect, useRef, useState } from "react";
import { ADJ, DRAW_AFTER, MILLS, POINTS, makesMill, movable, parseTurn, play, replay, slides, takeable, type MorrisState } from "@/lib/morrisRules";
import type { Played } from "@/lib/gameKinds";
import type { Person } from "../client";
import { Avatar } from "../ui";
import { Confetti } from "../Confetti";

/** Pearl and ruby coins, drawn once as pictures (light to show, same on every screen). */
const COIN = ["/morris/pearl.png", "/morris/ruby.png"];
const Coin = ({ who, size, className = "" }: { who: number; size?: number; className?: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={COIN[who]} alt="" draggable={false} className={`block select-none ${className}`} style={size ? { width: size, height: size } : { width: "100%", height: "100%" }} />
);
const at = (p: number) => ({ left: `${((POINTS[p][0] + 0.5) / 7) * 100}%`, top: `${((POINTS[p][1] + 0.5) / 7) * 100}%` });

/** Little wooden sounds, with a mute switch that remembers itself. */
type Sound = "place" | "their" | "slide" | "mill" | "take" | "win" | "lose" | "nope";
function useSounds() {
  const [on, setOn] = useState(() => { try { return localStorage.getItem("fc-sound") !== "off"; } catch { return true; } });
  const cache = useRef<Partial<Record<Sound, HTMLAudioElement>>>({});
  const onRef = useRef(on);
  useEffect(() => { onRef.current = on; try { localStorage.setItem("fc-sound", on ? "on" : "off"); } catch { /* private mode */ } }, [on]);
  const play = (s: Sound) => {
    if (!onRef.current) return;
    try {
      const base = cache.current[s] ?? (cache.current[s] = new Audio(`/sounds/morris-${s}.wav`));
      const a = base.paused ? base : (base.cloneNode() as HTMLAudioElement);
      a.volume = s === "win" || s === "lose" ? 0.7 : 0.85;
      a.currentTime = 0;
      void a.play().catch(() => {});
    } catch { /* no audio here */ }
  };
  return { on, setOn, play };
}

/** The 9 Men's Morris mark: a little wooden board with two pieces. */
export function MorrisMark({ size = 40 }: { size?: number }) {
  return (
    <span className="relative block flex-none overflow-hidden" style={{ width: size, height: size, borderRadius: size * 0.32, background: "linear-gradient(145deg,#7a4a26,#3d2210)", boxShadow: `inset 0 -${size * 0.07}px 0 rgba(0,0,0,.2), inset 0 ${size * 0.05}px 0 rgba(255,255,255,.3)` }}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full">
        <g fill="none" stroke="#e2bb6e" strokeWidth="2.2" opacity=".9"><rect x="7" y="7" width="26" height="26" rx="1" /><rect x="14" y="14" width="12" height="12" rx="1" /><path d="M20 7v7M20 26v7M7 20h7M26 20h7" /></g>
      </svg>
      <span className="absolute" style={{ left: size * 0.06, top: size * 0.06 }}><Coin who={0} size={size * 0.36} /></span>
      <span className="absolute" style={{ right: size * 0.06, bottom: size * 0.06 }}><Coin who={1} size={size * 0.36} /></span>
    </span>
  );
}

/** Its square in the Games grid. */
export function MorrisTile({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press flex aspect-square min-w-0 flex-col justify-between overflow-hidden rounded-[22px] p-3 text-left text-white" style={{ background: "linear-gradient(145deg,#2e1809,#8a5428)" }}>
      <MorrisMark size={34} />
      <span className="block min-w-0">
        <span className="block truncate text-[14.5px] font-extrabold">9 Men&apos;s Morris</span>
        <span className="block truncate text-[11.5px] text-white/75">1 vs 1 · Daadi</span>
      </span>
    </button>
  );
}

/** The walnut board: brass inlay lines and recessed holes. Drawn once per size (never on a refresh). */
const Wood = memo(function Wood() {
  const c = (v: number) => 50 + v * 100;
  const lines = MILLS.map((m) => [m[0], m[2]]);
  return (
    <svg viewBox="0 0 700 700" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="mf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5e351a" /><stop offset="1" stopColor="#2a1608" /></linearGradient>
        <linearGradient id="mw" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stopColor="#8a5530" /><stop offset=".55" stopColor="#6b3f20" /><stop offset="1" stopColor="#4a2a13" /></linearGradient>
        <linearGradient id="mb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f6dc9c" /><stop offset=".5" stopColor="#d9ae5c" /><stop offset="1" stopColor="#b88a3c" /></linearGradient>
        <radialGradient id="mh" cx=".5" cy=".38" r=".62"><stop offset="0" stopColor="#0d0602" /><stop offset=".75" stopColor="#24130a" /><stop offset="1" stopColor="#3a2312" /></radialGradient>
      </defs>
      <rect width="700" height="700" rx="40" fill="url(#mf)" />
      <rect x="14" y="14" width="672" height="672" rx="30" fill="url(#mw)" />
      <rect x="14.5" y="14.5" width="671" height="671" rx="30" fill="none" stroke="#c89a55" strokeOpacity=".35" strokeWidth="1.5" />
      <g fill="none" stroke="#f3d3a0" strokeOpacity=".07" strokeWidth="3">
        {[70, 130, 205, 290, 365, 440, 515, 590, 650].map((y, i) => <path key={y} d={`M14 ${y} C 190 ${y + (i % 2 ? 16 : -12)}, 430 ${y + (i % 2 ? -14 : 18)}, 686 ${y + 5}`} />)}
      </g>
      <g strokeLinecap="round">
        {lines.map(([a, b], i) => <line key={`s${i}`} x1={c(POINTS[a][0])} y1={c(POINTS[a][1]) + 2.5} x2={c(POINTS[b][0])} y2={c(POINTS[b][1]) + 2.5} stroke="#1b0d04" strokeOpacity=".7" strokeWidth="7" />)}
        {lines.map(([a, b], i) => <line key={`l${i}`} x1={c(POINTS[a][0])} y1={c(POINTS[a][1])} x2={c(POINTS[b][0])} y2={c(POINTS[b][1])} stroke="url(#mb)" strokeWidth="5.5" />)}
      </g>
      {POINTS.map(([x, y], i) => (
        <g key={i}>
          <circle cx={c(x)} cy={c(y)} r="21" fill="url(#mb)" />
          <circle cx={c(x)} cy={c(y)} r="16.5" fill="url(#mh)" />
          <path d={`M${c(x) - 12} ${c(y) + 9} A 15 15 0 0 0 ${c(x) + 12} ${c(y) + 9}`} fill="none" stroke="#f6dc9c" strokeOpacity=".25" strokeWidth="2" />
        </g>
      ))}
    </svg>
  );
});

type Props = { g: Played; me: Person; busy: boolean; name: (id: string) => string; onMove: (move: string, at: number) => Promise<boolean>; onResign: () => void; onRematch: () => void };

export function MorrisRoom({ g, me, busy, name, onMove, onResign, onRematch }: Props) {
  const m = g.morris!;
  const sound = useSounds();
  const mine = g.players.indexOf(me.id), them = 1 - mine;
  const other = g.players[them] ?? g.createdBy;
  const person = (id: string) => g.people.find((p) => p.id === id);
  const base = replay(m.turns);
  // A move shows straight away while the server checks it.
  const [sending, setSending] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  // Made a mill: the piece is down, now pick one of theirs to take.
  const [pend, setPend] = useState<{ from: number | null; to: number } | null>(null);
  const [rules, setRules] = useState(false);
  const [sure, setSure] = useState(false);
  const optimistic = sending ? play(base, parseTurn(sending)!, m.turns.length) : null;
  const s: MorrisState = optimistic && "s" in optimistic ? optimistic.s : base;
  const done = Boolean(m.end) || g.phase === "done";
  const myTurn = !done && !sending && m.turn === me.id && mine >= 0;
  const placing = s.hand[mine] > 0;

  // The board while choosing what to take: your piece already moved.
  const board = [...s.board], ids = [...s.ids];
  if (pend) { if (pend.from !== null) { board[pend.from] = -1; ids[pend.from] = -1; } board[pend.to] = mine; ids[pend.to] = pend.from !== null ? s.ids[pend.from] : m.turns.length; }
  const canTake = pend ? takeable(board, them) : [];
  // Gold spots only where a picked piece can slide (while placing, every empty hole is fair game).
  const targets = myTurn && !pend && !placing && sel !== null ? slides(board, sel) : [];
  const canMove = myTurn && !placing && !pend ? movable(s, mine) : [];

  // Sounds for the other player's moves and the ending (not on first open).
  const seen = useRef(m.turns.length);
  const ended = useRef(done);
  useEffect(() => {
    if (m.turns.length > seen.current) {
      const last = base.last;
      if (last && last.by !== mine) {
        sound.play(last.kind === "move" ? "slide" : "their");
        if (last.take !== null) setTimeout(() => sound.play("take"), 260);
      }
    }
    seen.current = m.turns.length;
    if (done && !ended.current) setTimeout(() => sound.play(m.winner === me.id ? "win" : "lose"), 450);
    ended.current = done;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.turns.length, done]);

  const send = async (move: string) => {
    setSending(move); setSel(null); setPend(null);
    const ok = await onMove(move, m.turns.length);
    setSending(null);
    if (!ok) sound.play("nope");
  };
  const tap = (p: number) => {
    if (!myTurn || busy) return;
    if (pend) {
      if (canTake.includes(p)) { sound.play("take"); void send(`${pend.from === null ? `p${pend.to}` : `m${pend.from}-${pend.to}`}x${p}`); }
      else if (p === pend.to) setPend(null);
      else sound.play("nope");
      return;
    }
    if (placing) {
      if (board[p] !== -1) return sound.play("nope");
      sound.play("place");
      if (makesMill(s, mine, null, p)) { setPend({ from: null, to: p }); setTimeout(() => sound.play("mill"), 120); return; }
      return void send(`p${p}`);
    }
    if (board[p] === mine) { if (canMove.includes(p)) setSel(sel === p ? null : p); else sound.play("nope"); return; }
    if (sel !== null && board[p] === -1 && ADJ[sel].includes(p)) {
      sound.play("slide");
      if (makesMill(s, mine, sel, p)) { setPend({ from: sel, to: p }); setSel(null); setTimeout(() => sound.play("mill"), 200); return; }
      return void send(`m${sel}-${p}`);
    }
    sound.play("nope");
  };

  // Mill to glow: the one being made right now, else the last move's.
  const glow = pend ? MILLS.find((x) => x.includes(pend.to) && x.every((q) => board[q] === mine)) ?? null : s.last?.mill ?? null;
  const last = pend ? null : s.last;
  const onBoard = (who: number) => board.filter((v) => v === who).length;
  const won = done && m.winner === me.id;
  const themName = name(other);
  const reason = m.end === "resign" ? `${m.gaveUp === me.id ? "You" : themName} gave up` : m.end === "blocked" ? (won ? `${themName} has no moves left` : "You were boxed in: no moves left") : m.end === "pieces" ? (won ? `${themName} is down to 2 pieces` : "You're down to 2 pieces") : "";

  const status = done ? null
    : sending ? "Placing your move…"
    : pend ? `Mill! 🎉 Tap one of ${themName}'s glowing pieces to take it`
    : myTurn ? (placing ? `Your turn: place a piece (${s.hand[mine]} left)` : sel !== null ? "Now tap where it goes" : "Your turn: tap a piece to slide it")
    : `${themName} is thinking…`;

  const side = (who: number) => {
    const id = g.players[who];
    const p = id ? person(id) : undefined;
    const turn = !done && m.turn === id;
    return (
      <div className={`flex min-w-0 flex-1 items-center gap-2 rounded-[18px] px-2.5 py-2 transition-colors ${turn ? "bg-white shadow-[0_2px_10px_rgba(90,52,24,.15)] ring-2 ring-[#c98a4b]" : "bg-white/50"}`}>
        <span className="relative flex-none">{p ? <Avatar p={p} size={36} /> : null}<span className="absolute -bottom-1 -right-1"><Coin who={who} size={18} /></span></span>
        <span className="min-w-0">
          <span className="block truncate text-[13.5px] font-semibold">{id === me.id ? "You" : name(id)}</span>
          <span className="block truncate text-[11.5px] text-[var(--soft)]">{s.hand[who] > 0 ? `${s.hand[who]} to place` : `${onBoard(who)} on board`}{s.taken[who] ? ` · lost ${s.taken[who]}` : ""}</span>
        </span>
      </div>
    );
  };

  return (
    <div className="pt-1">
      <div className="flex items-center gap-2">
        {side(0)}
        <span className="flex-none text-[12px] font-black tracking-wider text-[#a8672f]">VS</span>
        {side(1)}
      </div>
      {g.stake && !done && <p className="mt-2.5 rounded-[14px] bg-[#fff3d6] px-3.5 py-2 text-center text-[13.5px] font-medium text-[#7a5200]">🎁 Playing for: <span className="font-semibold">{g.stake}</span></p>}

      {done && (
        <div className="mt-3 text-center">
          {won ? (
            <div className="pop-in relative rounded-[24px] px-5 py-5 text-white" style={{ background: "linear-gradient(145deg,#7a4a20,#c2417a)" }}>
              <p className="text-[48px] leading-none">🏆</p>
              <p className="mt-1.5 text-[26px] font-extrabold tracking-tight">You won!</p>
              <p className="mt-0.5 text-[14px] text-white/85">{reason}</p>
              <Confetti top={44} />
            </div>
          ) : m.end === "draw" ? (
            <div className="pop-in rounded-[24px] bg-[#f6ead8] px-5 py-5">
              <p className="text-[44px] leading-none">🤝</p>
              <p className="mt-1.5 text-[24px] font-bold tracking-tight">It&apos;s a draw</p>
              <p className="mt-0.5 text-[14px] text-[var(--soft)]">{DRAW_AFTER} moves without a capture</p>
            </div>
          ) : (
            <div className="pop-in rounded-[24px] bg-[#eceef3] px-5 py-5">
              <p className="text-[44px] leading-none">😔</p>
              <p className="mt-1.5 text-[24px] font-bold tracking-tight">You lost this one</p>
              <p className="mt-0.5 text-[14px] text-[var(--soft)]">{reason}</p>
            </div>
          )}
          {g.stake && m.winner && <p className="mt-2.5 rounded-[14px] bg-[#fff3d6] px-3.5 py-2.5 text-[14px] text-[#7a5200]">🎁 {won ? `${themName} owes you` : `You owe ${themName}`}: <span className="font-semibold">{g.stake}</span></p>}
        </div>
      )}

      {/* The board */}
      <div className="relative -mx-3 mt-3 aspect-square select-none rounded-[24px] shadow-[0_12px_30px_rgba(46,24,9,.35)] sm:mx-auto sm:max-w-[560px]">
        <Wood />
        {glow && (
          <svg viewBox="0 0 700 700" className="morris-glow pointer-events-none absolute inset-0 h-full w-full" key={glow.join() + m.turns.length + (pend ? "p" : "")} aria-hidden>
            <line x1={50 + POINTS[glow[0]][0] * 100} y1={50 + POINTS[glow[0]][1] * 100} x2={50 + POINTS[glow[2]][0] * 100} y2={50 + POINTS[glow[2]][1] * 100} stroke="#ffd65a" strokeWidth="22" strokeLinecap="round" opacity=".55" style={{ filter: "blur(6px)" }} />
            <line x1={50 + POINTS[glow[0]][0] * 100} y1={50 + POINTS[glow[0]][1] * 100} x2={50 + POINTS[glow[2]][0] * 100} y2={50 + POINTS[glow[2]][1] * 100} stroke="#ffe9a3" strokeWidth="7" strokeLinecap="round" />
          </svg>
        )}
        {last && last.by !== mine && last.from !== null && <span className="pointer-events-none absolute h-[5%] w-[5%] -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[#f6dc9c]/70" style={at(last.from)} />}
        {last?.take !== null && last?.take !== undefined && (
          <span key={`gone${m.turns.length}`} className="morris-poof pointer-events-none absolute h-[12.5%] w-[12.5%]" style={at(last.take)}><Coin who={1 - last.by} /></span>
        )}
        {targets.map((p) => <span key={`t${p}`} className="morris-target pointer-events-none absolute h-[7%] w-[7%] rounded-full" style={at(p)} />)}
        {board.map((v, p) => {
          if (v === -1) return null;
          const ring = sel === p ? "#ffe08a" : canTake.includes(p) ? "#ffffff" : glow?.includes(p) ? "rgba(255,214,90,.55)" : last && last.by !== mine && last.to === p ? "rgba(246,220,156,.8)" : null;
          const drop = (ids[p] === m.turns.length - (sending ? 0 : 1) && (sending ? parseTurn(sending)?.kind : s.last?.kind) === "place" && !pend) || (pend !== null && pend.from === null && pend.to === p);
          return (
            <span key={`id${ids[p]}`} className={`morris-piece pointer-events-none absolute h-[12.5%] w-[12.5%] ${drop ? "morris-drop" : ""} ${canTake.includes(p) ? "morris-wiggle" : ""}`} style={{ ...at(p), ["--lift" as string]: sel === p ? "1.15" : "1", filter: sel === p ? "drop-shadow(0 8px 8px rgba(0,0,0,.45))" : undefined }}>
              {ring && <span className={`absolute inset-[-7%] rounded-full ${glow?.includes(p) && !sel ? "shadow-[0_0_16px_4px_rgba(255,214,90,.6)]" : ""}`} style={{ border: `3px solid ${ring}` }} />}
              <Coin who={v} />
            </span>
          );
        })}
        {/* Tap targets on every point */}
        {POINTS.map((_, p) => (
          <button key={`b${p}`} type="button" aria-label={`Point ${p + 1}`} onClick={() => tap(p)} disabled={!myTurn} className="absolute h-[13%] w-[13%] -translate-x-1/2 -translate-y-1/2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#ffd65a]" style={at(p)} />
        ))}
      </div>

      {status && <p className={`mt-3 rounded-[16px] px-4 py-3 text-center text-[14.5px] font-semibold ${pend ? "bg-[#fff1c9] text-[#7a5200]" : myTurn ? "bg-[#f6ead8] text-[#6b3f17]" : "bg-[var(--sunk)] text-[var(--soft)]"}`}>{status}</p>}
      {!done && pend && <button type="button" onClick={() => setPend(null)} className="press mt-1.5 w-full text-[13px] font-medium text-[var(--soft)]">Undo that move</button>}
      {!done && s.hand[0] + s.hand[1] === 0 && s.quiet >= DRAW_AFTER - 20 && <p className="mt-2 text-center text-[12.5px] text-[var(--faint)]">{DRAW_AFTER - s.quiet} moves left without a capture before it&apos;s a draw</p>}

      {done && <button type="button" onClick={onRematch} disabled={busy} className="btn btn-primary mt-4 w-full disabled:opacity-50" style={{ background: "#7a4a20" }}>{won ? "Play again 🔁" : "Rematch: get your revenge 🔁"}</button>}

      <div className="mt-4 flex items-center justify-center gap-5 text-[13px] font-medium text-[var(--soft)]">
        <button type="button" onClick={() => sound.setOn(!sound.on)} className="press">{sound.on ? "🔊 Sound on" : "🔇 Sound off"}</button>
        <button type="button" onClick={() => setRules(!rules)} className="press">📖 How to play</button>
        {!done && mine >= 0 && <button type="button" onClick={() => { if (sure) { setSure(false); onResign(); } else setSure(true); }} onBlur={() => setSure(false)} className={`press ${sure ? "text-[#c0392b]" : ""}`}>{sure ? "Tap again to give up" : "🏳️ Give up"}</button>}
      </div>
      {rules && (
        <div className="mt-3 rounded-[18px] bg-white px-4 py-3.5 text-[13.5px] leading-relaxed text-[var(--soft)] ring-1 ring-[var(--line)]">
          <p><b className="text-[var(--ink)]">1. Place.</b> Take turns putting your 9 pieces on any empty point.</p>
          <p className="mt-1"><b className="text-[var(--ink)]">2. Slide.</b> Then move one piece a turn along a line to the next empty point.</p>
          <p className="mt-1"><b className="text-[var(--ink)]">Mill!</b> Three in a row on a line lets you take one of theirs. Pieces in a mill are safe, unless all of theirs are in mills.</p>
          <p className="mt-1"><b className="text-[var(--ink)]">Win</b> when they&apos;re down to 2 pieces or can&apos;t move. {DRAW_AFTER} moves without a capture is a draw.</p>
          <p className="mt-1">Tip: open a mill and close it again to take a piece every other turn.</p>
        </div>
      )}
    </div>
  );
}
