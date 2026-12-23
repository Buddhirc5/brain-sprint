/* Ant Arena service worker.
   - Makes the app installable on phones and shows push notifications.
   - Keeps the app's own files (/assets/…, whose names change with every release, so a saved copy is never out of
     date) on the device: repeat visits start faster. Pages always come from the network first, so every launch is
     the latest release; the saved page is only used when there is no connection.
   - Never touches data: calls to the backend go to another address and are not handled here. */
const FILES = "aa-files-v1";
const PAGE = "aa-page-v1";
const MAX_FILES = 220;

self.addEventListener("install", (e) => {
  self.skipWaiting();
  // save the page now, so the app opens without a connection from the first visit on
  e.waitUntil(caches.open(PAGE).then((c) => c.add("/")).catch(() => undefined));
});
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith("aa-") && k !== FILES && k !== PAGE) await caches.delete(k);
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => undefined);
      await self.clients.claim();
    })(),
  ),
);

async function file(req) {
  const c = await caches.open(FILES);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === "basic") {
    const copy = res.clone();
    c.put(req, copy)
      .then(async () => {
        const keys = await c.keys(); // oldest first: files from past releases go
        for (const k of keys.slice(0, Math.max(0, keys.length - MAX_FILES))) await c.delete(k);
      })
      .catch(() => undefined); // storage full
  }
  return res;
}

async function page(e) {
  const c = await caches.open(PAGE);
  try {
    const res = (await e.preloadResponse) || (await fetch(e.request));
    if (res.ok && res.type === "basic" && new URL(res.url).pathname === "/") e.waitUntil(c.put("/", res.clone()).catch(() => undefined));
    return res;
  } catch (err) {
    const saved = await c.match("/");
    if (saved) return saved;
    throw err;
  }
}

self.addEventListener("fetch", (e) => {
  const { request: r } = e;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;
  if (r.mode === "navigate") return e.respondWith(page(e));
  // sounds are streamed in ranges, so they stay with the browser's own cache
  if (u.pathname.startsWith("/assets/") && !r.headers.has("range") && /\.(js|css|woff2|webp)$/.test(u.pathname)) e.respondWith(file(r));
});
self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { body: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.registration.showNotification(d.title || "Ant Arena", {
      body: d.body || "",
      icon: "/icon-192.png",
      badge: "/badge-96.png",
      tag: d.tag || undefined,
      renotify: !!d.tag,
      data: { url: d.url || "/#/app" },
    }),
  );
});

// tap a notification: bring the app forward on that page, or open it
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/#/app", self.location.origin);
  if (url.origin !== self.location.origin) return; // only ever open our own pages
  e.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const win = wins.find((c) => new URL(c.url).origin === self.location.origin);
      if (win) {
        await win.focus();
        win.postMessage({ type: "open", url: url.href });
        return;
      }
      await self.clients.openWindow(url.href);
    })(),
  );
});
