const CACHE_NAME = "vishwasagar-panchang-2083-v10";
const PAGE_IMAGES = Array.from({ length: 26 }, (_, i) =>
  `./assets/pages/page-${String(i + 1).padStart(2, "0")}.jpg`
);

const APP_SHELL = [
  "./",
  "./index.html",
  "./css/styles.css?v=10",
  "./js/app.js?v=10",
  "./data/panchang_2083.json",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/og-preview.jpg",
  "./assets/pages/cover.jpg",
  ...PAGE_IMAGES
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes("/downloads/")) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
