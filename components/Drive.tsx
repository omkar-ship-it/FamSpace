"use client";

/**
 * Drives on the website: the Driving card on someone's profile (this week, the
 * list, "Show my drives to …") and one drive's details (route, speed,
 * "I was a passenger", "Save this place"). Phones record drives; this shows them.
 */
import { AnimatePresence, motion } from "framer-motion";
import { Car, MapPin, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api, first, type Member } from "./client";
import { Sheet, spring, useToast } from "./ui";
import { km, mins, route, routeImage, secondsOver, speedTone, weekSummary, type Trip } from "@/lib/driveKinds";

type Data = { shared: boolean; share?: boolean; trips: Trip[] };
const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";
const cache = new Map<string, Data>();
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const dayOf = (iso: string) => {
  const d = new Date(iso), t = new Date();
  const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
};

function Speed({ kmh, limit }: { kmh: number; limit: number | null }) {
  const c = speedTone(kmh, limit);
  return <span className="num rounded-full px-2 py-0.5 text-[12px] font-semibold" style={{ color: c, background: `${c}1a` }}>{kmh} km/h</span>;
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="relative h-[30px] w-[50px] flex-none rounded-full transition-colors" style={{ background: on ? "var(--brand)" : "var(--line)" }}>
      <motion.span className="absolute top-[3px] h-6 w-6 rounded-full bg-white shadow" animate={{ left: on ? 23 : 3 }} transition={spring} />
    </button>
  );
}

/** The Driving card on someone's profile. */
export function DriveCard({ m, mine, circleId, circleName, limit, onPlaces }: { m: Member; mine: boolean; circleId: string; circleName: string; limit: number | null; onPlaces?: () => void }) {
  const key = `${m.id}:${circleId}`;
  const [data, setData] = useState<Data | null>(() => cache.get(key) ?? null);
  const [open, setOpen] = useState<Trip | null>(null);
  const [all, setAll] = useState(false);
  const load = () => api<Data>(`/api/trips?user=${m.id}&circle=${circleId}`).then((d) => { cache.set(key, d); setData(d); }).catch(() => setData((x) => x ?? { shared: false, trips: [] }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [key]);
  if (!data) return <div className="mt-4 h-[96px] animate-pulse rounded-[22px] bg-white/70" />;
  if (!data.shared) {
    return (
      <div className="mt-4 flex items-center gap-3 rounded-[22px] border border-dashed border-[var(--line)] px-4 py-3.5 text-left">
        <Car size={21} className="flex-none text-[var(--faint)]" />
        <p className="text-[14px] leading-snug text-[var(--soft)]">{first(m.name)} hasn&apos;t shared drives with {circleName}.</p>
      </div>
    );
  }
  const week = weekSummary(data.trips);
  const list = all ? data.trips : data.trips.slice(0, 5);
  const setShare = async (share: boolean) => {
    const next = { ...data, share };
    setData(next); cache.set(key, next);
    await api(`/api/circles/${circleId}/me`, { method: "PATCH", body: { driveShare: share } }).catch(() => setData(data));
  };
  return (
    <section className="mt-4 rounded-[22px] bg-white p-4 text-left ring-1 ring-[rgba(22,32,27,.06)]">
      <header className="flex items-center gap-2">
        <Car size={17} className="text-[var(--brand)]" />
        <h3 className="flex-1 text-[15px] font-semibold">Driving</h3>
        <span className="text-[12.5px] text-[var(--faint)]">last 7 days</span>
      </header>
      {week.count ? (
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {[[String(week.count), week.count === 1 ? "drive" : "drives"], [mins(week.seconds), km(week.metres)], [`${week.top}`, "top km/h"]].map(([a, b], i) => (
            <div key={i} className="rounded-[14px] bg-[var(--sunk)] px-2 py-2.5">
              <p className="num text-[18px] font-bold leading-tight" style={i === 2 ? { color: speedTone(week.top, limit) } : undefined}>{a}</p>
              <p className="text-[11.5px] text-[var(--soft)]">{b}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-[13.5px] leading-snug text-[var(--soft)]">{mine && !data.trips.length ? "No drives yet. Drives are recorded by themselves when you travel faster than 25 km/h, with location set to “Always” on your phone." : data.trips.length ? "No drives in the last 7 days. Earlier ones below." : "No drives in the last 2 weeks."}</p>
      )}
      {list.length > 0 && (
        <ul className="mt-3 space-y-1">
          {list.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => setOpen(t)} className="press flex w-full items-center gap-3 rounded-[14px] px-1.5 py-2 text-left hover:bg-[var(--sunk)]">
                <span className="w-[58px] flex-none text-[12px] leading-tight text-[var(--faint)]">{dayOf(t.startedAt)}<br />{clock(t.startedAt)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium" style={{ opacity: t.passenger ? 0.55 : 1 }}>{route(t)}</span>
                  <span className="text-[12.5px] text-[var(--soft)]">{mins(t.duration)} · {km(t.distance)}{t.passenger ? " · passenger" : ""}</span>
                </span>
                {!t.passenger && <Speed kmh={t.topSpeed} limit={limit} />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {data.trips.length > 5 && <button type="button" onClick={() => setAll(!all)} className="press mt-1 w-full py-1.5 text-center text-[13px] font-medium text-[var(--soft)]">{all ? "Show fewer" : `Show all ${data.trips.length} drives`}</button>}
      {mine && (
        <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 border-t border-[var(--line)] pt-3 text-[14px]">
          <span><span className="block font-medium">Show my drives to {circleName}</span><span className="block text-[12.5px] text-[var(--faint)]">{data.share ? `${circleName} sees your drives and top speeds` : `Hidden from ${circleName}. Kept 2 weeks, never shared beyond your circles.`}</span></span>
          <Toggle on={data.share === true} onChange={setShare} label={`Show my drives to ${circleName}`} />
        </label>
      )}
      <TripSheet trip={open} onClose={() => setOpen(null)} mine={mine} limit={limit} circleId={circleId} onChanged={() => { load(); onPlaces?.(); }} />
    </section>
  );
}

/** One drive: where, how long, how fast, and the route on a map. */
function TripSheet({ trip, onClose, mine, limit, circleId, onChanged }: { trip: Trip | null; onClose: () => void; mine: boolean; limit: number | null; circleId: string; onChanged: () => void }) {
  const say = useToast();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [sure, setSure] = useState(false);
  const t = trip;
  const over = t ? secondsOver(t.points, limit ?? 80) : 0;
  const passenger = async (v: boolean) => { if (!t) return; await api(`/api/trips/${t.id}`, { method: "PATCH", body: { passenger: v } }).catch(() => {}); onChanged(); onClose(); };
  const remove = async () => { if (!t) return; if (!sure) { setSure(true); return; } await api(`/api/trips/${t.id}`, { method: "DELETE" }).catch(() => {}); say("Drive deleted"); onChanged(); onClose(); };
  const savePlace = async () => {
    if (!t || !name.trim()) return;
    await api(`/api/circles/${circleId}/places`, { body: { name: name.trim(), kind: "other", lat: t.end.lat, lng: t.end.lng, radius: 100 } }).then(() => say(`${name.trim()} saved`)).catch((e) => say(e.message));
    setNaming(false); setName(""); onChanged();
  };
  return (
    <Sheet open={Boolean(t)} onClose={() => { setSure(false); setNaming(false); onClose(); }} title="Drive">
      {t && (
        <div className="pb-2">
          {TOKEN && t.points.length > 1 && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={routeImage(t, TOKEN)} alt={`Route ${route(t)}`} className="h-[220px] w-full rounded-[18px] bg-[var(--sunk)] object-cover" />
          )}
          <p className="mt-3 text-[18px] font-semibold">{route(t)}</p>
          <p className="text-[13.5px] text-[var(--soft)]">{dayOf(t.startedAt)} · {clock(t.startedAt)} – {clock(t.endedAt)}{t.passenger ? " · as a passenger" : ""}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[[mins(t.duration), "time"], [km(t.distance), "distance"], [`${t.topSpeed} km/h`, "top speed"]].map(([a, b], i) => (
              <div key={b} className="rounded-[14px] bg-white px-2 py-2.5 ring-1 ring-[var(--line)]">
                <p className="num text-[16px] font-bold" style={i === 2 ? { color: speedTone(t.topSpeed, limit) } : undefined}>{a}</p>
                <p className="text-[11.5px] text-[var(--soft)]">{b}</p>
              </div>
            ))}
          </div>
          <p className="mt-2.5 text-[13px] text-[var(--soft)]">{over > 0 ? `${mins(over)} above ${limit ?? 80} km/h` : `Stayed under ${limit ?? 80} km/h`}</p>
          {!t.toPlace && (
            <AnimatePresence initial={false}>
              {naming ? (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-3 flex gap-2">
                  <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Name this place, e.g. Grandma's" className="field flex-1" onKeyDown={(e) => e.key === "Enter" && savePlace()} />
                  <button type="button" onClick={savePlace} disabled={!name.trim()} className="btn btn-primary px-4">Save</button>
                </motion.div>
              ) : (
                <button type="button" onClick={() => setNaming(true)} className="press mt-3 flex w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--brand-soft)] py-2.5 text-[14.5px] font-semibold text-[var(--brand-ink)]"><MapPin size={16} />Save where this drive ended</button>
              )}
            </AnimatePresence>
          )}
          {mine && (
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => passenger(!t.passenger)} className="press flex-1 rounded-[14px] bg-[var(--sunk)] py-2.5 text-[14px] font-semibold">{t.passenger ? "I was driving" : "I was a passenger"}</button>
              <button type="button" onClick={remove} className="press flex items-center justify-center gap-1.5 rounded-[14px] px-4 py-2.5 text-[14px] font-semibold text-[var(--sos)]"><Trash2 size={15} />{sure ? "Tap again" : "Delete"}</button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
