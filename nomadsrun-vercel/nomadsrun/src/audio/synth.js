import { rand } from '../core/helpers.js';

/* Effects are pre-rendered from small physical models (grains, struck modes, tearing air) into buffers,
   several takes each, then played with random pitch, stereo position, distance filtering and shared reverb. */
export const Synth = {
  /* one-pole and state-variable filters over plain arrays */
  svf(sr) {
    let lo = 0,
      bd = 0;
    return (x, f, q, m) => {
      const k = 2 * Math.sin(Math.PI * Math.min(0.22, f / sr));
      lo += k * bd;
      const hi = x - lo - bd / q;
      bd += k * hi;
      return m === 0 ? lo : m === 1 ? bd : hi;
    };
  },
  make(sr, sec, fn) {
    const n = Math.floor(sr * sec),
      a = new Float32Array(n);
    fn(a, sr, n);
    let m = 0;
    for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(a[i]));
    m = m ? 0.95 / m : 1;
    const f = Math.min(n, (sr * 0.01) | 0);
    for (let i = 0; i < n; i++) a[i] *= m * (i > n - f ? (n - i) / f : 1);
    return a;
  },
  /* struck body: a bank of decaying modes */
  modes(a, sr, at, list, g) {
    const s = (at * sr) | 0;
    for (const [f, d, k] of list) {
      const w = (6.28318 * f) / sr,
        e = Math.exp(-1 / (d * sr));
      let v = k * g;
      for (let i = s; i < a.length && v > 1e-4; i++, v *= e) a[i] += Math.sin(w * (i - s)) * v;
    }
  },
  thump(a, sr, at, f0, f1, d, g) {
    const s = (at * sr) | 0;
    let ph = 0;
    for (let i = s; i < a.length; i++) {
      const t = (i - s) / sr,
        e = Math.exp(-t / d);
      if (e < 0.002) break;
      ph += (6.28318 * (f1 + (f0 - f1) * Math.exp(-t / (d * 0.3)))) / sr;
      a[i] += Math.tanh(Math.sin(ph) * 1.6) * e * g;
    }
  },
  /* a cloud of tiny filtered clicks: gravel, snow, sparks */
  grains(a, sr, at, len, n, f0, f1, g, d = 0.006) {
    for (let k = 0; k < n; k++) {
      const u = Math.pow(Math.random(), 1.4),
        s = ((at + u * len) * sr) | 0,
        f = rand(f0, f1),
        v = this.svf(sr),
        G0 = g * rand(0.25, 1) * (1 - u * 0.75),
        L = (d * rand(0.5, 2) * sr) | 0;
      for (let i = 0; i < L * 5 && s + i < a.length; i++) a[s + i] += v((Math.random() * 2 - 1) * Math.exp(-i / L), f, 2.2, 1) * G0;
    }
  },
  air(a, sr, at, len, f0, f1, q, g, shape = Math.PI, m = 1) {
    const v = this.svf(sr),
      s = (at * sr) | 0,
      n = (len * sr) | 0;
    for (let i = 0; i < n && s + i < a.length; i++) {
      const u = i / n;
      a[s + i] += v(Math.random() * 2 - 1, f0 * Math.pow(f1 / f0, u), q, m) * Math.pow(Math.sin(Math.PI * Math.pow(u, shape)), 1.4) * g;
    }
  },
  /* throat: buzzing cords through moving formants */
  voice(a, sr, at, len, f0, f1, g, rough = 0.5, open = 1) {
    const s = (at * sr) | 0,
      n = (len * sr) | 0,
      A = this.svf(sr),
      B = this.svf(sr),
      C = this.svf(sr);
    let ph = 0,
      ph2 = 0,
      j = 0;
    for (let i = 0; i < n && s + i < a.length; i++) {
      const u = i / n;
      if (i % 90 === 0) j = (Math.random() - 0.5) * rough * 0.3;
      const f = f0 * Math.pow(f1 / f0, u) * (1 + j);
      ph = (ph + f / sr) % 1;
      ph2 = (ph2 + (f * 0.503) / sr) % 1;
      const src = (ph * 2 - 1) * 0.6 + (ph2 * 2 - 1) * 0.6 + (Math.random() * 2 - 1) * rough * 0.5,
        e = Math.min(1, u * 9) * Math.pow(1 - u, 0.7);
      a[s + i] +=
        Math.tanh(
          (A(src, 420 * open + 180 * Math.sin(u * 3), 5, 1) * 1.2 + B(src, 1050 * open, 6, 1) * 0.8 + C(src, 2500, 5, 1) * 0.35) * 2
        ) *
        e *
        g;
    }
  }
};
export const stone = (f, d) => [
  [f, d, 1],
  [f * 1.58, d * 0.7, 0.7],
  [f * 2.41, d * 0.5, 0.55],
  [f * 3.62, d * 0.35, 0.4],
  [f * 5.1, d * 0.22, 0.3]
];
/* name: [takes, seconds, gain, reverb send, recipe] */
export const BANK = {
  step0: [
    4,
    0.16,
    0.5,
    0.03,
    (a, r) => {
      Synth.thump(a, r, 0, 210, 105, 0.022, 0.55);
      Synth.grains(a, r, 0, 0.07, 26, 1400, 5200, 0.8);
      Synth.grains(a, r, 0.045, 0.08, 18, 2200, 6800, 0.5);
    }
  ],
  step1: [
    4,
    0.16,
    0.5,
    0.05,
    (a, r) => {
      Synth.thump(a, r, 0, 180, 95, 0.03, 0.8);
      Synth.air(a, r, 0, 0.11, 900, 420, 1, 0.5, 0.5);
      Synth.grains(a, r, 0.02, 0.08, 8, 700, 2200, 0.5, 0.012);
    }
  ],
  step2: [
    4,
    0.18,
    0.46,
    0.1,
    (a, r) => {
      Synth.thump(a, r, 0, 240, 130, 0.018, 0.5);
      Synth.grains(a, r, 0, 0.11, 34, 2600, 8200, 0.8, 0.004);
      Synth.modes(
        a,
        r,
        0.004,
        [
          [2100, 0.02, 0.3],
          [3370, 0.014, 0.2]
        ],
        0.5
      );
    }
  ],
  step3: [
    4,
    0.16,
    0.52,
    0.04,
    (a, r) => {
      Synth.thump(a, r, 0, 200, 90, 0.026, 0.7);
      Synth.grains(a, r, 0, 0.1, 22, 900, 3400, 0.9, 0.009);
      Synth.modes(a, r, 0.003, stone(620, 0.016), 0.25);
    }
  ],
  jump: [
    3,
    0.42,
    0.55,
    0.06,
    (a, r) => {
      Synth.air(a, r, 0, 0.34, 380, 1900, 1.1, 0.8, 0.6);
      for (let i = 0; i < 4; i++) Synth.air(a, r, 0.03 + i * 0.062, 0.05, 1500, 600, 0.8, 0.55);
      Synth.grains(a, r, 0, 0.05, 14, 1500, 4800, 0.5);
    }
  ],
  land: [
    3,
    0.34,
    0.75,
    0.08,
    (a, r) => {
      Synth.thump(a, r, 0, 260, 82, 0.055, 1);
      Synth.grains(a, r, 0, 0.16, 40, 900, 4600, 0.7, 0.009);
      Synth.air(a, r, 0.02, 0.2, 700, 300, 0.8, 0.4, 0.5);
    }
  ],
  slide: [
    2,
    0.74,
    0.55,
    0.05,
    (a, r) => {
      Synth.air(a, r, 0, 0.7, 2300, 900, 0.9, 0.55, 0.55);
      Synth.grains(a, r, 0, 0.62, 150, 900, 5200, 0.65, 0.008);
      Synth.air(a, r, 0, 0.6, 420, 260, 1.2, 0.6, 0.5);
    }
  ],
  swish: [
    3,
    0.24,
    0.42,
    0.05,
    (a, r) => {
      Synth.air(a, r, 0, 0.2, 700, 2700, 1.8, 1, 0.8);
      Synth.air(a, r, 0.05, 0.14, 3200, 1500, 1.2, 0.4);
    }
  ],
  whoosh: [
    3,
    0.4,
    0.5,
    0.06,
    (a, r) => {
      Synth.air(a, r, 0, 0.36, 1500, 380, 1.5, 1, 0.7);
      Synth.air(a, r, 0.04, 0.28, 420, 180, 1, 0.6);
    }
  ],
  crash: [
    2,
    1.5,
    1,
    0.2,
    (a, r) => {
      Synth.thump(a, r, 0, 330, 62, 0.14, 1.2);
      Synth.modes(a, r, 0, stone(310, 0.07), 0.5);
      Synth.air(a, r, 0, 0.5, 2600, 260, 0.7, 0.9, 0.28);
      Synth.grains(a, r, 0.02, 0.5, 90, 700, 4800, 0.8, 0.014);
      for (let i = 0; i < 9; i++) Synth.modes(a, r, 0.2 + i * 0.1 + rand(0.07), stone(rand(500, 1500), 0.02), 0.34 * (1 - i / 11));
    }
  ],
  smash: [
    3,
    0.95,
    0.85,
    0.14,
    (a, r) => {
      Synth.thump(a, r, 0, 300, 80, 0.08, 0.9);
      Synth.modes(a, r, 0, stone(rand(380, 520), 0.06), 0.6);
      Synth.grains(a, r, 0, 0.3, 80, 900, 5600, 0.9, 0.01);
      for (let i = 0; i < 8; i++) Synth.modes(a, r, 0.12 + i * 0.075 + rand(0.05), stone(rand(700, 2100), 0.018), 0.3 * (1 - i / 10));
    }
  ],
  thud: [
    3,
    0.7,
    0.85,
    0.16,
    (a, r) => {
      Synth.thump(a, r, 0, 230, 66, 0.12, 1.1);
      Synth.modes(a, r, 0, stone(230, 0.05), 0.45);
      Synth.grains(a, r, 0.01, 0.3, 45, 500, 2600, 0.6, 0.014);
    }
  ],
  crack: [
    2,
    0.95,
    0.7,
    0.14,
    (a, r) => {
      for (let i = 0; i < 7; i++) {
        const t = i * 0.055 + rand(0.04);
        Synth.modes(a, r, t, stone(rand(900, 2600), 0.012), 0.7 - i * 0.07);
        Synth.grains(a, r, t, 0.03, 9, 1500, 6000, 0.8, 0.004);
      }
      Synth.air(a, r, 0.15, 0.7, 260, 150, 1.4, 0.7);
    }
  ],
  stumble: [
    2,
    0.5,
    0.85,
    0.06,
    (a, r) => {
      Synth.thump(a, r, 0, 280, 90, 0.06, 1);
      Synth.thump(a, r, 0.13, 210, 80, 0.05, 0.7);
      Synth.grains(a, r, 0, 0.32, 60, 800, 3800, 0.8, 0.01);
    }
  ],
  geyser: [
    2,
    1.1,
    0.6,
    0.12,
    (a, r) => {
      Synth.air(a, r, 0, 1, 520, 1900, 0.7, 1, 0.45);
      Synth.grains(a, r, 0.1, 0.8, 80, 1500, 6000, 0.5, 0.006);
      Synth.thump(a, r, 0, 170, 70, 0.1, 0.8);
    }
  ],
  creak: [
    2,
    0.5,
    0.3,
    0.1,
    (a, r) => {
      let t = 0;
      while (t < 0.42) {
        Synth.modes(
          a,
          r,
          t,
          [
            [520, 0.01, 1],
            [910, 0.008, 0.7],
            [1480, 0.006, 0.4]
          ],
          rand(0.4, 1)
        );
        t += rand(0.012, 0.03);
      }
    }
  ],
  chime: [
    1,
    1.1,
    0.34,
    0.3,
    (a, r) =>
      Synth.modes(
        a,
        r,
        0,
        [
          [587.3, 0.42, 1],
          [1176, 0.3, 0.5],
          [1764, 0.16, 0.3],
          [3170, 0.1, 0.22],
          [4800, 0.05, 0.14]
        ],
        1
      )
  ],
  near: [
    2,
    0.4,
    0.5,
    0.12,
    (a, r) => {
      Synth.air(a, r, 0, 0.28, 3200, 900, 2.2, 0.9, 0.6);
      Synth.modes(
        a,
        r,
        0.05,
        [
          [1318, 0.1, 0.5],
          [1976, 0.08, 0.35]
        ],
        0.8
      );
    }
  ],
  zap: [
    3,
    1.3,
    0.95,
    0.26,
    (a, r) => {
      let v = 1;
      for (let i = 0; i < a.length; i++) {
        const t = i / r;
        if (Math.random() < ((260 * Math.exp(-t * 7)) / r) * 6) v = rand(0.4, 1);
        v *= 0.9965;
        a[i] += (Math.random() * 2 - 1) * v * Math.exp(-t * 6);
      }
      Synth.grains(a, r, 0, 0.5, 90, 2500, 9000, 1, 0.002);
      Synth.thump(a, r, 0, 420, 70, 0.16, 0.9);
      Synth.air(a, r, 0.1, 1.1, 420, 150, 0.8, 0.7, 0.4);
    }
  ],
  foeEnter: [
    1,
    2.6,
    0.85,
    0.4,
    (a, r) => {
      Synth.voice(a, r, 0.1, 2, 92, 58, 1, 0.8, 0.8);
      Synth.voice(a, r, 0.15, 1.9, 138, 88, 0.5, 0.9, 1.1);
      Synth.air(a, r, 0, 2.2, 260, 1500, 1.2, 0.5, 0.8);
    }
  ],
  foeLaugh: [
    2,
    1.6,
    0.7,
    0.35,
    (a, r) => {
      for (let i = 0; i < 6; i++) Synth.voice(a, r, i * 0.2, 0.17, 150 - i * 10, 112 - i * 8, 1 - i * 0.11, 0.5, 1.05 - i * 0.04);
    }
  ],
  foeWound: [
    2,
    1.2,
    0.9,
    0.3,
    (a, r) => {
      Synth.voice(a, r, 0, 1, 300, 120, 1, 1, 1.35);
      Synth.voice(a, r, 0.02, 0.9, 410, 150, 0.5, 1, 1.5);
    }
  ],
  foeDie: [
    1,
    2.8,
    1,
    0.45,
    (a, r) => {
      Synth.voice(a, r, 0, 2.5, 330, 48, 1, 1, 1.3);
      Synth.voice(a, r, 0.1, 2.3, 205, 40, 0.7, 1, 1);
      Synth.air(a, r, 0.3, 2.3, 2600, 200, 0.9, 0.7, 0.6);
      Synth.thump(a, r, 0, 260, 50, 0.4, 0.8);
    }
  ],
  foeCharge: [
    1,
    1.2,
    0.8,
    0.25,
    (a, r) => {
      Synth.voice(a, r, 0, 1.1, 86, 210, 1, 0.9, 1.1);
      Synth.air(a, r, 0.1, 1, 300, 2400, 1.4, 0.8, 1.6);
    }
  ],
  foeWave: [
    2,
    0.9,
    0.65,
    0.2,
    (a, r) => {
      Synth.air(a, r, 0, 0.8, 500, 2600, 3, 1, 1.2);
      Synth.modes(
        a,
        r,
        0,
        [
          [740, 0.3, 0.4],
          [1109, 0.25, 0.3],
          [1865, 0.2, 0.22]
        ],
        0.7
      );
    }
  ],
  foeOrb: [
    2,
    0.9,
    0.55,
    0.25,
    (a, r) => {
      for (let i = 0; i < a.length; i++) {
        const t = i / r;
        a[i] += Math.sin(6.283 * (330 * t + 140 * t * t) + Math.sin(6.283 * 47 * t) * 3) * Math.sin(Math.PI * Math.min(1, t / 0.85)) * 0.8;
      }
      Synth.air(a, r, 0, 0.8, 900, 2200, 2, 0.5);
    }
  ],
  foeHit: [
    2,
    0.8,
    0.95,
    0.18,
    (a, r) => {
      Synth.thump(a, r, 0, 380, 70, 0.1, 1.1);
      Synth.grains(a, r, 0, 0.25, 70, 1200, 6500, 0.9, 0.004);
      Synth.air(a, r, 0, 0.5, 1900, 300, 0.8, 0.8, 0.35);
    }
  ],
  coin: [
    2,
    0.5,
    0.3,
    0.12,
    (a, r) =>
      Synth.modes(
        a,
        r,
        0,
        [
          [1975, 0.09, 0.8],
          [2637, 0.16, 1],
          [3951, 0.08, 0.5],
          [5274, 0.06, 0.4],
          [7900, 0.03, 0.2]
        ],
        1
      )
  ],
  power: [
    1,
    1,
    0.5,
    0.25,
    (a, r) =>
      [0, 4, 7, 12].forEach((s, i) =>
        Synth.modes(
          a,
          r,
          i * 0.06,
          [
            [659 * Math.pow(2, s / 12), 0.25, 1],
            [1318 * Math.pow(2, s / 12), 0.14, 0.5],
            [2637 * Math.pow(2, s / 12), 0.07, 0.25]
          ],
          0.8
        )
      )
  ],
  powerUse: [
    2,
    0.8,
    0.55,
    0.2,
    (a, r) => {
      Synth.air(a, r, 0, 0.5, 400, 3600, 1.6, 1, 1.3);
      Synth.modes(
        a,
        r,
        0.16,
        [
          [880, 0.22, 0.7],
          [1320, 0.18, 0.6],
          [1760, 0.14, 0.4]
        ],
        0.9
      );
    }
  ],
  powerEnd: [
    1,
    0.4,
    0.28,
    0.1,
    (a, r) => {
      Synth.modes(a, r, 0, [[740, 0.09, 1]], 0.8);
      Synth.modes(a, r, 0.11, [[494, 0.12, 1]], 0.8);
    }
  ],
  shieldBreak: [
    2,
    1,
    0.8,
    0.22,
    (a, r) => {
      Synth.modes(
        a,
        r,
        0,
        [
          [1100, 0.12, 0.7],
          [1730, 0.15, 0.8],
          [2610, 0.1, 0.6],
          [4100, 0.06, 0.4]
        ],
        0.8
      );
      Synth.grains(a, r, 0, 0.4, 80, 2500, 9000, 0.9, 0.003);
      Synth.thump(a, r, 0, 300, 90, 0.07, 0.8);
    }
  ],
  horn: [
    1,
    1.8,
    0.9,
    0.4,
    (a, r) => {
      Synth.voice(a, r, 0, 1.5, 175, 220, 1, 0.12, 0.9);
      Synth.voice(a, r, 0.02, 1.45, 262, 330, 0.7, 0.12, 1.1);
      Synth.air(a, r, 0, 0.5, 300, 1500, 1, 0.4);
    }
  ],
  toss: [
    3,
    0.3,
    0.55,
    0.05,
    (a, r) => {
      Synth.air(a, r, 0, 0.24, 900, 4200, 2.4, 1, 0.8);
      for (let i = 0; i < 4; i++) Synth.air(a, r, 0.02 + i * 0.055, 0.05, 3600, 2200, 2, 0.5);
      Synth.modes(
        a,
        r,
        0,
        [
          [2900, 0.05, 0.25],
          [4350, 0.04, 0.18]
        ],
        0.6
      );
    }
  ],
  blade: [
    3,
    0.7,
    0.8,
    0.16,
    (a, r) => {
      Synth.modes(
        a,
        r,
        0,
        [
          [1240, 0.1, 0.7],
          [2070, 0.13, 0.8],
          [3330, 0.1, 0.6],
          [5210, 0.06, 0.4],
          [7100, 0.04, 0.3]
        ],
        0.8
      );
      Synth.thump(a, r, 0, 340, 110, 0.05, 0.8);
      Synth.grains(a, r, 0, 0.22, 50, 2200, 8000, 0.7, 0.003);
      Synth.air(a, r, 0.02, 0.4, 2400, 700, 0.9, 0.5, 0.4);
    }
  ],
  beam: [
    2,
    0.8,
    0.4,
    0.15,
    (a, r) => {
      for (let i = 0; i < a.length; i++) {
        const t = i / r;
        a[i] +=
          (Math.sin(6.283 * 220 * t + Math.sin(6.283 * 7 * t) * 2) * 0.5 + Math.sin(6.283 * 661 * t) * 0.3) * Math.sin((Math.PI * t) / 0.8);
      }
    }
  ],
  /* a dozen blades leaving their sheaths at once */
  spike: [
    3,
    0.5,
    0.7,
    0.1,
    (a, r) => {
      Synth.thump(a, r, 0, 260, 100, 0.035, 0.6);
      for (let i = 0; i < 6; i++) Synth.modes(a, r, i * 0.008 + rand(0.006), stone(rand(1900, 3600), 0.05), 0.35);
      Synth.air(a, r, 0, 0.18, 2200, 6200, 1.6, 0.8, 0.6);
    }
  ],
  /* wood on stone, turning */
  log: [
    3,
    0.95,
    0.6,
    0.08,
    (a, r) => {
      Synth.air(a, r, 0, 0.92, 190, 150, 1, 0.8);
      for (let i = 0; i < 7; i++) {
        const t = i * 0.125 + rand(0.03);
        Synth.thump(a, r, t, 190, 84, 0.035, rand(0.4, 0.9));
        Synth.modes(a, r, t, stone(rand(240, 420), 0.02), 0.35);
      }
      Synth.grains(a, r, 0, 0.85, 60, 500, 2400, 0.4, 0.01);
    }
  ],
  hawk: [
    3,
    0.75,
    0.5,
    0.3,
    (a, r) => {
      /* a falling scream, torn at the edges */
      let ph = 0;
      const n = (0.6 * r) | 0;
      for (let i = 0; i < n; i++) {
        const u = i / n,
          f = 2900 - 1100 * u + Math.sin(u * 190) * 130 * (1 - u);
        ph += (6.283 * f) / r;
        a[i] += (Math.sin(ph) + 0.5 * Math.sin(ph * 2) + (Math.random() - 0.5) * 0.7) * Math.min(1, u * 22) * Math.pow(1 - u, 1.2) * 0.5;
      }
      Synth.air(a, r, 0.15, 0.55, 500, 1900, 1.2, 0.8, 1.3);
    }
  ],
  /* stone dragged over stone */
  press: [
    2,
    0.95,
    0.75,
    0.12,
    (a, r) => {
      Synth.air(a, r, 0, 0.9, 240, 420, 2.2, 1, 1.4);
      Synth.grains(a, r, 0, 0.85, 170, 400, 2600, 0.8, 0.012);
      for (let i = 0; i < 5; i++) Synth.modes(a, r, 0.05 + i * 0.16, stone(rand(150, 260), 0.05), 0.3);
    }
  ],
  rotor: [
    2,
    0.36,
    0.42,
    0.04,
    (a, r) => {
      Synth.air(a, r, 0, 0.17, 900, 2600, 2.2, 1);
      Synth.air(a, r, 0.17, 0.17, 800, 2300, 2.2, 0.85);
      Synth.modes(a, r, 0.02, [[1850, 0.05, 0.2]], 0.5);
    }
  ],
  serpent: [
    2,
    1.2,
    0.8,
    0.18,
    (a, r) => {
      Synth.thump(a, r, 0, 240, 70, 0.12, 1);
      Synth.grains(a, r, 0, 0.5, 110, 600, 3800, 0.8, 0.01);
      Synth.air(a, r, 0.1, 1, 5200, 3100, 1.1, 0.9, 0.7);
      Synth.voice(a, r, 0.08, 0.7, 120, 74, 0.5, 0.9, 0.8);
    }
  ],
  wade: [
    3,
    0.4,
    0.5,
    0.06,
    (a, r) => {
      Synth.thump(a, r, 0, 210, 90, 0.04, 0.4);
      Synth.air(a, r, 0, 0.24, 1700, 700, 0.9, 0.7, 0.3);
      Synth.grains(a, r, 0.04, 0.3, 46, 900, 4600, 0.6, 0.006);
    }
  ],
  plank: [
    3,
    0.22,
    0.55,
    0.05,
    (a, r) => {
      Synth.thump(a, r, 0, 190, 120, 0.05, 1);
      Synth.modes(
        a,
        r,
        0,
        [
          [320, 0.05, 0.7],
          [710, 0.03, 0.4],
          [1240, 0.015, 0.25]
        ],
        0.7
      );
    }
  ],
  /* grass and leaf litter */
  step4: [
    4,
    0.2,
    0.55,
    0.04,
    (a, r) => {
      Synth.thump(a, r, 0, 105, 60, 0.03, 0.5);
      Synth.air(a, r, 0, 0.13, 2600, 1500, 0.9, 0.42, 0.012);
      Synth.grains(a, r, 0, 0.15, 26, 1800, 6200, 0.5, 0.004);
    }
  ],
  /* packed snow: a dry crunch */
  step5: [
    4,
    0.24,
    0.55,
    0.04,
    (a, r) => {
      Synth.thump(a, r, 0, 120, 70, 0.035, 0.4);
      Synth.grains(a, r, 0, 0.19, 60, 700, 2600, 0.9, 0.007);
      Synth.air(a, r, 0.01, 0.16, 1400, 900, 1.1, 0.35, 0.02);
    }
  ],
  splash: [
    3,
    0.9,
    0.8,
    0.16,
    (a, r) => {
      Synth.thump(a, r, 0, 170, 60, 0.09, 0.8);
      Synth.air(a, r, 0, 0.55, 2600, 700, 0.8, 1, 0.35);
      Synth.air(a, r, 0.12, 0.7, 5200, 2400, 0.8, 0.5, 0.5);
      Synth.grains(a, r, 0.12, 0.65, 90, 900, 4200, 0.6, 0.008);
    }
  ],
  surf: [
    2,
    1.1,
    0.5,
    0.08,
    (a, r) => {
      Synth.air(a, r, 0, 1.05, 500, 1500, 0.7, 1, 1.2);
      Synth.air(a, r, 0.2, 0.85, 3800, 2100, 0.8, 0.5);
      Synth.grains(a, r, 0, 1, 80, 1500, 5200, 0.35, 0.006);
    }
  ],
  crab: [
    3,
    0.3,
    0.5,
    0.05,
    (a, r) => {
      for (let i = 0; i < 6; i++) Synth.modes(a, r, i * 0.045 + rand(0.012), stone(rand(1500, 2900), 0.008), 0.6);
      Synth.grains(a, r, 0, 0.28, 24, 1800, 5200, 0.5, 0.004);
    }
  ],
  roll: [
    2,
    0.5,
    0.6,
    0.06,
    (a, r) => {
      Synth.air(a, r, 0, 0.42, 500, 1300, 1, 0.8);
      Synth.thump(a, r, 0.03, 190, 90, 0.05, 0.6);
      Synth.thump(a, r, 0.22, 210, 100, 0.045, 0.5);
      Synth.grains(a, r, 0, 0.4, 60, 1000, 4600, 0.5);
    }
  ],
  squelch: [
    3,
    0.45,
    0.7,
    0.04,
    (a, r) => {
      Synth.air(a, r, 0, 0.2, 260, 900, 3.2, 1, 0.6);
      Synth.air(a, r, 0.14, 0.26, 1100, 300, 3.6, 0.9, 0.7);
      Synth.thump(a, r, 0, 170, 80, 0.06, 0.7);
      Synth.grains(a, r, 0.05, 0.3, 16, 300, 1100, 0.7, 0.02);
    }
  ],
  quake: [
    1,
    2.6,
    0.95,
    0.2,
    (a, r) => {
      Synth.air(a, r, 0, 2.5, 90, 150, 1, 1, 0.6, 0);
      for (let i = 0; i < 12; i++) Synth.thump(a, r, 0.1 + i * 0.17 + rand(0.08), 150, 58, 0.09, rand(0.3, 0.8));
      Synth.grains(a, r, 0.2, 2, 120, 300, 2200, 0.5, 0.014);
    }
  ],
  snap: [
    2,
    0.5,
    0.75,
    0.1,
    (a, r) => {
      Synth.modes(a, r, 0, stone(520, 0.03), 0.8);
      Synth.modes(a, r, 0.03, stone(760, 0.02), 0.6);
      Synth.thump(a, r, 0, 260, 90, 0.05, 0.8);
      Synth.air(a, r, 0, 0.25, 700, 300, 1, 0.5);
    }
  ],
  twister: [
    2,
    1.5,
    0.5,
    0.15,
    (a, r) => {
      Synth.air(a, r, 0, 1.4, 350, 900, 1.8, 1);
      Synth.air(a, r, 0.1, 1.2, 1300, 600, 2.5, 0.5);
    }
  ],
  tap: [
    1,
    0.08,
    0.32,
    0.02,
    (a, r) => {
      Synth.modes(
        a,
        r,
        0,
        [
          [880, 0.012, 1],
          [1760, 0.008, 0.5]
        ],
        1
      );
      Synth.grains(a, r, 0, 0.01, 4, 2500, 6000, 0.4, 0.002);
    }
  ]
};
