import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/helpers.js';
import { M4, merge, part } from '../render/geometry.js';
import { stdMat } from '../render/shaders.js';

/* The King Cobra: how it is made. A hide that can follow any line through space (class Hide), and a head with a jaw, a tongue
   and a crown. How it moves and fights is in game/cobra.js.

   Sizes are metres. The head looks along +z, towards the runner; its joint with the neck is the origin. */
const RINGS = 104,
  SEGS = 16,
  FINE = 150; // points of the line the rings are placed on
const TILE = 4.7; // the picture of the hide goes once round the body, and covers as much of its length

/* what the neck adds behind the head when it spreads: 0 at the head, full a metre behind, gone at four and a half */
const hoodAt = (d) => smooth(clamp((d - 0.1) / 1.05, 0, 1)) * smooth(clamp((4.7 - d) / 2.9, 0, 1));
/* how thick it is, d metres behind the head */
export const girth = (d) => lerp(lerp(0.7, 0.54, smooth(clamp((d - 0.25) / 1.3, 0, 1))), 0.88, smooth(clamp((d - 3.2) / 6.5, 0, 1)));

export class Hide {
  /* o.dist(i, n, length) says how far from the head ring i lies */
  constructor(rings = RINGS, o = {}) {
    this.n = rings;
    this.o = o;
    const c = SEGS + 1,
      g = new THREE.BufferGeometry(),
      A = (k) => new THREE.BufferAttribute(new Float32Array(rings * c * k), k);
    for (const [name, k] of [
      ['position', 3],
      ['normal', 3],
      ['uv', 2],
      ['color', 3],
      ['aGlow', 1]
    ])
      g.setAttribute(name, A(k));
    g.attributes.color.array.fill(1);
    for (const k of ['position', 'normal', 'uv']) g.attributes[k].setUsage(THREE.DynamicDrawUsage);
    const idx = [];
    for (let r = 0; r < rings - 1; r++)
      for (let i = 0; i < SEGS; i++) {
        const a = r * c + i;
        idx.push(a, a + 1, a + c, a + 1, a + c + 1, a + c);
      }
    g.setIndex(idx);
    this.geo = g;
    this.L = new Float32Array(FINE * 6); // place and back direction along the line
    this.D = new Float32Array(FINE); // distance along it
    this.ring = Array.from({ length: SEGS + 1 }, (_, i) => {
      const t = (i / SEGS) * Math.PI * 2;
      return [Math.sin(t), -Math.cos(t)];
    });
    this.length = 1;
  }
  /* line: control points [x, y, z, back x, back y, back z], head first. hood 0..1. slide: how far the hide has moved along it */
  shape(line, hood = 0, slide = 0, thick = 1) {
    const { L, D } = this,
      n = line.length - 1;
    /* a smooth curve through all of them */
    for (let i = 0; i < FINE; i++) {
      const u = (i / (FINE - 1)) * n,
        k = Math.min(n - 1, Math.floor(u)),
        t = u - k,
        a = line[Math.max(0, k - 1)],
        b = line[k],
        c = line[k + 1],
        d = line[Math.min(n, k + 2)],
        t2 = t * t,
        t3 = t2 * t,
        w0 = -0.5 * t3 + t2 - 0.5 * t,
        w1 = 1.5 * t3 - 2.5 * t2 + 1,
        w2 = -1.5 * t3 + 2 * t2 + 0.5 * t,
        w3 = 0.5 * t3 - 0.5 * t2;
      for (let j = 0; j < 6; j++) L[i * 6 + j] = a[j] * w0 + b[j] * w1 + c[j] * w2 + d[j] * w3;
      D[i] = i ? D[i - 1] + Math.hypot(L[i * 6] - L[i * 6 - 6], L[i * 6 + 1] - L[i * 6 - 5], L[i * 6 + 2] - L[i * 6 - 4]) : 0;
    }
    const len = (this.length = D[FINE - 1]),
      P = this.geo.attributes.position.array,
      N = this.geo.attributes.normal.array,
      T = this.geo.attributes.uv.array,
      dist = this.o.dist,
      girthOf = this.o.girth || girth;
    let k = 0,
      at = 0,
      v = -slide / TILE;
    for (let r = 0; r < this.n; r++) {
      const d = dist ? dist(r / (this.n - 1), len) : (r / (this.n - 1)) * len;
      while (k < FINE - 2 && D[k + 1] < d) k++;
      const f = clamp((d - D[k]) / Math.max(1e-4, D[k + 1] - D[k]), 0, 1),
        a = k * 6,
        b = a + 6,
        /* the way the body runs here, taken over a little length so that it turns evenly */
        p0 = Math.max(0, k - 1) * 6,
        p1 = Math.min(FINE - 1, k + 2) * 6;
      const x = lerp(L[a], L[b], f),
        y = lerp(L[a + 1], L[b + 1], f),
        z = lerp(L[a + 2], L[b + 2], f);
      let tx = L[p1] - L[p0],
        ty = L[p1 + 1] - L[p0 + 1],
        tz = L[p1 + 2] - L[p0 + 2],
        q = Math.hypot(tx, ty, tz) || 1;
      tx /= q;
      ty /= q;
      tz /= q;
      let ux = lerp(L[a + 3], L[b + 3], f),
        uy = lerp(L[a + 4], L[b + 4], f),
        uz = lerp(L[a + 5], L[b + 5], f);
      q = ux * tx + uy * ty + uz * tz;
      ux -= tx * q;
      uy -= ty * q;
      uz -= tz * q;
      q = Math.hypot(ux, uy, uz) || 1;
      ux /= q;
      uy /= q;
      uz /= q;
      const sx = uy * tz - uz * ty,
        sy = uz * tx - ux * tz,
        sz = ux * ty - uy * tx,
        h = this.o.dist ? hood * hoodAt(d) : 0,
        R = girthOf(d, len) * thick,
        w = R * (1 + 2.25 * h),
        e = R * (1 - 0.46 * h);
      v += (d - at) / TILE;
      at = d;
      for (let i = 0; i <= SEGS; i++) {
        const c = this.ring[i],
          X = c[0] * w,
          /* the spread neck is hollow like a hand, and the belly is flat */
          Y = c[1] * e * (c[1] < 0 ? 0.88 : 1) - h * R * 0.62 * c[0] * c[0],
          o = (r * (SEGS + 1) + i) * 3;
        P[o] = x + sx * X + ux * Y;
        P[o + 1] = y + sy * X + uy * Y;
        P[o + 2] = z + sz * X + uz * Y;
        let nx = c[0] * e + h * R * 0.9 * c[0] * Math.sign(c[1]),
          ny = c[1] * w;
        q = Math.hypot(nx, ny) || 1;
        nx /= q;
        ny /= q;
        N[o] = sx * nx + ux * ny;
        N[o + 1] = sy * nx + uy * ny;
        N[o + 2] = sz * nx + uz * ny;
        const s = (r * (SEGS + 1) + i) * 2;
        T[s] = i / SEGS;
        T[s + 1] = v;
      }
    }
    for (const a of ['position', 'normal', 'uv']) this.geo.attributes[a].needsUpdate = true;
  }
}

/* ---- how a serpent stands ---- */
/* fifteen points from the neck to where it is lost from sight: [x, y, z, up x, up y, up z] */
export const bodyLine = () => Array.from({ length: 15 }, () => [0, 0, 0, 0, 1, 0]);
export const point = (a, x, y, z, ux, uy, uz) => {
  a[0] = x;
  a[1] = y;
  a[2] = z;
  a[3] = ux;
  a[4] = uy;
  a[5] = uz;
};
const _q = new THREE.Quaternion(),
  _f = new THREE.Vector3(),
  _u = new THREE.Vector3();
/* Reared beside the road, or stretched out in a blow. H head, B where the body leaves the ground, reach 0 reared .. 1 struck,
   side -1 | 1 of the road, S how much larger it is drawn, dist how far the run has come */
export function rearing(L, turn, H, B, reach, side, S, dist) {
  _q.setFromEuler(turn);
  _f.set(0, 0, 1).applyQuaternion(_q);
  _u.set(0, 1, 0).applyQuaternion(_q);
  const R = clamp(H.y / 4, 0.25, 1.4),
    px = lerp;
  point(L[0], H.x - _f.x * 0.3, H.y - 0.02 - _f.y * 0.3, H.z - _f.z * 0.3, _u.x, _u.y, _u.z);
  point(L[1], H.x - _f.x * 1.3, H.y - 0.14 - _f.y * 1.1, H.z - _f.z * 1.3, _u.x, _u.y, _u.z);
  /* reared: straight down behind the head. Striking: a long bow from the base to where the head has gone */
  point(
    L[2],
    px(px(H.x, B.x, 0.08), px(B.x, H.x, 0.82), reach),
    px(H.y - 0.95 * R, Math.max(H.y + 0.5, 1.6), reach),
    px(H.z - 1.85, px(B.z, H.z, 0.72), reach),
    0,
    px(0.5, 1, reach),
    px(-1, -0.15, reach)
  );
  point(
    L[3],
    px(px(H.x, B.x, 0.24), px(B.x, H.x, 0.5), reach),
    px(H.y * 0.5 + 0.15, Math.max(2.6, H.y * 0.6 + 1.9), reach),
    px(H.z - 2.05, px(B.z, H.z, 0.42), reach),
    0,
    px(0.15, 1, reach),
    px(-1, -0.4, reach)
  );
  point(
    L[4],
    px(px(H.x, B.x, 0.62), px(B.x, H.x, 0.14), reach),
    px(H.y * 0.14, 1.7, reach),
    px(H.z - 2.5, B.z + 0.4, reach),
    0,
    px(0.55, 0.5, reach),
    -1
  );
  point(L[5], B.x, -0.55, Math.min(H.z - 3.6, B.z - 1.2), 0, 1, -0.45);
  /* from here on it lies in the water beside the road and swims: every place on it goes the way the head went */
  for (let i = 6; i < L.length; i++) {
    const z = L[5][2] - (i - 5) * 4.3,
      s = dist - z * S,
      k = smooth((i - 5) / 2),
      o = side / S;
    point(
      L[i],
      lerp(B.x, o * (7.6 + (S > 1 ? 9 : 0)) + Math.sin(s * 0.17) * 1.5 + side * (i - 6) * 0.35, k),
      -0.95 / S + (Math.sin(s * 0.26 + i * 0.2) * 0.5 + 0.35) * 1.5 * (S > 1 ? 1.5 : 1),
      z,
      0,
      1,
      0
    );
  }
}

/* ---- the head ---- */
/* a smooth line through [place, value] pairs */
const line = (p) => (t) => {
  let i = 0;
  while (i < p.length - 2 && t > p[i + 1][0]) i++;
  return lerp(p[i][1], p[i + 1][1], smooth(clamp((t - p[i][0]) / (p[i + 1][0] - p[i][0]), 0, 1)));
};
const WIDE = line([
    [0, 0.4],
    [0.1, 0.72],
    [0.27, 0.93],
    [0.48, 0.79],
    [0.66, 0.62],
    [0.84, 0.5],
    [0.94, 0.38],
    [1, 0.05]
  ]),
  HIGH = line([
    [0, 0.3],
    [0.16, 0.57],
    [0.4, 0.62],
    [0.6, 0.53],
    [0.78, 0.4],
    [0.93, 0.27],
    [1, 0.05]
  ]),
  LIP = line([
    [0, -0.2],
    [0.2, -0.13],
    [0.42, -0.02],
    [0.7, -0.07],
    [0.9, -0.03],
    [1, 0.04]
  ]);
const ALONG = (t) => -0.85 + 2.45 * (t < 0.9 ? t : 0.9 + (t - 0.9) * (1 - 0.55 * ((t - 0.9) / 0.1)));
const bump = (x, m, w) => Math.exp(-(((x - m) / w) ** 2));
/* the skull above the lip: t from neck to nose, a from one lip (0) over the top to the other (pi) */
function skull(t, a) {
  const c = Math.cos(a),
    s = Math.sin(a),
    X = Math.sign(c) * Math.abs(c) ** 0.82,
    Y = Math.abs(s) ** 0.86,
    up = Math.min(a, Math.PI - a);
  /* a ridge over each eye, a hollow for the eye under it, and a fold between the eyes */
  const k =
    1 +
    0.15 * bump(t, 0.63, 0.12) * bump(up, 0.82, 0.2) -
    0.13 * bump(t, 0.665, 0.055) * bump(up, 0.4, 0.17) -
    0.05 * bump(t, 0.6, 0.2) * bump(up, 1.57, 0.25);
  return [X * WIDE(t) * k, LIP(t) + Y * HIGH(t) * k, ALONG(t)];
}
export function sheetOf(rows, cols, at, colour, flip) {
  const pos = [],
    uv = [],
    col = [],
    glow = [],
    idx = [];
  const C = new THREE.Color(),
    far = new Float32Array(cols + 1),
    was = [];
  for (let r = 0; r <= rows; r++) {
    /* how wide the sheet is here, measured over its bend: scales stay the same size where it narrows */
    const row = [],
      over = [0];
    for (let i = 0; i <= cols; i++) {
      row.push(at(r / rows, i / cols));
      if (i) over.push(over[i - 1] + Math.hypot(row[i][0] - row[i - 1][0], row[i][1] - row[i - 1][1], row[i][2] - row[i - 1][2]));
    }
    for (let i = 0; i <= cols; i++) {
      const t = r / rows,
        s = i / cols,
        p = row[i];
      pos.push(...p);
      /* the picture lies along the surface, also where that turns down over the nose */
      if (was[i]) far[i] += Math.hypot(p[0] - was[i][0], p[1] - was[i][1], p[2] - was[i][2]);
      was[i] = p;
      uv.push(0.5 + (over[i] - over[cols] / 2) / TILE, far[i] / TILE);
      const g = colour(C, t, s, p) || 0;
      col.push(C.r, C.g, C.b);
      glow.push(g);
    }
  }
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < cols; i++) {
      const a = r * (cols + 1) + i,
        b = a + cols + 1;
      if (flip) idx.push(a, b, a + 1, a + 1, b, b + 1);
      else idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1));
  return g.toNonIndexed();
}
const c3 = (h) => new THREE.Color(h);
const BLACK = c3(0x1b1a20),
  INK = c3(0x0c0b0e),
  GOLD = c3(0xc8923a),
  CREAM = c3(0xe6cf98),
  PINK = c3(0xc46a62),
  DEEP = c3(0x4a1014);
const EYE_T = 0.665,
  EYE_A = 0.42;
function hideColour(C, t, a) {
  const up = Math.min(a, Math.PI - a),
    lip = clamp((0.34 - up) / 0.12, 0, 1),
    wave = Math.sin(t * 21 + 0.6) * 0.07;
  C.copy(BLACK);
  /* gold: a band from the eye to the neck, a brow line that runs on to the nose, blotches on the crown of the head */
  C.lerp(GOLD, clamp((1 - Math.abs(up - (0.66 + wave)) / 0.13) * 2.2, 0, 1) * clamp((0.6 - t) * 9, 0, 1));
  C.lerp(
    GOLD,
    clamp((1 - Math.abs(up - (0.98 - (t - 0.5) * 0.5)) / 0.09) * 2, 0, 1) * clamp((t - 0.5) * 12, 0, 1) * clamp((0.95 - t) * 14, 0, 1)
  );
  C.lerp(GOLD, 0.9 * bump(t, 0.2, 0.09) * clamp((up - 1.15) * 5, 0, 1));
  /* plates over the nose, lighter towards its edge */
  C.lerp(GOLD, 0.6 * clamp((t - 0.9) * 16, 0, 1));
  C.lerp(CREAM, lip * 0.86);
  /* the lip is a row of plates, with the pits it feels warmth through */
  const row = Math.abs(((t * 17) % 1) - 0.5);
  C.multiplyScalar(1 - lip * 0.62 * smooth(clamp((row - 0.4) / 0.1, 0, 1)));
  C.lerp(INK, 0.9 * bump(up, 0.2, 0.07) * clamp((0.2 - row) * 9, 0, 1) * clamp((t - 0.72) * 9, 0, 1) * clamp((0.97 - t) * 20, 0, 1));
  /* round the eye, and the nostril */
  C.lerp(INK, 0.95 * bump(t, EYE_T, 0.06) * bump(up, EYE_A, 0.19));
  C.lerp(INK, 0.95 * bump(t, 0.925, 0.016) * bump(up, 0.72, 0.12));
  return 0;
}
/* a line on the skull, `out` metres off its surface */
function onSkull(t, a, out) {
  const p = skull(t, a),
    q = skull(t, a + 0.02),
    r = skull(t + 0.01, a),
    u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
    v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]],
    n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]],
    l = Math.hypot(...n) || 1,
    s = n[0] * p[0] + n[1] * (p[1] - 0.1) < 0 ? -1 : 1;
  return new THREE.Vector3(p[0] + ((n[0] * s) / l) * out, p[1] + ((n[1] * s) / l) * out, p[2] + ((n[2] * s) / l) * out);
}
/* The diadem: a band of beaten gold that rises to a point over the brow and to two smaller ones at the temples, set with one
   blue-green diamond */
function crown() {
  const N = 64,
    A = (s) => Math.PI / 2 + s * 1.36,
    T = (s) => 0.5 - 0.16 * Math.abs(s) ** 1.6,
    tall = (s) =>
      0.15 +
      0.5 * Math.exp(-((s / 0.105) ** 2)) +
      0.1 * Math.exp(-((s / 0.3) ** 2)) +
      0.24 * bump(Math.abs(s), 0.66, 0.075) +
      0.09 * bump(Math.abs(s), 0.36, 0.06),
    foot = [],
    head = [],
    way = [];
  for (let i = 0; i <= N; i++) {
    const s = (i / N) * 2 - 1,
      b = onSkull(T(s), A(s), 0.05),
      out = onSkull(T(s), A(s), 0.35).sub(b).normalize(),
      d = new THREE.Vector3(out.x * 0.75, 0.72, out.z * 0.4 - 0.1).normalize();
    foot.push(b);
    way.push(out);
    head.push(b.clone().addScaledVector(d, tall(s)));
  }
  const a = [],
    G = 0xe0a83e,
    skin = (k) =>
      sheetOf(
        N,
        6,
        (t, u) => {
          const i = Math.round(t * N),
            p = foot[i].clone().lerp(head[i], u);
          /* hammered: hollow between its two rims */
          p.addScaledVector(way[i], k * 0.035 - 0.03 * Math.sin(u * Math.PI) + 0.012 * Math.sin(i * 1.9 + u * 9));
          return [p.x, p.y, p.z];
        },
        (C, t, u) => {
          C.set(G).multiplyScalar(0.62 + 0.5 * Math.abs(Math.sin(t * 60 + u * 7)));
          return 0.05;
        },
        k < 0
      );
  a.push(skin(1), skin(-1));
  const rim = (P, r) => part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 120, r, 6), 0xf0c060, null, 0.08);
  a.push(rim(foot, 0.038), rim(head, 0.03));
  /* scrolls */
  for (let i = 3; i < N - 2; i += 3) {
    const h = foot[i].distanceTo(head[i]);
    if (Math.abs(i - N / 2) < 4) continue;
    const r = Math.min(0.09, h * 0.3),
      q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), way[i]),
      m = new THREE.Matrix4().compose(foot[i].clone().lerp(head[i], 0.48).addScaledVector(way[i], 0.03), q, new THREE.Vector3(1, 1, 1));
    a.push(part(new THREE.TorusGeometry(r, 0.016, 5, 14, 4.6).rotateZ(i % 2 ? 0.6 : 2.4), 0xffd37a, m, 0.1));
    a.push(part(new THREE.SphereGeometry(r * 0.34, 7, 5), 0xffd98a, m, 0.12));
  }
  const mid = N / 2,
    gem = foot[mid].clone().lerp(head[mid], 0.5).addScaledVector(way[mid], 0.06),
    q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      way[mid]
        .clone()
        .setY(way[mid].y * 0.15)
        .normalize()
    );
  a.push(
    part(new THREE.TorusGeometry(0.17, 0.03, 6, 4), 0xffd37a, new THREE.Matrix4().compose(gem, q, new THREE.Vector3(0.82, 1.34, 1)), 0.12)
  );
  return { band: merge(a), gem, turn: q };
}
const SKIN = {};
function skin() {
  if (SKIN.hide) return SKIN;
  SKIN.hide = stdMat('s_cobra', { ao: 0, lift: 1.25 });
  SKIN.head = stdMat('s_cobra', { ao: 0, plates: true });
  SKIN.head.map = null;
  SKIN.flesh = stdMat(null, { rough: 0.42, ao: 0, side: THREE.DoubleSide });
  SKIN.gold = stdMat(null, { rough: 0.3, metal: 0.62, ao: 0, side: THREE.DoubleSide, glowK: 1.6 });
  SKIN.gem = stdMat(null, { rough: 0.06, metal: 0.1, ao: 0, glowK: 1 });
  SKIN.eye = stdMat(null, { rough: 0.12, ao: 0, glowK: 1 });
  return SKIN;
}
export const serpentSkin = skin;
export function buildHead() {
  const S = skin(),
    root = new THREE.Group(),
    jaw = new THREE.Group(),
    mesh = (g, m, to) => {
      const o = new THREE.Mesh(g, m);
      o.frustumCulled = false;
      o.castShadow = true;
      to.add(o);
      return o;
    };
  mesh(
    sheetOf(
      46,
      40,
      (t, s) => skull(t, s * Math.PI),
      (C, t, s) => hideColour(C, t, s * Math.PI),
      false
    ),
    S.head,
    root
  );
  /* the roof of the mouth, and the dark behind it */
  const flesh = [
    sheetOf(
      22,
      12,
      (t, s) => {
        const u = s * 2 - 1,
          w = WIDE(t) * 0.97;
        return [u * w, LIP(t) + 0.01 + 0.17 * (1 - u * u) * (1 - t * 0.5) + 0.03 * Math.cos(u * 12) * (1 - u * u), ALONG(t) * 0.99];
      },
      (C, t, s) =>
        void C.copy(PINK)
          .lerp(DEEP, clamp(0.95 - t * 1.6, 0, 1))
          .multiplyScalar(0.7 + 0.4 * Math.abs(Math.cos(s * 18))),
      true
    ),
    part(new THREE.SphereGeometry(0.5, 16, 12), 0x2a0709, M4(0, -0.12, -0.42, 0, 0, 0, 1.1, 0.72, 0.6))
  ];
  const teeth = [];
  /* a fang: a cone bent backwards */
  const fang = (x, y, z, h, r, lean, up = 1) => {
    const g = new THREE.ConeGeometry(r, h, 9, 5),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = (p.getY(i) + h / 2) / h;
      p.setZ(i, p.getZ(i) - u * u * h * lean);
      p.setY(i, up * (p.getY(i) + h / 2));
    }
    g.computeVertexNormals();
    return part(g, 0xf2e8cc, M4(x, y, z), 0.04);
  };
  for (const k of [-1, 1]) {
    teeth.push(fang(k * 0.29, LIP(0.86) + 0.03, ALONG(0.85), 0.52, 0.062, 0.34, -1));
    teeth.push(part(new THREE.SphereGeometry(0.1, 10, 8), 0xc87068, M4(k * 0.29, LIP(0.86) + 0.02, ALONG(0.85), 0, 0, 0, 1, 0.8, 1.2)));
    for (let i = 0; i < 9; i++) {
      const t = 0.36 + i * 0.054;
      if (Math.abs(t - 0.85) < 0.03) continue;
      teeth.push(fang(k * WIDE(t) * 0.86, LIP(t) + 0.02, ALONG(t), 0.13 + 0.05 * (i % 2), 0.026, 0.4, -1));
    }
  }
  flesh.push(...teeth);
  mesh(merge(flesh), S.flesh, root);
  /* the jaw hangs from the back of the skull */
  jaw.position.set(0, -0.16, -0.6);
  const JZ = (t) => (ALONG(t) - 0.02) * 0.965 + 0.6,
    DEEPLY = line([
      [0, 0.12],
      [0.25, 0.3],
      [0.6, 0.22],
      [0.92, 0.14],
      [1, 0.03]
    ]);
  mesh(
    sheetOf(
      34,
      26,
      (t, s) => {
        const a = s * Math.PI,
          c = Math.cos(a);
        return [-Math.sign(c) * Math.abs(c) ** 0.8 * WIDE(t) * 0.965, LIP(t) + 0.13 - Math.sin(a) ** 0.85 * DEEPLY(t), JZ(t)];
      },
      (C, t, s) => {
        const up = Math.min(s, 1 - s) * Math.PI,
          row = Math.abs(((t * 15) % 1) - 0.5);
        C.copy(CREAM).lerp(GOLD, 0.35 + 0.3 * Math.sin(t * 25));
        C.lerp(BLACK, 0.75 * bump(up, 0.42, 0.11) * (0.5 + 0.5 * Math.sin(t * 38)));
        C.multiplyScalar((1 - 0.55 * smooth(clamp((row - 0.41) / 0.09, 0, 1))) * (0.78 + 0.3 * Math.sin(s * Math.PI)));
      },
      false
    ),
    S.head,
    jaw
  );
  const low = [
    sheetOf(
      24,
      20,
      (t, s) => {
        const u = s * 2 - 1;
        /* gums at the rim, a trough between them, a ridge down the middle where the tongue lies */
        return [u * WIDE(t) * 0.94, LIP(t) + 0.13 - 0.24 * (1 - u ** 4) * (1 - 0.6 * t) + 0.07 * bump(u, 0, 0.16) * (1 - t * 0.6), JZ(t)];
      },
      (C, t, s) => {
        const u = Math.abs(s * 2 - 1);
        C.copy(PINK).lerp(DEEP, clamp(1.15 - t * 1.7, 0, 0.96));
        C.multiplyScalar(0.5 + 0.55 * u ** 3 + 0.3 * bump(u, 0, 0.14) + 0.1 * Math.sin(t * 40) * (1 - u));
      },
      false
    )
  ];
  for (const k of [-1, 1])
    for (let i = 0; i < 8; i++) {
      const t = 0.4 + i * 0.068;
      low.push(fang(k * WIDE(t) * 0.84, LIP(t) + 0.08, JZ(t), i === 7 ? 0.24 : 0.12 + 0.04 * (i % 2), i === 7 ? 0.035 : 0.024, 0.25, 1));
    }
  mesh(merge(low), S.flesh, jaw);
  root.add(jaw);
  /* the tongue: a ribbon that ends in two */
  const tongue = new THREE.Group(),
    tg = [];
  const strip = (pts, r) =>
    part(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v))), 14, r, 6),
      0xe0707a,
      M4(0, 0, 0, 0, 0, 0, 1, 0.5, 1),
      0.08
    );
  tg.push(
    strip(
      [
        [0, 0, -0.5],
        [0, 0.03, 0.3],
        [0, 0.02, 0.85]
      ],
      0.05
    )
  );
  for (const k of [-1, 1])
    tg.push(
      strip(
        [
          [0, 0.02, 0.8],
          [k * 0.05, 0.04, 1.0],
          [k * 0.17, 0.0, 1.28]
        ],
        0.026
      )
    );
  tongue.position.set(0, -0.06, 0.62);
  mesh(merge(tg), S.flesh, tongue);
  root.add(tongue);
  /* eyes: amber, a slit that opens and closes */
  const eyes = [];
  for (const k of [-1, 1]) {
    const at = onSkull(EYE_T, k > 0 ? EYE_A : Math.PI - EYE_A, -0.03),
      g = new THREE.SphereGeometry(0.185, 28, 22),
      n = g.attributes.position.count,
      col = new Float32Array(n * 3),
      glow = new Float32Array(n),
      C = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const x = g.attributes.position.getX(i) / 0.185,
        y = g.attributes.position.getY(i) / 0.185,
        z = g.attributes.position.getZ(i) / 0.185,
        r = Math.hypot(x, y);
      C.set(0xffb420).lerp(c3(0xff6a10), clamp(r * 1.25, 0, 1));
      C.multiplyScalar(0.8 + 0.3 * Math.sin(Math.atan2(y, x) * 14));
      const pupil = z > 0 && Math.abs(x) < 0.17 * Math.sqrt(Math.max(0, 1 - (y / 0.72) ** 2)),
        rim = z < 0.12;
      if (pupil || rim) C.set(0x0a0604);
      C.toArray(col, i * 3);
      glow[i] = pupil || rim ? 0 : 1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
    const e = mesh(g, S.eye, root);
    e.castShadow = false;
    e.position.copy(at);
    e.rotation.set(0.04, k * 0.5, 0, 'YXZ');
    eyes.push(e);
    /* the lid that makes it look angry */
    mesh(
      part(
        new THREE.SphereGeometry(0.225, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.36).rotateX(-0.1),
        0x33291c,
        M4(at.x, at.y + 0.02, at.z - 0.015, 0.1, k * 0.4, k * -0.3, 1.06, 0.95, 1.12)
      ),
      S.head,
      root
    );
  }
  const cr = crown(),
    crownMesh = new THREE.Group();
  mesh(cr.band, S.gold, crownMesh);
  const gem = mesh(part(new THREE.OctahedronGeometry(0.17, 1).scale(0.78, 1.3, 0.5), 0x35e0d8, null, 0.55, 1, true), S.gem, crownMesh);
  gem.position.copy(cr.gem);
  gem.quaternion.copy(cr.turn);
  gem.castShadow = false;
  root.add(crownMesh);
  root.userData = { jaw, tongue, eyes, crown: crownMesh, gem, gemAt: cr.gem.clone() };
  return root;
}
/* the crown alone, for the moment it falls */
export const looseCrown = () => {
  const g = new THREE.Group(),
    c = crown(),
    b = new THREE.Mesh(c.band, skin().gold),
    j = new THREE.Mesh(part(new THREE.OctahedronGeometry(0.17, 1).scale(0.78, 1.3, 0.5), 0x35e0d8, null, 0.55, 1, true), skin().gem);
  for (const o of [b, j]) {
    o.frustumCulled = false;
    o.position.set(-0, -0.5, -0.35);
    g.add(o);
  }
  j.position.add(c.gem);
  j.quaternion.copy(c.turn);
  return g;
};
