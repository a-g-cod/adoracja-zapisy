// Zapisy na Adorację: pliki strony z sieci (zawsze najnowsza wersja), z pamięci tylko bez internetu.
// Danych z arkusza (script.google.com) nie zapisujemy w pamięci telefonu.
const CACHE = "adoracja-v2", PUSH_CACHE = "adoracja-push";
const API = new URL(self.location.href).searchParams.get("api") || "";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== PUSH_CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  if (url.origin === self.location.origin) {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req.mode === "navigate" ? "./" : req, copy)); }
      return res;
    }).catch(() => caches.match(req.mode === "navigate" ? "./" : req, { ignoreSearch: true }).then(r => r || caches.match("./"))));
    return;
  }
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })));
  }
});

// ---- Powiadomienia: telefon dostaje samo „puknięcie”, treść pobieramy z arkusza
async function hex(s) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
async function onPush() {
  let msgs = [];
  try {
    const sub = await self.registration.pushManager.getSubscription();
    if (sub && API) {
      const r = await fetch(API + "?view=inbox&k=" + await hex(sub.endpoint), { cache: "no-store" });
      msgs = (await r.json()).messages || [];
    }
  } catch (e) {}
  const c = await caches.open(PUSH_CACHE), hit = await c.match("/seen");
  const seen = hit ? await hit.json() : [];
  let fresh = msgs.filter(m => !seen.includes(m.id));
  if (!fresh.length) {
    if ((await self.registration.getNotifications()).length) return;
    fresh = [{ id: "fallback-" + Date.now(), title: "Adoracja", body: "Sprawdź swoje godziny i pilne braki.", url: "./#pilne" }];
  }
  await c.put("/seen", new Response(JSON.stringify(seen.concat(fresh.map(m => m.id)).slice(-60))));
  await Promise.all(fresh.map(m => self.registration.showNotification(m.title, {
    body: m.body, tag: m.tag || m.id, icon: "icons/icon-192.png", lang: "pl", data: { url: m.url || "./" },
  })));
}
self.addEventListener("push", e => e.waitUntil(onPush()));
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    if (c) return c.navigate(url).then(n => (n || c).focus()).catch(() => c.focus());
    return self.clients.openWindow(url);
  }));
});
