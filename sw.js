const CACHE_NAME = "capture-memory-v10";
const APP_SHELL = [
  "./",
  "./index.html",
  "./dl.html",
  "./styles.css",
  "./qr.js",
  "./gif.js",
  "./templates.js",
  "./app.js",
  "./manifest.json",
  "./icon.svg",
  "./assets/ica_guts_overlay.png",
  "./assets/ica_lace_overlay.png",
  "./assets/ica_sour_overlay.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  // Always go to network for API, print, uploads, and session files
  if (
    event.request.method !== "GET" ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/files/") ||
    url.pathname.startsWith("/s/") ||
    url.pathname === "/ca.crt"
  ) {
    return;
  }

  // Network-first with offline cache fallback for app shell
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((hit) => hit || caches.match("./index.html")))
  );
});
