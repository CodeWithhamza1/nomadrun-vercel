import { ApiError, rpc } from '../account/api.js';
import { config } from '../account/config.js';
import { forgetDevice, forgetPush } from '../account/device.js';
import { session } from '../account/session.js';
import { DEFAULTS, SAVE, guard, persist } from '../core/save.js';
import { state } from '../game/state.js';
import { stage } from '../render/stage.js';
import { ui } from '../ui/ui.js';
import { profile, uid } from './profile.js';
import { ranks } from './ranks.js';
import { trove } from './trove.js';

/* ONLINE SAVE
   The game always plays from this device and never waits for the server.

   base     what the server is known to have counted already
   pending  one change set (now minus base) with its own id. It is sent again and again, unchanged, until the server
            confirms it. The server counts each id once, so a lost reply can not add coins twice.
   inbox    the server's answer, held until the player is on the menu so that nothing changes under a running game

   Two devices add up: coins and totals travel as differences, owned items are merged, bests keep the higher number. */

const KEY = 'nomads-run.link.v1';
const OWNED = ['heroes', 'outfits', 'unlocked'];
const WORN = ['hero', 'outfit', 'skin'];
const BEST = ['best', 'bestDist', 'bestLevel'];
const SERVER_NAME = { unlocked: 'cloaks', skin: 'cloak' };
const named = (k) => SERVER_NAME[k] || k;
const copy = (v) => JSON.parse(JSON.stringify(v));
const isUuid = (v) => /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);

/* everything that is synced, as one plain object */
function snap() {
  const s = {};
  for (const k of ['coins', 'shards', ...OWNED, ...WORN, ...BEST]) s[k] = SAVE[k];
  const { stats, maps, badges } = profile.data;
  return copy({ ...s, stats, maps, badges });
}
/* what a brand-new player starts with, on the server as well */
function blank() {
  const s = {};
  for (const k of ['coins', 'shards', ...OWNED, ...WORN, ...BEST]) s[k] = DEFAULTS[k];
  return copy({ ...s, stats: {}, maps: {}, badges: {} });
}
function counts(now, base = {}) {
  const d = {};
  for (const k in now) {
    const n = Math.round(now[k] - (base[k] || 0));
    if (n > 0) d[k] = n;
  }
  return d;
}
const filled = (o) => Object.keys(o).length > 0;
/* leaves the first forty of a set of counters in it and marks the others as not sent */
function hold(d, sent, base) {
  for (const k of Object.keys(d || {}).slice(40)) {
    delete d[k];
    sent[k] = (base && base[k]) || 0;
  }
}

/* only what differs, so a normal sync is a few hundred bytes */
function difference(now, base) {
  const d = {};
  if (now.coins !== base.coins) d.coins = now.coins - base.coins;
  if (now.shards.some((n, i) => n !== base.shards[i])) d.shards = now.shards.map((n, i) => n - base.shards[i]);
  for (const k of OWNED) {
    const more = now[k].filter((i) => !base[k].includes(i));
    if (more.length) d[named(k)] = more;
  }
  for (const k of WORN) if (now[k] !== base[k]) d[named(k)] = now[k];
  for (const k of BEST) if (now[k] > base[k]) d[k] = now[k];
  const stats = counts(now.stats, base.stats);
  if (filled(stats)) d.stats = stats;
  const maps = {};
  for (const m in now.maps) {
    const c = counts(now.maps[m], base.maps[m]);
    if (filled(c)) maps[m] = c;
  }
  if (filled(maps)) d.maps = maps;
  const badges = {};
  for (const k in now.badges) if (!base.badges[k]) badges[k] = now.badges[k];
  if (filled(badges)) d.badges = badges;
  return d;
}

const same = (a, b) => !filled(difference(a, b)) && !filled(difference(b, a));

/* the server's answer in the same shape as snap() */
function fromServer(r) {
  const p = r.progress;
  const s = {};
  for (const k of ['coins', 'shards', ...OWNED, ...WORN, ...BEST]) s[k] = p[named(k)];
  return copy({ ...s, stats: r.stats, maps: r.maps, badges: r.badges });
}

export const cloud = {
  link: null, // { uid, base, pending, inbox, first, named, at }
  status: 'idle', // idle, syncing, offline, slow
  busy: null,
  timer: 0,
  wait: 0,
  stale: false,

  get on() {
    return config.on;
  },
  get signedIn() {
    return !!this.link;
  },
  get expired() {
    return !!this.link && (!session.now || session.now.expired);
  },
  /* no network while someone is running */
  get quiet() {
    return state === 'menu' || state === 'gameover';
  },
  get waiting() {
    return profile.data.outbox.length;
  },
  get unsaved() {
    return !!this.link && (!!this.link.pending || this.waiting > 0 || filled(difference(snap(), this.link.base)));
  },

  load() {
    if (!this.on) return;
    guard.locked = () => this.stale;
    session.load();
    try {
      this.link = JSON.parse(localStorage.getItem(KEY));
    } catch {
      this.link = null;
    }
    addEventListener('online', () => {
      this.wait = 0;
      this.soon(500);
    });
    /* another tab has synced: what this one holds is out of date, so it starts over instead of saving over it */
    addEventListener('storage', (e) => {
      if (e.key !== KEY || (!e.newValue && !this.link)) return;
      const other = e.newValue && JSON.parse(e.newValue);
      if (other && this.link && other.uid === this.link.uid && same(other.base, this.link.base)) return;
      this.stale = true;
      this.refresh();
    });
    document.addEventListener('visibilitychange', () => this.refresh());
    if (this.link) this.soon(1500);
  },
  refresh() {
    if (this.stale && !document.hidden && this.quiet) location.reload();
  },
  store() {
    if (this.stale) return;
    try {
      if (this.link) localStorage.setItem(KEY, JSON.stringify(this.link));
      else localStorage.removeItem(KEY);
    } catch {
      /* private mode */
    }
  },

  /* ask for a sync a little later; several quick changes become one */
  soon(ms = 0) {
    if (!this.on || !this.link) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.quiet) this.sync().catch(() => {});
    }, ms);
  },
  /* the menu is open: take in what arrived during the last run, then look for more */
  atMenu() {
    if (!this.link) return;
    this.refresh();
    this.apply();
    this.soon(300);
  },
  /* the page is going away: send without waiting for an answer; whatever is not confirmed is sent again next time */
  leave() {
    if (!this.on || !this.link || this.busy || this.stale || !this.unsaved) return;
    const s = session.now;
    if (!s || s.expired || s.until < Date.now() / 1000 + 5) return;
    const body = this.pack();
    if (JSON.stringify(body).length < 60000) rpc('sync_player', { change: body }, { token: s.access, keepalive: true }).catch(() => {});
  },

  pack() {
    const L = this.link;
    if (!L.pending) {
      const now = snap();
      const change = difference(now, L.base);
      /* the server takes forty counters of a kind at once: the rest waits for the next change set */
      hold(change.stats, now.stats, L.base.stats);
      for (const m in change.maps) hold(change.maps[m], now.maps[m], L.base.maps[m]);
      /* the first change set carries everything done as a guest and uses the guest's own id: it can be claimed once, by one account */
      const op = L.first && isUuid(profile.data.player.id) ? profile.data.player.id : uid();
      if (L.first || filled(change)) {
        L.pending = { change: { ...change, op, ...(L.first && { guest: true }) }, sent: now };
        this.store();
      }
    }
    return { ...(L.pending ? L.pending.change : {}), ...(L.first && { history: true }), runs: profile.data.outbox };
  },

  /* resolves when the server has everything, rejects with an ApiError */
  sync() {
    if (!this.link || this.stale) return Promise.reject(new ApiError('signed_out'));
    this.busy ||= this.work().finally(() => {
      this.busy = null;
      ui.sync();
    });
    return this.busy;
  },
  async work() {
    const L = this.link;
    this.status = 'syncing';
    ui.sync();
    try {
      for (let round = 0; round < 3; round++) {
        const body = this.pack();
        const sent = L.pending ? L.pending.sent : snap();
        const runs = profile.data.outbox;
        const reply = await this.call(body);
        if (this.link !== L) return; // signed out meanwhile
        if (reply.slow) throw new ApiError('slow');
        L.pending = null;
        L.base = sent;
        L.first = false;
        L.at = Date.now();
        L.inbox = { reply, sent };
        /* a run that was continued during the request is a new object and stays in line */
        profile.data.outbox = profile.data.outbox.filter((r) => !runs.includes(r));
        profile.write();
        this.store();
        if (state === 'menu') this.apply();
        if (!this.unsaved || !this.quiet) break;
      }
      this.status = 'idle';
      this.wait = 0;
    } catch (e) {
      if (this.link !== L) return;
      this.status = e.code === 'slow' ? 'slow' : 'offline';
      this.wait = Math.min(300, this.wait ? this.wait * 2 : e.code === 'slow' ? 60 : 5);
      if (!this.expired) this.soon(this.wait * 1000);
      throw e;
    }
  },
  async call(change) {
    try {
      return await rpc('sync_player', { change }, { token: await session.token() });
    } catch (e) {
      if (e.status !== 401 || this.expired) throw e;
      return rpc('sync_player', { change }, { token: await session.token(true) });
    }
  },

  /* server state plus whatever happened here since the change set was packed */
  apply() {
    const L = this.link;
    if (!L || !L.inbox || state !== 'menu') return;
    const { reply, sent } = L.inbox;
    const worth = profile.worth;
    const S = fromServer(reply);
    const now = snap();
    const plus = (server, a, b) => Math.max(0, (server || 0) + (a || 0) - (b || 0));
    SAVE.coins = plus(S.coins, now.coins, sent.coins);
    SAVE.shards = now.shards.map((n, i) => plus(S.shards[i], n, sent.shards[i]));
    for (const k of OWNED) SAVE[k] = [...new Set([0, ...S[k], ...now[k].filter((i) => !sent[k].includes(i))])].sort((a, b) => a - b);
    for (const k of WORN) if (now[k] === sent[k]) SAVE[k] = S[k];
    for (const k of BEST) SAVE[k] = Math.max(S[k], now[k] > sent[k] ? now[k] : 0);
    const D = profile.data;
    for (const k in D.stats) D.stats[k] = plus(S.stats[k], now.stats[k], sent.stats[k]);
    for (const m in D.maps) for (const k in D.maps[m]) D.maps[m][k] = plus(S.maps[m] && S.maps[m][k], now.maps[m][k], sent.maps[m][k]);
    D.badges = { ...Object.fromEntries(Object.entries(now.badges).filter(([k]) => !sent.badges[k])), ...S.badges };
    if (reply.runs) {
      const mine = new Set(D.outbox.map((r) => r.id));
      D.runs = [...D.outbox, ...reply.runs.filter((r) => !mine.has(r.id))].sort((a, b) => b.at - a.at).slice(0, 30);
    }
    const p = reply.player;
    Object.assign(D.player, { id: p.id, created: p.created, name: p.name || D.player.name, country: p.country || D.player.country });
    L.base = S;
    L.named = !!p.name;
    L.inbox = null;
    profile.data = profile.shape(D);
    trove.shift(worth);
    trove.mark(profile.rankAt(trove.seen).n);
    this.store();
    persist();
    profile.write();
    if (stage.nomad) stage.nomad.wearing(SAVE);
    ui.progress();
  },

  /* a player has just signed in (or signed in again after the session ran out) */
  async begin(s) {
    if (this.link && this.link.uid !== s.uid) throw new ApiError('other_account');
    session.store(s);
    if (!this.link) this.link = { uid: s.uid, base: blank(), pending: null, inbox: null, first: true, named: true, at: 0 };
    this.wait = 0;
    this.store();
    if (this.busy) await this.busy.catch(() => {});
    await this.sync();
  },
  /* back to a fresh guest; settings stay */
  end() {
    clearTimeout(this.timer);
    this.link = null;
    this.status = 'idle';
    session.end();
    ranks.forget();
    this.store();
    const clear = blank();
    for (const k of ['coins', 'shards', ...OWNED, ...WORN, ...BEST]) SAVE[k] = clear[k];
    for (const k of ['charm', 'tickets', 'quest', 'daily', 'week', 'streak', 'trove']) SAVE[k] = copy(DEFAULTS[k]);
    profile.data = profile.shape(null);
    trove.load();
    persist();
    profile.write();
    if (stage.nomad) stage.nomad.wearing({ skin: 0, hero: 0, outfit: 0 });
    ui.progress();
    ui.sync();
  },

  /* the account was deleted: nothing of it stays on this device, and nothing is written any more until the page has started anew */
  erase() {
    clearTimeout(this.timer);
    this.stale = true;
    this.link = null;
    session.now = null;
    ranks.forget();
    forgetPush().catch(() => {});
    forgetDevice();
  },

  async rename(name, country) {
    const r = await rpc('save_identity', { name, country }, { token: await session.token() });
    if (r.error) throw new ApiError(r.error);
    Object.assign(profile.data.player, { name, country });
    this.link.named = true;
    this.store();
    profile.write();
    ui.progress();
  },

  /* one line for the settings and profile screens */
  get line() {
    const n = this.waiting;
    if (!this.link) return 'Saved on this device only';
    if (this.expired) return 'Sign in again to save online';
    if (this.status === 'syncing') return 'Saving online';
    if (this.status !== 'idle') return n ? `Offline. ${n} ${n === 1 ? 'run' : 'runs'} waiting` : 'Offline. Will save later';
    if (!this.link.at) return 'Not saved online yet';
    const d = new Date(this.link.at);
    const today = d.toDateString() === new Date().toDateString();
    return (
      'Saved online ' +
      (today
        ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
        : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))
    );
  }
};
