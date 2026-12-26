"use client";

/**
 * 9 Men's Morris (Daadi): a wooden board, ivory and ebony pieces that slide
 * from point to point, a golden glow on every mill, and little wooden sounds.
 * Rules live in lib/morrisRules (the server checks every move with the same
 * code). Mirrors the app's src/components/games/Morris.tsx.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ADJ, DRAW_AFTER, MILLS, PIECES, POINTS, makesMill, movable, parseTurn, play, replay, slides, takeable, type MorrisState } from "@/lib/morrisRules";
import type { Played } from "@/lib/gameKinds";
import type { Person } from "../client";
import { Avatar } from "../ui";
import { Confetti } from "../Confetti";

const IVORY = "radial-gradient(circle at 34% 28%, #ffffff 0, #fbf5e6 28%, #e6d9bc 68%, #b9a684 100%)";
const EBONY = "radial-gradient(circle at 34% 28%, #8a8494 0, #3a3542 30%, #1b1820 72%, #08070a 100%)";
const skin = (who: number) => (who === 0 ? IVORY : EBONY);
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
    <span className="relative block flex-none overflow-hidden" style={{ width: size, height: size, borderRadius: size * 0.32, background: "linear-gradient(145deg,#e0a868,#a8672f)", boxShadow: `inset 0 -${size * 0.07}px 0 rgba(0,0,0,.2), inset 0 ${size * 0.05}px 0 rgba(255,255,255,.3)` }}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full">
        <g fill="none" stroke="#5b3517" strokeWidth="2.2" opacity=".85"><rect x="7" y="7" width="26" height="26" rx="1" /><rect x="14" y="14" width="12" height="12" rx="1" /><path d="M20 7v7M20 26v7M7 20h7M26 20h7" /></g>
      </svg>
      <span className="absolute rounded-full" style={{ width: size * 0.3, height: size * 0.3, left: size * 0.08, top: size * 0.08, background: IVORY, boxShadow: "0 1px 2px rgba(0,0,0,.4)" }} />
      <span className="absolute rounded-full" style={{ width: size * 0.3, height: size * 0.3, right: size * 0.08, bottom: size * 0.08, background: EBONY, boxShadow: "0 1px 2px rgba(0,0,0,.4)" }} />
    </span>
  );
}

/** Its square in the Games grid. */
export function MorrisTile({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press flex aspect-square min-w-0 flex-col justify-between overflow-hidden rounded-[22px] p-3 text-left text-white" style={{ background: "linear-gradient(145deg,#5a3418,#b8773d)" }}>
      <MorrisMark size={34} />
      <span className="block min-w-0">
        <span className="block truncate text-[14.5px] font-extrabold">9 Men&apos;s Morris</span>
        <span className="block truncate text-[11.5px] text-white/75">1 vs 1 · Daadi</span>
      </span>
    </button>
  );
}

/** The wooden board: engraved lines and sockets. */
function Wood() {
  const c = (v: number) => 50 + v * 100;
  const lines = MILLS.map((m) => [m[0], m[2]]);
  return (
    <svg viewBox="0 0 700 700" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="mw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e9b878" /><stop offset=".5" stopColor="#d29a5a" /><stop offset="1" stopColor="#b57a3e" /></linearGradient>
        <radialGradient id="ms" cx=".5" cy=".42" r=".6"><stop offset="0" stopColor="#3b2210" /><stop offset="1" stopColor="#6e4522" /></radialGradient>
      </defs>
      <rect width="700" height="700" rx="44" fill="url(#mw)" />
      <g fill="none" stroke="#fff3dd" strokeOpacity=".13" strokeWidth="3">
        {[90, 170, 260, 380, 470, 560, 640].map((y, i) => <path key={y} d={`M0 ${y} C 180 ${y + (i % 2 ? 18 : -14)}, 420 ${y + (i % 2 ? -16 : 20)}, 700 ${y + 6}`} />)}
      </g>
      <g strokeLinecap="round">
        {lines.map(([a, b], i) => <line key={`h${i}`} x1={c(POINTS[a][0])} y1={c(POINTS[a][1]) + 2} x2={c(POINTS[b][0])} y2={c(POINTS[b][1]) + 2} stroke="#f7dcae" strokeOpacity=".55" strokeWidth="7" />)}
        {lines.map(([a, b], i) => <line key={`l${i}`} x1={c(POINTS[a][0])} y1={c(POINTS[a][1])} x2={c(POINTS[b][0])} y2={c(POINTS[b][1])} stroke="#5e3716" strokeWidth="7" />)}
      </g>
      {POINTS.map(([x, y], i) => <circle key={i} cx={c(x)} cy={c(y)} r="15" fill="url(#ms)" stroke="#f7dcae" strokeOpacity=".45" strokeWidth="2" />)}
    </svg>
  );
}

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
  const targets = myTurn && !pend ? (placing ? board.flatMap((v, i) => (v === -1 ? [i] : [])) : sel !== null ? slides(board, sel) : []) : [];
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
        <span className="relative flex-none">{p ? <Avatar p={p} size={36} /> : null}<span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full ring-2 ring-white" style={{ background: skin(who) }} /></span>
        <span className="min-w-0">
          <span className="block truncate text-[13.5px] font-semibold">{id === me.id ? "You" : name(id)}</span>
          <span className="flex items-center gap-[3px]" aria-label={`${s.hand[who]} to place, ${onBoard(who)} on the board`}>
            {Array.from({ length: PIECES }, (_, i) => (
              <span key={i} className="h-[7px] w-[7px] rounded-full" style={{ background: i < s.hand[who] ? skin(who) : i < s.hand[who] + onBoard(who) ? "#c9a37a" : "transparent", boxShadow: i < s.hand[who] + onBoard(who) ? "0 0.5px 1px rgba(0,0,0,.35)" : "inset 0 0 0 1px rgba(90,52,24,.25)" }} />
            ))}
          </span>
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
      <div className="relative mx-auto mt-3 aspect-square w-full max-w-[460px] select-none rounded-[26px] shadow-[0_10px_28px_rgba(90,52,24,.28),inset_0_0_0_1px_rgba(0,0,0,.05)]">
        <Wood />
        {glow && (
          <svg viewBox="0 0 700 700" className="morris-glow pointer-events-none absolute inset-0 h-full w-full" key={glow.join() + m.turns.length + (pend ? "p" : "")} aria-hidden>
            <line x1={50 + POINTS[glow[0]][0] * 100} y1={50 + POINTS[glow[0]][1] * 100} x2={50 + POINTS[glow[2]][0] * 100} y2={50 + POINTS[glow[2]][1] * 100} stroke="#ffd65a" strokeWidth="22" strokeLinecap="round" opacity=".55" style={{ filter: "blur(6px)" }} />
            <line x1={50 + POINTS[glow[0]][0] * 100} y1={50 + POINTS[glow[0]][1] * 100} x2={50 + POINTS[glow[2]][0] * 100} y2={50 + POINTS[glow[2]][1] * 100} stroke="#ffe9a3" strokeWidth="7" strokeLinecap="round" />
          </svg>
        )}
        {last?.from !== null && last?.from !== undefined && <span className="pointer-events-none absolute h-[5%] w-[5%] -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[#fff3dd]/70" style={at(last.from)} />}
        {last?.take !== null && last?.take !== undefined && (
          <span key={`gone${m.turns.length}`} className="morris-poof pointer-events-none absolute h-[11%] w-[11%] rounded-full" style={{ ...at(last.take), background: skin(1 - last.by) }} />
        )}
        {targets.map((p) => <span key={`t${p}`} className="morris-target pointer-events-none absolute h-[6.5%] w-[6.5%] rounded-full" style={at(p)} />)}
        {board.map((v, p) => (v === -1 ? null : (
          <span
            key={`id${ids[p]}`}
            className={`morris-piece pointer-events-none absolute h-[11%] w-[11%] rounded-full ${ids[p] === m.turns.length - (sending ? 0 : 1) && (sending ? parseTurn(sending)?.kind : s.last?.kind) === "place" && !pend ? "morris-drop" : ""} ${pend && pend.from === null && pend.to === p ? "morris-drop" : ""} ${canTake.includes(p) ? "morris-wiggle" : ""}`}
            style={{ ...at(p), background: skin(v), "--lift": sel === p ? "1.14" : "1", boxShadow: sel === p ? "0 0 0 3px #ffd65a, 0 9px 14px rgba(40,20,5,.45), inset 0 -3px 5px rgba(0,0,0,.25)" : canTake.includes(p) ? "0 0 0 3px #ff5d5d, 0 3px 6px rgba(40,20,5,.4), inset 0 -3px 5px rgba(0,0,0,.25)" : glow?.includes(p) ? "0 0 0 3px #ffd65a, 0 0 16px 3px rgba(255,214,90,.75), inset 0 -3px 5px rgba(0,0,0,.25)" : last?.to === p ? "0 0 0 2.5px rgba(255,243,221,.85), 0 3px 6px rgba(40,20,5,.4), inset 0 -3px 5px rgba(0,0,0,.25)" : "0 3px 6px rgba(40,20,5,.4), inset 0 -3px 5px rgba(0,0,0,.25)" } as CSSProperties}
          >
            <span className="absolute inset-[22%] rounded-full" style={{ boxShadow: v === 0 ? "inset 0 0 0 1.5px rgba(150,120,80,.25)" : "inset 0 0 0 1.5px rgba(255,255,255,.08)" }} />
          </span>
        )))}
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
