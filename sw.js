/* TuKaamKar service worker: offline copy of the app + showing notifications.
   App files come from the network first (so an update shows on the next open) and from the saved copy when offline or slow.
   It does NOT create alerts by itself. The `push` handler is ready for FCM if you add a server later. */
const V = "tukaamkar-v6";
const SHELL = ["./", "index.html", "styles.css", "config.js", "app.js", "store.js", "ui.js", "logic.js", "tasks.js", "library.js", "meals.js", "shopping.js", "care.js", "calendar.js", "household.js", "settings.js", "alerts.js", "manifest.json", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
const LIBS = ["www.gstatic.com", "fonts.googleapis.com", "fonts.gstatic.com"]; // versioned files, safe to keep

self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" }))))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("tukaamkar-") && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url), own = u.origin === location.origin;
  if (r.method !== "GET" || !(own || LIBS.includes(u.hostname))) return; // Firestore and Auth calls pass straight through
  e.respondWith(caches.open(V).then(async c => {
    const save = res => { if (res.ok || res.type === "opaque") c.put(r, res.clone()); return res; };
    const hit = await c.match(r, { ignoreSearch: own });
    if (!own) return hit || fetch(r).then(save);
    const net = fetch(r.mode === "navigate" ? r.url : r, { cache: "no-cache" }).then(save);
    if (!hit) return net;
    net.catch(() => {});
    return Promise.race([net.catch(() => hit), new Promise(ok => setTimeout(() => ok(hit), 3000))]);
  }));
});
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow("./"))); });
self.addEventListener("push", e => { let d = {}; try { d = e.data ? e.data.json() : {}; } catch {} e.waitUntil(self.registration.showNotification(d.title || "TuKaamKar", { body: d.body || "", tag: d.tag, icon: "icon-192.png", badge: "icon-192.png" })); });
