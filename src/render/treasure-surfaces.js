import { clamp, smooth } from '../core/math.js';
import { SURFACES, fbm, tnoise } from './surfaces.js';

/* Surfaces of the reward chest: planks, engraved metal, the lock, the medallion, coins, the rug and the carved wall.
   Drawn as distances to shapes, so every edge of an engraving has a real bevel. Baked in the background like the others. */
const TAU = Math.PI * 2;
const R2 = Math.SQRT1_2;
/* distance to an eight-pointed star made of two squares */
const star = (x, y, r) => Math.min(Math.max(Math.abs(x), Math.abs(y)) - r, Math.max(Math.abs(x + y), Math.abs(x - y)) * R2 - r);
const up = (d, w) => smooth(clamp(0.5 - d / w, 0, 1)); // raised where d < 0, with a slope w wide
const line = (d, w) => 1 - smooth(clamp(Math.abs(d) / w, 0, 1)); // a ridge along d = 0
const band = (r, a, b, w) => up(Math.abs(r - (a + b) / 2) - (b - a) / 2, w);
const wrap = (a, n) => {
  const s = TAU / n;
  return ((((a + s / 2) % s) + s) % s) - s / 2;
};
/* metal: bright where it is touched, dark and dull in the depths. The colour itself comes from the material */
function metal(o, h, u, v, seed) {
  const dent = fbm(u, v, 9, 3, seed),
    fine = tnoise(u, v, 120, seed + 5),
    dirt = clamp(1.05 - h * 1.25 + (dent - 0.5) * 0.9, 0, 1),
    t = 0.98 - dirt * 0.62 + (fine - 0.5) * 0.05;
  o.h = h + dent * 0.16 + fine * 0.012;
  o.r = t;
  o.g = t * (1 - dirt * 0.07);
  o.b = t * (1 - dirt * 0.2);
  o.rough = 0.22 + dirt * 0.42 + fine * 0.08;
  o.metal = 1 - dirt * 0.35;
  o.glow = 0;
}
Object.assign(SURFACES, {
  /* four planks, grain along u */
  plank(u, v, o) {
    const n = 4,
      i = Math.floor(v * n),
      f = v * n - i,
      s = 300 + i * 17,
      bow = (fbm(u, v, 3, 3, s) - 0.5) * 0.5,
      kx = ((u * 1 + i * 0.37) % 1) - 0.5,
      ky = f - 0.35 - 0.3 * (i % 2),
      knot = Math.exp(-(kx * kx * 90 + ky * ky * 22)),
      ring = f * 9 + bow * 7 + knot * 5,
      grain = Math.abs((((ring % 1) + 1) % 1) - 0.5) * 2,
      fibre = tnoise(u, (v * 24) % 1, 14, s + 3) * 0.6 + tnoise(u, v, 256, s + 4) * 0.4,
      pores = smooth(clamp((tnoise(u * 1, v, 200, s + 7) - 0.72) * 5, 0, 1)) * smooth(clamp((fibre - 0.4) * 3, 0, 1)),
      gap = up(Math.min(f, 1 - f) - 0.028, 0.05),
      wear = smooth(clamp((fbm(u, v, 5, 4, s + 9) - 0.55) * 4, 0, 1)),
      t = 0.5 + grain * 0.2 + fibre * 0.2 - knot * 0.3 - pores * 0.25 + wear * 0.12 + (i % 2) * 0.05;
    o.h = (1 - gap) * 0.85 + grain * 0.07 + fibre * 0.07 - pores * 0.12;
    const k = t * (1 - gap * 0.85);
    o.r = k;
    o.g = k * 0.9;
    o.b = k * 0.78;
    o.rough = 0.5 + fibre * 0.2 + gap * 0.3 - grain * 0.08;
    o.metal = 0;
    o.glow = 0;
  },
  /* a metal strap: rope edges, stars and diamonds between them. u runs along it, one star for each turn */
  strap(u, v, o) {
    const y = v * 2 - 1,
      x = (u - Math.floor(u)) * 2 - 1,
      ay = Math.abs(y);
    let h = band(ay, 0.74, 0.96, 0.1) * (0.62 + 0.38 * Math.pow(Math.abs(Math.sin(u * TAU * 7 + ay * 9)), 0.7));
    h = Math.max(h, up(star(x, y, 0.36), 0.09) * 0.9 - up(star(x, y, 0.25), 0.07) * 0.5);
    h = Math.max(h, up(Math.hypot(x, y) - 0.11, 0.08));
    const xd = 1 - Math.abs(x);
    h = Math.max(h, up(xd * 1.5 + ay - 0.42, 0.12) * 0.85 - up(xd * 1.5 + ay - 0.2, 0.1) * 0.5);
    h = Math.max(h, line(ay - 0.6, 0.035) * 0.5);
    metal(o, h * 0.9 + 0.08, u, v, 411);
  },
  /* the lock: a star in the middle, two rings around it that turn, and the plate that holds them */
  lock(u, v, o) {
    const x = u * 2 - 1,
      y = v * 2 - 1,
      r = Math.hypot(x, y),
      a = Math.atan2(y, x);
    let h = 0.12;
    /* core */
    h = Math.max(h, up(star(x, y, 0.17), 0.05) - up(star(x, y, 0.115), 0.04) * 0.55 + up(r - 0.055, 0.05) * 0.5);
    /* inner ring */
    h = Math.max(h, band(r, 0.3, 0.335, 0.03), band(r, 0.505, 0.54, 0.03));
    {
      const q = wrap(a, 8) * r,
        d = Math.abs(q) * 1.1 + Math.abs(r - 0.42) * 1.6;
      h = Math.max(h, up(d - 0.13, 0.05) * 0.85, up(Math.hypot(wrap(a + TAU / 16, 8) * r, r - 0.42) - 0.028, 0.03) * 0.8);
    }
    /* outer ring */
    h = Math.max(h, band(r, 0.56, 0.595, 0.03), band(r, 0.76, 0.795, 0.03));
    {
      const q = wrap(a, 16) * r,
        k = r - 0.61;
      h = Math.max(h, up(Math.max(Math.abs(q) - 0.095 * (1 - k / 0.14), -k), 0.04) * 0.8);
    }
    /* the mark on each ring that has to come to the top */
    const m = Math.abs(wrap(a + Math.PI / 2, 1)) * r;
    if (r > 0.33 && r < 0.78) h = Math.max(h, up(m - 0.02, 0.025) * 1.1);
    /* plate */
    h = Math.max(h, band(r, 0.86, 0.985, 0.05) * (0.6 + 0.4 * Math.pow(Math.abs(Math.sin(a * 18 + r * 16)), 0.7)));
    metal(o, h * 0.86, u, v, 431);
    o.glow = Math.max(up(m - 0.012, 0.02) * (r > 0.33 && r < 0.78 ? 1 : 0), up(r - 0.05, 0.04));
  },
  /* the medallion of the player's level */
  medal(u, v, o) {
    const x = u * 2 - 1,
      y = v * 2 - 1,
      r = Math.hypot(x, y),
      a = Math.atan2(y, x);
    let h = 0.1;
    h = Math.max(h, band(r, 0.9, 1.1, 0.05) * (0.7 + 0.3 * Math.pow(Math.abs(Math.sin(a * 24 + r * 20)), 0.8)));
    h = Math.max(h, up(Math.hypot(wrap(a, 32) * r, r - 0.845) - 0.024, 0.03) * 0.9);
    h = Math.max(h, band(r, 0.79, 0.805, 0.02) * 0.7);
    /* two stars woven through each other */
    const s1 = Math.max(Math.abs(x), Math.abs(y)) - 0.5,
      s2 = Math.max(Math.abs(x + y), Math.abs(x - y)) * R2 - 0.5,
      over = Math.sin(a * 8) > 0;
    const l1 = up(Math.abs(s1) - 0.026, 0.03),
      l2 = up(Math.abs(s2) - 0.026, 0.03);
    h = Math.max(h, l1 * (over ? 0.95 : 0.72), l2 * (over ? 0.72 : 0.95));
    /* leaves in the points of the star */
    const q = wrap(a + TAU / 16, 8) * r,
      k = (r - 0.67) / 0.09;
    h = Math.max(h, up(Math.abs(q) - 0.05 * (1 - k * k), 0.03) * (Math.abs(k) < 1 ? 0.75 : 0) - line(q, 0.01) * 0.2);
    h = Math.max(h, band(r, 0.4, 0.43, 0.025));
    h = Math.max(h, 0.22 * up(r - 0.38, 0.02) + 0.06 * Math.sin(r * 160) * up(r - 0.38, 0.02));
    metal(o, h, u, v, 451);
  },
  coin(u, v, o) {
    const x = u * 2 - 1,
      y = v * 2 - 1,
      r = Math.hypot(x, y),
      a = Math.atan2(y, x);
    let h = 0.18;
    h = Math.max(h, up(0.86 - r, 0.08));
    h = Math.max(h, up(Math.hypot(wrap(a, 20) * r, r - 0.72) - 0.045, 0.06) * 0.8);
    h = Math.max(h, up(star(x, y, 0.36), 0.08) * 0.9 - up(star(x, y, 0.24), 0.06) * 0.5 + up(r - 0.12, 0.08) * 0.5);
    metal(o, h, u, v, 471);
    o.rough *= 0.85;
  },
  /* a hand-knotted rug */
  rug(u, v, o) {
    const x = (u * 2 - 1) * 1.45,
      y = v * 2 - 1,
      ex = 1.45 - Math.abs(x),
      ey = 1 - Math.abs(y),
      e = Math.min(ex, ey),
      along = ex < ey ? y : x;
    const RED = [0.46, 0.09, 0.08],
      BLUE = [0.09, 0.14, 0.27],
      SAND = [0.78, 0.66, 0.46],
      RUST = [0.66, 0.3, 0.12],
      TEAL = [0.12, 0.33, 0.33];
    let c = RED;
    const cell = (q, n) => ((((q * n) % 1) + 1) % 1) * 2 - 1;
    if (e < 0.04) c = BLUE;
    else if (e < 0.065) c = SAND;
    else if (e < 0.24) {
      const t = cell(along, 3.45),
        w = (e - 0.1525) / 0.0875,
        d = Math.abs(t) * 0.9 + Math.abs(w);
      c = d < 0.34 ? RED : d < 0.55 ? SAND : d < 0.9 ? TEAL : BLUE;
    } else if (e < 0.265) c = SAND;
    else if (e < 0.31) c = Math.abs(cell(along, 11)) > 0.5 ? RUST : BLUE;
    else {
      const s = star(x, y, 0),
        m = Math.abs(x) * 0.62 + Math.abs(y);
      if (s < 0.1) c = SAND;
      else if (s < 0.17) c = RED;
      else if (s < 0.2) c = SAND;
      else if (s < 0.33) c = BLUE;
      else if (s < 0.355) c = RUST;
      else if (m < 0.64) c = TEAL;
      else if (m < 0.67) c = SAND;
      else {
        const gx = cell(x, 5),
          gy = cell(y, 5),
          d = Math.abs(gx) + Math.abs(gy);
        c = d < 0.22 ? SAND : d < 0.46 ? RUST : RED;
      }
    }
    const pile = tnoise(u, v, 230, 491),
      worn = fbm(u, v, 5, 4, 493),
      rows = Math.abs(Math.sin(v * Math.PI * 170)),
      t = 0.66 + pile * 0.36 + worn * 0.34 - (1 - rows) * 0.16;
    o.h = rows * 0.28 + pile * 0.55 + worn * 0.4;
    o.r = c[0] * t + worn * 0.03;
    o.g = c[1] * t + worn * 0.025;
    o.b = c[2] * t + worn * 0.02;
    o.rough = 0.92;
    o.metal = 0;
    o.glow = 0;
  },
  /* stars and crosses carved into sandstone; one star for each tile */
  girih(u, v, o) {
    const x = u * 2 - 1,
      y = v * 2 - 1,
      s = star(x, y, 0.62),
      n = fbm(u, v, 10, 5, 511),
      g = tnoise(u, v, 128, 517),
      cx = 1 - Math.abs(x),
      cy = 1 - Math.abs(y),
      s2 = star(cx, cy, 0.2);
    let h = 0.55;
    h = Math.max(h, 0.55 + line(s, 0.05) * 0.45);
    if (s < -0.06) h = 0.2 + up(star(x, y, 0.4), 0.08) * 0.35 + line(star(x, y, 0.24), 0.05) * 0.35 + up(Math.hypot(x, y) - 0.1, 0.1) * 0.3;
    if (s2 < 0) h = 0.25 + up(Math.hypot(cx, cy) - 0.12, 0.08) * 0.4;
    h -= smooth(clamp((n - 0.62) * 6, 0, 1)) * 0.35;
    const t = 0.46 + h * 0.34 + n * 0.22 + g * 0.05;
    o.h = h + n * 0.25 + g * 0.04;
    o.r = t;
    o.g = t * 0.86;
    o.b = t * 0.7;
    o.rough = 0.9;
    o.metal = 0;
    o.glow = 0;
  }
});
/* name, size, depth of relief */
export const TREASURE_JOBS = [
  ['plank', 512, 3],
  ['lock', 512, 9],
  ['strap', 256, 7],
  ['medal', 512, 10],
  ['coin', 128, 9],
  ['rug', 512, 1.6],
  ['girih', 256, 7]
];
