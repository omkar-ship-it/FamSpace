// FamCircle service worker: notifications and the app badge. No offline caching of family data.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "FamCircle", body: e.data && e.data.text() }; }
  e.waitUntil((async () => {
    // Tell any open FamCircle straight away, so it can react without waiting for its next check.
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of open) c.postMessage({ type: "push", payload: d });
    // A buzz to someone looking at the app shows in the app; no need for a notification on top.
    const looking = open.some((c) => c.visibilityState === "visible" && c.focused);
    if (looking && d.tag && String(d.tag).startsWith("buzz-")) return;
    await self.registration.showNotification(d.title || "FamCircle", {
      body: d.body || "",
      tag: d.tag,
      renotify: Boolean(d.tag),
      requireInteraction: Boolean(d.urgent),
      icon: "/icon-192.png",
      badge: "/icon-maskable-192.png",
      data: { url: d.url || "/" },
      vibrate: d.vibrate || (d.urgent ? [400, 150, 400, 150, 800] : [80]),
    });
    // A dot on the Home Screen icon until FamCircle is opened.
    if (self.navigator.setAppBadge) await self.navigator.setAppBadge().catch(() => {});
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (list) => {
      for (const c of list) {
        if ("focus" in c) {
          await c.focus();
          if ("navigate" in c) await c.navigate(url).catch(() => {});
          return;
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
