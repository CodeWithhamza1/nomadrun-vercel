import { clamp, lerp, seeded, smooth } from '../core/math.js';

/* Every ground, rock and cloth texture is worked out from noise, so none has to be downloaded.
   Nothing here touches the page or three.js: the same code runs in background workers and, if those are missing, in the game. */
export const TABLE = (() => {
  const r = seeded(7919),
    t = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) t[i] = r();
  return t;
})();
export const cell = (x, y, s) => TABLE[(x * 157 + y * 7919 + s * 3571) & 65535];
/* tileable value noise, u/v in 0..1, per = lattice period */
export function tnoise(u, v, per, s) {
  const x = u * per,
    y = v * per,
    xi = Math.floor(x),
    yi = Math.floor(y);
  let fx = x - xi,
    fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % per) + per) % per,
    y0 = ((yi % per) + per) % per,
    x1 = (x0 + 1) % per,
    y1 = (y0 + 1) % per;
  const a = cell(x0, y0, s),
    b = cell(x1, y0, s),
    c = cell(x0, y1, s),
    d = cell(x1, y1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(u, v, per, oct, s) {
  let a = 0.5,
    t = 0,
    n = 0;
  for (let i = 0; i < oct; i++) {
    t += a * tnoise(u, v, per, s + i);
    n += a;
    a *= 0.5;
    per *= 2;
  }
  return t / n;
}
export const VOR = [0, 0, 0];
/* tileable voronoi -> [F1, F2, cell id] */
export function voronoi(u, v, per, s) {
  const x = u * per,
    y = v * per,
    xi = Math.floor(x),
    yi = Math.floor(y);
  let f1 = 9,
    f2 = 9,
    id = 0;
  for (let j = -1; j < 2; j++)
    for (let i = -1; i < 2; i++) {
      const cx = (((xi + i) % per) + per) % per,
        cy = (((yi + j) % per) + per) % per;
      const dx = xi + i + 0.1 + 0.8 * cell(cx, cy, s) - x,
        dy = yi + j + 0.1 + 0.8 * cell(cx, cy, s + 9) - y,
        d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        id = cell(cx, cy, s + 21);
      } else if (d < f2) f2 = d;
    }
  VOR[0] = f1;
  VOR[1] = f2;
  VOR[2] = id;
  return VOR;
}
export const SURFACES = {
  /* o = {h, r, g, b, rough, metal, glow}; colours are sRGB 0..1 */
  salt(u, v, o) {
    const wu = u + (fbm(u, v, 6, 3, 3) - 0.5) * 0.05,
      wv = v + (fbm(u, v, 6, 3, 13) - 0.5) * 0.05;
    const q = voronoi(wu, wv, 7, 1),
      e = q[1] - q[0],
      id = q[2],
      ridge = 1 - smooth(e / 0.13),
      f = fbm(u, v, 24, 4, 5),
      g = tnoise(u, v, 128, 8);
    o.h = ridge * 0.7 + f * 0.35 + g * 0.08;
    const t = 0.7 + f * 0.22 + ridge * 0.1 - id * 0.05;
    o.r = t * 1.02;
    o.g = t * 0.945 - (1 - ridge) * 0.015;
    o.b = t * 0.86 - (1 - ridge) * 0.03;
    o.rough = 0.82 - ridge * 0.3 + g * 0.1;
    o.glow = 0;
  },
  moss(u, v, o) {
    const wu = u + (fbm(u, v, 5, 3, 31) - 0.5) * 0.16,
      wv = v + (fbm(u, v, 5, 3, 41) - 0.5) * 0.16;
    const q = voronoi(wu, wv, 6, 33),
      e = q[1] - q[0],
      f = fbm(u, v, 12, 5, 35),
      m = fbm(u, v, 4, 2, 37),
      g = tnoise(u, v, 90, 39);
    const vein = (1 - smooth(e / 0.045)) * smooth((m - 0.46) / 0.16);
    o.h = f * 0.9 + g * 0.22 + vein * 0.15;
    o.r = 0.1 + f * 0.2 + g * 0.05;
    o.g = 0.15 + f * 0.26 + g * 0.08;
    o.b = 0.17 + f * 0.2;
    const dot = voronoi(u, v, 26, 43);
    const s = dot[2] > 0.86 ? 1 - smooth(dot[0] / 0.16) : 0;
    o.glow = Math.max(vein * 0.8, s);
    o.rough = 0.92 - vein * 0.3;
  },
  ice(u, v, o) {
    const wu = u + (fbm(u, v, 4, 4, 51) - 0.5) * 0.12,
      wv = v + (fbm(u, v, 4, 4, 61) - 0.5) * 0.12;
    const a = voronoi(wu, wv, 4, 53),
      e1 = a[1] - a[0],
      b = voronoi(wv, wu, 9, 55),
      e2 = b[1] - b[0];
    const crack = Math.max(1 - smooth(e1 / 0.04), (1 - smooth(e2 / 0.035)) * 0.5),
      f = fbm(u, v, 6, 5, 57),
      snow = smooth((f - 0.5) / 0.09),
      g = tnoise(u, v, 128, 59);
    o.h = snow * 0.55 + g * snow * 0.1 - crack * 0.25 * (1 - snow) + f * 0.2;
    const d = 0.55 + f * 0.3;
    o.r = lerp(0.24 * d + crack * 0.5, 0.9, snow);
    o.g = lerp(0.58 * d + crack * 0.4, 0.95, snow);
    o.b = lerp(0.82 * d + crack * 0.25, 0.99, snow);
    o.rough = lerp(0.13 + crack * 0.3, 0.88, snow);
    o.glow = crack * 0.1 * (1 - snow);
  },
  basalt(u, v, o) {
    const wu = u + (fbm(u, v, 5, 4, 71) - 0.5) * 0.12,
      wv = v + (fbm(u, v, 5, 4, 81) - 0.5) * 0.12;
    const q = voronoi(wu, wv, 6, 73),
      e = q[1] - q[0],
      id = q[2],
      f = fbm(u, v, 16, 5, 75),
      m = fbm(u, v, 3, 2, 77);
    const crack = 1 - smooth(e / 0.075),
      hot = smooth((m - 0.47) / 0.13);
    o.h = smooth(e / 0.25) * 0.7 + f * 0.5;
    const t = 0.13 + f * 0.17 + id * 0.06;
    o.r = t * 1.06;
    o.g = t;
    o.b = t * 0.98;
    o.rough = 0.72 + f * 0.25;
    o.glow = crack * hot;
    if (crack > 0.3) {
      o.r *= 0.5;
      o.g *= 0.4;
      o.b *= 0.4;
    }
  },
  strata(u, v, o) {
    const w = v + (fbm(u, v, 3, 3, 91) - 0.5) * 0.09,
      b = tnoise(0.3, w, 11, 93),
      b2 = tnoise(0.7, w, 34, 95),
      f = fbm(u, v, 14, 4, 97);
    o.h = b * 0.5 + b2 * 0.4 + f * 0.35;
    const t = 0.72 + f * 0.24;
    o.r = t * lerp(0.92, 1.05, b);
    o.g = t * lerp(0.68, 0.88, b);
    o.b = t * lerp(0.52, 0.76, b2 * 0.5 + b * 0.5);
    o.rough = 0.85;
    o.glow = 0;
  },
  marsh(u, v, o) {
    const f = fbm(u, v, 6, 5, 401),
      m = smooth((fbm(u + 0.3, v, 5, 4, 411) - 0.47) / 0.1),
      q = voronoi(u + (f - 0.5) * 0.1, v, 9, 413),
      e = 1 - smooth((q[1] - q[0]) / 0.09),
      g = tnoise(u, v, 110, 415),
      lf = voronoi(u, v, 26, 417),
      leaf = lf[2] > 0.8 ? 1 - smooth((lf[0] - 0.22) / 0.1) : 0;
    o.h = f * 0.5 + m * 0.45 + g * m * 0.35 - e * (1 - m) * 0.3 + leaf * 0.2;
    const t = 0.4 + f * 0.4;
    o.r = lerp(t * 0.82, 0.22 + f * 0.2 + g * 0.08, m);
    o.g = lerp(t * 0.68, 0.36 + f * 0.26 + g * 0.1, m);
    o.b = lerp(t * 0.46, 0.13 + f * 0.1, m);
    if (leaf > 0.4) {
      o.r = 0.52;
      o.g = 0.5;
      o.b = 0.2;
    }
    o.rough = lerp(0.62, 0.92, m);
    o.glow = 0;
  },
  geode(u, v, o) {
    const wu = u + (fbm(u, v, 5, 3, 421) - 0.5) * 0.06,
      q = voronoi(wu, v, 11, 423),
      e = q[1] - q[0],
      id = q[2],
      f = fbm(u, v, 8, 4, 425),
      b = voronoi(v, wu, 4, 427),
      vein = (1 - smooth((b[1] - b[0]) / 0.035)) * smooth((fbm(u, v, 3, 2, 429) - 0.4) / 0.2),
      k = 1 - smooth(e / 0.07);
    o.h = (id * 0.6 + (1 - q[0]) * 0.5) * smooth(e / 0.1) + f * 0.2;
    const t = 0.28 + id * 0.34 + f * 0.16;
    o.r = t * 0.78 + k * 0.1;
    o.g = t * 0.56;
    o.b = t * 1.08 + k * 0.12;
    o.rough = 0.22 + id * 0.3;
    o.glow = Math.max(vein, id > 0.93 ? 0.7 * smooth(e / 0.15) : 0);
  },
  slate(u, v, o) {
    const wv = v + (fbm(u, v, 4, 4, 431) - 0.5) * 0.12,
      q = voronoi(u, wv * 1, 5, 433),
      e = q[1] - q[0],
      f = fbm(u, v, 14, 5, 435),
      l = Math.abs(tnoise(u * 0.5, wv, 26, 437) * 2 - 1),
      k = 1 - smooth(e / 0.05),
      hot = smooth((fbm(u, v, 3, 2, 439) - 0.56) / 0.08);
    o.h = q[2] * 0.5 + l * 0.25 + f * 0.35 - k * 0.5;
    const t = 0.3 + q[2] * 0.2 + f * 0.22 + l * 0.05 - k * 0.16;
    o.r = t * 0.9;
    o.g = t * 0.98;
    o.b = t * 1.08;
    o.rough = 0.5 + f * 0.35;
    o.glow = k * hot;
  },
  /* short turf over dark soil, with clover and bare patches */
  meadow(u, v, o) {
    const f = fbm(u, v, 5, 5, 501),
      bl = tnoise(u + (f - 0.5) * 0.04, v * 0.55, 150, 505),
      b2 = tnoise(u * 0.8 + 0.2, v * 0.4 + (f - 0.5) * 0.05, 96, 507),
      bare = smooth((fbm(u + 0.4, v, 4, 4, 511) - 0.58) / 0.1),
      cl = voronoi(u, v, 30, 515),
      c = cl[2] > 0.72 ? 1 - smooth((cl[0] - 0.2) / 0.16) : 0;
    o.h = f * 0.4 + (bl * 0.55 + b2 * 0.35) * (1 - bare) + c * 0.25;
    const t = 0.5 + bl * 0.34 + (f - 0.5) * 0.5,
      dry = fbm(u, v + 0.3, 3, 3, 519);
    o.r = lerp(lerp(0.5, 0.8, dry) * t + c * 0.02, 0.6 * (0.6 + f * 0.7), bare);
    o.g = lerp(lerp(0.64, 0.78, dry) * t + c * 0.09, 0.5 * (0.6 + f * 0.7), bare);
    o.b = lerp(lerp(0.26, 0.38, dry) * t, 0.36 * (0.6 + f * 0.7), bare);
    o.rough = 0.92;
    o.glow = 0;
  },
  /* forest floor: needles, fallen leaves, moss cushions */
  litter(u, v, o) {
    const f = fbm(u, v, 6, 5, 531),
      a = Math.abs(tnoise(u * 1.0, v * 0.25, 120, 533) * 2 - 1),
      b = Math.abs(tnoise(u * 0.25, v * 1.0, 120, 535) * 2 - 1),
      nd = Math.max(1 - smooth(a / 0.34), 1 - smooth(b / 0.34)),
      m = smooth((fbm(u + 0.2, v, 5, 4, 541) - 0.52) / 0.08),
      l = voronoi(u + (f - 0.5) * 0.03, v, 20, 543),
      lf = l[2] > 0.74 ? (1 - smooth((l[0] - 0.16) / 0.12)) * (0.35 + m * -0.35) : 0,
      g = tnoise(u, v, 128, 547);
    o.h = f * 0.5 + nd * 0.22 + m * (0.5 + g * 0.35) + lf * 0.3;
    const t = 0.5 + f * 0.55;
    o.r = lerp(t * 0.46 + nd * 0.12 + lf * 0.16, 0.25 + g * 0.1 + f * 0.12, m);
    o.g = lerp(t * 0.39 + nd * 0.09 + lf * 0.1, 0.33 + g * 0.12 + f * 0.13, m);
    o.b = lerp(t * 0.29 + nd * 0.05, 0.15 + g * 0.05, m);
    o.rough = lerp(0.86, 0.96, m) - lf * 0.12;
    o.glow = 0;
  },
  /* wind-packed snow: soft drifts, sastrugi and a glitter of crystals */
  snow(u, v, o) {
    const f = fbm(u, v, 4, 5, 551),
      w = tnoise(u + (f - 0.5) * 0.1, v * 0.35, 40, 553),
      g = tnoise(u, v, 128, 557),
      sp = voronoi(u, v, 60, 559);
    o.h = f * 0.8 + w * 0.3 + g * 0.08;
    const t = 0.86 + f * 0.1 + w * 0.04;
    o.r = t * 0.955;
    o.g = t * 0.985;
    o.b = Math.min(1, t * 1.03);
    o.rough = 0.78 - (sp[2] > 0.93 ? 0.45 * (1 - smooth(sp[0] / 0.3)) : 0) + g * 0.1;
    o.glow = 0;
  },
  /* grey mountain stone, split along joints, with lichen */
  granite(u, v, o) {
    const wu = u + (fbm(u, v, 4, 4, 561) - 0.5) * 0.14,
      wv = v + (fbm(u, v, 4, 4, 563) - 0.5) * 0.14,
      q = voronoi(wu, wv, 5, 565),
      e = q[1] - q[0],
      f = fbm(u, v, 12, 5, 567),
      sp = tnoise(u, v, 120, 569),
      li = smooth((fbm(u + 0.6, v, 6, 4, 571) - 0.57) / 0.07),
      k = 1 - smooth(e / 0.05);
    o.h = q[2] * 0.55 + f * 0.6 - k * 0.45 + sp * 0.1;
    const t = 0.36 + q[2] * 0.16 + f * 0.26 + (sp - 0.5) * 0.14 - k * 0.2;
    o.r = lerp(t * 1.02, t * 0.92 + 0.02, li);
    o.g = lerp(t, t * 0.97 + 0.03, li);
    o.b = lerp(t * 0.98, t * 0.86, li);
    o.rough = 0.84 + f * 0.1;
    o.glow = 0;
  },
  /* fine grain shared by all ground and rock: grit, small stones, hairline cracks */
  grit(u, v, o) {
    const q = voronoi(u, v, 22, 301),
      st = q[2] > 0.52 ? 1 - smooth((q[0] - 0.16 - q[2] * 0.12) / 0.16) : 0,
      r = voronoi(u + 0.37, v, 48, 311),
      s2 = r[2] > 0.6 ? 1 - smooth((r[0] - 0.2) / 0.15) : 0,
      f = fbm(u, v, 40, 3, 321),
      g = tnoise(u, v, 128, 331),
      c = voronoi(u + (fbm(u, v, 6, 3, 341) - 0.5) * 0.12, v, 5, 351),
      k = 1 - smooth((c[1] - c[0]) / 0.022);
    o.h = st * 0.9 + s2 * 0.5 + f * 0.35 + g * 0.28 - k * 0.5;
    const t = 0.5 + (st * (q[2] - 0.74) * 1.1 + s2 * 0.1) + (f - 0.5) * 0.4 + (g - 0.5) * 0.3 - k * 0.3;
    o.r = o.g = o.b = clamp(t, 0.04, 1);
    o.rough = 0.8;
    o.glow = 0;
  },
  weave(u, v, o) {
    // cloth: over-under threads with slubs
    const x = u * 40,
      y = v * 40,
      ix = Math.floor(x),
      iy = Math.floor(y),
      a = Math.sin((x - ix) * Math.PI),
      b = Math.sin((y - iy) * Math.PI),
      over = (ix + iy) & 1,
      sl = cell(ix, over ? 3 : iy & 255, 5),
      f = fbm(u, v, 5, 4, 141);
    o.h = over ? a * 0.8 : b * 0.8;
    const t = 0.62 + o.h * 0.3 + (sl - 0.5) * 0.16 + (f - 0.5) * 0.42;
    o.r = o.g = o.b = t;
    o.rough = 0.95 - o.h * 0.15;
    o.glow = 0;
  },
  /* short hair, all lying one way, in clumps */
  fur(u, v, o) {
    const w = u + (fbm(u, v, 4, 3, 601) - 0.5) * 0.05,
      a = tnoise(w, v * 0.1, 120, 603),
      b = tnoise(w, v * 0.125, 200, 605),
      c = fbm(w, v * 0.25, 16, 3, 607),
      h = a * 0.42 + b * 0.38 + c * 0.45;
    o.h = h;
    const t = 0.6 + h * 0.44;
    o.r = t;
    o.g = t * 0.985;
    o.b = t * 0.965;
    o.rough = 0.95;
    o.glow = 0;
  },
  leather(u, v, o) {
    const q = voronoi(u, v, 30, 151),
      e = smooth((q[1] - q[0]) / 0.3),
      f = fbm(u, v, 5, 5, 153),
      w = 1 - smooth(Math.abs(fbm(u, v, 4, 3, 157) - 0.5) / 0.035);
    o.h = e * 0.5 + f * 0.3 - w * 0.4;
    const t = 0.55 + f * 0.5 - w * 0.16 + e * 0.06;
    o.r = t;
    o.g = t * 0.97;
    o.b = t * 0.93;
    o.rough = 0.5 + f * 0.35;
    o.glow = 0;
  },
  bark(u, v, o) {
    const w = u + (fbm(u, v, 4, 3, 101) - 0.5) * 0.08,
      r = Math.abs(tnoise(w, v * 0.5, 22, 103) * 2 - 1),
      f = fbm(u, v, 10, 4, 105);
    const q = voronoi(u, v, 8, 107),
      s = q[2] > 0.55 ? 1 - smooth((q[0] - 0.08) / 0.12) : 0;
    o.h = r * 0.8 + f * 0.3 + s * 0.35;
    const t = 0.5 + f * 0.3 + r * 0.2;
    o.r = t * 0.95;
    o.g = t * 0.92;
    o.b = t;
    o.rough = 0.8 - s * 0.4;
    o.glow = s;
  }
};
/* one set as plain bytes: albedo, normal, and ORM (R = glow mask, G = roughness, B = metalness) */
export function bake(name, size, bump) {
  const fn = SURFACES[name],
    n = size * size,
    h = new Float32Array(n),
    o = { metal: 0 },
    A = new Uint8Array(n * 4),
    N = new Uint8Array(n * 4),
    M = new Uint8Array(n * 4),
    b = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : v * 255);
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) {
      fn(x / size, y / size, o);
      h[i] = o.h;
      const k = i * 4;
      A[k] = b(o.r);
      A[k + 1] = b(o.g);
      A[k + 2] = b(o.b);
      M[k] = b(o.glow);
      M[k + 1] = b(o.rough);
      M[k + 2] = b(o.metal);
      A[k + 3] = M[k + 3] = N[k + 3] = 255;
    }
  const w = size - 1,
    s = (bump * size) / 256;
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) {
      const dx = (h[y * size + ((x + 1) & w)] - h[y * size + ((x - 1) & w)]) * s,
        dy = (h[((y + 1) & w) * size + x] - h[((y - 1) & w) * size + x]) * s,
        l = 1 / Math.sqrt(dx * dx + dy * dy + 1),
        k = i * 4;
      N[k] = (-dx * l * 0.5 + 0.5) * 255;
      N[k + 1] = (dy * l * 0.5 + 0.5) * 255;
      N[k + 2] = (l * 0.5 + 0.5) * 255;
    }
  return [A, N, M];
}
