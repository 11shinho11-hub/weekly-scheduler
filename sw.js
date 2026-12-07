/* 주간스케줄 서비스 워커 — 온라인에서는 항상 최신 버전을 먼저 받고, 오프라인일 때만 캐시를 사용한다. */
const CACHE = "weekly-scheduler-v11";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-180.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE).then((cache) =>
      fetch(req, { cache: "no-store" })
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() =>
          cache.match(req, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;
            if (req.mode === "navigate") return cache.match("./index.html");
            return Response.error();
          })
        )
    )
  );
});
