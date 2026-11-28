// FamCircle service worker: notifications and the app badge. No offline caching of family data.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "FamCircle", body: e.data && e.data.text() }; }
  const show = self.registration.showNotification(d.title || "FamCircle", {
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
  const badge = self.navigator.setAppBadge ? self.navigator.setAppBadge().catch(() => {}) : Promise.resolve();
  e.waitUntil(Promise.all([show, badge]));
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
