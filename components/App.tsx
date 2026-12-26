"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bell, CalendarDays, ChevronDown, Gamepad2, HandHeart, LogOut, Map as MapIcon, MapPinOff, Phone, Sparkles, Users, Camera, Share, Check, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ago, first, prefetch, type Notice, type Person, upload, usePoll, useAreaName, type CircleState, type CircleSummary, type Me, type Member } from "./client";
import { Welcome, Profile, CircleSetup } from "./Auth";
import { MapTab } from "./MapTab";
import { Space } from "./Space";
import { gameWaiting, useGame } from "./Game";
import { GamesTab } from "./Games";
import { CircleTab } from "./CircleTab";
import { enablePush, isInstalled, isIos, pushState, useSharing, type Pos } from "./sharing";
import { Avatar, Sheet, Spinner, Toasts, spring, useToast } from "./ui";
import { Frame, useInstall } from "./Frame";
import { useInbox } from "./Inbox";
import { Updater } from "./Updater";
import { BuzzOverlay, LoveSheet } from "./Delight";
import { fromEmoji, gesture } from "@/lib/gestures";
import { CalendarTab, TodayStrip, type Plan } from "./Calendar";

type MeData = { me: Me | null; circles?: CircleSummary[]; testMode: boolean };
type Tab = "map" | "space" | "games" | "calendar" | "circle";

const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} },
};

export default function App({ joinCode }: { joinCode?: string }) {
  return <Frame><Toasts><Updater /><Root joinCode={joinCode} /></Toasts></Frame>;
}

function Root({ joinCode }: { joinCode?: string }) {
  const [data, setData] = useState<MeData | null>(null);
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState<string | null>(joinCode ?? null);
  const [joining, setJoining] = useState<{ name: string; emoji: string } | null>(null);

  const load = useCallback(async () => setData(await api<MeData>("/api/me").catch(() => ({ me: null, testMode: false }))), []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (joinCode) store.set("sf_join", joinCode);
    const c = joinCode ?? store.get("sf_join");
    if (!c) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCode(c);
    api<{ circle: { name: string; emoji: string } }>(`/api/circles/join?code=${c}`).then((r) => setJoining(r.circle)).catch(() => { store.set("sf_join", null); setCode(null); });
  }, [joinCode]);
  useEffect(() => { if (joinCode) window.history.replaceState(null, "", "/"); }, [joinCode]);
  // An invite for a circle you're already in has done its job: forget it, so it can't
  // come back as "not valid" later (say, after that circle is deleted).
  const inAlready = Boolean(joining && data?.circles?.some((c) => c.name === joining.name));
  useEffect(() => {
    if (!inAlready) return;
    store.set("sf_join", null);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCode(null);
    setJoining(null);
  }, [inAlready]);

  if (!data) return <div className="grid h-full place-items-center"><Spinner size={28} /></div>;
  if (!data.me) return <Welcome testMode={data.testMode} joining={joining} onDone={load} />;
  if (!data.me.name) return <Profile me={data.me} onDone={load} />;
  const alreadyIn = joining && data.circles?.some((c) => c.name === joining.name);
  if (!data.circles?.length || adding || (code && joining && !alreadyIn)) {
    return (
      <CircleSetup
        me={data.me}
        presetCode={code}
        startWithCode={store.get("sf_want_code") === "1"}
        onBack={data.circles?.length ? () => { setAdding(false); setCode(null); store.set("sf_join", null); } : undefined}
        onDone={(id) => { store.set("sf_circle", id); store.set("sf_join", null); store.set("sf_want_code", null); setCode(null); setAdding(false); load(); }}
      />
    );
  }
  return <Main me={data.me} circles={data.circles} reload={load} onAddCircle={() => setAdding(true)} />;
}

function CheckinSheet({ open, onClose, circleId, now, state, onDone }: { open: boolean; onClose: () => void; circleId: string; now: () => Promise<Pos | null>; state: CircleState; onDone: () => void }) {
  const [pos, setPos] = useState<Pos | null>(null);
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const say = useToast();
  const area = useAreaName(pos?.lat, pos?.lng);
  useEffect(() => {
    if (!open) return;
    let on = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocating(true);
    now().then((p) => { if (on) { setPos(p); setLocating(false); } });
    return () => { on = false; };
  }, [open, now]);
  const place = pos ? state.places.find((p) => Math.hypot((p.lat - pos.lat) * 111_000, (p.lng - pos.lng) * 111_000 * Math.cos((pos.lat * Math.PI) / 180)) <= p.radius) : null;
  const where = place?.name ?? area ?? null;
  const send = async () => {
    setBusy(true);
    try {
      await api(`/api/circles/${circleId}/posts`, { body: { kind: "checkin", text: note, photoUrl: photo, lat: pos?.lat, lng: pos?.lng, placeName: where } });
      navigator.vibrate?.(20);
      say(`${state.circle.name} knows you're okay`);
      setNote(""); setPhoto(null); onClose(); onDone();
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Check in">
      <div className="flex items-center gap-3 rounded-[20px] bg-white p-4">
        <span className="grid h-12 w-12 flex-none place-items-center rounded-full bg-[var(--brand-soft)] text-[var(--brand)]"><HandHeart size={23} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16.5px] font-semibold">Let everyone know you&apos;re okay</span>
          <span className="block truncate text-[14px] text-[var(--soft)]">{locating ? "Finding where you are…" : where ? `At ${where}` : pos ? "Your location is attached" : "Without a location"}</span>
        </span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {["Reached safely 🏠", "Leaving now", "Running a bit late", "All good here 👍", "Call me when free"].map((t) => (
          <button key={t} type="button" onClick={() => setNote(note === t ? "" : t)} className="press rounded-full px-4 py-2.5 text-[15px] font-medium" style={{ background: note === t ? "var(--brand)" : "var(--card)", color: note === t ? "#fff" : "var(--ink)" }}>{t}</button>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <input aria-label="Add a note" className="field" placeholder="Or say something…" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        <label className="press grid h-[52px] w-[52px] flex-none cursor-pointer place-items-center overflow-hidden rounded-[16px] bg-white">
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhoto(await upload(f).catch(() => null)); }} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <Camera size={20} className="text-[var(--brand)]" />}
        </label>
      </div>
      <button type="button" disabled={busy || locating} onClick={send} className="btn btn-primary mt-5 w-full">{busy ? <Spinner light /> : <>Send check-in</>}</button>
    </Sheet>
  );
}

function MeSheet({ open, onClose, me, reload, sharingStatus }: { open: boolean; onClose: () => void; me: Me; reload: () => void; sharingStatus: string }) {
  const say = useToast();
  const [name, setName] = useState(me.name ?? "");
  const [push, setPush] = useState(pushState);
  const [busy, setBusy] = useState(false);
  const paused = me.pausedUntil && new Date(me.pausedUntil) > new Date();
  const patch = async (b: Record<string, unknown>, msg?: string) => { await api("/api/me", { method: "PATCH", body: b }).catch(() => {}); reload(); if (msg) say(msg); };
  const untilMorning = () => { const d = new Date(); d.setDate(d.getDate() + (d.getHours() >= 8 ? 1 : 0)); d.setHours(8, 0, 0, 0); return Math.round((d.getTime() - Date.now()) / 60e3); };
  const turnOnPush = async () => {
    setBusy(true);
    const r = await enablePush().catch(() => "unsupported" as const);
    setPush(r === "on" ? "on" : r === "denied" ? "denied" : "unsupported");
    setBusy(false);
    if (r === "on") say("Alerts are on");
  };
  const signOut = async () => { await api("/api/auth/logout", { body: {} }); window.location.reload(); };
  const [deleting, setDeleting] = useState(false);
  const deleteAccount = async () => {
    setBusy(true);
    await api("/api/me", { method: "DELETE", body: { confirm: "DELETE" } }).then(() => window.location.reload()).catch((e) => { setBusy(false); say(e.message); });
  };
  return (
    <Sheet open={open} onClose={onClose} title="You">
      <div className="flex items-center gap-4 rounded-[22px] bg-white p-4">
        <label className="press relative cursor-pointer">
          <input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const url = await upload(f, 640).catch(() => null); if (url) patch({ photoUrl: url }, "Photo updated"); } }} />
          <Avatar p={me} size={64} />
          <span className="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 place-items-center rounded-full bg-[var(--ink)] text-white ring-[3px] ring-white"><Camera size={13} /></span>
        </label>
        <div className="min-w-0 flex-1">
          <input aria-label="Your name" className="w-full bg-transparent text-[20px] font-semibold outline-none" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== me.name && patch({ name }, "Name saved")} />
          <p className="num text-[14.5px] text-[var(--soft)]">{me.phone.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2")}</p>
        </div>
      </div>

      <h3 className="mb-2 mt-5 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Location</h3>
      <div className="rounded-[22px] bg-white p-4">
        <p className="flex items-center gap-2 text-[16px] font-semibold">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: paused ? "var(--warm)" : sharingStatus === "live" ? "var(--brand)" : "var(--line)" }} />
          {paused ? `Paused until ${new Date(me.pausedUntil!).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" })}` : sharingStatus === "live" ? "Sharing while FamCircle is open" : "Not sharing right now"}
        </p>
        <p className="mt-1 text-[14px] leading-snug text-[var(--soft)]">A website can only share where you are while it&apos;s open. Keep FamCircle open on trips that matter.</p>
        {paused ? (
          <button type="button" onClick={() => patch({ pauseMinutes: null }, "Sharing again")} className="btn btn-primary mt-4 w-full">Resume sharing</button>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => patch({ pauseMinutes: 60 }, "Paused for an hour")} className="btn btn-ghost text-[15px]"><MapPinOff size={17} />Pause 1 hour</button>
            <button type="button" onClick={() => patch({ pauseMinutes: untilMorning() }, "Paused until 8 am")} className="btn btn-ghost text-[15px]">Until 8 am</button>
          </div>
        )}
      </div>

      <h3 className="mb-2 mt-5 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Alerts</h3>
      <div className="rounded-[22px] bg-white p-4">
        {push === "on" ? (
          <>
            <p className="flex items-center gap-2 text-[16px] font-semibold text-[var(--brand)]"><Check size={19} />Alerts are on for this device</p>
            <p className="mt-1 text-[14px] leading-snug text-[var(--soft)]">You&apos;ll hear about SOS alerts, check-ins, arrivals and new posts.</p>
            <button type="button" disabled={busy} onClick={async () => { setBusy(true); await api("/api/push/test", { body: {} }).then(() => say("Test alert sent. Check your notifications.")).catch((e) => say(e.message)); setBusy(false); }} className="btn btn-ghost mt-3 w-full text-[15px]"><Bell size={17} />Send me a test alert</button>
          </>
        ) : isIos() && !isInstalled() ? (
          <>
            <p className="text-[16px] font-semibold">Add FamCircle to your Home Screen</p>
            <p className="mt-1 text-[14px] leading-snug text-[var(--soft)]">On iPhone, alerts work once FamCircle is on your Home Screen. Tap <Share size={14} className="inline" /> Share in Safari, then &ldquo;Add to Home Screen&rdquo;.</p>
          </>
        ) : push === "denied" ? (
          <p className="text-[14.5px] leading-snug text-[var(--soft)]">Notifications are blocked for this site. Allow them in your browser settings to hear about SOS alerts and arrivals.</p>
        ) : push === "unsupported" ? (
          <p className="text-[14.5px] leading-snug text-[var(--soft)]">This browser can&apos;t show alerts.</p>
        ) : (
          <>
            <p className="text-[14.5px] leading-snug text-[var(--soft)]">Hear about SOS alerts, arrivals and new moments, even when FamCircle is closed.</p>
            <button type="button" disabled={busy} onClick={turnOnPush} className="btn btn-primary mt-3 w-full"><Bell size={18} />{busy ? "Turning on…" : "Turn on alerts"}</button>
          </>
        )}
      </div>

      <button type="button" onClick={signOut} className="btn btn-ghost mt-6 w-full text-[var(--sos)]"><LogOut size={18} />Sign out</button>

      {deleting ? (
        <div className="mt-4 rounded-[22px] bg-[var(--sos-soft)] p-4">
          <p className="text-[16px] font-semibold">Delete your account?</p>
          <p className="mt-1 text-[14px] leading-snug text-[var(--soft)]">Your profile, location, posts, photos, voice notes, replies and plans are deleted for good. Your circles carry on without you. This can&apos;t be undone.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setDeleting(false)} className="btn btn-ghost bg-white text-[15px]">Keep it</button>
            <button type="button" disabled={busy} onClick={deleteAccount} className="btn bg-[var(--sos)] text-[15px] text-white">{busy ? "Deleting…" : "Delete forever"}</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setDeleting(true)} className="mt-2 w-full py-3 text-[14.5px] font-medium text-[var(--soft)]">Delete account</button>
      )}
      <p className="mt-3 flex justify-center gap-4 text-[13.5px] text-[var(--faint)]"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/support">Help</a></p>
    </Sheet>
  );
}

function SosBanner({ state, meId, onSee, onResolve }: { state: CircleState; meId: string; onSee: (id: string) => void; onResolve: () => void }) {
  const sos = state.sos!;
  const who = state.members.find((m) => m.id === sos.by);
  const area = useAreaName(sos.lat, sos.lng);
  if (sos.by === meId) return null;
  return (
    <motion.div initial={{ y: -80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -80, opacity: 0 }} transition={spring} className="absolute inset-x-3 top-[max(env(safe-area-inset-top),10px)] z-40 mx-auto max-w-[560px] rounded-[24px] bg-[var(--sos)] p-4 text-white shadow-[0_16px_40px_-12px_rgba(224,69,63,.7)]">
      <div className="flex items-center gap-3">
        {who && <span className="sos-pulse rounded-full"><Avatar p={who} size={46} ring={2} /></span>}
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-bold">{first(sos.name)} needs help</p>
          <p className="truncate text-[14px] text-white/85">{area ? `Near ${area} · ` : ""}{ago(sos.at)}</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <button type="button" onClick={() => onSee(sos.by)} className="press rounded-full bg-white py-2.5 text-[14.5px] font-semibold text-[var(--sos)]">See where</button>
        {who && <a href={`tel:${who.phone}`} className="press flex items-center justify-center gap-1.5 rounded-full bg-white/20 py-2.5 text-[14.5px] font-semibold"><Phone size={15} />Call</a>}
        <button type="button" onClick={onResolve} className="press rounded-full bg-white/20 py-2.5 text-[14.5px] font-semibold">They&apos;re safe</button>
      </div>
    </motion.div>
  );
}

function MySos({ state, onResolve }: { state: CircleState; onResolve: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[var(--sos)] px-8 text-center text-white">
      <span className="sos-pulse grid h-28 w-28 place-items-center rounded-full bg-white/15 text-[44px] font-bold">SOS</span>
      <h1 className="mt-8 text-[30px] font-bold leading-tight tracking-[-0.02em]">{state.circle.name} has been told</h1>
      <p className="mt-3 max-w-[340px] text-[17px] leading-snug text-white/90">Everyone in your circle got an alert with where you are. Keep FamCircle open so they can follow you live.</p>
      <a href="tel:112" className="press mt-10 flex min-h-[56px] w-full max-w-[340px] items-center justify-center gap-2 rounded-full bg-white text-[18px] font-bold text-[var(--sos)]"><Phone size={20} />Call 112</a>
      <button type="button" disabled={busy} onClick={async () => { setBusy(true); await onResolve(); setBusy(false); }} className="press mt-3 min-h-[56px] w-full max-w-[340px] rounded-full bg-white/15 text-[17px] font-semibold">{busy ? "…" : "I'm safe now"}</button>
    </motion.div>
  );
}

/**
 * "Turn on alerts". An SOS nobody hears is worth nothing, so this stays
 * until alerts are on or it's dismissed. On iPhone it waits until FamCircle
 * is on the Home Screen, because Safari only allows alerts there.
 */
function AlertsNotice() {
  const say = useToast();
  const [state, setState] = useState(pushState);
  const [gone, setGone] = useState(() => store.get("sf_alerts_seen") === "1");
  const [busy, setBusy] = useState(false);
  if (gone || state !== "off" || (isIos() && !isInstalled())) return null;
  const on = async () => {
    setBusy(true);
    const r = await enablePush().catch(() => "unsupported" as const);
    setBusy(false);
    setState(r === "on" ? "on" : r === "denied" ? "denied" : "unsupported");
    if (r === "on") say("Alerts are on");
    else if (r === "denied") say("Alerts are blocked in your browser settings");
  };
  return (
    <div className="mx-2 mb-2 mt-1 flex items-center gap-3 rounded-[18px] bg-[var(--ink)] p-3.5 text-white">
      <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-white/12"><Bell size={19} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] font-semibold">Turn on alerts</span>
        <span className="block text-[13.5px] leading-snug text-white/70">SOS, check-ins and new posts, even when FamCircle is closed</span>
      </span>
      <span className="flex flex-none flex-col items-end gap-1">
        <button type="button" disabled={busy} onClick={on} className="press rounded-full bg-white px-4 py-2 text-[14px] font-semibold text-[var(--ink)]">{busy ? "…" : "Turn on"}</button>
        <button type="button" onClick={() => { store.set("sf_alerts_seen", "1"); setGone(true); }} className="text-[12.5px] text-white/60">Not now</button>
      </span>
    </div>
  );
}

/** "Add FamCircle to your Home Screen": once, on phones, until it's installed or dismissed. */
function InstallNotice() {
  const inst = useInstall();
  const [gone, setGone] = useState(() => store.get("sf_install_seen") === "1");
  const [howIos, setHowIos] = useState(false);
  const say = useToast();
  if (gone || !inst.can) return null;
  const close = () => { store.set("sf_install_seen", "1"); setGone(true); };
  return (
    <div className="mx-2 mb-2 mt-1 rounded-[18px] bg-white p-3.5">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="h-10 w-10 flex-none rounded-[12px]" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15.5px] font-semibold">Put FamCircle on your Home Screen</span>
          <span className="block text-[13.5px] leading-snug text-[var(--soft)]">Opens like an app, and alerts can reach you</span>
        </span>
        <button type="button" aria-label="Not now" onClick={close} className="press grid h-8 w-8 flex-none place-items-center rounded-full text-[var(--faint)]">✕</button>
      </div>
      {howIos ? (
        <p className="mt-3 rounded-[14px] bg-[var(--sunk)] px-3.5 py-2.5 text-[14px] leading-snug">In Safari, tap <Share size={14} className="mb-0.5 inline" /> <b>Share</b>, then <b>Add to Home Screen</b>.</p>
      ) : (
        <button type="button" onClick={async () => { if (inst.can === "ios") setHowIos(true); else if (await inst.install()) { say("FamCircle is on your Home Screen"); close(); } }} className="btn btn-primary mt-3 min-h-[44px] w-full text-[15px]">Add to Home Screen</button>
      )}
    </div>
  );
}

function Main({ me, circles, reload, onAddCircle }: { me: Me; circles: CircleSummary[]; reload: () => void; onAddCircle: () => void }) {
  const say = useToast();
  const [cid, setCid] = useState<string>(() => {
    const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("c") : null;
    const saved = store.get("sf_circle");
    return [q, saved].find((x) => x && circles.some((c) => c.id === x)) ?? circles[0].id;
  });
  const [tab, setTab] = useState<Tab>(() => { const t = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("tab") : null; return t === "space" || t === "calendar" || t === "games" ? t : "map"; });
  const [focusEvent, setFocusEvent] = useState<string | null>(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("event") : null));
  const [preset, setPreset] = useState<{ unlock: Date; text: string; n: number } | null>(null);
  const [sheet, setSheet] = useState<"me" | "checkin" | "switch" | null>(() => (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("checkin") ? "checkin" : null));
  const [focus, setFocus] = useState<string | null>(null);
  const [focusPost, setFocusPost] = useState<string | null>(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("post") : null));
  const [postKey, setPostKey] = useState(0);
  const [focusGame, setFocusGame] = useState<string | null>(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("game") : null));

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (!circles.some((c) => c.id === cid)) setCid(circles[0].id); }, [circles, cid]);
  useEffect(() => { store.set("sf_circle", cid); }, [cid]);

  const current = circles.find((c) => c.id === cid) ?? circles[0];
  const { data: state, refresh } = usePoll<CircleState>(`/api/circles/${current.id}`, 8000);
  /** Where a notification leads: the right circle, then the post, the check-in, or the person on the map. */
  const goTo = (n: Notice) => {
    const u = new URL(n.url ?? "/", window.location.origin);
    const c = u.searchParams.get("c") ?? n.circleId;
    if (c && circles.some((x) => x.id === c)) setCid(c);
    if (u.searchParams.get("checkin")) { setTab("map"); setSheet("checkin"); return; }
    if (u.searchParams.get("tab") === "calendar") { setTab("calendar"); setFocusEvent(u.searchParams.get("event")); return; }
    if (n.postId && n.kind !== "sos" && n.kind !== "safe") { setTab("space"); setFocusPost(n.postId); return; }
    if (u.searchParams.get("tab") === "space") { setTab("space"); return; }
    if (u.searchParams.get("tab") === "games") { setTab("games"); setFocusGame(u.searchParams.get("game")); return; }
    setTab("map");
    if (n.actor) setFocus(n.actor.id);
  };
  type Buzz = { person: Person; circleId: string | null; gesture: string; text: string | null };
  const [buzzFrom, setBuzzFrom] = useState<Buzz | null>(null);
  const [loveTo, setLoveTo] = useState<{ person: Person; circleId: string } | null>(null);
  const lastBuzz = useRef<{ key: string; at: number } | null>(null);
  const buzzOpen = useRef(false);
  useEffect(() => { buzzOpen.current = buzzFrom !== null; }, [buzzFrom]);
  /** Show a buzz once, however it arrives (worker hand-off, inbox check, or a tapped notification). */
  /** `asked`: someone tapped it (the bell), so show it even if it showed before. */
  const showBuzz = (person: Person, url: string | null, circleId: string | null, asked = false) => {
    const q = new URL(url ?? "/", window.location.origin).searchParams;
    // Newer alerts name the gesture; older ones only carry an emoji.
    const g = q.get("g") ? gesture(q.get("g")) : fromEmoji(q.get("e")), text = q.get("m");
    const key = `${person.id}|${g.id}|${text ?? ""}`;
    // A tap shows it again, unless that very gesture is on screen right now (two triggers at once).
    if (lastBuzz.current && lastBuzz.current.key === key && (asked ? buzzOpen.current : Date.now() - lastBuzz.current.at < 60_000)) return;
    lastBuzz.current = { key, at: Date.now() };
    buzzOpen.current = true;
    setBuzzFrom({ person, circleId, gesture: g.id, text });
  };
  const onBuzzIn = (n: Notice) => { if (n.actor) showBuzz(n.actor, n.url, n.circleId); };
  // Tapping a gesture in the bell opens its full-screen moment (anything else goes where it points).
  const openNotice = (n: Notice) => { if (n.kind === "buzz" && n.actor) showBuzz(n.actor, n.url, n.circleId, true); else goTo(n); };
  const inbox = useInbox(me.id, openNotice, onBuzzIn);
  const { data: planData, refresh: refreshPlans } = usePoll<{ plans: Plan[] }>(`/api/circles/${current.id}/events`, tab === "calendar" ? 15_000 : 60_000);
  /** Feels instant: say it's sent straight away, send in the background. */
  const buzz = (to: { id: string; name: string | null }, circleId = current.id, gid = "love", text = "") => {
    const g = gesture(gid);
    navigator.vibrate?.([60, 80, 120]);
    say(g.id === "love" && !text ? `${first(to.name)} will feel it ❤️` : `Sent to ${first(to.name)} ${g.emoji}`);
    api<{ again?: boolean }>(`/api/circles/${circleId}/buzz`, { body: { userId: to.id, gesture: g.id, emoji: g.emoji, text } })
      .then((r) => { if (r.again) say(`You just sent ${first(to.name)} that. Give it a moment ${g.emoji}`); })
      .catch((e) => say(e.message));
  };
  // The worker hands over alerts the moment they land, so the app reacts without waiting for its next check.
  const membersRef = useRef<Member[]>([]);
  useEffect(() => { membersRef.current = state?.members ?? []; }, [state?.members]);
  const refreshInbox = inbox.refresh;
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type !== "push") return;
      refreshInbox();
      const url = String(e.data.payload?.url ?? "");
      const from = new URL(url || "/", window.location.origin).searchParams.get("buzz");
      const m = from ? membersRef.current.find((x) => x.id === from) : null;
      if (m) showBuzz(m, url, null);
    };
    sw.addEventListener("message", onMsg);
    return () => sw.removeEventListener("message", onMsg);
  });
  // Opened from a notification: show who's thinking of you, then tidy the address bar.
  const members = state?.members;
  useEffect(() => {
    if (!members) return;
    const from = new URLSearchParams(window.location.search).get("buzz");
    const m = from ? members.find((x) => x.id === from) : null;
    if (m) showBuzz(m, window.location.href, null);
    if (window.location.search) window.history.replaceState(null, "", "/");
  }, [members]);
  // Load the Space feed in the background while the map is up, so the tab opens already filled.
  useEffect(() => { prefetch(`/api/circles/${current.id}/posts`); }, [current.id]);
  const [firing, setFiring] = useState(false);
  const mySos = state?.sos?.by === me.id || firing;
  const paused = Boolean(me.pausedUntil && new Date(me.pausedUntil) > new Date());
  const share = useSharing(circles.some((c) => c.sharing) && !paused, mySos);
  useEffect(() => { const t = window.setInterval(reload, 30_000); return () => window.clearInterval(t); }, [reload]);
  // The worker is what makes FamCircle installable and lets alerts arrive while it's closed.
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    // Alerts already allowed: make sure this device's subscription is on file (it can lapse).
    if (pushState() === "on") enablePush().catch(() => {});
    const clear = () => { if (document.visibilityState === "visible") (navigator as Navigator & { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => {}); };
    clear();
    document.addEventListener("visibilitychange", clear);
    return () => document.removeEventListener("visibilitychange", clear);
  }, []);

  const unreadElsewhere = circles.filter((c) => c.id !== current.id).reduce((n, c) => n + c.unread, 0);
  const unreadHere = tab === "space" ? 0 : current.unread;
  const { data: game } = useGame(current.id);
  const gameDot = tab !== "games" && gameWaiting(game) ? 1 : 0;

  const sos = async () => {
    setFiring(true);
    // Raise the alarm first with whatever we know, then follow up with a fresh fix.
    await api(`/api/circles/${current.id}/sos`, { body: { lat: share.pos?.lat, lng: share.pos?.lng } }).catch((e) => say(e.message));
    await refresh();
    setFiring(false);
    const p = await share.now();
    if (p) await api(`/api/circles/${current.id}/sos`, { body: { lat: p.lat, lng: p.lng } }).catch(() => {});
  };
  const resolve = async () => { setFiring(false); if (state?.sos) { await api(`/api/posts/${state.sos.id}/resolve`, { body: {} }).catch(() => {}); refresh(); setPostKey((k) => k + 1); } };
  const nudge = async (m: Member) => { await api(`/api/circles/${current.id}/nudge`, { body: { userId: m.id } }).then(() => say(`Asked ${first(m.name)}`)).catch((e) => say(e.message)); };
  const meMember = useMemo(() => ({ id: me.id, name: me.name, photoUrl: me.photoUrl, hue: me.hue }), [me]);

  if (!state) return <div className="grid h-full place-items-center"><Spinner size={28} /></div>;

  return (
    <div className="fixed inset-0 flex flex-col bg-[var(--bg)]">
      <main className="relative min-h-0 flex-1">
        <AnimatePresence>{state.sos && state.sos.by !== me.id && <SosBanner key="sos" state={state} meId={me.id} onSee={(id) => { setTab("map"); setFocus(id); }} onResolve={resolve} />}</AnimatePresence>
        <div className="h-full" hidden={tab !== "map"}>
          <MapTab onSharing={async (v) => { await api(`/api/circles/${current.id}/me`, { method: "PATCH", body: { sharing: v } }); await refresh(); reload(); }} state={state} meId={me.id} myPos={share.pos} share={share.status} onShare={share.start} onCheckin={() => setSheet("checkin")} onSos={sos} onNudge={nudge} focus={focus} onFocused={() => setFocus(null)} onSwitch={() => setSheet("switch")} onBuzz={(m) => buzz(m)} onLove={(m) => setLoveTo({ person: m, circleId: current.id })} notice={<><AlertsNotice /><InstallNotice /><TodayStrip plans={planData?.plans ?? null} onOpen={() => setTab("calendar")} /></>} />
          <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between px-4 pt-[max(env(safe-area-inset-top),14px)]">
            <button type="button" onClick={() => setSheet("switch")} className="press pointer-events-auto flex min-h-[46px] items-center gap-2 rounded-full bg-white/95 pl-3 pr-3.5 text-[16px] font-semibold shadow-[0_8px_24px_-10px_rgba(0,0,0,.35)] backdrop-blur" style={{ visibility: state.sos && !mySos ? "hidden" : "visible" }}>
              <span className="text-[20px]">{state.circle.emoji}</span><span className="max-w-[46vw] truncate">{state.circle.name}</span><ChevronDown size={17} className="text-[var(--soft)]" />
              {unreadElsewhere > 0 && <span className="h-2 w-2 rounded-full bg-[var(--warm)]" />}
            </button>
            <span className="pointer-events-auto flex items-center gap-2" style={{ visibility: state.sos && !mySos ? "hidden" : "visible" }}>
              {inbox.bell(true)}
              <button type="button" aria-label="You" onClick={() => setSheet("me")} className="press rounded-full shadow-[0_8px_24px_-10px_rgba(0,0,0,.35)]"><Avatar p={me} size={46} ring={3} /></button>
            </span>
          </div>
        </div>
        {tab === "games" && <GamesTab state={state} me={meMember} bell={inbox.bell()} focusGame={focusGame} onFocused={() => setFocusGame(null)} />}
        {tab === "space" && <Space onGames={() => setTab("games")} preset={preset} onPresetUsed={() => setPreset(null)} onCheckin={() => setSheet("checkin")} state={state} me={meMember} refreshKey={postKey} bell={inbox.bell()} focusPost={focusPost} onFocused={() => setFocusPost(null)} />}
        {tab === "calendar" && (
          <CalendarTab
            state={state}
            me={meMember}
            plans={planData?.plans ?? null}
            refresh={refreshPlans}
            bell={inbox.bell()}
            focusEvent={focusEvent}
            onFocused={() => setFocusEvent(null)}
            onSurprise={(when, plan) => {
              // All-day: open at 8 in the morning of the day; if that's already gone, in five minutes.
              const at = new Date(when);
              if (plan.allDay) at.setHours(8, 0, 0, 0);
              const unlock = at.getTime() > Date.now() + 120_000 ? at : new Date(Date.now() + 5 * 60_000);
              setPreset({ unlock, text: `${plan.emoji} `, n: Date.now() });
              setTab("space");
            }}
          />
        )}
        {tab === "circle" && <CircleTab bell={inbox.bell()} state={state} meId={me.id} circles={circles} myPos={share.pos} onRefresh={() => { refresh(); reload(); }} onSwitch={(id) => { setCid(id); }} onAddCircle={onAddCircle} onLeft={() => { store.set("sf_circle", null); reload(); }} />}
      </main>

      <nav className="relative z-30 flex flex-none justify-center border-t border-[var(--line)] bg-[var(--bg)]/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-1.5 backdrop-blur">
        <div className="flex w-full max-w-[460px]">
          {([["map", "Map", MapIcon, 0], ["space", "Space", Sparkles, unreadHere], ["games", "Games", Gamepad2, gameDot], ["calendar", "Calendar", CalendarDays, 0], ["circle", "Circle", Users, 0]] as const).map(([t, label, Icon, n]) => (
            <button key={t} type="button" onClick={() => { setTab(t); if (t === "space") reload(); if (t === "calendar") refreshPlans(); }} aria-current={tab === t ? "page" : undefined} aria-label={n ? `${label}, ${n} new` : label} className="press relative flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 text-[12.5px] font-semibold" style={{ color: tab === t ? "var(--brand)" : "var(--faint)" }}>
              <span className="relative grid h-8 w-14 place-items-center rounded-full transition-colors" style={{ background: tab === t ? "var(--brand-soft)" : "transparent" }}>
                <Icon size={21} strokeWidth={tab === t ? 2.4 : 2} />
                {n > 0 && <span className="num absolute right-2 top-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[var(--warm)] px-1 text-[11px] font-bold text-white">{n}</span>}
              </span>
              {label}
            </button>
          ))}
        </div>
      </nav>

      <Sheet open={sheet === "switch"} onClose={() => setSheet(null)} title="Your circles">
        <ul className="overflow-hidden rounded-[22px] bg-white">
          {circles.map((c, i) => (
            <li key={c.id} className={i ? "border-t border-[var(--line)]" : ""}>
              <button type="button" onClick={() => { setCid(c.id); setSheet(null); }} className="press flex w-full items-center gap-3.5 px-4 py-3.5 text-left">
                <span className="grid h-11 w-11 place-items-center rounded-[14px] bg-[var(--sunk)] text-[22px]">{c.emoji}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-[16.5px] font-semibold">{c.name}</span><span className="text-[13.5px] text-[var(--soft)]">{c.members} {c.members === 1 ? "person" : "people"}{c.unread && c.id !== current.id ? ` · ${c.unread} new` : ""}</span></span>
                {c.id === current.id && <Check size={20} className="text-[var(--brand)]" />}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => { setSheet(null); onAddCircle(); }} className="btn btn-soft mt-3 w-full"><Plus size={18} />Start or join a circle</button>
      </Sheet>
      {inbox.ui}
      <BuzzOverlay from={buzzFrom?.person ?? null} gesture={buzzFrom?.gesture} text={buzzFrom?.text} onClose={() => setBuzzFrom(null)} onBack={(reply) => buzzFrom && buzz(buzzFrom.person, buzzFrom.circleId ?? current.id, reply)} onNote={() => buzzFrom && setLoveTo({ person: buzzFrom.person, circleId: buzzFrom.circleId ?? current.id })} />
      <LoveSheet to={loveTo?.person ?? null} onClose={() => setLoveTo(null)} onSend={(gid, text) => loveTo && buzz(loveTo.person, loveTo.circleId, gid, text)} />
      <MeSheet open={sheet === "me"} onClose={() => setSheet(null)} me={me} reload={reload} sharingStatus={share.status} />
      <CheckinSheet open={sheet === "checkin"} onClose={() => setSheet(null)} circleId={current.id} now={share.now} state={state} onDone={() => { setPostKey((k) => k + 1); reload(); }} />
      <AnimatePresence>{mySos && <MySos key="mysos" state={state} onResolve={resolve} />}</AnimatePresence>
    </div>
  );
}
