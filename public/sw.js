// Service worker, so HR's check-in scanner (/staff/checkin) opens with no internet at the venue.
// Pages and files: network first, with a short wait, then the copy kept on the device. Each page asks
// for its own files to be kept as soon as it has loaded (the "keep" message), so one visit while
// connected is enough. API answers are never kept (guests' invitations and cards are not stored on
// their devices); check-ins are kept by the scanner page itself until sent. A new CACHE name clears
// what earlier versions kept, including guests' cards.
const CACHE = 'imet-shell-v8';
const keepable = (u) => u.origin === self.location.origin && !u.pathname.startsWith('/api/');
const WAIT_MS = 4000; // a weak hotel connection: stop waiting and use the kept copy

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type !== 'keep' || !Array.isArray(data.urls)) return;
  const urls = data.urls.map((u) => new URL(u, self.location.origin))
    .filter(keepable);
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.all(urls.map((u) =>
    fetch(u, { cache: 'no-cache' }).then((res) => (res.ok ? cache.put(u, res) : null)).catch(() => null)
  ))));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || !keepable(url)) return;
  // A page is the same whatever its ?token= says (the page reads it).
  const kept = () => caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then((hit) => hit || Response.error());
  event.respondWith(new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (!done) { done = true; resolve(r); } };
    const timer = setTimeout(() => kept().then((hit) => { if (hit.type !== 'error') finish(hit); }), WAIT_MS);
    fetch(req)
      .then((res) => {
        clearTimeout(timer);
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((cache) => cache.put(req, copy)); }
        finish(res);
      })
      .catch(() => { clearTimeout(timer); kept().then(finish); });
  }));
});
