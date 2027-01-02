import { request } from '../account/api.js';
import { forgetPush } from '../account/device.js';
import { FRAMED } from '../core/device.js';
import { profile } from '../player/profile.js';
import { streak } from '../game/streak.js';

/* Notifications on this device: reminders after a while without a run, and greetings on festivals. They belong to the device, not
   to an account, so they work for guests too. What is sent, and when, is the business of the server (api/push.js, api/notify.js). */
const KEY = 'nomads-run.push.v1',
  SEEN = 20 * 60e3; // the server hears at most this often that the game is open
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const words = (b) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

export const push = {
  on: false,
  reminders: true,
  events: true,
  asked: 0, // when the game last offered it, and how often
  asks: 0,
  seen: 0,
  busy: false,
  problem: '', // denied, failed, offline
  change: () => {}, // set by the screen

  get possible() {
    return !FRAMED && isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  },
  get allowed() {
    return this.possible ? Notification.permission : 'denied';
  },
  /* whose events he gets */
  get land() {
    return Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Karachi' ? 'PK' : profile.data.player.country || '';
  },
  load() {
    try {
      const r = JSON.parse(localStorage.getItem(KEY)) || {};
      for (const k of ['on', 'reminders', 'events']) if (typeof r[k] === 'boolean') this[k] = r[k];
      for (const k of ['asked', 'asks', 'seen']) if (Number.isFinite(r[k])) this[k] = r[k];
    } catch {
      /* private mode */
    }
  },
  store() {
    const { on, reminders, events, asked, asks, seen } = this;
    try {
      localStorage.setItem(KEY, JSON.stringify({ on, reminders, events, asked, asks, seen }));
    } catch {
      /* private mode */
    }
    this.change();
  },
  /* the public key, or '' where the server is not set up for it */
  async key() {
    if (!this.known) {
      const r = await request('/api/push', { method: 'GET' }).catch(() => ({}));
      this.known = r.key || '';
    }
    return this.known;
  },

  /* needs a touch: the browser asks him itself */
  async turnOn() {
    if (this.busy || !this.possible) return false;
    this.busy = true;
    this.problem = '';
    this.change();
    try {
      const say = await Notification.requestPermission();
      if (say !== 'granted') throw Object.assign(new Error(), { why: say === 'denied' ? 'denied' : '' });
      await this.enrol(true);
      this.on = true;
    } catch (e) {
      this.problem = e.why !== undefined ? e.why : e.code === 'offline' ? 'offline' : 'failed';
      this.on = false;
    } finally {
      this.busy = false;
    }
    this.store();
    return this.on;
  },
  async enrol(hello = false) {
    const key = await this.key();
    if (!key) throw new Error('not set up');
    const m = (await navigator.serviceWorker.ready).pushManager;
    let s = await m.getSubscription();
    if (s && words(s.options.applicationServerKey || []) !== key) {
      await s.unsubscribe();
      s = null;
    }
    s ||= await m.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '',
      r = await request('/api/push', {
        timeout: 15000,
        body: {
          do: 'on',
          endpoint: s.endpoint,
          p256dh: words(s.getKey('p256dh')),
          auth: words(s.getKey('auth')),
          zone,
          land: this.land,
          reminders: this.reminders,
          events: this.events,
          streak: streak.days,
          hello
        }
      });
    if (!r.ok) throw new Error('refused');
    this.seen = Date.now();
  },
  async turnOff() {
    this.on = false;
    this.problem = '';
    this.store();
    await forgetPush().catch(() => {});
  },
  /* one of the two kinds, from the settings */
  async want(kind, yes) {
    if (this.busy) return;
    if (!this.on) {
      if (!yes) return;
      Object.assign(this, { reminders: kind === 'reminders', events: kind === 'events' });
      await this.turnOn();
      return;
    }
    this[kind] = yes;
    if (!this.reminders && !this.events) {
      Object.assign(this, { reminders: true, events: true });
      return this.turnOff();
    }
    this.store();
    try {
      await this.enrol();
      this.problem = '';
    } catch {
      this[kind] = !yes;
      this.problem = 'offline';
    }
    this.store();
  },

  /* the game is open: the reminders start counting anew. Also puts right what the browser may have forgotten */
  async here(leaving = false) {
    if (!this.on || this.busy) return;
    if (this.allowed !== 'granted') {
      this.on = false;
      return this.store();
    }
    if (Date.now() - this.seen < SEEN) return;
    try {
      const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (!s) return leaving ? undefined : void (await this.enrol(), this.store());
      const r = await request('/api/push', { body: { do: 'seen', endpoint: s.endpoint, streak: streak.days }, keepalive: leaving });
      if (r.known) this.seen = Date.now();
      else if (!leaving) await this.enrol();
      this.store();
    } catch {
      /* next time */
    }
  },
  start() {
    if (!this.possible) return;
    this.load();
    setTimeout(() => this.here(), 5000);
    document.addEventListener('visibilitychange', () => this.here(document.hidden));
  }
};
