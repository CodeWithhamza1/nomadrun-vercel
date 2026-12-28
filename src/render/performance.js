import { $, clamp } from '../core/helpers.js';
import { AUTO, gfx, lite } from '../core/quality.js';
import { SAVE, persist } from '../core/save.js';
import { state } from '../game/state.js';
import { post } from './post.js';
import { U, stage } from './stage.js';
import { ui } from '../ui/ui.js';
import { scenery } from '../world/terrain.js';

export const perf = {
  fps: 0,
  ft: 0,
  fn: 0,
  shadowSize: 0,
  late: 0,
  n: 0,
  clean: 0,
  ceil: 1,
  hold: 0,
  warm: 0,
  reset() {
    this.late = this.n = this.clean = this.hold = this.warm = 0;
  },
  /* Holding one steady rate matters more than a high peak. Each half second, count refreshes that were missed:
     first soften the internal resolution (free to change, hard to see), then halve the rate of a 120 Hz screen to an even 60,
     then step the quality preset down. Climb back only after a long clean stretch, and never past the point that failed. */
  sample(dt) {
    this.ft += dt;
    this.fn++;
    if (this.ft > 0.5) {
      this.fps = Math.round(this.fn / this.ft);
      this.ft = this.fn = 0;
      if (SAVE.showFps) $('nrsw-fps').textContent = this.fps + ' fps';
    }
    if (dt > 0.2 || pace.idle || (state !== 'playing' && state !== 'calibrating')) return;
    if ((this.warm += dt) < 1.2) return;
    const want = pace.gap / 1000;
    this.n++;
    if (dt > want * 1.25) this.late++;
    if (this.n * want < 0.6) return;
    const r = this.late / this.n;
    this.n = this.late = 0;
    if (this.hold > 0) {
      this.hold--;
      return;
    }
    if (r > 0.09) {
      this.clean = 0;
      this.lower(r);
    } else if (r < 0.02 && ++this.clean > 14) {
      this.clean = 7;
      if (post.scale < this.ceil - 0.02) this.scaleTo(post.scale + 0.04);
      else if (this.clean && this.ceil < 1) this.ceil = Math.min(1, this.ceil + 0.01);
    }
  },
  scaleTo(k) {
    k = clamp(k, 0.5, 1);
    post.setScale(k);
    SAVE.autoScale = +k.toFixed(2);
    this.hold = 1;
  },
  lower(r) {
    const auto = SAVE.preset === 'auto',
      floor = 0.66;
    if (this.due) return; // already decided, waiting for him to stop
    this.hold = 2;
    if (post.scale > floor + 0.01) {
      this.ceil = Math.max(floor, post.scale - 0.03);
      this.scaleTo(Math.max(floor, post.scale - (r > 0.35 ? 0.14 : 0.07)));
      return;
    }
    if (auto && SAVE.autoLevel < AUTO.length - 1) {
      SAVE.autoLevel++;
      persist();
      this.warm = 0;
      this.ceil = 1;
      /* new buffers cost several pictures. While he runs only the effects fade out; the rest follows when he stops */
      if (state === 'playing') this.due = this.soft.fresh = true;
      else this.settle();
      ui.syncSettings();
      return;
    }
    if (!SAVE.fpsCap && pace.hz > 80 && pace.hz < 100 && pace.div < 2) {
      SAVE.autoDiv = pace.div = 2;
      persist();
    }
  },
  settle() {
    this.due = false;
    this.scaleTo(0.9);
    this.apply();
  },
  /* What the settings ask for. Nothing here makes the GPU build a shader: every choice is a number that shaders read, or
     the size of a buffer. While he runs, whatever would be seen to change eases over in the next second (see ease). */
  apply() {
    scenery.forEach((m) => {
      if (m.customDepthMaterial) m.castShadow = !SAVE.focus;
    });
    const g = gfx(),
      L = lite(),
      r = stage.renderer,
      sh = stage.sun.shadow,
      dpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, 2) * g.res),
      size = (L ? [0, 768, 1024, 1536] : [0, 1024, 1536, 2048])[g.shadows];
    stage.shafts.geometry.instanceCount = L ? 8 : 16;
    stage.mist.geometry.instanceCount = L ? 11 : 22;
    if (size && size !== this.shadowSize) {
      this.shadowSize = size;
      sh.mapSize.set(size, size);
      if (sh.map) {
        sh.map.dispose();
        sh.map = null;
      }
    }
    const w = Math.floor(stage.W * dpr),
      h = Math.floor(stage.H * dpr),
      c = r.domElement;
    /* giving a canvas its size wipes it, even if it is the size it had: only when needed, and followed by a picture at once */
    const wiped = r.getPixelRatio() !== dpr || c.width !== w || c.height !== h;
    if (wiped) {
      r.setPixelRatio(dpr);
      r.setSize(stage.W, stage.H, false);
    }
    post.size(w, h, g.aa);
    this.soft.fresh = true;
    if (state !== 'playing') this.ease(1);
    stage.fresh = true;
    if (wiped && this.drawn) post.render();
  },
  /* how much of each effect is in the picture right now, from 0 to 1 */
  soft: { bloom: 1, rays: 1, grade: 1, blur: 1, reflect: 1, shafts: 1, detail: 1, shade: 1, view: 1, thin: 1, particles: 1, fresh: true },
  drawn: false, // the game has started: there is a picture to keep
  ease(dt) {
    const s = this.soft;
    if (this.due && state !== 'playing') this.settle();
    if (!s.fresh) return;
    const g = gfx(),
      step = dt / 1.2,
      sh = stage.sun.shadow;
    let done = true;
    for (const k of ['bloom', 'rays', 'grade', 'blur', 'reflect', 'shafts', 'detail', 'shade', 'view', 'thin', 'particles']) {
      const to = k === 'shade' ? +(g.shadows > 0) : k === 'view' || k === 'particles' ? g[k] : k === 'thin' ? g.scenery : +!!g[k];
      s[k] = Math.abs(to - s[k]) <= step ? to : s[k] + Math.sign(to - s[k]) * step;
      if (s[k] !== to) done = false;
    }
    s.fresh = !done;
    U.uRefK.value = s.reflect;
    U.uDet.value = s.detail;
    sh.radius = s.shade * 3;
    sh.autoUpdate = s.shade > 0.01;
    stage.weather.forEach(
      (m) => (m.geometry.instanceCount = Math.floor(m.userData.n * Math.min(1, s.particles / 1.4) * (SAVE.focus ? 0.45 : 1)))
    );
    stage.wisps.geometry.instanceCount = Math.floor(stage.wisps.userData.n * Math.min(1, 0.3 + s.particles * 0.5));
  }
};
/* Frame pacing. Phones switch their screen between 60, 90 and 120 Hz whenever they like (often on every touch).
   So never count refreshes: aim for a fixed rate in milliseconds, and move the game by exactly the time that passed.
   rAF timestamps are locked to the screen, so motion stays even through every switch. */
export const pace = {
  hz: 60,
  div: 1,
  probe: [],
  seen: [],
  due: 0,
  dt: 1 / 60,
  debt: 0,
  idle: 0,
  tick(d) {
    if (d > 3 && d < 40) {
      this.seen.push(d);
      if (this.seen.length > 3) this.seen.shift();
      this.probe.push(d);
      if (this.probe.length >= 50) {
        const a = this.probe.sort((x, y) => x - y),
          q = a[(a.length * 0.2) | 0];
        this.hz = Math.max(
          this.hz,
          [60, 90, 120, 144].reduce((m, h) => (Math.abs(1000 / h - q) < Math.abs(1000 / m - q) ? h : m))
        );
        this.probe = [];
      }
    }
  },
  /* Auto: an even 60 on 120 Hz screens, the full rate on 60 and 90 Hz ones; div 2 is the governor's last resort */
  get target() {
    const top = SAVE.fpsCap ? Math.min(SAVE.fpsCap, this.hz) : this.hz > 100 ? 60 : this.hz;
    return SAVE.fpsCap ? top : top / this.div;
  },
  /* the shortest gap this screen is giving right now, so a switch to 60 Hz is not mistaken for a missed frame */
  get gap() {
    return Math.max(1000 / this.target, Math.min(1000 / 60, Math.min(...this.seen, 1000 / 60)));
  },
  ready(t) {
    const step = Math.max(1000 / this.target, this.idle);
    if (t < this.due - 2.5) return false;
    this.due = Math.max(this.due + step, t + step * 0.5);
    return true;
  },
  /* small timestamp jitter is ironed out; a real change of pace is followed at once; a hitch costs game time, never road */
  smooth(raw) {
    if (raw > 0.05) {
      this.debt = 0;
      this.dt = 1 / 60;
      return 0.034;
    }
    const e = raw - this.dt;
    if (Math.abs(e) > this.dt * 0.22) {
      this.dt = raw;
      this.debt = 0;
    } else this.dt += e * 0.15;
    this.debt += raw - this.dt;
    const fix = clamp(this.debt * 0.1, -0.0008, 0.0008);
    this.debt -= fix;
    return Math.max(0.002, this.dt + fix);
  }
};
