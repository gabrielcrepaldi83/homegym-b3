const CACHE_NAME = "ta-pago-v3";
const SHARE_CACHE_NAME = "fitdays-share-cache";
const SHARED_FILE_KEY = "/homegym-b3/__shared_fitdays_file__";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(CORE_ASSETS).catch(() => {});
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== SHARE_CACHE_NAME)
          .map((k) => caches.delete(k))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  if (event.request.method === "POST" && url.pathname.endsWith("/share-target")) {
    event.respondWith((async () => {
      try {
        const formData = await event.request.formData();
        let file = formData.get("fitdays_file");

        if (!file) {
          for (const [, val] of formData.entries()) {
            if (val && typeof val === "object" && typeof val.arrayBuffer === "function") {
              file = val;
              break;
            }
          }
        }

        if (file && typeof file.arrayBuffer === "function") {
          const buf = await file.arrayBuffer();
          const cache = await caches.open(SHARE_CACHE_NAME);
          await cache.put(SHARED_FILE_KEY, new Response(buf, {
            headers: {
              "Content-Type": file.type || "application/octet-stream",
              "X-File-Name": encodeURIComponent(file.name || "fitdays_export.xlsx")
            }
          }));
        }
      } catch (err) {
        // Segue o redirecionamento mesmo se o payload vier vazio
      }

      return Response.redirect("/homegym-b3/?importar_fitdays=1", 303);
    })());
    return;
  }

  if (event.request.method !== "GET") return;
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) {
        fetch(event.request).then((res) => {
          if (res && res.status === 200) {
            caches.open(CACHE_NAME).then((c) => c.put(event.request, res.clone()));
          }
        }).catch(() => {});
        return cached;
      }
      return fetch(event.request).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
        }
        return res;
      }).catch(() => caches.match("./index.html"));
    })
  );
});
