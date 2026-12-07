/* TuKaamKar service worker: offline app shell + notification display.
   It does NOT generate alerts by itself (no server on the free plan) - the page asks it to show them.
   The `push` handler below is ready for FCM server push if you add it later. */
const V = "tukaamkar-v1";
const SHELL = ["./", "index.html", "manifest.json", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
const CACHEABLE = ["www.gstatic.com", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Stale-while-revalidate for the app shell, Firebase SDK and fonts. Firestore/Auth API calls are never touched.
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || !(u.origin === location.origin || CACHEABLE.includes(u.hostname))) return;
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(r);
    const net = fetch(r).then(res => { if (res.ok || res.type === "opaque") c.put(r, res.clone()); return res; }).catch(() => null);
    return hit || (await net) || (r.mode === "navigate" ? c.match("index.html") : Response.error());
  }));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    const open = cs.find(c => "focus" in c);
    return open ? open.focus() : self.clients.openWindow("./");
  }));
});

// Placeholder for FCM server push (future). Payload shape: { title, body, tag }
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch {}
  e.waitUntil(self.registration.showNotification(d.title || "TuKaamKar", { body: d.body || "", tag: d.tag, icon: "icon-192.png", badge: "icon-192.png" }));
});
