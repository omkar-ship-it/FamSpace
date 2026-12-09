"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./client";

export type Pos = { lat: number; lng: number; accuracy: number };
export type ShareStatus = "idle" | "asking" | "live" | "denied" | "unsupported";

type Battery = { level: number; charging: boolean; addEventListener: (e: string, f: () => void) => void };

/**
 * Sends your position while FamCircle is open. A web page can't follow you in
 * the background, so this is honest about it: it shares while you're here,
 * and says so.
 *
 * Throttled to what a family needs: a fresh point when you've moved 25 m,
 * or every 45 s regardless, so "updated just now" stays true.
 */
export function useSharing(enabled: boolean, fast = false) {
  const [status, setStatus] = useState<ShareStatus>("idle");
  const [pos, setPos] = useState<Pos | null>(null);
  // Latest position for `now()`, kept in a ref so `now` stays the same function
  // (if it changed with every fix, the check-in sheet would re-locate forever).
  const posRef = useRef<Pos | null>(null);
  useEffect(() => { posRef.current = pos; }, [pos]);
  const last = useRef<{ lat: number; lng: number; at: number } | null>(null);
  const battery = useRef<{ level: number; charging: boolean } | null>(null);
  const watch = useRef<number | null>(null);
  const busy = useRef(false);
  const fastRef = useRef(fast);
  useEffect(() => { fastRef.current = fast; }, [fast]);

  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<Battery> };
    nav.getBattery?.().then((b) => {
      const read = () => (battery.current = { level: Math.round(b.level * 100), charging: b.charging });
      read();
      b.addEventListener("levelchange", read);
      b.addEventListener("chargingchange", read);
    }).catch(() => {});
  }, []);

  const send = useCallback(async (p: GeolocationPosition, force = false) => {
    const { latitude: lat, longitude: lng, accuracy, speed } = p.coords;
    setPos({ lat, lng, accuracy });
    const l = last.current;
    const moved = l ? Math.hypot((lat - l.lat) * 111_000, (lng - l.lng) * 111_000 * Math.cos((lat * Math.PI) / 180)) : Infinity;
    const gap = l ? Date.now() - l.at : Infinity;
    if (!force) {
      if (busy.current) return; // one request at a time
      // A phone waking up hands over a burst of rough fixes that jump about; a
      // move only counts if it's bigger than the fix's own uncertainty.
      if (l && accuracy > 150 && gap < 60_000) return;
      const real = moved > Math.max(25, accuracy * 0.75);
      if (gap < 8_000 || (!real && gap < (fastRef.current ? 10_000 : 45_000))) return;
    }
    last.current = { lat, lng, at: Date.now() };
    busy.current = true;
    await api("/api/location", { body: { lat, lng, accuracy, speed, battery: battery.current?.level, charging: battery.current?.charging } }).catch(() => {});
    busy.current = false;
  }, []);

  const start = useCallback(() => {
    if (!("geolocation" in navigator)) { setStatus("unsupported"); return; }
    if (watch.current !== null) return;
    setStatus((s) => (s === "live" ? s : "asking"));
    watch.current = navigator.geolocation.watchPosition(
      (p) => { setStatus("live"); send(p); },
      (e) => {
        if (e.code === e.PERMISSION_DENIED) {
          setStatus("denied");
          if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
          watch.current = null;
        }
      },
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 }
    );
  }, [send]);

  const stop = useCallback(() => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    setStatus("idle");
  }, []);

  // Start by itself only if permission was already given; otherwise wait for a tap.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!enabled) { stop(); return; }
    const perms = navigator.permissions as Permissions | undefined;
    perms?.query({ name: "geolocation" as PermissionName }).then((r) => {
      if (r.state === "granted") start();
      else if (r.state === "denied") setStatus("denied");
      r.onchange = () => { if (r.state === "granted") start(); else if (r.state === "denied") setStatus("denied"); };
    }).catch(() => {});
    return () => { if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); watch.current = null; };
  }, [enabled, start, stop]);

  // Coming back to the app: send a fresh point straight away.
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState !== "visible" || watch.current === null) return;
      navigator.geolocation.getCurrentPosition((p) => send(p, true), () => {}, { enableHighAccuracy: true, maximumAge: 10_000 });
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [send]);

  /** One fresh point, now. For check-ins and SOS. */
  const now = useCallback(
    () =>
      new Promise<Pos | null>((ok) => {
        if (!("geolocation" in navigator)) return ok(posRef.current);
        navigator.geolocation.getCurrentPosition(
          (p) => { send(p, true); ok({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }); },
          () => ok(posRef.current),
          { enableHighAccuracy: true, maximumAge: 20_000, timeout: 8_000 }
        );
      }),
    [send]
  );

  return { status, pos, start, now };
}

/** Web push: register the worker and subscribe this device. */
export async function enablePush(): Promise<"on" | "denied" | "unsupported"> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return "denied";
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!;
  const raw = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }));
  await api("/api/push", { body: sub.toJSON() });
  return "on";
}

export function pushState(): "on" | "off" | "denied" | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) return "unsupported";
  return Notification.permission === "granted" ? "on" : Notification.permission === "denied" ? "denied" : "off";
}

export const isIos = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);
export const isInstalled = () => typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
