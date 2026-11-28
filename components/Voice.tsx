"use client";

import { motion } from "framer-motion";
import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export const MAX_SECONDS = 120;
const BARS = 40;

/** The first container format this browser can record that iPhones and Android phones can both play. */
function pickType() {
  if (typeof MediaRecorder === "undefined") return null;
  for (const t of ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}

export const canRecord = () => typeof window !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined";

export type Recording = { blob: Blob; seconds: number; peaks: string };

/** Squeeze a run of loudness samples into a fixed number of bars, 0–100. */
function toBars(levels: number[], n = BARS) {
  if (!levels.length) return Array(n).fill(8);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i / n) * levels.length), b = Math.max(a + 1, Math.floor(((i + 1) / n) * levels.length));
    out.push(Math.max(...levels.slice(a, b)));
  }
  const top = Math.max(...out, 0.02);
  return out.map((v) => Math.max(8, Math.round((v / top) * 100)));
}

/**
 * Tap to record, tap to send. Holding a button for a whole message is hard
 * one-handed on a phone, so the mic is a toggle, with a visible way out.
 */
export function useRecorder(onError: (msg: string) => void) {
  const [recording, setRecording] = useState(false);
  /** Between the tap and the microphone actually opening (the permission prompt, the first time). */
  const [preparing, setPreparing] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [live, setLive] = useState<number[]>([]);
  const parts = useRef<{ rec: MediaRecorder; stream: MediaStream; ctx: AudioContext; chunks: Blob[]; levels: number[]; started: number; timer: number; done?: (r: Recording | null) => void } | null>(null);

  const cleanup = useCallback(() => {
    const p = parts.current;
    if (!p) return;
    window.clearInterval(p.timer);
    p.stream.getTracks().forEach((t) => t.stop());
    p.ctx.close().catch(() => {});
    parts.current = null;
    setRecording(false);
  }, []);

  const finish = useCallback((keep: boolean) => new Promise<Recording | null>((resolve) => {
    const p = parts.current;
    if (!p) return resolve(null);
    p.done = (r) => resolve(keep ? r : null);
    if (p.rec.state !== "inactive") p.rec.stop();
    else p.done(null);
  }), []);

  const start = useCallback(async () => {
    if (!canRecord()) { onError("This browser can't record voice notes."); return; }
    const type = pickType();
    let stream: MediaStream;
    setPreparing(true);
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      setPreparing(false);
      onError("Allow the microphone for this site to send voice notes.");
      return;
    }
    setPreparing(false);
    const rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 48_000 } : undefined);
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    const p = { rec, stream, ctx, chunks: [] as Blob[], levels: [] as number[], started: Date.now(), timer: 0, done: undefined as ((r: Recording | null) => void) | undefined };
    parts.current = p;
    rec.ondataavailable = (e) => e.data.size && p.chunks.push(e.data);
    rec.onstop = () => {
      const secs = Math.round((Date.now() - p.started) / 1000);
      const blob = new Blob(p.chunks, { type: (rec.mimeType || type || "audio/webm").split(";")[0] });
      const out = secs >= 1 && blob.size > 0 ? { blob, seconds: secs, peaks: toBars(p.levels).join(",") } : null;
      const done = p.done;
      cleanup();
      done?.(out);
    };
    p.timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const level = Math.sqrt(sum / buf.length);
      p.levels.push(level);
      setLive((l) => [...l.slice(-31), level]);
      const s = (Date.now() - p.started) / 1000;
      setSeconds(Math.floor(s));
      if (s >= MAX_SECONDS) rec.stop();
    }, 100);
    rec.start(250);
    navigator.vibrate?.(15);
    setSeconds(0);
    setLive([]);
    setRecording(true);
  }, [cleanup, onError]);

  useEffect(() => () => { const p = parts.current; if (p) { p.done = undefined; if (p.rec.state !== "inactive") p.rec.stop(); } }, []);

  return { recording, preparing, seconds, live, start, stop: () => finish(true), cancel: () => finish(false) };
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** While recording: a moving trace of your voice. */
export function LiveBars({ levels }: { levels: number[] }) {
  const top = Math.max(0.04, ...levels);
  return (
    <span className="flex h-7 min-w-0 flex-1 items-center justify-end gap-[3px] overflow-hidden">
      {Array.from({ length: 32 }, (_, i) => {
        const v = levels[levels.length - 32 + i] ?? 0;
        return <span key={i} className="w-[3px] flex-none rounded-full bg-[var(--sos)] transition-[height] duration-100" style={{ height: `${Math.max(12, (v / top) * 100)}%`, opacity: levels.length - 32 + i < 0 ? 0.25 : 1 }} />;
      })}
    </span>
  );
}

/** Only one voice note plays at a time. */
let playing: HTMLAudioElement | null = null;

export function VoiceNote({ src, seconds, peaks, mine = false }: { src: string; seconds: number | null; peaks: string | null; mine?: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [rate, setRate] = useState(1);
  const total = seconds ?? 0;
  const bars = (peaks ? peaks.split(",").map(Number) : Array(BARS).fill(30)).slice(0, BARS);
  const progress = total ? Math.min(1, at / total) : 0;

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) {
      if (playing && playing !== a) playing.pause();
      playing = a;
      a.playbackRate = rate;
      a.play().catch(() => {});
    } else a.pause();
  };
  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const a = audio.current;
    if (!a || !total) return;
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = Math.max(0, Math.min(total, ((e.clientX - r.left) / r.width) * total));
    setAt(a.currentTime);
    if (a.paused) toggle();
  };
  const speed = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (audio.current) audio.current.playbackRate = next;
  };

  return (
    <div className="mt-3 flex items-center gap-3 rounded-[20px] px-2.5 py-2" style={{ background: mine ? "var(--brand-soft)" : "var(--sunk)" }} onClick={(e) => e.stopPropagation()}>
      <audio ref={audio} src={src} preload="metadata" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); setAt(0); }} onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} />
      <motion.button type="button" whileTap={{ scale: 0.92 }} onClick={toggle} aria-label={on ? "Pause voice note" : "Play voice note"} className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[var(--brand)] text-white shadow-[0_4px_12px_-4px_rgba(29,90,69,.6)]">
        {on ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" className="ml-0.5" />}
      </motion.button>
      <div role="slider" aria-label="Position" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.round(at)} tabIndex={0} onClick={seek} className="flex h-9 min-w-0 flex-1 cursor-pointer items-center gap-[2.5px]">
        {bars.map((v, i) => (
          <span key={i} className="min-w-[2px] flex-1 rounded-full transition-colors duration-150" style={{ height: `${Math.max(14, v)}%`, background: i / bars.length < progress ? "var(--brand)" : "color-mix(in srgb, var(--brand) 28%, transparent)" }} />
        ))}
      </div>
      <span className="num w-9 flex-none text-right text-[13px] font-medium text-[var(--soft)]">{mmss(on || at ? at : total)}</span>
      <button type="button" onClick={speed} aria-label={`Speed ${rate}x`} className="num grid h-7 w-10 flex-none place-items-center rounded-full bg-white text-[12.5px] font-semibold text-[var(--brand-ink)]">{rate}×</button>
    </div>
  );
}
