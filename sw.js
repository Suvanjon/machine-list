/* Machine List - service worker
   - page / app shell navigations: network-first (always fresh), cache fallback offline
   - data.js: network-first (fresh), cache fallback offline
   - static assets (icons, manifest): cache-first
   - external CSV data: network-first, cache fallback
*/
const CACHE = "machine-list-v3";
const SHELL = [
  "./",
  "./index.html",
  "./data.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function networkFirst(req, fallbackUrl) {
  return fetch(req, { cache: "no-store" })
    .then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    })
    .catch(() => caches.match(req).then((hit) => hit || (fallbackUrl ? caches.match(fallbackUrl) : undefined)));
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Google Sheets / external data -> network first, cache fallback
  if (url.origin !== location.origin) {
    e.respondWith(networkFirst(req));
    return;
  }

  // Navigations / index.html / data.js -> network first so updates and refresh work immediately
  if (req.mode === "navigate" || url.pathname === "/" || /\/index\.html$/.test(url.pathname) || /\/data\.js$/.test(url.pathname)) {
    e.respondWith(networkFirst(req, "./index.html"));
    return;
  }

  // other same-origin assets (icons, manifest) -> cache first
  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match("./index.html"));
    })
  );
});
