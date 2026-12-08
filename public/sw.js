const CACHE_NAME = "smartbench-pwa-v1";
const PRECACHE_URLS = [
    "/site.webmanifest",
    "/app/time-clock",
    "/app/supervisor",
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches
            .open(CACHE_NAME)
            .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((k) => k !== CACHE_NAME)
                        .map((k) => caches.delete(k))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (event) => {
    const req = event.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith("/api/")) return;

    event.respondWith(
        fetch(req)
            .then((res) => {
                if (res && res.status === 200 && res.type === "basic") {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
                }
                return res;
            })
            .catch(() => caches.match(req))
    );
});

self.addEventListener("sync", (event) => {
    if (event.tag === "sync-time-clock-events") {
        event.waitUntil(
            self.clients.matchAll({ type: "window" }).then((clients) => {
                clients.forEach((client) =>
                    client.postMessage({ type: "SYNC_TIME_CLOCK_EVENTS" })
                );
            })
        );
    }
});
