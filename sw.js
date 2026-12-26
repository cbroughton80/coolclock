// CoolClock service worker.
// Bump CACHE_VERSION on every deploy that changes any cached file,
// otherwise tablets will keep serving the old version from cache.
const CACHE_VERSION = "coolclock-v26";

const APP_SHELL = [
  ".",
  "index.html",
  "css/app.css",
  "js/app.js",
  "js/core/settings.js",
  "js/core/time.js",
  "js/core/version.js",
  "js/faces/index.js",
  "js/faces/pong.js",
  "js/faces/pong-logic.js",
  "js/faces/flip.js",
  "js/faces/segment.js",
  "js/faces/timecircuits.js",
  "js/faces/omarchy.js",
  "js/faces/omarchy-tte.js",
  "js/vendor/tte-js/index.js",
  "js/vendor/tte-js/text-effect.js",
  "js/vendor/tte-js/effects.js",
  "js/vendor/tte-js/builtin-effects.js",
  "js/vendor/tte-js/core.js",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        const copy = response.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy));
        return response;
      });
    }),
  );
});
