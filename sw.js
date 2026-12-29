/* Héyo, version 3189734e37. Cache the app shell; keep fonts, photos and libraries once loaded. */
const CACHE = "ohe-3189734e37", SHELL = ["./", "index.html", "manifest.webmanifest", "icones/icone-192.png", "icones/icone-512.png", "icones/apple-touch-icon.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE && n !== "heyo-badge").map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request; if (r.method !== "GET") return;
  if (r.url.includes("/api/explore/") || r.url.includes(".supabase.co")) return; /* live data (real events, the neighbours' server): always from the network, never from the cache */
  if (r.mode === "navigate") {
    const app = /\/(index\.html)?$/.test(new URL(r.url).pathname); /* the app itself; the public pages (aide.html…) are kept under their own name */
    e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(app ? "index.html" : r, c)); } return res; }).catch(() => caches.match(app ? "index.html" : r)));
    return;
  }
  e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok || res.type === "opaque") { const c = res.clone(); caches.open(CACHE).then(x => x.put(r, c)); } return res; }).catch(() => hit)));
});
/* La pastille rouge sur l'icône de l'écran d'accueil (iPhone : appli ajoutée à l'écran d'accueil ; ordinateur) :
   le nombre de notifications en attente. Quand l'appli est ouverte, c'est elle qui donne le vrai nombre (messages non lus + nouveautés). */
const BADGE_KEY = "/__heyo_badge";
async function setBadge(add) {
  if (!("setAppBadge" in self.navigator)) return;
  let list = null, was = 0, c = null;
  try { list = await self.registration.getNotifications(); } catch {}
  try { c = await caches.open("heyo-badge"); const r = await c.match(BADGE_KEY); was = r ? (+(await r.text()) || 0) : 0; } catch {}
  const n = list && list.length ? list.length : Math.max(0, was + add); /* une notification par conversation, comme le compteur de l'appli */
  try { if (c) await c.put(BADGE_KEY, new Response(String(n))); } catch {}
  try { return n ? await self.navigator.setAppBadge(n) : await self.navigator.clearAppBadge(); } catch {}
}
self.addEventListener("message", e => {
  if (e.data && typeof e.data.heyoBadge === "number") e.waitUntil(caches.open("heyo-badge").then(c => c.put(BADGE_KEY, new Response(String(Math.max(0, e.data.heyoBadge))))).catch(() => {}));
});
/* Notifications sent by the server: show them, and open the right screen when tapped */
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Héyo", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Héyo", { body: d.body || "", tag: d.tag || undefined, renotify: !!d.tag, icon: "icones/icone-192.png", badge: "icones/badge.png", data: { url: d.url || "./" } }).then(() => setBadge(1)));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(setBadge(-1));
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) if ("focus" in c) { c.postMessage({ heyoOpen: url }); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
