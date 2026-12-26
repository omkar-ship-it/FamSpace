"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

export const spring = { type: "spring", stiffness: 420, damping: 36 } as const;

export function Avatar({ p, size = 44, ring = 0, className = "" }: { p: { name: string | null; photoUrl: string | null; hue: number }; size?: number; ring?: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  // Letters only: half an emoji makes a "?" box ("Elephant 🐘" is "E", not "E?").
  const words = (p.name ?? "?").trim().split(/\s+/);
  const initials = words.map((w) => Array.from(w).find((ch) => /[\p{L}\p{N}]/u.test(ch))).filter(Boolean).slice(0, 2).join("").toUpperCase() || Array.from(p.name ?? "?")[0];
  return (
    <span
      className={`relative inline-grid flex-none place-items-center overflow-hidden rounded-full font-semibold text-white ${className}`}
      style={{ width: size, height: size, background: `hsl(${p.hue} 42% 46%)`, fontSize: size * 0.38, boxShadow: ring ? `0 0 0 ${ring}px #fff` : undefined }}
      aria-hidden="true"
    >
      {p.photoUrl && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.photoUrl} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} />
      ) : (
        initials
      )}
    </span>
  );
}

/** A bottom sheet, sized to the app frame. */
/** `full`: covers the whole screen (games), content stretched to fill it. */
export function Sheet({ open, onClose, title, children, full = false, action }: { open: boolean; onClose: () => void; title?: string; children: React.ReactNode; wide?: boolean; full?: boolean; action?: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center" initial={{ opacity: 1 }} exit={{ opacity: 1 }}>
          <motion.button type="button" aria-label="Close" className="absolute inset-0 bg-[#16201b]/40 backdrop-blur-[2px]" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div
            role="dialog"
            aria-label={title}
            className={`relative flex w-full flex-col overflow-hidden bg-[var(--bg)] pb-[env(safe-area-inset-bottom)] shadow-2xl ${full ? "h-full max-h-full pt-[env(safe-area-inset-top)] sm:max-w-[640px] sm:rounded-t-[28px]" : "max-h-[92%] rounded-t-[28px]"}`}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={spring}
            drag={full ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => (i.offset.y > 110 || i.velocity.y > 600) && onClose()}
          >
            <div className="mx-auto mt-2.5 h-1.5 w-10 flex-none rounded-full bg-[var(--line)]" />
            {title && (
              <div className="flex flex-none items-center justify-between px-5 pb-1 pt-3">
                <h2 className="text-[19px] font-semibold tracking-[-0.01em]">{title}</h2>
                <span className="flex items-center gap-2">{action}<button type="button" onClick={onClose} aria-label="Close" className="press grid h-9 w-9 place-items-center rounded-full bg-[var(--sunk)]"><X size={18} /></button></span>
              </div>
            )}
            <div className={`scroll min-h-0 flex-1 px-5 pb-6 pt-2 ${full ? "flex flex-col" : ""}`}>{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function Toasts({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = useState<{ id: number; text: string } | null>(null);
  const say = useCallback((text: string) => setMsg({ id: Date.now(), text }), []);
  useEffect(() => {
    if (!msg) return;
    const t = window.setTimeout(() => setMsg(null), 2600);
    return () => window.clearTimeout(t);
  }, [msg]);
  return (
    <ToastCtx.Provider value={say}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-[max(env(safe-area-inset-top),14px)] z-[70] flex items-start justify-center px-4">
        <AnimatePresence>
          {msg && (
            <motion.div key={msg.id} role="status" className="rounded-full bg-[var(--ink)] px-5 py-3 text-[15px] font-medium text-white shadow-lg" initial={{ opacity: 0, y: -16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }} transition={spring}>
              {msg.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

export function Spinner({ size = 20, light = false }: { size?: number; light?: boolean }) {
  return <span className="inline-block animate-spin rounded-full border-2" style={{ width: size, height: size, borderColor: light ? "rgba(255,255,255,.35)" : "var(--line)", borderTopColor: light ? "#fff" : "var(--brand)" }} />;
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="relative h-[30px] w-[50px] flex-none rounded-full transition-colors" style={{ background: on ? "var(--brand)" : "var(--line)" }}>
      <motion.span className="absolute top-[3px] h-6 w-6 rounded-full bg-white shadow" animate={{ left: on ? 23 : 3 }} transition={spring} />
    </button>
  );
}

export const PLACE_ICON: Record<string, string> = { home: "🏠", school: "🎒", work: "💼", gym: "🏋️", other: "📍" };
