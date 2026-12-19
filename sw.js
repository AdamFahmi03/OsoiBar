const CACHE_NAME = "osoi-bar-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./staff-login.html",
  "./staff.html",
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
  if (e.request.url.includes("firestore.googleapis.com") || e.request.url.includes("gstatic.com")) {
    return;
  }
  e.respondWith(
    caches.match(e.request).then((res) => res || fetch(e.request))
  );
});