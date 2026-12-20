const CACHE_NAME = "osoi-bar-v2";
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
  // Jangan ganggu permintaan Firebase / Google APIs
  if (
    e.request.url.includes("firestore.googleapis.com") ||
    e.request.url.includes("identitytoolkit.googleapis.com") ||
    e.request.url.includes("securetoken.googleapis.com") ||
    e.request.url.includes("gstatic.com")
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
