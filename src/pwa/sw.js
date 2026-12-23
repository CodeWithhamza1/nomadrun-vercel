/* Nomad's Run: makes the game installable and playable offline.
   The page is asked for from the network first, so a new deployment reaches players on their next start.
   Files under /assets/ carry a hash in their name and never change, so the saved copy is always right.
   __VERSION__ and __FILES__ are filled in by vite.config.js on every build. */
const VERSION = 'nomadsrun-__VERSION__';
const FILES = __FILES__;
const PAGE = '/';
const WAIT = 6000;

self.addEventListener('install', (e) => {
  /* the page and its code must be saved together; one missing icon must not stop that */
  e.waitUntil(
    caches
      .open(VERSION)
      .then(async (c) => {
        await c.addAll([PAGE, ...FILES.filter((f) => f.startsWith('/assets/'))].map((f) => new Request(f, { cache: 'reload' })));
        await Promise.allSettled(FILES.filter((f) => !f.startsWith('/assets/')).map((f) => c.add(f)));
      })
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (e) => {
  /* keep the previous build's files too: a tab that is still open may ask for them */
  e.waitUntil(
    caches
      .keys()
      .then((k) => {
        const old = k.filter((n) => n.startsWith('nomadsrun-') && n !== VERSION);
        return Promise.all(old.slice(0, -1).map((n) => caches.delete(n)));
      })
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  const u = new URL(r.url);
  /* sign-in, sync and leaderboard calls are never cached here */
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (r.mode === 'navigate') return e.respondWith(page(e));
  if (!FILES.includes(u.pathname) && !u.pathname.startsWith('/assets/')) return;
  e.respondWith(caches.match(u.pathname).then((hit) => hit || fetch(r)));
});
async function page(e) {
  const c = await caches.open(VERSION);
  const net = fetch(e.request.url, { cache: 'no-cache' });
  net.catch(() => {});
  const saved = await c.match(PAGE);
  if (!saved) return net;
  try {
    const q = await Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error('slow')), WAIT))]);
    return q.ok ? q : saved;
  } catch {
    return saved;
  }
}
