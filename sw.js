// Keeps the app and the model on the phone, so it also works without a signal.
// Raise APP when app files change, and MODEL when the model or vendor files change.
const APP = "app-7";
const MODEL = "model-1";
const APP_FILES = ["./", "index.html", "app.css", "app.js", "cropper.js", "game.js", "intro.js", "map.js", "place.js", "ranking.js", "recognizer.js", "scene.js", "store.js",
  "species.json", "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/ukendt.svg", "fonts/italiana.woff2",
  "flowers/daylily-1.webp", "flowers/daylily-2.webp", "flowers/daylily-3.webp", "flowers/forgetmenot-1.webp", "flowers/forgetmenot-2.webp", "flowers/forgetmenot-3.webp"];
const isModel = (url) => /\/(model|vendor)\//.test(url.pathname);

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(APP)
    .then((c) => c.addAll(APP_FILES.map((f) => new Request(f, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== APP && k !== MODEL).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(isModel(url) ? MODEL : APP);
    const hit = await cache.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.status === 200 && isModel(url)) e.waitUntil(cache.put(e.request, res.clone()).catch(() => {}));
    return res;
  })());
});
