// SafeFam service worker: notifications only. No offline caching of family data.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "SafeFam", body: e.data && e.data.text() }; }
  e.waitUntil(
    self.registration.showNotification(d.title || "SafeFam", {
      body: d.body || "",
      tag: d.tag,
      renotify: Boolean(d.tag),
      requireInteraction: Boolean(d.urgent),
      icon: "/icon-512.png",
      badge: "/icon-512.png",
      data: { url: d.url || "/" },
      vibrate: d.urgent ? [300, 120, 300, 120, 600] : [80],
    })
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) if ("focus" in c) { c.navigate(url); return c.focus(); }
      return self.clients.openWindow(url);
    })
  );
});
