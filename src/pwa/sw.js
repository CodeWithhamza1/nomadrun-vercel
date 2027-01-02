/* Nomad's Run: makes the game installable and playable offline.
   The page is asked for from the network first, so a new deployment reaches players on their next start.
   Files under /assets/ carry a hash in their name and never change, so the saved copy is always right.

   What is stored on the phone, and nothing else:
   - for everybody: the page, its code, fonts and icons (under 2 MB), and the privacy and account deletion pages
   - for an installed game: the photographs the lands are made of and the recordings of effects, landscapes and weather (about
     17 MB together), and each tune once it has been played
   __VERSION__, __FILES__ and __MEDIA__ are filled in by vite.config.js on every build. */
const VERSION = 'nomadsrun-__VERSION__';
const FILES = __FILES__;
const MEDIA = __MEDIA__;
const HEARD = 'nomadsrun-sounds';
const PAGE = '/';
const MORE = ['/privacy', '/delete-account']; // pages of their own beside the game
const WAIT = 6000;

const code = (f) => f.startsWith('/assets/');
self.addEventListener('install', (e) => {
  /* the page and its code must be saved together; one missing icon must not stop that */
  e.waitUntil(
    caches
      .open(VERSION)
      .then(async (c) => {
        /* named by their content: the copy the browser has just fetched for the page itself is the right one */
        await c.addAll([new Request(PAGE, { cache: 'reload' }), ...FILES.filter(code)]);
        await Promise.allSettled(
          [...MORE.map((f) => new Request(f, { cache: 'reload' })), ...FILES.filter((f) => !code(f))].map((f) => c.add(f))
        );
      })
      .then(() => self.skipWaiting())
  );
});
const older = async () => (await caches.keys()).filter((n) => n.startsWith('nomadsrun-') && n !== VERSION && n !== HEARD);
self.addEventListener('activate', (e) => {
  /* keep the previous build's files for now: a tab that is still open may ask for them */
  e.waitUntil(
    older()
      .then((old) => Promise.all([...old.slice(0, -1).map((n) => caches.delete(n)), prune()]))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  const u = new URL(r.url);
  /* sign-in, sync and leaderboard calls are never cached here */
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (r.mode === 'navigate') {
    /* any other address is the network's business: the game must not open in its place */
    const at = MORE.includes(u.pathname) ? u.pathname : u.pathname === PAGE || u.pathname === '/index.html' ? PAGE : '';
    return at ? e.respondWith(page(e, at)) : undefined;
  }
  if (MEDIA.includes(u.pathname)) return e.respondWith(media(e, u.pathname));
  if (!FILES.includes(u.pathname) && !u.pathname.startsWith('/assets/')) return;
  e.respondWith(caches.match(u.pathname).then((hit) => hit || fetch(r)));
});
/* a notification from the game's server. While he is playing there is nothing to remind him of */
self.addEventListener('push', (e) => {
  let m = {};
  try {
    m = e.data.json();
  } catch {
    /* an empty one still has to be shown: browsers insist on it */
  }
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => {
      if (m.tag !== 'hello' && open.some((c) => c.visibilityState === 'visible')) return;
      return self.registration.showNotification(m.title || "Nomad's Run", {
        body: m.body || 'The road is waiting.',
        icon: '/icon-192.png',
        badge: '/badge-96.png',
        tag: m.tag || 'nomad',
        lang: 'en'
      });
    })
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => {
      const game = open.find((c) => ['/', '/index.html'].includes(new URL(c.url).pathname));
      return game ? game.focus() : self.clients.openWindow('/');
    })
  );
});
/* the browser gave this device a new address: the game says so to the server at its next start, and until then the worker does */
self.addEventListener('pushsubscriptionchange', (e) => {
  const old = e.oldSubscription;
  if (!old) return;
  e.waitUntil(
    (async () => {
      const s = e.newSubscription || (await self.registration.pushManager.subscribe(old.options)),
        k = s.toJSON().keys,
        tell = (body) =>
          fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(
            () => {}
          ),
        zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      await tell({ do: 'on', endpoint: s.endpoint, p256dh: k.p256dh, auth: k.auth, zone, land: zone === 'Asia/Karachi' ? 'PK' : '' });
      await tell({ do: 'off', endpoint: old.endpoint });
    })()
  );
});
/* messages from the page (ui/install.js) */
self.addEventListener('message', (e) => {
  const what = e.data && e.data.nomad;
  if (what === 'keep') e.waitUntil(keep());
  if (what === 'tidy') e.waitUntil(tidy());
});

/* the browser may have the file already: then nothing is downloaded, and otherwise it is stored here only, not twice */
async function grab(path) {
  const q = await fetch(path, { cache: 'only-if-cached', mode: 'same-origin' }).catch(() => null);
  return q && q.status === 200 ? q : fetch(path, { cache: 'no-store' });
}
async function media(e, path) {
  const hit = await caches.match(path);
  if (hit) return hit;
  /* the store exists only on a phone that has the game installed; the rest of a broken download is not worth keeping */
  if (e.request.headers.has('range') || !(await caches.has(HEARD))) return fetch(e.request);
  const r = await grab(path);
  if (r.status === 200) {
    const copy = r.clone();
    /* a full phone must not cost the player the sound or the picture */
    e.waitUntil(
      caches
        .open(HEARD)
        .then((c) => c.put(path, copy))
        .catch(() => {})
    );
  }
  return r;
}
let keeping = null;
function keep() {
  return (keeping =
    keeping ||
    (async () => {
      const c = await caches.open(HEARD);
      for (const f of MEDIA.filter((s) => !/\/music-/.test(s)))
        if (!(await c.match(f))) {
          const r = await grab(f);
          if (r.status === 200) await c.put(f, r);
        }
    })()
      .catch(() => {
        /* no signal or no room: what is there is good, the next start goes on */
      })
      .finally(() => (keeping = null)));
}
/* a page of this build is up. If it is the only one, nobody needs the older build any more */
async function tidy() {
  if ((await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).length > 1) return;
  await Promise.all((await older()).map((n) => caches.delete(n)));
}
/* recordings and photographs that a newer build no longer uses */
async function prune() {
  if (!(await caches.has(HEARD))) return;
  const c = await caches.open(HEARD);
  for (const q of await c.keys()) if (!MEDIA.includes(new URL(q.url).pathname)) await c.delete(q);
}
async function page(e, at) {
  const c = await caches.open(VERSION);
  const net = fetch(e.request.url, { cache: 'no-cache' });
  net.catch(() => {});
  const saved = await c.match(at);
  if (!saved) return net;
  try {
    const q = await Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error('slow')), WAIT))]);
    return q.ok ? q : saved;
  } catch {
    return saved;
  }
}
