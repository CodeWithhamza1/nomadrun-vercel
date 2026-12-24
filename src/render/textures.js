import * as THREE from 'three';
import { clamp, lerp, seeded, smooth } from '../core/helpers.js';
import { stage } from './stage.js';

/* Each set = albedo canvas, normal canvas, ORM canvas (R = glow mask, G = roughness, B = metalness) */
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
export function canvasOf(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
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
export const TEX = {};

export function buildSurface(name, size, bump) {
  const fn = SURFACES[name],
    n = size * size,
    h = new Float32Array(n),
    o = { metal: 0 };
  const cs = [canvasOf(size), canvasOf(size), canvasOf(size)],
    cx = cs.map((c) => c.getContext('2d')),
    im = cx.map((c) => c.createImageData(size, size));
  const [A, N, M] = im.map((i) => i.data);
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) {
      fn(x / size, y / size, o);
      h[i] = o.h;
      const k = i * 4;
      A[k] = o.r * 255;
      A[k + 1] = o.g * 255;
      A[k + 2] = o.b * 255;
      A[k + 3] = 255;
      M[k] = o.glow * 255;
      M[k + 1] = o.rough * 255;
      M[k + 2] = o.metal * 255;
      M[k + 3] = 255;
    }
  const w = size - 1,
    s = (bump * size) / 256;
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) {
      const dx = (h[y * size + ((x + 1) & w)] - h[y * size + ((x - 1) & w)]) * s,
        dy = (h[((y + 1) & w) * size + x] - h[((y - 1) & w) * size + x]) * s;
      const l = 1 / Math.sqrt(dx * dx + dy * dy + 1),
        k = i * 4;
      N[k] = (-dx * l * 0.5 + 0.5) * 255;
      N[k + 1] = (dy * l * 0.5 + 0.5) * 255;
      N[k + 2] = (l * 0.5 + 0.5) * 255;
      N[k + 3] = 255;
    }
  const t = cs.map((c, i) => {
    cx[i].putImageData(im[i], 0, 0);
    const q = new THREE.CanvasTexture(c);
    q.wrapS = q.wrapT = THREE.RepeatWrapping;
    q.anisotropy = stage.maxAniso;
    if (i === 0) q.colorSpace = THREE.SRGBColorSpace;
    return q;
  });
  TEX[name] = { map: t[0], normal: t[1], orm: t[2] };
}
export const TEX_JOBS = [
  ['salt', 512, 3.2],
  ['moss', 512, 3.4],
  ['ice', 512, 2.6],
  ['basalt', 512, 4],
  ['marsh', 512, 3.4],
  ['geode', 512, 3],
  ['slate', 512, 3.6],
  ['strata', 256, 3],
  ['bark', 256, 3.2],
  ['grit', 512, 3],
  ['weave', 256, 2.2],
  ['leather', 256, 1.6]
];
/* tileable RGB cloud noise shared by wet patches, cloud shadows, mist and lava flow */
export function noiseTexture() {
  const S = 256,
    c = canvasOf(S),
    g = c.getContext('2d'),
    im = g.createImageData(S, S),
    sharp = (v) => clamp((v - 0.5) * 2.1 + 0.5, 0, 1) * 255;
  for (let y = 0, k = 0; y < S; y++)
    for (let x = 0; x < S; x++, k += 4) {
      const u = x / S,
        v = y / S;
      im.data[k] = sharp(fbm(u, v, 4, 5, 201));
      im.data[k + 1] = sharp(fbm(u, v, 5, 5, 211));
      im.data[k + 2] = sharp(fbm(u, v, 9, 4, 221));
      im.data[k + 3] = 255;
    }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/* embroidered ribbon for hems, cuffs and collars: light motifs over a mid tone, tinted by whatever wears it */
export function brocadeTexture() {
  const c = canvasOf(256, 64),
    g = c.getContext('2d');
  g.fillStyle = '#7d7468';
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#fff8e8';
  g.fillRect(0, 3, 256, 4);
  g.fillRect(0, 57, 256, 4);
  g.fillStyle = '#3f372e';
  g.fillRect(0, 9, 256, 2);
  g.fillRect(0, 53, 256, 2);
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(i * 64 + 32, 32);
    g.fillStyle = '#fff8e8';
    for (let k = 0; k < 2; k++) {
      g.rotate(Math.PI / 4);
      g.fillRect(-10, -10, 20, 20);
    }
    g.fillStyle = '#4a4034';
    g.beginPath();
    g.arc(0, 0, 7.5, 0, 7);
    g.fill();
    g.fillStyle = '#ffe9a8';
    g.beginPath();
    g.arc(0, 0, 3.6, 0, 7);
    g.fill();
    g.restore();
    g.save();
    g.translate(i * 64, 32);
    g.fillStyle = '#ffe9a8';
    g.beginPath();
    g.moveTo(0, -15);
    g.lineTo(9, 0);
    g.lineTo(0, 15);
    g.lineTo(-9, 0);
    g.fill();
    g.fillStyle = '#4a4034';
    g.beginPath();
    g.moveTo(0, -7);
    g.lineTo(4, 0);
    g.lineTo(0, 7);
    g.lineTo(-4, 0);
    g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/* Distant silhouettes: R = body, G = glow, tileable in x */
export function silhouette(kind, layer) {
  const W = 1024,
    H = 256,
    c = canvasOf(W, H),
    g = c.getContext('2d'),
    r = seeded(kind * 97 + layer * 13 + 5);
  const wrap = (f) => {
    for (const o of [-W, 0, W]) {
      g.save();
      g.translate(o, 0);
      f();
      g.restore();
    }
  };
  const body = '#ff0000',
    shade = '#a80000',
    glow = '#ffff00',
    s = layer ? 1 : 0.62;
  g.fillStyle = body;
  if (kind === 0) {
    for (let k = 0; k < 2; k++) {
      g.fillStyle = k ? shade : body;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += 4) {
        const a = (x / W) * Math.PI * 2;
        const y = Math.abs(Math.sin(a * (2 + k) + layer * 2 + k)) * 62 + Math.abs(Math.sin(a * (5 + k) + 1.3)) * 26 + 14;
        g.lineTo(x, H - y * s - (k ? 0 : 26));
      }
      g.lineTo(W, H);
      g.fill();
    }
    if (layer)
      for (let i = 0; i < 4; i++) {
        const x = r() * W,
          h = 80 + r() * 60;
        wrap(() => {
          g.fillStyle = body;
          g.beginPath();
          g.moveTo(x - 58, H);
          g.quadraticCurveTo(x - 30, H - h * 0.5, x - 26, H - h * 0.92);
          g.quadraticCurveTo(x - 24, H - h, x - 12, H - h * 0.98);
          g.lineTo(x + 14, H - h * 1.03);
          g.quadraticCurveTo(x + 27, H - h, x + 27, H - h * 0.86);
          g.quadraticCurveTo(x + 32, H - h * 0.45, x + 62, H);
          g.fill();
        });
      }
  } else if (kind === 1) {
    for (let i = 0; i < (layer ? 13 : 22); i++) {
      const x = r() * W,
        h = (90 + r() * 130) * s,
        cw = h * (0.32 + r() * 0.22),
        lean = (r() - 0.5) * 26,
        dots = Array.from({ length: 5 }, () => [r() * 2 - 1, r()]);
      wrap(() => {
        g.fillStyle = i % 3 ? body : shade;
        g.beginPath();
        g.moveTo(x - h * 0.07, H);
        g.quadraticCurveTo(x, H - h * 0.5, x + lean - 5, H - h);
        g.lineTo(x + lean + 5, H - h);
        g.quadraticCurveTo(x + h * 0.06, H - h * 0.5, x + h * 0.08, H);
        g.fill();
        g.beginPath();
        g.ellipse(x + lean, H - h, cw, cw * 0.62, 0, Math.PI, 0);
        g.quadraticCurveTo(x + lean, H - h + cw * 0.22, x + lean - cw, H - h);
        g.fill();
        g.fillStyle = glow;
        for (const d of dots) {
          g.beginPath();
          g.ellipse(x + lean + d[0] * cw * 0.7, H - h - cw * 0.42 * d[1] * (1 - d[0] * d[0] * 0.6), 3 * s + 1, 2 * s + 1, 0, 0, 7);
          g.fill();
        }
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 16, W, 16);
  } else if (kind === 2) {
    for (let i = 0; i < (layer ? 9 : 15); i++) {
      const x = r() * W,
        w = 60 + r() * 90,
        h = (90 + r() * 130) * s,
        a = r() * 0.5 + 0.2,
        b = r();
      wrap(() => {
        g.fillStyle = body;
        g.beginPath();
        g.moveTo(x - w, H);
        g.lineTo(x - w * 0.6, H - h * 0.55);
        g.lineTo(x - w * 0.3, H - h * 0.62);
        g.lineTo(x - w * 0.1 + a * 20, H - h);
        g.lineTo(x + w * 0.25, H - h * (0.6 + b * 0.2));
        g.lineTo(x + w * 0.55, H - h * 0.4);
        g.lineTo(x + w, H);
        g.fill();
        g.fillStyle = shade;
        g.beginPath();
        g.moveTo(x - w * 0.1 + a * 20, H - h);
        g.lineTo(x + w * 0.25, H - h * (0.6 + b * 0.2));
        g.lineTo(x + w * 0.55, H - h * 0.4);
        g.lineTo(x + w, H);
        g.lineTo(x + w * 0.1, H);
        g.lineTo(x + w * 0.02, H - h * 0.5);
        g.fill();
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 12, W, 12);
  } else if (kind === 4) {
    // palms, domes and broken colonnades
    for (let i = 0; i < (layer ? 6 : 9); i++) {
      const x = r() * W,
        h = (70 + r() * 70) * s,
        t = i % 3;
      wrap(() => {
        g.fillStyle = i % 2 ? shade : body;
        if (t === 0) {
          g.fillRect(x - h * 0.4, H - h * 0.6, h * 0.8, h * 0.6);
          g.beginPath();
          g.arc(x, H - h * 0.6, h * 0.38, Math.PI, 0);
          g.fill();
          g.fillRect(x - 1.5, H - h * 1.18, 3, h * 0.25);
        } else if (t === 1) for (let c = 0; c < 4; c++) g.fillRect(x + c * h * 0.24, H - h * (1 - ((c * 37) % 10) * 0.06), h * 0.09, h);
        else {
          g.lineWidth = 5 * s;
          g.strokeStyle = g.fillStyle;
          g.beginPath();
          g.moveTo(x, H);
          g.quadraticCurveTo(x + 6, H - h * 0.7, x + 18 * s, H - h * 1.3);
          g.stroke();
          for (let a = 0; a < 8; a++) {
            const A = (a / 7) * Math.PI;
            g.lineWidth = 4 * s;
            g.beginPath();
            g.moveTo(x + 18 * s, H - h * 1.3);
            g.quadraticCurveTo(
              x + 18 * s - Math.cos(A) * 34 * s,
              H - h * 1.3 - Math.sin(A) * 26 * s,
              x + 18 * s - Math.cos(A) * 58 * s,
              H - h * 1.3 + 16 * s
            );
            g.stroke();
          }
        }
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 14, W, 14);
  } else if (kind === 5) {
    // forest of leaning crystals
    for (let i = 0; i < (layer ? 16 : 28); i++) {
      const x = r() * W,
        h = (70 + r() * 150) * s,
        w = h * (0.09 + r() * 0.08),
        l = (r() - 0.5) * h * 0.7;
      wrap(() => {
        g.fillStyle = body;
        g.beginPath();
        g.moveTo(x - w, H);
        g.lineTo(x + l - w, H - h * 0.82);
        g.lineTo(x + l, H - h);
        g.lineTo(x + l + w, H - h * 0.8);
        g.lineTo(x + w, H);
        g.fill();
        g.fillStyle = shade;
        g.beginPath();
        g.moveTo(x, H);
        g.lineTo(x + l, H - h);
        g.lineTo(x + l + w, H - h * 0.8);
        g.lineTo(x + w, H);
        g.fill();
        if (i % 3 === 0) {
          g.strokeStyle = glow;
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(x, H);
          g.lineTo(x + l, H - h);
          g.stroke();
        }
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 12, W, 12);
  } else if (kind === 6) {
    // mesas and lightning masts
    for (let i = 0; i < (layer ? 5 : 8); i++) {
      const x = ((i + r() * 0.7) * W) / (layer ? 5 : 8),
        h = (60 + r() * 90) * s,
        w = h * (0.5 + r() * 0.7);
      wrap(() => {
        g.fillStyle = i % 2 ? shade : body;
        g.beginPath();
        g.moveTo(x - w * 1.25, H);
        g.lineTo(x - w, H - h * 0.8);
        g.lineTo(x - w * 0.92, H - h);
        g.lineTo(x + w * 0.8, H - h * 0.97);
        g.lineTo(x + w, H - h * 0.7);
        g.lineTo(x + w * 1.2, H);
        g.fill();
        if (i % 2) {
          g.fillRect(x - 2, H - h * 1.7, 4, h);
          g.fillStyle = glow;
          g.fillRect(x - 3, H - h * 1.72, 6, 7);
        }
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 14, W, 14);
  } else if (kind === 7) {
    // low islands with palms, a lighthouse, and lateen sails on the horizon
    for (let i = 0; i < (layer ? 5 : 9); i++) {
      const x = ((i + r() * 0.7) * W) / (layer ? 5 : 9),
        h = (34 + r() * 40) * s,
        w = h * (1.6 + r() * 1.6),
        t = i % 3;
      wrap(() => {
        g.fillStyle = i % 2 ? shade : body;
        if (t === 1) {
          /* sail and hull */
          g.beginPath();
          g.moveTo(x - h * 0.7, H - 12);
          g.quadraticCurveTo(x, H + 6, x + h * 0.8, H - 18);
          g.lineTo(x + h * 0.6, H);
          g.lineTo(x - h * 0.5, H);
          g.fill();
          g.beginPath();
          g.moveTo(x - h * 0.55, H - 14);
          g.quadraticCurveTo(x + h * 0.1, H - h * 0.7, x + h * 0.45, H - h * 1.9);
          g.lineTo(x + h * 0.55, H - 16);
          g.fill();
          return;
        }
        g.beginPath();
        g.moveTo(x - w, H);
        g.quadraticCurveTo(x - w * 0.4, H - h, x, H - h * 0.9);
        g.quadraticCurveTo(x + w * 0.5, H - h * 0.8, x + w, H);
        g.fill();
        if (t === 2) {
          g.fillRect(x - 6 * s, H - h * 2.6, 12 * s, h * 2);
          g.fillRect(x - 9 * s, H - h * 2.75, 18 * s, 8 * s);
          return;
        }
        for (const [ox, k] of [
          [-0.2, 1],
          [0.15, 1.35]
        ]) {
          const px = x + ox * w,
            py = H - h * 0.8,
            top = py - 46 * s * k;
          g.lineWidth = 4 * s;
          g.strokeStyle = g.fillStyle;
          g.beginPath();
          g.moveTo(px, py + 8);
          g.quadraticCurveTo(px + 4, py - 20 * s, px + 12 * s, top);
          g.stroke();
          for (let a = 0; a < 7; a++) {
            const A = (a / 6) * Math.PI;
            g.beginPath();
            g.moveTo(px + 12 * s, top);
            g.quadraticCurveTo(
              px + 12 * s - Math.cos(A) * 18 * s,
              top - Math.sin(A) * 14 * s,
              px + 12 * s - Math.cos(A) * 32 * s,
              top + 9 * s
            );
            g.stroke();
          }
        }
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 8, W, 8);
  } else {
    for (let i = 0; i < (layer ? 4 : 7); i++) {
      const x = ((i + r() * 0.6) * W) / (layer ? 4 : 7),
        h = (120 + r() * 80) * s,
        w = h * (1.1 + r() * 0.5),
        m = h * 0.14,
        live = r() > 0.35;
      wrap(() => {
        g.fillStyle = i % 2 ? shade : body;
        g.beginPath();
        g.moveTo(x - w, H);
        g.quadraticCurveTo(x - w * 0.3, H - h * 0.35, x - m, H - h);
        g.lineTo(x - m * 0.3, H - h + 7);
        g.lineTo(x + m * 0.4, H - h + 5);
        g.lineTo(x + m, H - h);
        g.quadraticCurveTo(x + w * 0.35, H - h * 0.35, x + w, H);
        g.fill();
        if (live) {
          g.strokeStyle = glow;
          g.lineWidth = 2.5 * s;
          g.beginPath();
          g.moveTo(x - m * 0.8, H - h + 3);
          g.lineTo(x + m * 0.8, H - h + 3);
          g.moveTo(x, H - h + 5);
          g.quadraticCurveTo(x + 8, H - h * 0.8, x - 6, H - h * 0.62);
          g.quadraticCurveTo(x - 14, H - h * 0.5, x + 10, H - h * 0.34);
          g.stroke();
        }
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 10, W, 10);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
export function cloakTexture(k) {
  const c = canvasOf(256, 512),
    g = c.getContext('2d'),
    r = seeded(11);
  g.scale(2, 2);
  g.fillStyle = k.base;
  g.fillRect(0, 0, 128, 256);
  g.fillStyle = k.band;
  g.fillRect(0, 196, 128, 5);
  g.fillRect(0, 240, 128, 9);
  g.fillStyle = k.line;
  g.fillRect(0, 206, 128, 28);
  if (!k.pat) {
    g.fillStyle = k.band;
    for (let i = 0; i < 8; i++) {
      const x = i * 16 + 8;
      g.beginPath();
      g.moveTo(x, 208);
      g.lineTo(x + 7, 220);
      g.lineTo(x, 232);
      g.lineTo(x - 7, 220);
      g.fill();
    }
    g.fillRect(0, 60, 128, 3);
    g.fillRect(0, 68, 128, 2);
  } else {
    const B = k.band,
      L = k.line,
      dia = (x, y, w, h, f) => {
        g.fillStyle = f;
        g.beginPath();
        g.moveTo(x, y - h);
        g.lineTo(x + w, y);
        g.lineTo(x, y + h);
        g.lineTo(x - w, y);
        g.fill();
      },
      star = (x, y, q, f, n = 8) => {
        g.fillStyle = f;
        g.beginPath();
        for (let i = 0; i < n * 2; i++) {
          const a = (i / n) * Math.PI,
            d = i % 2 ? q * 0.52 : q;
          g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
        }
        g.fill();
      },
      dot = (x, y, q, f) => {
        g.fillStyle = f;
        g.beginPath();
        g.arc(x, y, q, 0, 7);
        g.fill();
      };
    if (k.pat === 'ajrak')
      for (let y = 0; y < 6; y++)
        for (let x = 0; x < 4; x++) {
          const X = x * 32 + 16,
            Y = y * 32 + 18;
          g.strokeStyle = L;
          g.lineWidth = 5;
          g.strokeRect(X - 14, Y - 14, 28, 28);
          star(X, Y, 11, B);
          star(X, Y, 7, L);
          dot(X, Y, 2.5, B);
        }
    if (k.pat === 'tile')
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 5; x++) {
          const X = x * 32 + (y % 2 ? 0 : 16),
            Y = y * 25 + 12;
          dia(X, Y, 15, 13, L);
          dia(X, Y, 10, 8, B);
          dia(X, Y, 5, 4, k.base);
        }
    if (k.pat === 'stripe')
      for (let x = 0; x < 128; x += 32) {
        g.fillStyle = L;
        g.fillRect(x, 0, 12, 196);
        g.fillStyle = B;
        g.fillRect(x + 4, 0, 4, 196);
        g.fillRect(x + 21, 0, 2, 196);
      }
    if (k.pat === 'mirror')
      for (let y = 0; y < 7; y++)
        for (let x = 0; x < 5; x++) {
          const X = x * 32 + (y % 2 ? 0 : 16),
            Y = y * 28 + 14;
          star(X, Y, 12, y % 3 ? B : L, 6);
          dot(X, Y, 5, '#eaf6ff');
        }
    if (k.pat === 'stars') {
      for (let i = 0; i < 90; i++) dot(r() * 128, r() * 196, r() * 1.6 + 0.4, B);
      for (let i = 0; i < 9; i++) star(r() * 116 + 6, r() * 170 + 10, 5 + r() * 4, B, 4);
      g.fillStyle = B;
      g.beginPath();
      g.arc(64, 90, 22, 0, 7);
      g.fill();
      g.fillStyle = k.base;
      g.beginPath();
      g.arc(73, 84, 19, 0, 7);
      g.fill();
    }
    if (k.pat === 'brocade')
      for (let y = 0; y < 5; y++)
        for (let x = 0; x < 3; x++) {
          const X = x * 64 + (y % 2 ? 0 : 32),
            Y = y * 40 + 20;
          g.strokeStyle = B;
          g.lineWidth = 2.5;
          g.beginPath();
          g.ellipse(X, Y, 25, 18, 0, 0, 7);
          g.stroke();
          star(X, Y, 13, B, 6);
          dot(X, Y, 4, L);
        }
    if (k.pat === 'bolt')
      for (let i = 0; i < 5; i++) {
        const X = i * 28 + 8;
        g.strokeStyle = B;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(X, 0);
        for (let y = 1; y < 9; y++) g.lineTo(X + (y % 2 ? 9 : -7) + r() * 5, y * 24);
        g.stroke();
      }
    g.fillStyle = L;
    g.fillRect(0, 196, 128, 60);
    g.fillStyle = B;
    g.fillRect(0, 196, 128, 4);
    g.fillRect(0, 240, 128, 9);
    for (let i = 0; i < 8; i++) dia(i * 16 + 8, 220, 6, 11, B);
  }
  /* needlework: running stitches along every band, chain stitch down both edges, a medallion between the shoulders */
  {
    const B = k.band,
      L = k.line;
    g.strokeStyle = B;
    g.lineWidth = 0.9;
    g.setLineDash([2.4, 1.8]);
    for (const y of [193.5, 203.5, 236.5]) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(128, y);
      g.stroke();
    }
    g.setLineDash([]);
    for (const x of [4, 124])
      for (let y = 2; y < 192; y += 5) {
        g.strokeStyle = y % 2 ? B : L;
        g.beginPath();
        g.ellipse(x, y, 1.5, 2.6, 0, 0, 7);
        g.stroke();
      }
    g.save();
    g.translate(64, 34);
    g.fillStyle = L;
    g.beginPath();
    g.arc(0, 0, 21, 0, 7);
    g.fill();
    g.strokeStyle = B;
    g.lineWidth = 1.4;
    for (const q of [20, 17]) {
      g.beginPath();
      g.arc(0, 0, q, 0, 7);
      g.stroke();
    }
    for (let i = 0; i < 2; i++) {
      g.rotate(Math.PI / 4);
      g.strokeRect(-10.5, -10.5, 21, 21);
    }
    for (let i = 0; i < 8; i++) {
      g.rotate(Math.PI / 4);
      g.fillStyle = B;
      g.beginPath();
      g.ellipse(0, -7, 1.8, 4.4, 0, 0, 7);
      g.fill();
    }
    g.beginPath();
    g.arc(0, 0, 2.6, 0, 7);
    g.fill();
    g.restore();
    for (let i = 0; i < 16; i++) {
      g.fillStyle = B;
      g.beginPath();
      g.arc(i * 8 + 4, 203.5 + (i % 2) * 33, 1.3, 0, 7);
      g.fill();
    }
  }
  /* woven folds and light, then a knotted fringe cut out of the last strip */
  for (let i = 0; i < 7; i++) {
    const x = i * 18.3 + 4,
      q = g.createLinearGradient(x, 0, x + 18, 0);
    q.addColorStop(0, 'rgba(0,0,0,0)');
    q.addColorStop(0.5, 'rgba(0,0,0,.17)');
    q.addColorStop(1, 'rgba(255,255,255,.06)');
    g.fillStyle = q;
    g.fillRect(x, 0, 18, 256);
  }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 22; i++) g.fillRect(i * 5.9 + 3.6, 250 - (i % 2), 2.3, 8);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 0.1;
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = r() > 0.5 ? '#000' : '#fff';
    g.fillRect(r() * 128, r() * 256, 1, 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
