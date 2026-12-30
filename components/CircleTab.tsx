"use client";

import MapGL, { Layer, Source, type MapRef } from "react-map-gl/mapbox";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronRight, Copy, LocateFixed, LogOut, MapPin, Plus, QrCode, RefreshCw, Search, Share2, Trash2, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, searchPlaces, useNow, type CircleState, type CircleSummary, type Found, type Place, type PlaceKind } from "./client";
import type { Pos } from "./sharing";
import { Avatar, PLACE_ICON, Sheet, Spinner, Toggle, useToast } from "./ui";
import { DRIVES } from "@/lib/features";

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
const SIZES = [50, 100, 150, 250, 400, 600];
/** Close enough to see the whole ring with a little room around it. */
const zoomFor = (r: number) => Math.max(13.5, Math.min(19, 16.3 - Math.log2(r / 100)));
const KINDS: { k: PlaceKind; label: string }[] = [{ k: "home", label: "Home" }, { k: "school", label: "School" }, { k: "work", label: "Work" }, { k: "gym", label: "Gym" }, { k: "other", label: "Other" }];

function ring(lat: number, lng: number, r: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * 2 * Math.PI; pts.push([lng + (r / (111_320 * Math.cos((lat * Math.PI) / 180))) * Math.cos(a), lat + (r / 110_540) * Math.sin(a)]); }
  return pts;
}

function PlaceSheet({ open, onClose, circleId, myPos, onSaved, place }: { open: boolean; onClose: () => void; circleId: string; myPos: Pos | null; onSaved: () => void; place?: Place | null }) {
  const map = useRef<MapRef>(null);
  const [center, setCenter] = useState<{ lat: number; lng: number }>(() => (place ? { lat: place.lat, lng: place.lng } : myPos ?? { lat: 12.9716, lng: 77.5946 }));
  const [name, setName] = useState(place?.name ?? "");
  const [kind, setKind] = useState<PlaceKind>(place?.kind ?? "home");
  const [radius, setRadius] = useState(place ? Math.max(50, place.radius) : 150);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const say = useToast();
  // Search: find the office or school by name instead of dragging the map across town.
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const text = q.trim();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clearing results when the query is cleared
    if (text.length < 2) { setFound([]); return; }
    let on = true;
    setSearching(true);
    const t = window.setTimeout(() => { searchPlaces(text, myPos ?? center).then((r) => { if (on) { setFound(r); setSearching(false); } }); }, 300);
    return () => { on = false; window.clearTimeout(t); };
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (f: Found) => {
    setCenter({ lat: f.lat, lng: f.lng });
    map.current?.flyTo({ center: [f.lng, f.lat], zoom: zoomFor(radius), duration: 800 });
    if (!name.trim()) setName(f.name);
    setQ(""); setFound([]);
  };
  const geo = useMemo(() => ({ type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [ring(center.lat, center.lng, radius)] } }), [center, radius]);
  const remove = async () => {
    if (!place) return;
    if (!sure) { setSure(true); return; }
    setBusy(true);
    await api(`/api/places/${place.id}`, { method: "DELETE" }).catch(() => {});
    say("Place removed"); setBusy(false); onSaved(); onClose();
  };
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const b = { name: name || KINDS.find((x) => x.k === kind)!.label, kind, lat: center.lat, lng: center.lng, radius };
      if (place) await api(`/api/places/${place.id}`, { method: "PATCH", body: b });
      else await api(`/api/circles/${circleId}/places`, { body: b });
      say("Place saved"); setName(""); setBusy(false); onSaved(); onClose();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={place ? "Edit place" : "Add a place"} wide>
      <label className="mb-2.5 flex items-center gap-2 rounded-[16px] bg-white px-3 ring-1 ring-[var(--line)] focus-within:ring-2 focus-within:ring-[var(--brand)]">
        <Search size={18} className="flex-none text-[var(--soft)]" />
        <input aria-label="Search an address or place" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search an address or place" autoComplete="off" className="min-h-[48px] min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
        {searching ? <Spinner size={16} /> : q && <button type="button" aria-label="Clear search" onClick={() => { setQ(""); setFound([]); }} className="grid h-7 w-7 place-items-center rounded-full bg-[var(--sunk)]"><X size={14} /></button>}
      </label>
      {found.length > 0 ? (
        <ul className="mb-2.5 overflow-hidden rounded-[18px] bg-white" role="listbox" aria-label="Places found">
          {found.map((f, i) => (
            <li key={f.id} className={i ? "border-t border-[var(--line)]" : ""}>
              <button type="button" role="option" aria-selected={false} onClick={() => choose(f)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[var(--sunk)]">
                <MapPin size={18} className="flex-none text-[var(--brand)]" />
                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{f.name}</span><span className="block truncate text-[13px] text-[var(--soft)]">{f.address}</span></span>
              </button>
            </li>
          ))}
        </ul>
      ) : q.trim().length >= 2 && !searching ? <p className="mb-2.5 px-1 text-[13px] text-[var(--faint)]">No matches. Try a shorter name, or move the map.</p> : null}
      <div className="relative h-[300px] overflow-hidden rounded-[22px] bg-[var(--sunk)]">
        {TOKEN && (
          <MapGL ref={map} mapboxAccessToken={TOKEN} initialViewState={{ longitude: center.lng, latitude: center.lat, zoom: zoomFor(radius) }} mapStyle="mapbox://styles/mapbox/light-v11" style={{ width: "100%", height: "100%" }} attributionControl={false} dragRotate={false} onMove={(e) => setCenter({ lat: e.viewState.latitude, lng: e.viewState.longitude })} onClick={(e) => map.current?.easeTo({ center: [e.lngLat.lng, e.lngLat.lat], duration: 350 })} cursor="crosshair">
            <Source id="pick" type="geojson" data={geo}>
              <Layer id="pick-fill" type="fill" paint={{ "fill-color": "#1d5a45", "fill-opacity": 0.12 }} />
              <Layer id="pick-line" type="line" paint={{ "line-color": "#1d5a45", "line-width": 2 }} />
            </Source>
          </MapGL>
        )}
        {/* The pin: its tip is the exact centre of the map and of the ring. */}
        <span className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0" aria-hidden="true">
          <span className="absolute -left-5 -top-[58px] grid h-10 w-10 place-items-center rounded-full border-2 border-[var(--brand)] bg-white text-[20px] shadow-md">{PLACE_ICON[kind]}</span>
          <span className="absolute -left-[1.5px] -top-[19px] h-[14px] w-[3px] rounded-full bg-[var(--brand)]" />
          <span className="absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full border-[2.5px] border-white bg-[var(--brand)]" />
        </span>
        {myPos && <button type="button" onClick={() => map.current?.flyTo({ center: [myPos.lng, myPos.lat], zoom: zoomFor(radius) })} className="press absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[14px] font-semibold shadow"><LocateFixed size={16} />Where I am</button>}
      </div>
      <p className="mt-2 text-center text-[13px] text-[var(--faint)]">Search, drag the map or tap a spot. The pin stays at the centre.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {KINDS.map(({ k, label }) => (
          <button key={k} type="button" onClick={() => setKind(k)} className="press flex items-center gap-1.5 rounded-full px-4 py-2 text-[15px] font-medium" style={{ background: kind === k ? "var(--brand)" : "var(--card)", color: kind === k ? "#fff" : "var(--ink)" }}>{PLACE_ICON[k]} {label}</button>
        ))}
      </div>
      <input aria-label="Place name" className="field mt-3" placeholder={`Name (e.g. ${kind === "school" ? "Riya's school" : kind === "work" ? "Office" : kind === "home" ? "Home" : "Grandma's"})`} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
      <div className="mt-4">
        <p className="text-[14.5px] font-medium">How big</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {SIZES.map((s) => (
            <button key={s} type="button" aria-pressed={radius === s} onClick={() => { setRadius(s); map.current?.easeTo({ zoom: zoomFor(s), duration: 400 }); }} className="press num min-w-[64px] rounded-full px-3 py-2 text-[14px] font-medium" style={{ background: radius === s ? "var(--brand)" : "var(--card)", color: radius === s ? "#fff" : "var(--ink)" }}>{s} m</button>
          ))}
        </div>
        <p className="mt-1.5 px-0.5 text-[12px] text-[var(--faint)]">{radius <= 50 ? "50 m fits a house or flat. Phones drift a little indoors, so smaller rings would flicker." : "Arrivals count anywhere inside the ring."}</p>
      </div>
      {err && <p className="mt-2 text-[14px] text-[var(--sos)]">{err}</p>}
      <button type="button" disabled={busy} onClick={save} className="btn btn-primary mt-4 w-full">{busy ? <Spinner light /> : place ? "Save changes" : "Save place"}</button>
      {place && <button type="button" disabled={busy} onClick={remove} className="press mt-2 flex w-full items-center justify-center gap-2 rounded-full py-3 text-[15px] font-semibold text-[var(--sos)]"><Trash2 size={17} />{sure ? "Tap again to remove" : "Remove place"}</button>}
      <p className="mt-3 text-center text-[13px] leading-snug text-[var(--faint)]">Everyone in the circle sees arrivals and departures here.</p>
    </Sheet>
  );
}

function Invite({ state, onRefresh }: { state: CircleState; onRefresh: () => void }) {
  const say = useToast();
  const [qr, setQr] = useState(false);
  const [busy, setBusy] = useState(false);
  const link = typeof window !== "undefined" ? `${window.location.origin}/join/${state.invite.code}` : "";
  const text = `Join ${state.circle.name} on FamCircle, so we can see everyone got home and share our day. Code: ${state.invite.code}`;
  const share = async () => {
    if (navigator.share) { await navigator.share({ title: "FamCircle", text, url: link }).catch(() => {}); return; }
    await navigator.clipboard.writeText(`${text}\n${link}`).catch(() => {});
    say("Invite copied");
  };
  const fresh = async () => {
    setBusy(true);
    await api(`/api/circles/${state.circle.id}/invite`, { body: {} }).catch(() => {});
    onRefresh(); setBusy(false); say("New code. The old one no longer works.");
  };
  const now = useNow(60_000);
  const days = Math.max(1, Math.round((new Date(state.invite.expiresAt).getTime() - now) / 864e5));
  return (
    <section className="rounded-[26px] bg-white p-5">
      <p className="text-[14px] font-medium text-[var(--soft)]">Invite code</p>
      <div className="mt-1 flex items-center justify-between gap-3">
        <button type="button" onClick={() => { navigator.clipboard?.writeText(state.invite.code); say("Code copied"); }} className="num text-left text-[34px] font-semibold tracking-[0.18em]" aria-label={`Copy code ${state.invite.code}`}>{state.invite.code}</button>
        <div className="flex gap-1.5">
          <button type="button" aria-label="Show QR code" onClick={() => setQr(!qr)} className="press grid h-11 w-11 place-items-center rounded-full bg-[var(--sunk)]"><QrCode size={19} /></button>
          <button type="button" aria-label="Copy code" onClick={() => { navigator.clipboard?.writeText(state.invite.code); say("Code copied"); }} className="press grid h-11 w-11 place-items-center rounded-full bg-[var(--sunk)]"><Copy size={18} /></button>
        </div>
      </div>
      <AnimatePresence>
        {qr && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-4 grid place-items-center rounded-[20px] bg-[var(--bg)] p-5"><QRCodeSVG value={link} size={180} fgColor="#0f3b2c" bgColor="transparent" /><p className="mt-3 text-[13.5px] text-[var(--soft)]">Scan with their phone camera</p></div>
          </motion.div>
        )}
      </AnimatePresence>
      <button type="button" onClick={share} className="btn btn-primary mt-4 w-full"><Share2 size={18} />Invite family</button>
      <div className="mt-3 flex items-center justify-between text-[13px] text-[var(--faint)]">
        <span>Works for {days} more {days === 1 ? "day" : "days"}</span>
        <button type="button" disabled={busy} onClick={fresh} className="flex items-center gap-1 font-medium text-[var(--soft)]"><RefreshCw size={13} />New code</button>
      </div>
    </section>
  );
}

export function CircleTab({ state, meId, circles, myPos, onRefresh, onSwitch, onAddCircle, onLeft, bell }: {
  bell?: React.ReactNode;
  state: CircleState; meId: string; circles: CircleSummary[]; myPos: Pos | null;
  onRefresh: () => void; onSwitch: (id: string) => void; onAddCircle: () => void; onLeft: () => void;
}) {
  const say = useToast();
  const [placeOpen, setPlaceOpen] = useState(false);
  const [editPlace, setEditPlace] = useState<Place | null>(null);
  const [rename, setRename] = useState(false);
  const [name, setName] = useState(state.circle.name);
  const [leaving, setLeaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const me = state.members.find((m) => m.id === meId)!;
  const admin = state.role === "admin";

  const setSharing = async (v: boolean) => {
    await api(`/api/circles/${state.circle.id}/me`, { method: "PATCH", body: { sharing: v } });
    onRefresh(); say(v ? `Sharing with ${state.circle.name}` : `${state.circle.name} can't see you now`);
  };
  const setSpeedAlert = async (v: number | null) => {
    await api(`/api/circles/${state.circle.id}`, { method: "PATCH", body: { speedAlert: v } }).catch(() => {});
    onRefresh(); say(v ? `Alerts above ${v} km/h` : "Driving alerts off");
  };
  const saveName = async () => { await api(`/api/circles/${state.circle.id}`, { method: "PATCH", body: { name } }).catch(() => {}); setRename(false); onRefresh(); };
  const removeMember = async (id: string, who: string) => {
    setRemoving(null);
    await api(`/api/circles/${state.circle.id}/members/${id}`, { method: "DELETE" }).then(() => say(`${who} is no longer in ${state.circle.name}`)).catch((e) => say(e.message));
    onRefresh();
  };
  const deleteCircle = async () => {
    setBusy(true);
    await api(`/api/circles/${state.circle.id}`, { method: "DELETE", body: { confirm: "DELETE" } })
      .then(() => { say(`${state.circle.name} was deleted`); onLeft(); })
      .catch((e) => { setBusy(false); say(e.message); });
  };
  const leave = async () => { await api(`/api/circles/${state.circle.id}/me`, { method: "DELETE" }); say(`You left ${state.circle.name}`); onLeft(); };

  return (
    <div className="scroll h-full">
      <div className="mx-auto max-w-[620px] space-y-6 px-4 pb-32 pt-[max(env(safe-area-inset-top),16px)]">
        <header className="flex items-center gap-4 px-1 pt-2">
          <span className="grid h-16 w-16 flex-none place-items-center rounded-[22px] bg-white text-[34px]">{state.circle.emoji}</span>
          {rename ? (
            <form className="flex min-w-0 flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) saveName(); }}>
              <input aria-label="Circle name" autoFocus className="field min-h-[48px] text-[19px] font-semibold" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
              <button type="submit" aria-label="Save" className="press grid h-12 w-12 flex-none place-items-center rounded-full bg-[var(--brand)] text-white"><Check size={20} /></button>
            </form>
          ) : (
            <button type="button" disabled={!admin} onClick={() => setRename(true)} className="min-w-0 flex-1 text-left disabled:opacity-100">
              <h1 className="truncate text-[28px] font-semibold tracking-[-0.03em]">{state.circle.name}</h1>
              <p className="text-[14.5px] text-[var(--soft)]">{state.members.length} {state.members.length === 1 ? "person" : "people"}{admin ? " · tap to rename" : ""}</p>
            </button>
          )}
          {!rename && bell}
        </header>

        <Invite state={state} onRefresh={onRefresh} />

        <section>
          <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">People</h2>
          <ul className="overflow-hidden rounded-[24px] bg-white">
            {state.members.map((m, i) => (
              <li key={m.id} className={`flex items-center gap-3.5 px-4 py-3 ${i ? "border-t border-[var(--line)]" : ""}`}>
                <Avatar p={m} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16.5px] font-semibold">{m.id === meId ? `${m.name} (you)` : m.name}</span>
                  <span className="block text-[13.5px] text-[var(--soft)]">{m.role === "admin" ? "Admin · " : ""}{m.paused ? "Paused" : m.sharing ? (m.location ? "Sharing location" : "Not on the map yet") : "Not sharing"}</span>
                </span>
                {removing === m.id ? (
                  <span className="flex flex-none items-center gap-1.5">
                    <button type="button" onClick={() => setRemoving(null)} className="btn btn-ghost min-h-[36px] px-3 text-[14px]">Keep</button>
                    <button type="button" onClick={() => removeMember(m.id, m.name.split(" ")[0])} className="btn min-h-[36px] bg-[var(--sos)] px-3 text-[14px] text-white">Remove</button>
                  </span>
                ) : (
                  <>
                    <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: m.sharing && m.location ? "var(--brand)" : "var(--line)" }} />
                    {admin && m.id !== meId && <button type="button" aria-label={`Remove ${m.name} from the circle`} onClick={() => setRemoving(m.id)} className="press -mr-1 grid h-9 w-9 flex-none place-items-center rounded-full text-[var(--faint)] hover:bg-[var(--sunk)]"><X size={17} /></button>}
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Places</h2>
          <ul className="overflow-hidden rounded-[24px] bg-white">
            {state.places.map((p, i) => (
              <li key={p.id} className={i ? "border-t border-[var(--line)]" : ""}>
                <button type="button" aria-label={`Edit ${p.name}`} onClick={() => setEditPlace(p)} className="press flex w-full items-center gap-3.5 px-4 py-3 text-left hover:bg-[var(--sunk)]">
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-[var(--brand-soft)] text-[21px]">{PLACE_ICON[p.kind]}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[16.5px] font-semibold">{p.name}</span><span className="num text-[13.5px] text-[var(--soft)]">{Math.max(50, p.radius)} m around</span></span>
                  <ChevronRight size={18} className="flex-none text-[var(--faint)]" />
                </button>
              </li>
            ))}
            <li className={state.places.length ? "border-t border-[var(--line)]" : ""}>
              <button type="button" onClick={() => setPlaceOpen(true)} className="press flex w-full items-center gap-3.5 px-4 py-3.5 text-left text-[var(--brand)]">
                <span className="grid h-11 w-11 place-items-center rounded-[14px] bg-[var(--brand-soft)]"><Plus size={21} /></span>
                <span className="min-w-0 flex-1"><span className="block text-[16.5px] font-semibold">Add a place</span><span className="text-[13.5px] text-[var(--soft)]">Home, school, office. Get told when someone arrives.</span></span>
              </button>
            </li>
          </ul>
        </section>

        {/* Driving alerts: paused with driving reports (lib/features.ts). */}
        {DRIVES && (
        <section>
          <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Driving alerts</h2>
          <div className="rounded-[24px] bg-white p-4">
            <p className="text-[14px] leading-snug text-[var(--soft)]">Tell {state.circle.name} when someone who shares their drives goes faster than:</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {([null, 80, 100, 120] as const).map((v) => {
                const on = (state.circle.speedAlert ?? null) === v;
                return <button key={String(v)} type="button" aria-pressed={on} onClick={() => setSpeedAlert(v)} className="press num rounded-full px-4 py-2 text-[14px] font-medium" style={{ background: on ? "var(--brand)" : "var(--sunk)", color: on ? "#fff" : "var(--ink)" }}>{v === null ? "Off" : `${v} km/h`}</button>;
              })}
            </div>
            <p className="mt-2 text-[12px] text-[var(--faint)]">One alert per drive, after it ends. Drives marked “I was a passenger” never alert.</p>
          </div>
        </section>
        )}

        <section>
          <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">You in this circle</h2>
          <div className="overflow-hidden rounded-[24px] bg-white">
            <div className="flex items-center gap-3.5 px-4 py-4">
              <span className="min-w-0 flex-1"><span className="block text-[16.5px] font-semibold">Share my location</span><span className="text-[13.5px] leading-snug text-[var(--soft)]">{state.circle.name} sees where you are while FamCircle is open</span></span>
              <Toggle on={state.sharing} onChange={setSharing} label="Share my location with this circle" />
            </div>
            <div className="border-t border-[var(--line)]">
              {leaving ? (
                <div className="flex items-center gap-2 px-4 py-3">
                  <span className="flex-1 text-[15px]">Leave {state.circle.name}?</span>
                  <button type="button" onClick={() => setLeaving(false)} className="btn btn-ghost min-h-[42px] px-4 text-[15px]">Stay</button>
                  <button type="button" onClick={leave} className="btn min-h-[42px] bg-[var(--sos)] px-4 text-[15px] text-white">Leave</button>
                </div>
              ) : (
                <button type="button" onClick={() => setLeaving(true)} className="press flex w-full items-center gap-3 px-4 py-4 text-left text-[16px] font-medium text-[var(--sos)]"><LogOut size={19} />Leave circle</button>
              )}
            </div>
            {admin && (
              <div className="border-t border-[var(--line)]">
                {deleting ? (
                  <div className="bg-[var(--sos-soft)] px-4 py-4">
                    <p className="text-[16px] font-semibold">Delete {state.circle.name} for everyone?</p>
                    <p className="mt-1 text-[14px] leading-snug text-[var(--soft)]">Its Space (every post, photo, voice note and reply), places, plans and invite links are deleted for all {state.members.length} {state.members.length === 1 ? "person" : "people"}. Everyone keeps their account and other circles. This can&apos;t be undone.</p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => setDeleting(false)} className="btn btn-ghost bg-white text-[15px]">Keep it</button>
                      <button type="button" disabled={busy} onClick={deleteCircle} className="btn bg-[var(--sos)] text-[15px] text-white">{busy ? "Deleting…" : "Delete circle"}</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setDeleting(true)} className="press flex w-full items-center gap-3 px-4 py-4 text-left text-[16px] font-medium text-[var(--sos)]"><Trash2 size={19} />Delete circle</button>
                )}
              </div>
            )}
          </div>
          {!me.sharing && me.paused && <p className="mt-2 px-2 text-[13.5px] text-[var(--soft)]">Your location is paused everywhere. Resume it from your profile.</p>}
        </section>

        <section>
          <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Your circles</h2>
          <ul className="overflow-hidden rounded-[24px] bg-white">
            {circles.map((c, i) => (
              <li key={c.id} className={i ? "border-t border-[var(--line)]" : ""}>
                <button type="button" onClick={() => onSwitch(c.id)} className="press flex w-full items-center gap-3.5 px-4 py-3 text-left">
                  <span className="grid h-11 w-11 place-items-center rounded-[14px] bg-[var(--sunk)] text-[22px]">{c.emoji}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[16.5px] font-semibold">{c.name}</span><span className="text-[13.5px] text-[var(--soft)]">{c.members} {c.members === 1 ? "person" : "people"}</span></span>
                  {c.id === state.circle.id ? <Check size={20} className="text-[var(--brand)]" /> : <ChevronRight size={19} className="text-[var(--faint)]" />}
                </button>
              </li>
            ))}
            <li className="border-t border-[var(--line)]">
              <button type="button" onClick={onAddCircle} className="press flex w-full items-center gap-3.5 px-4 py-3.5 text-left text-[var(--brand)]">
                <span className="grid h-11 w-11 place-items-center rounded-[14px] bg-[var(--brand-soft)]"><Plus size={21} /></span>
                <span className="text-[16.5px] font-semibold">Start or join another circle</span>
              </button>
            </li>
          </ul>
        </section>
      </div>
      <PlaceSheet key={placeOpen ? "o" : "c"} open={placeOpen} onClose={() => setPlaceOpen(false)} circleId={state.circle.id} myPos={myPos} onSaved={onRefresh} />
      <PlaceSheet key={editPlace?.id ?? "none"} open={Boolean(editPlace)} onClose={() => setEditPlace(null)} circleId={state.circle.id} myPos={myPos} onSaved={onRefresh} place={editPlace} />
    </div>
  );
}
