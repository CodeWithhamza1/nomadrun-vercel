import { audio } from '../audio/audio.js';
import { FRAMED, IOS } from '../core/device.js';
import { $ } from '../core/helpers.js';
import { ui } from './ui.js';

/* Install to home screen or desktop. Chrome, Edge and Samsung Internet hand over a real install prompt; Safari has none,
   so it gets the two or three taps written out. The button never shows where installing cannot work. */
export const app = {
  ask: null,
  get inside() {
    return (
      ['fullscreen', 'standalone', 'minimal-ui'].some(
        (m) => matchMedia(`(display-mode: ${m})`).matches && !(m === 'fullscreen' && document.fullscreenElement)
      ) || navigator.standalone === true
    );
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
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* game still runs, only without offline play */
      });
    this.show();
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
