const CACHE_NAME = "osoi-bar-v3";
const ASSETS = [
  "./",
  "./css/styles.css",
  "./js/store.js",
  "./js/app.js",
  "./js/staff-login.js",
  "./js/staff.js",
  "./assets/favicon.svg",
  "./assets/osoi-drinks.png",
  "./manifest.json"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = e.request.url;

  // Jangan ganggu permintaan Firebase, OneSignal, Cloudflare Worker & non-GET
  if (
    e.request.method !== "GET" ||
    url.includes("firestore.googleapis.com") ||
    url.includes("identitytoolkit.googleapis.com") ||
    url.includes("securetoken.googleapis.com") ||
    url.includes("gstatic.com") ||
    url.includes("onesignal.com") ||
    url.includes("workers.dev")
  ) {
    return;
  }

  // Untuk navigasi halaman (HTML), sentiasa ambil terus dari internet
  // supaya elak ralat redirect Cloudflare (ERR_FAILED)
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request).catch(() => caches.match("./"))
    );
    return;
  }

  // Untuk aset statik (CSS, JS, gambar): semak cache dulu, kalau tiada baru fetch
  e.respondWith(
    caches.match(e.request).then((res) => res || fetch(e.request))
  );
});
