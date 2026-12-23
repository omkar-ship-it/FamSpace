"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type Me = { id: string; phone: string; name: string | null; photoUrl: string | null; hue: number; pausedUntil: string | null; screenShare?: boolean };
export type CircleSummary = { id: string; name: string; emoji: string; role: "admin" | "member"; sharing: boolean; members: number; unread: number };
export type Loc = { lat: number; lng: number; accuracy: number | null; speed: number | null; battery: number | null; charging: boolean | null; updatedAt: string };
export type Member = {
  id: string; name: string; nickname: string | null; photoUrl: string | null; hue: number; phone: string; role: "admin" | "member";
  sharing: boolean; paused: boolean; pausedUntil: string | null; location: Loc | null;
  place: { id: string; name: string; kind: PlaceKind; since: string } | null;
  /** Their latest day of screen time, if they share it. */
  screen?: { day: string; total: number; approx: boolean; updatedAt: string } | null;
};
export type PlaceKind = "home" | "school" | "work" | "gym" | "other";
export type Place = { id: string; name: string; kind: PlaceKind; lat: number; lng: number; radius: number };
export type CircleState = {
  circle: { id: string; name: string; emoji: string; speedAlert?: number | null }; role: "admin" | "member"; sharing: boolean;
  members: Member[]; places: Place[]; invite: { code: string; expiresAt: string };
  sos: { id: string; by: string; name: string | null; lat: number | null; lng: number | null; at: string } | null;
};
export type Person = { id: string; name: string | null; photoUrl: string | null; hue: number };
export type Post = {
  id: string; kind: "moment" | "answer" | "checkin" | "arrived" | "left" | "sos" | "joined" | "screen";
  data?: unknown;
  text: string | null; photoUrl: string | null; audioUrl: string | null; audioSeconds: number | null; audioPeaks: string | null; prompt: string | null; placeName: string | null; lat: number | null; lng: number | null;
  resolvedAt: string | null; createdAt: string; author: Person;
  unlockAt: string | null; locked: boolean; audience: string[] | null;
  link: { url: string; title: string | null; image: string | null; site: string } | null;
  reactions: { userId: string; emoji: string }[];
  comments: { id: string; text: string; createdAt: string; author: Person }[];
};

export type Notice = {
  id: string; kind: string; text: string; url: string | null; circleId: string | null; postId: string | null; read: boolean; createdAt: string;
  actor: Person | null; circle: { name: string; emoji: string } | null;
};

export class ApiError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

export async function api<T = { ok: true }>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  // A request stuck on a weak network gives up after 20 s instead of hanging for ever.
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20_000);
  let res: Response;
  try {
    res = await fetch(url, {
      method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
      headers: init?.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      signal: ctl.signal,
    });
  } catch {
    throw new ApiError(ctl.signal.aborted ? "That's taking too long. Check your connection and try again." : "You're offline. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Something went wrong. Try again.", res.status);
  return data as T;
}

/** Last good answer per URL, so a screen you come back to shows at once and refreshes quietly. */
const cache = new Map<string, unknown>();
/** Fetch something ahead of time, so the screen that needs it opens already filled. */
export function prefetch(url: string) {
  if (cache.has(url)) return;
  api(url).then((d) => cache.set(url, d)).catch(() => {});
}

/** Polls a URL; refresh() fetches now. Pauses while the tab is hidden. */
export function usePoll<T>(url: string | null, every: number, merge?: (fresh: T) => T) {
  // Fresh data from the server is laid under what's still on its way there.
  const mergeRef = useRef(merge);
  useEffect(() => { mergeRef.current = merge; }, [merge]);
  const [data, setDataRaw] = useState<T | null>(() => (url ? ((cache.get(url) as T) ?? null) : null));
  const setData = useCallback((v: T | null | ((d: T | null) => T | null)) => {
    setDataRaw((d) => {
      const next = typeof v === "function" ? (v as (d: T | null) => T | null)(d) : v;
      if (url && next) cache.set(url, next);
      return next;
    });
  }, [url]);
  const [error, setError] = useState<string | null>(null);
  const live = useRef(url);
  const refresh = useCallback(async () => {
    if (!url) return;
    try {
      const fresh = await api<T>(url);
      const d = mergeRef.current ? mergeRef.current(fresh) : fresh;
      cache.set(url, d);
      if (live.current === url) { setData(d); setError(null); }
    } catch (e) {
      if (live.current === url) setError((e as Error).message);
    }
  }, [url, setData]);
  useEffect(() => {
    live.current = url;
    if (!url) return;
    // Switching circles: show what we already know about the new one straight away.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDataRaw((cache.get(url) as T) ?? null);
    let t: number | undefined;
    const tick = async () => {
      if (document.visibilityState === "visible") await refresh();
      t = window.setTimeout(tick, every);
    };
    const onShow = () => { if (document.visibilityState === "visible") refresh(); };
    tick();
    document.addEventListener("visibilitychange", onShow);
    return () => { window.clearTimeout(t); document.removeEventListener("visibilitychange", onShow); };
  }, [url, every, refresh]);
  return { data, error, refresh, setData };
}

/** Shrinks a photo in the browser before upload: fast on mobile data, and inside server limits. */
export async function shrink(file: File, max = 1440): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b ?? file), "image/jpeg", 0.86));
}

export async function upload(file: File | Blob, max?: number): Promise<string> {
  const f = new FormData();
  if (file.type.startsWith("audio/")) f.append("file", file, "voice");
  else f.append("file", await shrink(file as File, max), "photo.jpg");
  const res = await fetch("/api/upload", { method: "POST", body: f });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(d.error ?? "Upload failed.");
  return d.url;
}

export const first = (n: string | null | undefined) => (n ?? "Someone").split(" ")[0];

export function ago(iso: string | Date, now = Date.now()) {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}
export const clock = (iso: string | Date) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
export function dayLabel(iso: string) {
  const d = new Date(iso), t = new Date();
  const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
}

export function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371e3, r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const away = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m away` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km away`);

export type Found = { id: string; name: string; address: string; lat: number; lng: number };
/** Offices, schools, malls and street addresses, nearest first. */
export async function searchPlaces(q: string, near?: { lat: number; lng: number } | null): Promise<Found[]> {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  if (!token || q.trim().length < 2) return [];
  const url = `https://api.mapbox.com/search/searchbox/v1/forward?q=${encodeURIComponent(q.trim())}&limit=6&language=en${near ? `&proximity=${near.lng},${near.lat}` : ""}&access_token=${token}`;
  const d = await fetch(url).then((r) => r.json()).catch(() => null);
  return ((d?.features ?? []) as { properties: { mapbox_id?: string; name?: string; place_formatted?: string; full_address?: string; coordinates?: { latitude: number; longitude: number } } }[])
    .filter((f) => f.properties.coordinates)
    .map((f, i) => ({ id: f.properties.mapbox_id ?? String(i), name: f.properties.name ?? "", address: f.properties.place_formatted ?? f.properties.full_address ?? "", lat: f.properties.coordinates!.latitude, lng: f.properties.coordinates!.longitude }));
}

/** A neighbourhood name for a point, from Mapbox, cached for the session. */
const names = new Map<string, Promise<string | null>>();
export function areaName(lat: number, lng: number): Promise<string | null> {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  if (!token) return Promise.resolve(null);
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  if (!names.has(key)) {
    names.set(
      key,
      fetch(`https://api.mapbox.com/search/geocode/v6/reverse?longitude=${lng}&latitude=${lat}&types=neighborhood,locality,place&language=en&access_token=${token}`)
        .then((r) => r.json())
        .then((d) => {
          const f = d.features?.[0]?.properties;
          if (!f) return null;
          const ctx = f.context ?? {};
          const local = ctx.neighborhood?.name ?? ctx.locality?.name ?? f.name;
          const city = ctx.place?.name;
          return local && city && local !== city ? `${local}, ${city}` : local ?? city ?? null;
        })
        .catch(() => null)
    );
  }
  return names.get(key)!;
}

export function useAreaName(lat?: number | null, lng?: number | null) {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    if (lat == null || lng == null) return;
    areaName(lat, lng).then((n) => on && setName(n));
    return () => { on = false; };
  }, [lat, lng]);
  return lat == null ? null : name;
}

export function useNow(every = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), every); return () => window.clearInterval(t); }, [every]);
  return now;
}
