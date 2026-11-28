"use client";

import { AnimatePresence, motion } from "framer-motion";
import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { spring } from "./ui";

const MINE = process.env.NEXT_PUBLIC_BUILD;

async function newer() {
  try {
    const r = await fetch(`/api/version?t=${Date.now()}`, { cache: "no-store" });
    const { build } = (await r.json()) as { build?: string };
    return Boolean(build && MINE && build !== MINE);
  } catch {
    return false;
  }
}

/**
 * Keeps an installed FamCircle current. Phones keep a Home Screen app in
 * memory for days, so it checks whenever it's opened: if a newer version is
 * live, it reloads then, before you've started anything. If one lands while
 * you're using it, a small "Update" pill waits for a tap instead, so a
 * voice note or a half-written post is never thrown away.
 */
export function Updater() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    const check = async (comingBack: boolean) => {
      if (!(await newer()) || !on) return;
      navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
      // Never more than one automatic reload a minute, whatever the server says.
      let last = 0;
      try { last = Number(sessionStorage.getItem("sf_reloaded") ?? 0); } catch {}
      if (comingBack && Date.now() - last > 60_000) {
        try { sessionStorage.setItem("sf_reloaded", String(Date.now())); } catch {}
        window.location.reload();
      } else setReady(true);
    };
    check(true);
    const onShow = () => { if (document.visibilityState === "visible") check(true); };
    document.addEventListener("visibilitychange", onShow);
    const t = window.setInterval(() => check(false), 5 * 60_000);
    return () => { on = false; document.removeEventListener("visibilitychange", onShow); window.clearInterval(t); };
  }, []);
  return (
    <AnimatePresence>
      {ready && (
        <motion.button
          type="button"
          onClick={() => window.location.reload()}
          initial={{ y: -60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -60, opacity: 0 }}
          transition={spring}
          className="absolute left-1/2 top-[max(env(safe-area-inset-top),12px)] z-[80] flex -translate-x-1/2 items-center gap-2 rounded-full bg-[var(--brand)] px-4 py-2.5 text-[14.5px] font-semibold text-white shadow-[0_10px_28px_-10px_rgba(29,90,69,.8)]"
        >
          <RefreshCw size={16} />New version · tap to update
        </motion.button>
      )}
    </AnimatePresence>
  );
}
