import { vault } from '../render/vault.js';
import { guide } from '../ui/guide.js';
import { purchase } from '../ui/purchase.js';
import { reward } from '../ui/reward.js';
import { audio } from '../audio/audio.js';
import { SAVE } from '../core/save.js';
import { revive } from '../game/powerups.js';
import { charm } from '../game/charm.js';
import { act } from '../game/rules.js';
import { satchel } from '../game/satchel.js';
import { G, go, p, start, state } from '../game/state.js';
import { ui } from '../ui/ui.js';
import { mode } from '../race/mode.js';

export const SWIPE_MS = 170;
// swipe distance (default 30 px) inside 170 ms = distance + velocity check
export const input = {
  pts: new Map(),
  twin: false,
  tap: null,
  init() {
    const o = { passive: false };
    addEventListener('pointerdown', (e) => this.down(e), o);
    addEventListener('pointermove', (e) => this.move(e), o);
    addEventListener('pointerup', (e) => this.up(e), o);
    addEventListener('pointercancel', (e) => this.up(e, true), o);
    for (const n of ['touchmove', 'gesturestart', 'dblclick'])
      document.addEventListener(
        n,
        (e) => {
          if (!e.target.closest || !e.target.closest('.nrsw-scroll,.nrsw-box')) e.preventDefault();
        },
        o
      );
    /* long press must still offer Paste inside a text field */
    document.addEventListener('contextmenu', (e) => {
      if (!e.target.closest || !e.target.closest('input,select')) e.preventDefault();
    });
    const K = {
      ArrowLeft: 'l',
      KeyA: 'l',
      ArrowRight: 'r',
      KeyD: 'r',
      ArrowUp: 'u',
      KeyW: 'u',
      ArrowDown: 'd',
      KeyS: 'd',
      ShiftLeft: 'x',
      ShiftRight: 'x',
      Space: 's',
      KeyP: 'p',
      Escape: 'p',
      KeyR: 'q',
      KeyF: 'f',
      Digit1: '1',
      Digit2: '2',
      Digit3: '3',
      KeyG: 'g',
      KeyC: 'c',
      KeyQ: 't',
      KeyE: 'f',
      Enter: 'f'
    };
    addEventListener('keydown', (e) => {
      const k = K[e.code];
      if (vault.on) {
        /* the reward room: any key goes on, Escape leaves */
        if (e.target.tagName === 'BUTTON' && ['Enter', 'Space'].includes(e.code)) return;
        e.preventDefault();
        if (k === 'p') reward.close();
        else if (!e.repeat) reward.tap();
        return;
      }
      if (!k || ['INPUT', 'SELECT'].includes(e.target.tagName)) return;
      const typing = e.target.tagName === 'BUTTON' && state !== 'playing' && (k === 's' || k === 'f');
      if (typing) return;
      e.preventDefault();
      if (e.repeat) return;
      audio.init();
      /* the guide card is up: any key goes on */
      if (guide.on && state === 'playing') return guide.shut();
      if (k === 'l') act.lane(-1);
      if (k === 'r') act.lane(1);
      if (k === 'u') act.jump();
      if (k === 'd') act.slide();
      if (k === 'x') act.dash();
      if (k === 'f') act.toss();
      if (mode.on) {
        if (k === 's') act.sprint(true);
        if (k === 'p') go('paused');
        return;
      }
      if (k === 't') charm.use();
      if (k > '0' && k < '4') satchel.use(k - 1);
      if (k === 'g') satchel.useHand();
      if (k === 'c' && state === 'gameover') revive.use();
      if (k === 's') {
        if (state === 'menu') start();
        else act.sprint(true);
      }
      if (k === 'p') {
        if (purchase.shut()) return;
        if (ui.sheet) ui.closeSheet();
        else if (!go('paused')) state === 'paused' && go('playing');
      }
      if (k === 'q' && state === 'gameover') go('calibrating');
    });
    addEventListener('keyup', (e) => {
      const k = K[e.code];
      if (k === 'u') act.release();
      if (k === 's') act.sprint(false);
    });
    addEventListener('blur', () => {
      p.held = false;
      p.sprint = false;
    });
  },
  down(e) {
    if (e.button > 0) return;
    const slot = e.target.closest && !!e.target.closest('.nrsw-slot'),
      onUi = !slot && e.target.closest && e.target.closest('button,input,select,label,.nrsw-sheet,.nrsw-rw,.nrkc-card');
    this.pts.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      x0: e.clientX,
      y0: e.clientY,
      t: e.timeStamp,
      t0: e.timeStamp,
      last: '',
      ui: !!onUi,
      slot,
      moved: false
    });
    if (!onUi && !slot) e.preventDefault();
  },
  move(e) {
    const q = this.pts.get(e.pointerId);
    if (!q) return;
    q.cx = e.clientX;
    q.cy = e.clientY;
    if (Math.hypot(e.clientX - q.x0, e.clientY - q.y0) > 12) q.moved = true;
    if (state === 'gameover' && !vault.on) {
      const a = [...this.pts.values()];
      if (a.length >= 2 && a.filter((k) => (k.cy || k.y0) - k.y0 > 45).length >= 2 && G.dead > 0.5) {
        this.pts.clear();
        go('calibrating');
      }
      return;
    }
    if (state !== 'playing' || q.ui) return;
    /* slow drift re-anchors the gesture so only quick flicks register */
    if (e.timeStamp - q.t > SWIPE_MS) {
      q.x = e.clientX;
      q.y = e.clientY;
      q.t = e.timeStamp;
      return;
    }
    const dx = e.clientX - q.x,
      dy = e.clientY - q.y,
      ax = Math.abs(dx),
      ay = Math.abs(dy);
    if (Math.max(ax, ay) < SAVE.swipePx) return;
    /* how hard the flick was: 1 is a swipe length in a tenth of a second */
    const flick = (Math.max(ax, ay) / SAVE.swipePx) * (100 / Math.max(16, e.timeStamp - q.t));
    const dir = ax > ay ? (dx > 0 ? 'r' : 'l') : dy > 0 ? 'd' : 'u';
    q.x = e.clientX;
    q.y = e.clientY;
    q.t = e.timeStamp;
    if (dir === q.last) return;
    q.last = dir;
    q.swipeT = e.timeStamp;
    if (dir === 'l') act.lane(-1, flick);
    if (dir === 'r') act.lane(1, flick);
    if (dir === 'u') act.jump();
    if (dir === 'd') act.slide();
  },
  up(e, cancel) {
    const q = this.pts.get(e.pointerId);
    if (!q) return;
    this.pts.delete(e.pointerId);
    /* two quick taps on the road, close together: the talisman. A single tap does nothing at all */
    if (!cancel && !q.ui && !q.slot && !q.moved && state === 'playing' && !mode.on && e.timeStamp - q.t0 < 230) {
      const l = this.tap;
      this.tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
      if (l && e.timeStamp - l.t < 340 && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 90) {
        this.tap = null;
        charm.use();
      }
    } else this.tap = null;
    if (![...this.pts.values()].some((k) => k.last === 'u')) act.release();
  },
  /* press and hold = sprint */
  poll() {
    if (state !== 'playing') {
      return;
    }
    const now = performance.now();
    let on = false;
    for (const q of this.pts.values())
      if (!q.ui && !q.slot && now - q.t0 > 220 && (!q.last || now - q.swipeT > 420) && !(q.last === 'u' && p.y > 0)) on = true;
    if (on !== this.hold) {
      this.hold = on;
      act.sprint(on);
    }
  }
};
