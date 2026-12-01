// Service worker – only for notifications (no offline caching, so app updates are never held back).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: "Equity Analyzer", body: event.data?.text() || "" }; }
  event.waitUntil(self.registration.showNotification(d.title || "Equity Analyzer", {
    body: d.body || "",
    icon: "/icon-192-v2.png",
    badge: "/icon-192-v2.png",
    tag: d.tag,
    data: { url: d.url || "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) if ("focus" in c) { c.navigate?.(url); return c.focus(); }
    return self.clients.openWindow(url);
  })());
});
