"use client";

import MapGL, { Layer, Marker, Source, type MapRef } from "react-map-gl/mapbox";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { ChevronDown, Heart, BatteryCharging, BatteryLow, BatteryMedium, BatteryFull, Crosshair, MapPin, Navigation, Phone, HandHeart, ChevronUp, LocateFixed } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ago, away, clock, first, metres, useAreaName, useNow, type CircleState, type Member } from "./client";
import type { Pos, ShareStatus } from "./sharing";
import { Avatar, PLACE_ICON, Sheet, spring } from "./ui";
import { FloatHeart, HoldHeart, useHold } from "./Delight";
import { prefetchScreen, ScreenCard, today, UsageRing } from "./Screen";
import { DriveCard } from "./Drive";
import { DRIVES } from "@/lib/features";
import { hm } from "@/lib/screenKinds";

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
const STALE = 30 * 60_000;

function circlePolygon(lat: number, lng: number, r: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * 2 * Math.PI;
    pts.push([lng + (r / (111_320 * Math.cos((lat * Math.PI) / 180))) * Math.cos(a), lat + (r / 110_540) * Math.sin(a)]);
  }
  return pts;
}

export function Battery({ level, charging }: { level: number | null; charging: boolean | null }) {
  if (level == null) return null;
  const Icon = charging ? BatteryCharging : level < 20 ? BatteryLow : level < 70 ? BatteryMedium : BatteryFull;
  return (
    <span className="num inline-flex items-center gap-1 text-[13px]" style={{ color: level < 20 && !charging ? "var(--sos)" : "var(--soft)" }}>
      <Icon size={16} />{level}%
    </span>
  );
}

/** What to say about where someone is, in one line. */
export function useWhere(m: Member, now: number) {
  const area = useAreaName(m.place ? null : m.location?.lat, m.place ? null : m.location?.lng);
  if (m.paused) return { line: "Location paused", tone: "soft" as const };
  if (!m.sharing) return { line: "Not sharing location", tone: "soft" as const };
  if (!m.location) return { line: "Hasn't shared a location yet", tone: "soft" as const };
  const fresh = now - new Date(m.location.updatedAt).getTime() < 2 * 60_000;
  const when = fresh ? "now" : ago(m.location.updatedAt, now);
  if (m.place) return { line: `At ${m.place.name} · since ${clock(m.place.since)}`, tone: "brand" as const, when };
  return { line: area ? `Near ${area}` : "On the map", tone: "ink" as const, when };
}

function MemberRow({ m, meId, myPos, onPick, now, sos, onBuzz, onLove }: { m: Member; meId: string; myPos: Pos | null; onPick: (m: Member) => void; now: number; sos: boolean; onBuzz: (m: Member) => void; onLove: (m: Member) => void }) {
  const w = useWhere(m, now);
  const dist = myPos && m.location && m.id !== meId ? away(metres(myPos, m.location)) : null;
  const [sent, setSent] = useState(false);
  const hold = useHold(() => { if (m.id === meId) return; navigator.vibrate?.([90, 110, 160]); setSent(true); onBuzz(m); window.setTimeout(() => setSent(false), 1200); });
  return (
    <div className="flex items-center rounded-[18px] hover:bg-[var(--sunk)]" style={{ background: hold.holding ? "#ffe3e8" : undefined }}>
    <button type="button" onClick={() => onPick(m)} {...(m.id === meId ? {} : hold.handlers)} className="press flex min-w-0 flex-1 select-none items-center gap-3.5 px-2 py-2.5 text-left">
      <span className="relative">
        <FloatHeart show={sent} />
        <UsageRing screen={m.screen} size={50} width={2.5} gap={2} badge><Avatar p={m} size={50} /></UsageRing>
        {sos && <span className="sos-pulse absolute inset-0 rounded-full" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="truncate text-[17px] font-semibold">{m.id === meId ? "You" : m.nickname ?? m.name}</span>
          {w.when && <span className="flex-none text-[13px] text-[var(--faint)]">{w.when}</span>}
        </span>
        <span className="block truncate text-[14.5px]" style={{ color: sos ? "var(--sos)" : w.tone === "brand" ? "var(--brand)" : w.tone === "soft" ? "var(--faint)" : "var(--soft)", fontWeight: sos || w.tone === "brand" ? 600 : 400 }}>{sos ? "Needs help" : w.line}</span>
      </span>
      <span className="flex flex-none flex-col items-end gap-1">
        {m.location && <Battery level={m.location.battery} charging={m.location.charging} />}
        {dist && <span className="text-[12.5px] text-[var(--faint)]">{dist}</span>}
      </span>
    </button>
    {/* Quiet, always there: the way in to sending love, for anyone who hasn't found the hold. */}
    {m.id !== meId && <button type="button" aria-label={`Send love to ${m.name}`} onClick={() => onLove(m)} className="press mr-1 grid h-10 w-10 flex-none place-items-center rounded-full text-[#e2304f]/70 hover:bg-[#ffe3e8] hover:text-[#e2304f]"><Heart size={19} /></button>}
    </div>
  );
}

function Pin({ m, me, sos, onClick, now, onBuzz }: { m: Member; me: boolean; sos: boolean; onClick: () => void; now: number; onBuzz: () => void }) {
  const stale = m.location && now - new Date(m.location.updatedAt).getTime() > STALE;
  const [sent, setSent] = useState(false);
  const hold = useHold(() => { navigator.vibrate?.([90, 110, 160]); setSent(true); onBuzz(); window.setTimeout(() => setSent(false), 1200); });
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }} {...(me ? {} : hold.handlers)} aria-label={m.name} className="relative flex select-none flex-col items-center" style={{ opacity: stale ? 0.62 : 1, transform: hold.holding ? "scale(1.15)" : undefined, transition: "transform .3s" }}>
      <FloatHeart show={sent} />
      <span className={`relative rounded-full p-[3px] shadow-[0_6px_16px_-4px_rgba(0,0,0,.35)] ${sos ? "sos-pulse" : me ? "pulse" : ""}`} style={{ background: sos ? "var(--sos)" : "#fff" }}>
        <Avatar p={m} size={44} />
      </span>
      <span className="-mt-[5px] h-3 w-3 rotate-45 rounded-[2px] shadow" style={{ background: sos ? "var(--sos)" : "#fff" }} />
    </button>
  );
}

export function MemberSheet({ circleId, circleName, speedLimit, m, meId, open, onClose, myPos, onNudge, onCheckin, now, onBuzz, onLove }: { circleId: string; circleName: string; speedLimit?: number | null; m: Member | null; meId: string; open: boolean; onClose: () => void; myPos: Pos | null; onNudge: (m: Member) => void; onCheckin: () => void; now: number; onBuzz: (m: Member) => void; onLove: (m: Member) => void }) {
  return (
    <Sheet open={open} onClose={onClose}>
      {m && <MemberBody m={m} meId={meId} myPos={myPos} onNudge={onNudge} onCheckin={onCheckin} now={now} />}
      {m && <ScreenCard key={m.id} m={m} mine={m.id === meId} circleId={circleId} circleName={circleName} />}
      {/* Driving reports are paused (lib/features.ts). */}
      {m && DRIVES && <DriveCard key={`d-${m.id}`} m={m} mine={m.id === meId} circleId={circleId} circleName={circleName} limit={speedLimit ?? null} />}
      {m && m.id !== meId && <HoldHeart name={first(m.name)} onSend={() => onBuzz(m)} onNote={() => { onClose(); onLove(m); }} />}
    </Sheet>
  );
}
function MemberBody({ m, meId, myPos, onNudge, onCheckin, now }: { m: Member; meId: string; myPos: Pos | null; onNudge: (m: Member) => void; onCheckin: () => void; now: number }) {
  const w = useWhere(m, now);
  const mine = m.id === meId;
  const dist = myPos && m.location && !mine ? away(metres(myPos, m.location)) : null;
  const [asked, setAsked] = useState(false);
  return (
    <div className="pb-2 pt-3 text-center">
      <div className="flex justify-center"><UsageRing screen={m.screen} size={92} width={5} gap={4}><Avatar p={m} size={92} /></UsageRing></div>
      {today(m.screen) && <p className="num mt-1.5 text-[14px] font-semibold text-[var(--soft)]">{hm(today(m.screen)!.total, today(m.screen)!.approx)} today</p>}
      <h2 className="mt-3 text-[24px] font-semibold tracking-[-0.02em]">{mine ? "You" : m.name}</h2>
      {m.nickname && !mine && <p className="text-[14px] text-[var(--faint)]">{m.nickname}</p>}
      <p className="mt-1.5 text-[16px]" style={{ color: w.tone === "brand" ? "var(--brand)" : "var(--soft)", fontWeight: w.tone === "brand" ? 600 : 400 }}>{w.line}</p>
      <div className="mt-3 flex items-center justify-center gap-4 text-[13.5px] text-[var(--soft)]">
        {m.location && <span>Updated {w.when === "now" ? "just now" : w.when}</span>}
        {m.location && <Battery level={m.location.battery} charging={m.location.charging} />}
        {dist && <span>{dist}</span>}
      </div>
      {mine ? (
        <button type="button" onClick={onCheckin} className="btn btn-primary mt-6 w-full"><HandHeart size={19} />Check in: I&apos;m okay</button>
      ) : (
        <div className="mt-6 grid grid-cols-3 gap-2.5">
          <a href={`tel:${m.phone}`} className="press flex flex-col items-center gap-1.5 rounded-[18px] bg-white py-3.5 text-[14px] font-medium"><Phone size={21} className="text-[var(--brand)]" />Call</a>
          {m.location ? (
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${m.location.lat},${m.location.lng}`} target="_blank" rel="noreferrer" className="press flex flex-col items-center gap-1.5 rounded-[18px] bg-white py-3.5 text-[14px] font-medium"><Navigation size={21} className="text-[var(--brand)]" />Directions</a>
          ) : (
            <span className="flex flex-col items-center gap-1.5 rounded-[18px] bg-white py-3.5 text-[14px] font-medium opacity-40"><Navigation size={21} />Directions</span>
          )}
          <button type="button" disabled={asked} onClick={() => { setAsked(true); onNudge(m); }} className="press flex flex-col items-center gap-1.5 rounded-[18px] bg-white py-3.5 text-[14px] font-medium"><HandHeart size={21} className="text-[var(--brand)]" />{asked ? "Asked" : "You okay?"}</button>
        </div>
      )}
      {!mine && <p className="mt-4 text-[13px] leading-snug text-[var(--faint)]">&ldquo;You okay?&rdquo; sends {first(m.name)} a gentle notification. One tap lets you know they&apos;re fine.</p>}
    </div>
  );
}

function LocSwitch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => Promise<void>; label: string }) {
  // What you last asked for, shown at once and kept until the server agrees (no snap-back).
  const [want, setWant] = useState<boolean | null>(null);
  const shown = want ?? on;
  if (want !== null && want === on) setWant(null);
  const latest = useRef<boolean | null>(null);
  const toggle = async () => {
    const next = !shown;
    setWant(next);
    latest.current = next;
    try { await onChange(next); } catch { if (latest.current === next) setWant(null); }
  };
  return (
    <button type="button" role="switch" aria-checked={shown} aria-label={label} onClick={toggle} className="relative h-[28px] w-[48px] flex-none rounded-full transition-colors" style={{ background: shown ? "var(--brand)" : "var(--line)" }}>
      <motion.span className="absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow" animate={{ left: shown ? 23 : 3 }} transition={spring} />
    </button>
  );
}

/** Hold for two seconds. Long enough not to happen by accident, short enough in a real emergency. */
function SosButton({ onFire }: { onFire: () => void }) {
  const ring = useAnimationControls();
  const timer = useRef<number | null>(null);
  const [holding, setHolding] = useState(false);
  const down = () => {
    setHolding(true);
    navigator.vibrate?.(30);
    ring.start({ pathLength: 1, transition: { duration: 2, ease: "linear" } });
    timer.current = window.setTimeout(() => { setHolding(false); ring.set({ pathLength: 0 }); navigator.vibrate?.([80, 60, 200]); onFire(); }, 2000);
  };
  const up = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
    ring.stop();
    ring.start({ pathLength: 0, transition: { duration: 0.25 } });
  };
  return (
    <div className="relative">
      <AnimatePresence>{holding && <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute -top-11 right-0 whitespace-nowrap rounded-full bg-[var(--ink)] px-3 py-1.5 text-[13px] font-medium text-white">Keep holding…</motion.span>}</AnimatePresence>
      <button
        type="button"
        aria-label="SOS. Press and hold for two seconds"
        onPointerDown={down}
        onPointerUp={up}
        onPointerLeave={up}
        onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()}
        className="relative grid h-[58px] w-[58px] select-none place-items-center rounded-full bg-[var(--sos)] text-[15px] font-bold tracking-[0.04em] text-white shadow-[0_10px_24px_-8px_rgba(224,69,63,.8)] [touch-action:none]"
        style={{ transform: holding ? "scale(1.08)" : undefined, transition: "transform .2s" }}
      >
        SOS
        <svg className="pointer-events-none absolute -inset-[5px]" viewBox="0 0 68 68" width="68" height="68"><motion.circle cx="34" cy="34" r="31" fill="none" stroke="var(--sos)" strokeWidth="4" strokeLinecap="round" initial={{ pathLength: 0 }} animate={ring} style={{ rotate: -90, transformOrigin: "50% 50%" }} /></svg>
      </button>
    </div>
  );
}

/** Keep this circle's screen time warm: on open, then every minute. */
function useScreenPrefetch(circleId: string) {
  useEffect(() => {
    prefetchScreen(circleId);
    const t = window.setInterval(() => prefetchScreen(circleId), 60_000);
    return () => window.clearInterval(t);
  }, [circleId]);
}

export function MapTab({ state, meId, myPos, share, onShare, onCheckin, onSos, onNudge, focus, onFocused, onSwitch, notice, onBuzz, onLove, onSharing }: {
  state: CircleState; meId: string; myPos: Pos | null; share: ShareStatus; onShare: () => void; onSharing: (on: boolean) => Promise<void>;
  onCheckin: () => void; onSos: () => void; onNudge: (m: Member) => void; focus: string | null; onFocused: () => void; onSwitch: () => void; notice?: React.ReactNode; onBuzz: (m: Member) => void; onLove: (m: Member) => void;
}) {
  useScreenPrefetch(state.circle.id);
  const map = useRef<MapRef>(null);
  const now = useNow(20_000);
  const [picked, setPicked] = useState<Member | null>(null);
  const [open, setOpen] = useState(false);
  const [tall, setTall] = useState(false);
  const fitted = useRef<string | null>(null);

  const members = useMemo(() => state.members.map((m) => (m.id === meId && myPos && m.sharing ? { ...m, location: { ...(m.location ?? { speed: null, battery: null, charging: null }), lat: myPos.lat, lng: myPos.lng, accuracy: myPos.accuracy, updatedAt: new Date().toISOString() } } : m)), [state.members, meId, myPos]);
  const located = members.filter((m) => m.location);
  const sosBy = state.sos?.by ?? null;
  // People in the same spot (the same place, or within a few metres) fan out side by side instead of stacking.
  const fan = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const m of located) {
      const k = m.place?.id ?? `${m.location!.lat.toFixed(4)},${m.location!.lng.toFixed(4)}`;
      groups.set(k, [...(groups.get(k) ?? []), m.id]);
    }
    const out: Record<string, number> = {};
    for (const ids of groups.values()) ids.forEach((id, i) => (out[id] = (i - (ids.length - 1) / 2) * 46));
    return out;
  }, [located]);

  const fitAll = useCallback((animate = true) => {
    const pts = [...located.map((m) => m.location!), ...(located.length ? [] : state.places)];
    if (!map.current || !pts.length) return;
    if (pts.length === 1) { map.current.flyTo({ center: [pts[0].lng, pts[0].lat], zoom: 14.5, duration: animate ? 900 : 0 }); return; }
    const lats = pts.map((p) => p.lat), lngs = pts.map((p) => p.lng);
    map.current.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: { top: 110, bottom: 360, left: 60, right: 60 }, maxZoom: 15, duration: animate ? 900 : 0 });
  }, [located, state.places]);

  useEffect(() => {
    if (fitted.current === state.circle.id || !located.length) return;
    fitted.current = state.circle.id;
    fitAll(false);
  }, [state.circle.id, located.length, fitAll]);

  const pick = useCallback((m: Member) => {
    setPicked(m); setOpen(true);
    if (m.location) map.current?.flyTo({ center: [m.location.lng, m.location.lat], zoom: 15.5, duration: 800, padding: { bottom: 280, top: 0, left: 0, right: 0 } });
  }, []);

  // A notification or the SOS banner can ask to look at someone.
  useEffect(() => {
    if (!focus) return;
    const m = members.find((x) => x.id === focus);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (m) pick(m);
    onFocused();
  }, [focus, members, pick, onFocused]);

  const placesGeo = useMemo(() => ({
    type: "FeatureCollection" as const,
    features: state.places.map((p) => ({ type: "Feature" as const, properties: { id: p.id }, geometry: { type: "Polygon" as const, coordinates: [circlePolygon(p.lat, p.lng, p.radius)] } })),
  }), [state.places]);

  const ordered = [...members].sort((a, b) => (a.id === sosBy ? -1 : b.id === sosBy ? 1 : a.id === meId ? -1 : b.id === meId ? 1 : 0));
  const live = members.find((m) => m.id === picked?.id) ?? picked;

  return (
    <div className="relative h-full w-full">
      {TOKEN ? (
        <MapGL
          ref={map}
          mapboxAccessToken={TOKEN}
          initialViewState={{ longitude: 77.5946, latitude: 12.9716, zoom: 11 }}
          mapStyle="mapbox://styles/mapbox/light-v11"
          style={{ width: "100%", height: "100%" }}
          attributionControl={false}
          dragRotate={false}
          pitchWithRotate={false}
          onLoad={() => fitAll(false)}
        >
          <Source id="places" type="geojson" data={placesGeo}>
            <Layer id="places-fill" type="fill" paint={{ "fill-color": "#1d5a45", "fill-opacity": 0.09 }} />
            <Layer id="places-line" type="line" paint={{ "line-color": "#1d5a45", "line-opacity": 0.35, "line-width": 1.5, "line-dasharray": [2, 2] }} />
          </Source>
          {state.places.map((p) => (
            <Marker key={p.id} longitude={p.lng} latitude={p.lat - p.radius / 110_540} anchor="center">
              <span className="flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[12.5px] font-semibold text-[var(--brand-ink)] shadow-sm">{PLACE_ICON[p.kind]} {p.name}</span>
            </Marker>
          ))}
          {located.map((m) => (
            <Marker key={m.id} longitude={m.location!.lng} latitude={m.location!.lat} anchor="bottom" offset={[fan[m.id] ?? 0, 0]} style={{ zIndex: m.id === sosBy ? 3 : m.id === meId ? 2 : 1 }}>
              <Pin m={m} me={m.id === meId} sos={m.id === sosBy} onClick={() => pick(m)} now={now} onBuzz={() => onBuzz(m)} />
            </Marker>
          ))}
        </MapGL>
      ) : (
        <div className="grid h-full place-items-center bg-[var(--sunk)] p-8 text-center text-[var(--soft)]">The map needs NEXT_PUBLIC_MAPBOX_TOKEN.</div>
      )}

      {/* Map controls */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--panel)+14px)] z-10 flex items-end justify-between px-4" style={{ ["--panel" as string]: tall ? "64%" : "248px" }}>
        <button type="button" onClick={onCheckin} className="press pointer-events-auto flex min-h-[50px] items-center gap-2 rounded-full bg-white px-5 text-[15.5px] font-semibold text-[var(--brand-ink)] shadow-[0_8px_24px_-10px_rgba(0,0,0,.35)]"><HandHeart size={19} className="text-[var(--brand)]" />Check in</button>
        <div className="pointer-events-auto flex flex-col items-center gap-3">
          <button type="button" aria-label="Show everyone" onClick={() => fitAll()} className="press grid h-12 w-12 place-items-center rounded-full bg-white shadow-[0_8px_24px_-10px_rgba(0,0,0,.35)]"><Crosshair size={21} /></button>
          <SosButton onFire={onSos} />
        </div>
      </div>

      {/* People panel: bottom sheet on phones, side card on desktop */}
      <motion.section
        aria-label="People"
        className="absolute inset-x-0 bottom-0 z-20 flex flex-col rounded-t-[28px] bg-[var(--bg)] shadow-[0_-10px_40px_-18px_rgba(0,0,0,.35)]"
        animate={{ height: tall ? "64%" : 248 }}
        transition={spring}
        style={{ height: 248 }}
      >
        <button type="button" onClick={() => setTall(!tall)} aria-label={tall ? "Show less" : "Show more"} className="flex flex-none flex-col items-center pt-2.5">
          <span className="h-1.5 w-10 rounded-full bg-[var(--line)]" />
        </button>
        <div className="flex flex-none items-center justify-between px-5 pb-1 pt-2">
          <button type="button" onClick={onSwitch} className="press flex min-w-0 items-center gap-1.5 text-left"><h2 className="truncate text-[19px] font-semibold tracking-[-0.01em]">{state.circle.emoji} {state.circle.name}</h2><ChevronDown size={17} className="hidden flex-none text-[var(--soft)]" /></button>
          <button type="button" onClick={() => setTall(!tall)} className="press flex items-center gap-1 text-[14px] font-medium text-[var(--soft)]">{members.length} {members.length === 1 ? "person" : "people"}<motion.span animate={{ rotate: tall ? 180 : 0 }}><ChevronUp size={17} /></motion.span></button>
        </div>
        {/* Location for this circle only: one switch, always in reach. */}
        <div className="flex flex-none items-center gap-2.5 px-5 pb-2 pt-1">
          <MapPin size={15} className="flex-none" style={{ color: state.sharing ? "var(--brand)" : "var(--faint)" }} />
          <span className="min-w-0 flex-1 truncate text-[13.5px] text-[var(--soft)]">{state.sharing ? <>Sharing my location with <b className="font-semibold text-[var(--ink)]">{state.circle.name}</b></> : <>My location is hidden from <b className="font-semibold text-[var(--ink)]">{state.circle.name}</b></>}</span>
          <LocSwitch on={state.sharing} onChange={onSharing} label={`Share my location with ${state.circle.name}`} />
        </div>
        <div className="scroll min-h-0 flex-1 px-3 pb-3">
          {notice}
          {share !== "live" && state.sharing && (
            <button type="button" onClick={onShare} className="press mx-2 mb-2 mt-1 flex w-[calc(100%-1rem)] items-center gap-3 rounded-[18px] bg-[var(--brand)] p-3.5 text-left text-white">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-white/15"><LocateFixed size={20} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15.5px] font-semibold">{share === "denied" ? "Location is blocked" : share === "asking" ? "Finding you…" : "Share your location"}</span>
                <span className="block text-[13.5px] leading-snug text-white/75">{share === "denied" ? "Allow it for this site in your browser settings" : share === "unsupported" ? "This browser can't share location" : `So ${state.circle.name} can see you're safe`}</span>
              </span>
            </button>
          )}
          {ordered.map((m) => <MemberRow key={m.id} m={m} meId={meId} myPos={myPos} onPick={pick} now={now} sos={m.id === sosBy} onBuzz={onBuzz} onLove={onLove} />)}
          {members.length > 1 && <p className="px-3 pt-1 text-center text-[12.5px] text-[var(--faint)]">Tap ♡ to send love, or hold someone for a quick one</p>}
          {members.length === 1 && (
            <p className="mx-2 mt-2 rounded-[18px] bg-[var(--warm-soft)] p-4 text-[14.5px] leading-snug">It&apos;s just you so far. Open the <b>Circle</b> tab to invite your family with a code.</p>
          )}
          {!state.places.length && members.length > 1 && (
            <p className="mx-2 mt-2 flex items-start gap-2.5 rounded-[18px] bg-white p-4 text-[14px] leading-snug text-[var(--soft)]"><MapPin size={18} className="mt-0.5 flex-none text-[var(--brand)]" />Add places like Home and School in the Circle tab, and FamCircle will tell everyone when someone arrives.</p>
          )}
        </div>
      </motion.section>

      <MemberSheet circleId={state.circle.id} circleName={state.circle.name} speedLimit={state.circle.speedAlert} m={live} meId={meId} open={open} onClose={() => setOpen(false)} myPos={myPos} onNudge={onNudge} onCheckin={() => { setOpen(false); onCheckin(); }} now={now} onBuzz={onBuzz} onLove={onLove} />
    </div>
  );
}
