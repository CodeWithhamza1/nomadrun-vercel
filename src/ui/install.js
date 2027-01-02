import { audio } from '../audio/audio.js';
import { FRAMED, IOS, installed } from '../core/device.js';
import { $ } from '../core/helpers.js';
import { state } from '../game/state.js';
import { vault } from '../render/vault.js';
import { back } from './back.js';
import { reward } from './reward.js';
import { ui } from './ui.js';

const LOOK = 3600e3; // milliseconds between two looks for a new version
export const idle = () => state === 'menu' && !ui.sheet && !back.open && !vault.on && !reward.busy;

/* Install to home screen or desktop. Chrome, Edge and Samsung Internet hand over a real install prompt; Safari has none,
   so it gets the two or three taps written out. The button never shows where installing cannot work. */
export const app = {
  ask: null,
  get inside() {
    return installed();
  },
  init() {
    addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.ask = e;
      this.show();
    });
    addEventListener('appinstalled', () => {
      this.ask = null;
      this.show();
      this.keep(true);
    });
    $('nrsw-install').addEventListener('click', async () => {
      audio.init();
      audio.play('tap');
      const q = this.ask;
      if (!q) {
        ui.openSheet('install');
        return;
      }
      this.ask = null;
      try {
        q.prompt();
        await q.userChoice;
      } catch (e) {
        /* closed */
      }
      this.show();
    });
    if ('serviceWorker' in navigator && window.isSecureContext && !FRAMED && location.protocol !== 'file:')
      navigator.serviceWorker
        .register('/sw.js')
        .then(() => {
          setTimeout(() => this.keep(this.inside), 9000);
          this.follow();
        })
        .catch(() => {
          /* game still runs, only without offline play */
        });
    this.show();
  },
  /* An installed game can stay open in the background for days and would never notice a new version. When the player comes back to
     it after an hour or more it looks for one, and moves to it only from the plain menu: never in a run, a screen or a form. */
  follow() {
    const script = document.querySelector('script[src^="/assets/"]');
    if (!script) return; // not a finished build
    const mine = script.getAttribute('src');
    let looked = Date.now(),
      ready = false;
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden) return;
      const back = Date.now();
      if (!ready && back - looked >= LOOK) {
        looked = back;
        try {
          const r = await fetch('/', { cache: 'no-cache' });
          ready = r.ok && !(await r.text()).includes(mine);
        } catch {
          /* no signal: next time */
        }
      }
      /* on a slow connection the player has gone on by now: then at the next return */
      if (ready && Date.now() - back < 3000 && !document.hidden && idle()) location.reload();
    });
  },
  /* An installed game keeps the photographs of its lands, its effects and landscapes on the phone (about 13 MB); each tune joins them when it is first
     played. A visitor in a browser tab stores none of that. Either way what an older version left behind goes. */
  async keep(on) {
    if (!('serviceWorker' in navigator)) return;
    const net = navigator.connection || {},
      w = (await navigator.serviceWorker.ready).active;
    if (!w) return;
    w.postMessage({ nomad: 'tidy' });
    if (!on) return;
    if (!net.saveData) w.postMessage({ nomad: 'keep' });
    /* so that the phone does not clear the player's progress when it runs short of space */
    if (this.inside && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  },
  get steps() {
    const ua = navigator.userAgent,
      safari = /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg|Android/.test(ua);
    if (IOS) return ['Tap the Share button', 'Choose "Add to Home Screen"', 'Tap Add'];
    if (safari && /Mac/.test(ua)) return ['Open the File menu', 'Choose "Add to Dock"', 'Click Add'];
    return null;
  },
  show() {
    const s = this.steps,
      on = (!this.inside && !FRAMED && location.protocol === 'https:' && !!s) || (!!this.ask && !this.inside);
    $('nrsw-install').hidden = !on;
    if (s) {
      const l = $('nrsw-steps');
      l.textContent = '';
      for (const t of s) {
        const e = document.createElement('li');
        e.textContent = t;
        l.append(e);
      }
    }
  }
};
app.init();
