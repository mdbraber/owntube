const STATIC_CACHE = "owntube-static-v10";
const PAGE_CACHE = "owntube-pages-v10";
const IMAGE_CACHE = "owntube-images-v10";
const STATIC_ASSETS = [
  "/",
  "/manifest.webmanifest",
  "/logo-dark.png?v=9",
  "/logo-light.png?v=9",
  "/favicon-dark.ico?v=9",
  "/favicon-light.ico?v=9",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(STATIC_ASSETS)),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key !== STATIC_CACHE &&
                key !== PAGE_CACHE &&
                key !== IMAGE_CACHE,
            )
            .map((oldKey) => caches.delete(oldKey)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;
  if (reqUrl.pathname.startsWith("/api/")) return;
  // Next's client-side navigations and prefetches fetch an RSC payload for the
  // target URL. Answering one from a cache (or with another page) renders the
  // wrong route, so they always go to the network.
  if (
    event.request.headers.get("RSC") === "1" ||
    reqUrl.searchParams.has("_rsc")
  ) {
    return;
  }

  const isDocument = event.request.mode === "navigate";
  const isNextStaticAsset = reqUrl.pathname.startsWith("/_next/static/");
  const isScriptOrStyle =
    reqUrl.pathname.endsWith(".js") || reqUrl.pathname.endsWith(".css");
  const isImage =
    reqUrl.pathname.endsWith(".png") ||
    reqUrl.pathname.endsWith(".jpg") ||
    reqUrl.pathname.endsWith(".jpeg") ||
    reqUrl.pathname.endsWith(".webp") ||
    reqUrl.pathname.endsWith(".svg");
  // Playback media (manifests, segments, captions) streams with Range requests
  // and must never come from, or go into, a cache. Images under /media/
  // (thumbnails, avatars) still get the image cache below.
  if (reqUrl.pathname.startsWith("/media/") && !isImage) return;

  if (isScriptOrStyle) {
    // Network-first avoids serving stale CSS/JS after deploy.
    event.respondWith(
      fetch(event.request)
        .then((resp) => {
          if (resp.ok) {
            const copy = resp.clone();
            void caches
              .open(STATIC_CACHE)
              .then((cache) => cache.put(event.request, copy));
          }
          return resp;
        })
        .catch(() =>
          caches.match(event.request).then((hit) => hit || Response.error()),
        ),
    );
    return;
  }

  if (isNextStaticAsset) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((resp) => {
          if (resp.ok) {
            const copy = resp.clone();
            void caches
              .open(STATIC_CACHE)
              .then((cache) => cache.put(event.request, copy));
          }
          return resp;
        });
      }),
    );
    return;
  }

  if (isImage) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const network = fetch(event.request)
          .then((resp) => {
            if (resp.ok) {
              const copy = resp.clone();
              void caches
                .open(IMAGE_CACHE)
                .then((cache) => cache.put(event.request, copy));
            }
            return resp;
          })
          .catch(() => cached || Response.error());
        return cached || network;
      }),
    );
    return;
  }

  if (isDocument) {
    event.respondWith(
      fetch(event.request)
        .then((resp) => {
          if (resp.ok) {
            const copy = resp.clone();
            void caches
              .open(PAGE_CACHE)
              .then((cache) => cache.put(event.request, copy));
          }
          return resp;
        })
        // Offline: the same page from the cache, never a different one. A
        // fallback to "/" made a failed /watch navigation render the home
        // page under the /watch URL. Nothing cached: a small offline page
        // with a retry, not the browser's network-error screen.
        .catch(() =>
          caches.match(event.request).then((hit) => hit || offlinePage()),
        ),
    );
    return;
  }

  // Anything else: network first, the same URL from the cache when offline.
  event.respondWith(
    fetch(event.request).catch(() =>
      caches.match(event.request).then((hit) => hit || Response.error()),
    ),
  );
});

function offlinePage() {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark light"><title>Offline · OwnTube</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;text-align:center;padding:24px}
button,a{font:inherit;margin:6px;padding:10px 18px;border-radius:999px;border:1px solid currentColor;background:none;color:inherit;text-decoration:none;cursor:pointer}</style>
</head><body><main><h1>You're offline</h1><p>This page isn't saved for offline use.</p>
<button onclick="location.reload()">Retry</button><a href="/">Home</a></main></body></html>`;
  return new Response(html, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
