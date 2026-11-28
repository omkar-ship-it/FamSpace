"use client";

import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";

/**
 * FamCircle is a phone app. On a phone it fills the screen; on a computer it
 * runs inside a phone-sized frame, with a code to open it on the phone it
 * was made for. `transform` on the frame makes it the containing block for
 * every `position: fixed` inside, so sheets and toasts stay in the frame.
 */
export function Frame({ children }: { children: React.ReactNode }) {
  const [url, setUrl] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setUrl(window.location.origin), []);
  return (
    <div className="sf-stage">
      <aside className="sf-aside" aria-hidden="true">
        <p className="flex items-center gap-2.5 text-[16px] font-semibold text-[var(--brand)]"><img src="/icon.svg" alt="" width={34} height={34} className="rounded-[10px]" />FamCircle</p> {/* eslint-disable-line @next/next/no-img-element */}
        <h2 className="mt-3 text-[34px] font-semibold leading-[1.08] tracking-[-0.035em]">Made for<br />your phone.</h2>
        <p className="mt-3 max-w-[280px] text-[16px] leading-relaxed text-[var(--soft)]">Scan with your phone camera to open FamCircle there, then add it to your Home Screen.</p>
        {url && (
          <div className="mt-7 inline-block rounded-[24px] bg-white p-4 shadow-[0_18px_40px_-24px_rgba(0,0,0,.35)]">
            <QRCodeSVG value={url} size={148} fgColor="#0f3b2c" bgColor="transparent" />
          </div>
        )}
      </aside>
      <div className="sf-phone">{children}</div>
    </div>
  );
}

type BeforeInstall = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BeforeInstall | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as BeforeInstall; });
}

/** Whether FamCircle can be installed here, and how. */
export function useInstall() {
  const [state, setState] = useState<{ can: "prompt" | "ios" | null; installed: boolean }>({ can: null, installed: false });
  useEffect(() => {
    const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const phone = window.matchMedia("(pointer: coarse)").matches;
    const read = () => setState({ installed, can: installed || !phone ? null : deferred ? "prompt" : ios ? "ios" : null });
    read();
    const t = window.setTimeout(read, 1500); // the browser's install event can arrive a moment late
    const onInstalled = () => setState({ installed: true, can: null });
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.clearTimeout(t); window.removeEventListener("appinstalled", onInstalled); };
  }, []);
  const install = async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const r = await deferred.userChoice;
    deferred = null;
    return r.outcome === "accepted";
  };
  return { ...state, install };
}
