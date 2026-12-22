/* Three Forms — offline shell.
   Network first for the page, so a fresh deploy always wins when online.
   Cache first for icons, which never change within a version.
   Raise the version in CACHE when you redeploy.
   All the apps share one address (johnbui765.github.io), so the cache is named after this repository,
   and this worker reads and deletes only this app's own caches. */
const PREFIX = "irregular-verb-training-1-";
const CACHE = PREFIX + "v2";
const OWN = new RegExp(`^${PREFIX}v\\d+$`);
const OLD = /^three-forms-v\d+$/;   /* the name this app used before; see isOurs() */
const SHELL = ["./", "./index.html", "./manifest.json",
  "./apple-touch-icon.png", "./icon-192.png", "./icon-512.png", "./icon-512-maskable.png"];

/* cache: "reload" = straight from the server, so an update can't mix old and new files */
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.map(async k => {
        if (k !== CACHE && (OWN.test(k) || (OLD.test(k) && await isOurs(k)))) await caches.delete(k);
      })))
      .then(() => self.clients.claim())
  );
});

/* A cache with the old name is deleted only if every file in it belongs to this app. */
async function isOurs(name) {
  const requests = await (await caches.open(name)).keys();
  return requests.length > 0 && requests.every(r => r.url.startsWith(self.registration.scope));
}

const saved = req => caches.open(CACHE).then(c => c.match(req));

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const isPage = req.mode === "navigate" || req.destination === "document";
  if (isPage) {
    e.respondWith(
      fetch(req)
        .then(async res => {
          /* An error page (the site is down for a moment) must never replace the saved app. */
          if (!res.ok) return (await saved("./index.html")) || res;
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put("./index.html", copy));
          return res;
        })
        .catch(() => saved("./index.html"))
    );
  } else {
    e.respondWith(saved(req).then(hit => hit || fetch(req)));
  }
});
