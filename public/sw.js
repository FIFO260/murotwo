// Life Dashboard service worker (plan F7 §7): an offline page, nothing else.
// Only page navigations are answered, network first; when the network is gone the offline page is shown.
// Data, RSC payloads, Server Actions, _next/* and Storage never pass through here and are never cached —
// financial data stays off the device. The custom background has its own cache (ld-backgrounds-v1), which
// this worker leaves alone.
const VERSION = "ld-offline-v4";
const PRECACHE = ["/offline.html", "/icons/icon-192.png?v=3", "/videos/ink-violet-poster-v1.jpg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => name.startsWith("ld-offline-") && name !== VERSION).map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/offline.html")));
    return;
  }
  // The offline page's own picture and icon, from the precache when offline.
  // Matched with the query: the icon is versioned (?v=…, lib/pwa/icons.ts) and only that URL is precached.
  const path = url.pathname + url.search;
  if (PRECACHE.includes(path)) {
    event.respondWith(fetch(request).catch(() => caches.match(path)));
  }
});
