"use client";
/**
 * The full-screen "You won!" moment, shared by every game. It opens once per
 * game the first time you see your win (remembered on this device), fires
 * confetti in waves (a big burst, two cannons from the bottom corners, a rain
 * from the top, then one more burst), and closes on a tap. The win card on the
 * game screen stays underneath. Mirrors the app's WinParty.
 */
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Confetti, ConfettiRain } from "../Confetti";
import { spring } from "../ui";

const KEY = "fc-won-party";
const seen = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } };
const remember = (id: string) => { try { localStorage.setItem(KEY, JSON.stringify([id, ...seen().filter((x) => x !== id)].slice(0, 60))); } catch { /* private mode */ } };

type Props = {
  gameId: string; won: boolean;
  /** Big picture in the middle (🏆, or 🐯/🐐 for the side you played). */
  emoji?: string;
  /** The game's two colours, for the background. */
  colors: [string, string];
  /** How you won, e.g. "You cracked Eswari's word in 4 guesses". */
  line: string;
  /** e.g. "Eswari owes you: ice cream". */
  stake?: string | null;
  again: { label: string; onClick: () => void }; busy?: boolean;
};

export function WinParty({ gameId, won, emoji = "🏆", colors, line, stake, again, busy }: Props) {
  const [open, setOpen] = useState(false);
  // Rendered into <body> (after the first open) so no moving sheet or card can trap the fixed overlay.
  const [shown, setShown] = useState(false);
  const [wave, setWave] = useState(0);
  useEffect(() => {
    if (!won || seen().includes(gameId)) return;
    const t = setTimeout(() => { remember(gameId); setShown(true); setOpen(true); setWave(1); navigator.vibrate?.([30, 60, 30, 60, 160]); }, 350);
    return () => clearTimeout(t);
  }, [won, gameId]);
  useEffect(() => {
    if (!open) return;
    const ts = [setTimeout(() => setWave(2), 900), setTimeout(() => setWave(3), 2300)];
    return () => ts.forEach(clearTimeout);
  }, [open]);
  const close = () => setOpen(false);

  if (!shown) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div role="dialog" aria-label="You won!" className="fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden px-6 text-center text-white"
          style={{ background: `radial-gradient(120% 80% at 50% 35%, ${colors[0]}, ${colors[1]} 60%, #1a1033)` }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} onClick={close}>
          {/* Slowly turning light rays behind the trophy. */}
          <div aria-hidden className="win-rays pointer-events-none absolute left-1/2 top-[38%] h-[160vmax] w-[160vmax]" />
          {wave >= 1 && <>
            <Confetti top="38%" count={90} power={1.5} />
            <Confetti top="100%" left="4%" angle={-62} spread={0.55} power={3.2} count={55} delay={0.1} />
            <Confetti top="100%" left="96%" angle={-118} spread={0.55} power={3.2} count={55} delay={0.1} />
          </>}
          {wave >= 2 && <ConfettiRain count={80} />}
          {wave >= 3 && <>
            <Confetti top="38%" count={70} power={1.3} />
            <Confetti top="100%" left="4%" angle={-62} spread={0.55} power={3} count={40} />
            <Confetti top="100%" left="96%" angle={-118} spread={0.55} power={3} count={40} />
          </>}

          <motion.p className="relative text-[120px] leading-none drop-shadow-[0_10px_30px_rgba(0,0,0,.35)]"
            initial={{ scale: 0.2, rotate: -25, y: 40 }} animate={{ scale: [0.2, 1.25, 1], rotate: [-25, 10, 0], y: 0 }} transition={{ duration: 0.7, ease: "easeOut" }}>
            <motion.span className="inline-block" animate={{ y: [0, -10, 0] }} transition={{ delay: 0.8, duration: 1.6, repeat: Infinity, ease: "easeInOut" }}>{emoji}</motion.span>
          </motion.p>
          <motion.p className="relative mt-4 text-[44px] font-black tracking-tight drop-shadow-[0_4px_12px_rgba(0,0,0,.3)]" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...spring, delay: 0.35 }}>
            You won! 🎉
          </motion.p>
          <motion.p className="relative mt-1.5 max-w-[320px] text-[17px] font-medium text-white/90" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }}>{line}</motion.p>
          {stake && <motion.p className="relative mt-4 rounded-full bg-white/20 px-4 py-2 text-[15px] font-semibold backdrop-blur" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...spring, delay: 0.75 }}>🎁 {stake}</motion.p>}
          <motion.div className="relative mt-8 flex w-full max-w-[320px] flex-col gap-2" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }}>
            <button type="button" disabled={busy} onClick={(e) => { e.stopPropagation(); close(); again.onClick(); }} className="press h-[54px] rounded-full bg-white text-[17px] font-bold disabled:opacity-60" style={{ color: colors[1] }}>{again.label}</button>
            <button type="button" onClick={(e) => { e.stopPropagation(); close(); }} className="press h-11 text-[15px] font-semibold text-white/85">See the board</button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
