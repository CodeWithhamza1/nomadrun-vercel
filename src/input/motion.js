import { FRAMED, IOS } from '../core/device.js';
import { clamp, lerp } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { act } from '../game/rules.js';
import { state } from '../game/state.js';
import { ui } from '../ui/ui.js';

export const motion = {
  live: false,
  angle: 0,
  raw: 0,
  status: 'off',
  src: '',
  grav: null,
  lp: [0, 0, 0],
  hits: [],
  lastShake: 0,
  gyroAt: -1e9,
  wantTilt: false,
  get asks() {
    return [window.DeviceMotionEvent, window.DeviceOrientationEvent].filter((E) => E && typeof E.requestPermission === 'function');
  },
  /* iOS needs both prompts raised synchronously inside the tap, so ask first and await after */
  async enable(wantTilt) {
    if (wantTilt) this.wantTilt = true;
    const asks = this.asks.map((E) => {
      try {
        return E.requestPermission();
      } catch (e) {
        return Promise.reject(e);
      }
    });
    this.set('waiting');
    try {
      if ((await Promise.all(asks)).some((r) => r !== 'granted')) return this.fail('denied');
    } catch (e) {
      return this.fail('denied');
    }
    if (!this.bound) {
      this.bound = true;
      addEventListener('deviceorientation', (e) => this.onOrient(e));
      addEventListener('deviceorientationabsolute', (e) => {
        if (this.src !== 'Gyroscope' || performance.now() - this.gyroAt > 600) this.onOrient(e, true);
      });
      addEventListener('devicemotion', (e) => this.onMotion(e));
    }
    setTimeout(() => {
      if (this.status === 'waiting') this.sensorApi();
    }, 900);
    setTimeout(() => {
      if (this.status === 'waiting') this.fail(FRAMED ? 'framed' : !window.isSecureContext ? 'insecure' : 'none');
    }, 2600);
  },
  /* last resort: the Generic Sensor API */
  sensorApi() {
    for (const N of ['GravitySensor', 'Accelerometer'])
      if (N in window && !this.gs)
        try {
          const g = (this.gs = new window[N]({ frequency: 60 }));
          g.onreading = () => this.accel(g.x, g.y, g.z, 1);
          g.onerror = () => {};
          g.start();
        } catch (e) {
          this.gs = null;
        }
  },
  set(s) {
    this.status = s;
    if (s === 'on') {
      SAVE.motion = true;
      if (this.wantTilt) {
        SAVE.tilt = true;
        this.wantTilt = false;
        ui.syncSettings();
      }
      persist();
    }
    ui.motion();
  },
  fail(s) {
    this.live = false;
    this.wantTilt = false;
    this.set(s);
  },
  /* gx, gy: gravity in the device frame as a fraction of 1 g. Works at any holding angle, portrait or landscape. */
  feed(gx, gy, src) {
    const a =
        ((screen.orientation && screen.orientation.angle !== undefined ? screen.orientation.angle : window.orientation || 0) + 360) % 360,
      lat = a === 90 ? -gy : a === 270 ? gy : a === 180 ? -gx : gx;
    this.raw = Math.asin(clamp(lat, -1, 1)) * 57.2958;
    this.src = src;
    if (!this.live) {
      this.angle = this.raw;
      this.live = true;
      if (state === 'playing') SAVE.neutral = this.raw;
    }
    this.angle = lerp(this.angle, this.raw, src === 'Gyroscope' ? 0.55 : 0.28);
    if (this.status !== 'on') this.set('on');
  },
  onOrient(e) {
    if (e.beta === null || e.gamma === null || e.beta === undefined || (e.beta === 0 && e.gamma === 0 && this.src === 'Accelerometer'))
      return;
    this.gyroAt = performance.now();
    const b = e.beta / 57.2958,
      g = e.gamma / 57.2958;
    this.feed(Math.cos(b) * Math.sin(g), -Math.sin(b), 'Gyroscope');
  },
  /* phones without a gyroscope: low-pass the accelerometer to find gravity */
  accel(x, y, z, sign) {
    const g = this.grav || (this.grav = [x, y, z]),
      k = 0.2;
    g[0] += (x - g[0]) * k;
    g[1] += (y - g[1]) * k;
    g[2] += (z - g[2]) * k;
    if (performance.now() - this.gyroAt < 500) return;
    const m = Math.hypot(g[0], g[1], g[2]);
    if (m < 4) return;
    this.feed((-g[0] / m) * sign, (-g[1] / m) * sign, 'Accelerometer');
  },
  onMotion(e) {
    const a = e.accelerationIncludingGravity;
    if (a && a.x !== null && a.x !== undefined) this.accel(a.x, a.y, a.z, IOS ? -1 : 1);
    this.shake(e);
  },
  steer() {
    const d = (this.angle - SAVE.neutral) * (SAVE.tiltInvert ? -1 : 1),
      dead = Math.sign(d) * Math.max(0, Math.abs(d) - SAVE.tiltDead);
    return clamp((dead * SAVE.tiltSens) / 16, -1, 1);
  },
  shake(e) {
    let a = e.acceleration,
      x,
      y,
      z;
    if (a && a.x !== null && a.x !== undefined) {
      x = a.x;
      y = a.y;
      z = a.z;
    } else {
      a = e.accelerationIncludingGravity;
      if (!a || a.x === null) return;
      const g = this.lp,
        k = 0.85;
      g[0] = g[0] * k + a.x * (1 - k);
      g[1] = g[1] * k + a.y * (1 - k);
      g[2] = g[2] * k + a.z * (1 - k);
      x = a.x - g[0];
      y = a.y - g[1];
      z = a.z - g[2];
    }
    if (Math.hypot(x, y, z) < 14 / SAVE.shakeSens) return;
    const t = performance.now(),
      v = [x, y, z],
      h = this.hits;
    while (h.length && t - h[0].t > 450) h.shift();
    /* a shake is two strong spikes in opposing directions within 450 ms */
    if (h.some((q) => q.v[0] * x + q.v[1] * y + q.v[2] * z < 0) && t - this.lastShake > 700) {
      this.lastShake = t;
      h.length = 0;
      act.dash();
    } else h.push({ t, v });
  }
};
