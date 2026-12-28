import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/helpers.js';

/* Shapes for the runner's body. Cloth is measured in metres, so every garment shows the same thread. */
export const THREAD = 5.2; // repeats of the cloth texture per metre

const spline = (K, y, c) => {
  /* rings run from top to bottom */
  let i = 0;
  while (i < K.length - 2 && y < K[i + 1][0]) i++;
  const a = K[Math.max(0, i - 1)],
    b = K[i],
    d = K[i + 1],
    e = K[Math.min(K.length - 1, i + 2)],
    h = d[0] - b[0],
    x = clamp((y - b[0]) / h, 0, 1),
    v = (q) => (q[c] === undefined ? 0 : q[c]),
    ma = d[0] === a[0] ? 0 : ((v(d) - v(a)) / (d[0] - a[0])) * h,
    mb = e[0] === b[0] ? 0 : ((v(e) - v(b)) / (e[0] - b[0])) * h,
    x2 = x * x,
    x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * v(b) + (x3 - 2 * x2 + x) * ma + (3 * x2 - 2 * x3) * v(d) + (x3 - x2) * mb;
};
/* A garment or limb: rings [height, half width, half depth, centre x, centre z] from top to bottom, with folds pressed in.
   fold(y, angle) moves the cloth in or out in metres; angle 0 is the back */
export function loft(K, rows, seg, fold, dens = THREAD) {
  const top = K[0][0],
    end = K[K.length - 1][0],
    pos = [],
    uv = [],
    idx = [],
    w = seg + 1;
  let round = 0;
  for (const q of K) round = Math.max(round, 3.1416 * (q[1] + q[2]));
  for (let r = 0; r <= rows; r++) {
    const y = lerp(top, end, r / rows),
      rx = spline(K, y, 1),
      rz = spline(K, y, 2),
      cx = spline(K, y, 3),
      cz = spline(K, y, 4);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * 6.28318530718,
        f = fold ? fold(y, a) : 0;
      pos.push(cx + Math.sin(a) * (rx + f), y, cz + Math.cos(a) * (rz + f));
      uv.push((i / seg) * Math.max(1, Math.round(round * dens)), y * dens);
    }
  }
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < seg; i++) {
      const a = r * w + i,
        b = a + w;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  /* close the seam in the shading */
  const n = g.attributes.normal;
  for (let r = 0; r <= rows; r++) {
    const a = r * w,
      b = a + seg,
      x = n.getX(a) + n.getX(b),
      y = n.getY(a) + n.getY(b),
      z = n.getZ(a) + n.getZ(b),
      l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l);
    n.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}
/* Bends a shape over joints. bones: [{o: the joint, m: from the shape's own space to the joint's}], weigh(x, y, z) gives one weight for each */
export function soften(g, bones, weigh) {
  const q = g.attributes.position,
    n = q.count,
    at = new Uint16Array(n * 4),
    w = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const v = weigh(q.getX(i), q.getY(i), q.getZ(i));
    for (let j = 0; j < 4; j++) {
      at[i * 4 + j] = j < bones.length ? j : 0;
      w[i * 4 + j] = v[j] || 0;
    }
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(at, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
  return bones;
}
/* how much of the lower bone a point has: 0 above the joint, 1 below it */
export const below = (y, joint, half) => smooth(clamp((joint + half - y) / (2 * half), 0, 1));

/* folds: rings of cloth pushed together where a joint bends, and long diagonal pulls */
const bunch = (y, at, width, pitch, a, lean) =>
  Math.exp(-(((y - at) / width) ** 2)) * Math.sin(y * pitch + Math.cos(a - 0.6) * lean + Math.sin(a * 2 + 1) * 0.7);
export const sleeve = () =>
  loft(
    [
      [0.056, 0.002, 0.002],
      [0.052, 0.036, 0.04],
      [0.032, 0.061, 0.067],
      [-0.012, 0.074, 0.08],
      [-0.09, 0.074, 0.079],
      [-0.19, 0.072, 0.075],
      [-0.262, 0.069, 0.072],
      [-0.32, 0.066, 0.067],
      [-0.358, 0.056, 0.057]
    ],
    38,
    20,
    (y, a) =>
      bunch(y, -0.262, 0.05, 118, a, 1.6) * 0.0062 +
      bunch(y, -0.1, 0.11, 62, a, 2.4) * 0.0036 +
      bunch(y, -0.345, 0.03, 150, a, 0.8) * 0.0035 +
      Math.sin(a * 3 + y * 21) * 0.0024 * smooth(clamp((0.02 - y) / 0.08, 0, 1))
  );
export const trouser = () =>
  loft(
    [
      [0.09, 0.1, 0.112, 0, 0.004],
      [0.02, 0.114, 0.128, 0, 0.006],
      [-0.08, 0.112, 0.122, 0, 0.002],
      [-0.2, 0.1, 0.108, 0, -0.002],
      [-0.33, 0.087, 0.092, 0, -0.006],
      [-0.42, 0.081, 0.086, 0, -0.008],
      [-0.5, 0.081, 0.088, 0, 0.004],
      [-0.565, 0.086, 0.094, 0, 0.008],
      [-0.605, 0.072, 0.078, 0, 0.006]
    ],
    46,
    22,
    (y, a) =>
      bunch(y, -0.41, 0.06, 104, a, 1.8) * 0.0072 +
      bunch(y, -0.57, 0.045, 128, a, 1.1) * 0.0068 +
      bunch(y, -0.06, 0.1, 58, a, 2.6) * 0.004 +
      Math.sin(a * 4 + y * 17) * 0.0034 * smooth(clamp((-0.02 - y) / 0.14, 0, 1))
  );
/* chest, shoulder blades, waist */
export const trunk = () =>
  loft(
    [
      [0.62, 0.062, 0.066, 0, -0.006],
      [0.575, 0.072, 0.078, 0, 0],
      [0.54, 0.108, 0.094, 0, 0.006],
      [0.51, 0.172, 0.112, 0, 0.008],
      [0.47, 0.218, 0.126, 0, 0.004],
      [0.42, 0.222, 0.138, 0, -0.002],
      [0.34, 0.206, 0.145, 0, -0.008],
      [0.24, 0.19, 0.134, 0, -0.006],
      [0.14, 0.172, 0.122, 0, -0.002],
      [0.04, 0.17, 0.124, 0, 0],
      [-0.03, 0.18, 0.134, 0, 0]
    ],
    36,
    30,
    (y, a) => {
      const back = Math.max(0, Math.cos(a)),
        side = Math.abs(Math.sin(a));
      return (
        /* shoulder blades and the hollow between them */
        0.012 * back * Math.exp(-(((y - 0.39) / 0.07) ** 2)) * (Math.abs(Math.sin(a)) > 0.12 ? 1 : 0.4) -
        0.008 * Math.exp(-((Math.sin(a) / 0.14) ** 2)) * back +
        /* cloth drawn from the armpits to the belt */
        Math.sin(y * 74 + side * 5.5 + Math.sin(a) * 2) * 0.0034 * side * smooth(clamp((0.4 - y) / 0.12, 0, 1)) +
        bunch(y, 0.1, 0.055, 132, a, 1.2) * 0.0048
      );
    }
  );
/* the leg of a boot, soft leather that sits in rings above the ankle */
export const bootLeg = () =>
  loft(
    [
      [-0.112, 0.086, 0.09, 0, 0.012],
      [-0.135, 0.085, 0.09, 0, 0.013],
      [-0.2, 0.076, 0.083, 0, 0.012],
      [-0.28, 0.061, 0.067, 0, 0.006],
      [-0.35, 0.051, 0.057, 0, 0.002],
      [-0.4, 0.049, 0.058, 0, -0.002],
      [-0.44, 0.045, 0.06, 0, -0.01]
    ],
    54,
    22,
    /* bound from ankle to knee with one long strip of leather, each turn over the one below */
    (y, a) => {
      const t = y * 27 + a / 6.2832 + Math.sin(a * 2 + 0.7) * 0.1,
        u = t - Math.floor(t);
      return 0.0085 * Math.pow(u, 0.7) * (1 - smooth(clamp((u - 0.88) / 0.12, 0, 1))) + bunch(y, -0.36, 0.045, 142, a, 1.3) * 0.002;
    },
    3.4
  );
/* The foot of the boot, heel at +z and toe at -z: a last with instep, ball and a toe that turns up a little */
export function bootFoot() {
  const Z = [
      /* z, half width, top, bottom */
      [0.092, 0.008, 0.012, -0.012],
      [0.082, 0.032, 0.036, -0.036],
      [0.05, 0.043, 0.05, -0.043],
      [0.0, 0.041, 0.056, -0.043],
      [-0.05, 0.042, 0.03, -0.043],
      [-0.09, 0.05, 0.01, -0.044],
      [-0.122, 0.05, 0.006, -0.043],
      [-0.15, 0.041, 0.002, -0.039],
      [-0.168, 0.026, -0.004, -0.03],
      [-0.177, 0.004, -0.01, -0.018]
    ],
    rows = 26,
    seg = 16,
    pos = [],
    uv = [],
    idx = [],
    K = Z.map((q) => [-q[0], q[1], q[2], q[3]]).reverse();
  for (let r = 0; r <= rows; r++) {
    const z = lerp(Z[0][0], Z[Z.length - 1][0], r / rows),
      w = Math.max(0.002, spline(K, -z, 1)),
      t = spline(K, -z, 2),
      b = spline(K, -z, 3),
      mid = (t + b) / 2,
      h = Math.max(0.002, (t - b) / 2);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * 6.28318,
        c = Math.cos(a),
        s = Math.sin(a),
        /* flat below, round above */
        e = s < 0 ? 0.42 : 0.86,
        x = Math.sign(c) * Math.pow(Math.abs(c), s < 0 ? 0.7 : 0.95) * w,
        crease = s > 0.2 ? Math.sin(z * 210) * 0.0016 * Math.exp(-(((z + 0.1) / 0.035) ** 2)) : 0;
      pos.push(x, mid + Math.sign(s) * Math.pow(Math.abs(s), e) * (h + crease), z);
      uv.push((i / seg) * 1.2, z * 4);
    }
  }
  const n = seg + 1;
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < seg; i++) {
      const a = r * n + i,
        b = a + n;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/* welted sole with a heel, cut to the outline of the foot */
export function sole() {
  const s = new THREE.Shape(),
    P = [
      [0, 0.09],
      [0.036, 0.074],
      [0.045, 0.03],
      [0.041, -0.03],
      [0.052, -0.09],
      [0.05, -0.124],
      [0.034, -0.154],
      [0, -0.168]
    ];
  s.moveTo(P[0][0], P[0][1]);
  s.splineThru(
    [
      ...P.slice(1),
      ...P.slice(1, -1)
        .reverse()
        .map(([x, z]) => [-x, z]),
      P[0]
    ].map((q) => new THREE.Vector2(...q))
  );
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.014,
    bevelEnabled: true,
    bevelSize: 0.003,
    bevelThickness: 0.003,
    bevelSegments: 1,
    curveSegments: 5
  });
  /* shape y is z of the foot; lift the toe */
  g.rotateX(Math.PI / 2);
  const q = g.attributes.position;
  for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) - 0.041 + 0.8 * Math.max(0, -q.getZ(i) - 0.135) ** 1.35);
  g.computeVertexNormals();
  return g;
}
/* a head: skull, brow, eye sockets, cheekbones, nose, lips, jaw. Face to -z, centre between the ears */
export function headShape(w = 38, h = 30) {
  const g = new THREE.SphereGeometry(1, w, h),
    q = g.attributes.position,
    bump = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
  for (let i = 0; i < q.count; i++) {
    const nx = q.getX(i),
      ny = q.getY(i),
      nz = q.getZ(i),
      f = smooth(clamp(-nz * 1.6, 0, 1)); // 1 on the face
    let x = nx * 0.128,
      y = ny * 0.158,
      z = nz * (nz > 0 ? 0.148 : 0.143);
    /* the skull is widest above the ears and narrows to the chin */
    const jaw = smooth(clamp(-ny * 1.25 - 0.1, 0, 1));
    x *= 1 - jaw * (0.3 + 0.12 * f) + 0.03 * Math.max(0, ny);
    z *= 1 - jaw * (nz > 0 ? 0.34 : 0.05);
    const ax = Math.abs(x);
    z -=
      f *
      (0.03 * bump(x, y, 0, -0.012, 0.0125, 0.021) + // tip of the nose
        0.017 * bump(x, y, 0, 0.012, 0.0095, 0.026) + // its bridge
        0.008 * bump(ax, y, 0.012, -0.022, 0.0085, 0.009) + // nostrils
        0.007 * bump(ax, y, 0.045, 0.043, 0.032, 0.012) + // brow
        0.006 * bump(ax, y, 0.066, -0.014, 0.024, 0.02) + // cheekbones
        0.0075 * bump(x, y, 0, -0.052, 0.024, 0.0075) + // upper lip
        0.0085 * bump(x, y, 0, -0.066, 0.021, 0.0075) + // lower lip
        0.013 * bump(x, y, 0, -0.105, 0.024, 0.02) - // chin
        0.0095 * bump(ax, y, 0.047, 0.018, 0.023, 0.0145) - // eye sockets
        0.003 * bump(x, y, 0, -0.059, 0.024, 0.003)); // between the lips
    q.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}
/* one long cloth wound round the head: ridges climb in a spiral and cross over the brow */
export function turban(seg = 50, rows = 34) {
  const pos = [],
    uv = [],
    idx = [];
  for (let r = 0; r <= rows; r++) {
    const t = r / rows,
      el = -0.42 + t * 1.99; // from below the brow to the crown
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * 6.28318,
        front = Math.max(0, Math.cos(a)), // a = 0 looks forward
        wind = el * 2.75 + (Math.sin(a) * 0.42 + Math.sin(a * 2 + 0.6) * 0.12) * Math.cos(el) + Math.abs(Math.sin(a * 0.5)) * 0.25,
        s = Math.abs(Math.sin(wind * Math.PI)),
        ridge = Math.pow(s, 0.55),
        fine = Math.sin(wind * Math.PI * 7 + a * 3) * 0.0022,
        /* the lowest turn is drawn tight against the head */
        R = lerp(0.128, 0.156 + 0.021 * ridge + fine + 0.01 * Math.sin(a * 3 + el * 4), smooth(clamp(t / 0.09, 0, 1))),
        c = Math.cos(el),
        sit = 0.016 * front * Math.max(0, 0.35 - el); // lower on the brow than at the nape
      pos.push(Math.sin(a) * R * c * 1.02, Math.sin(el) * R * 0.92 - sit + 0.012 * front * Math.max(0, el), -Math.cos(a) * R * c * 1.1);
      uv.push((i / seg) * 5, (wind / 2.75) * 1.1);
    }
  }
  const w = seg + 1;
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < seg; i++) {
      const a = r * w + i,
        b = a + w;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/* what lies under the skin is never seen: leave it out */
function prune(g, seen) {
  const I = g.index.array,
    out = [];
  for (let i = 0; i < I.length; i += 3) if (seen[I[i]] || seen[I[i + 1]] || seen[I[i + 2]]) out.push(I[i], I[i + 1], I[i + 2]);
  g.setIndex(out);
  return g;
}
/* a beard that grows out of the jaw it sits on, thickest at the chin; the same for the moustache */
export function beardShape(w, h) {
  const g = headShape(w, h),
    q = g.attributes.position,
    n = g.attributes.normal,
    seen = [];
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i),
      y = q.getY(i),
      z = q.getZ(i),
      ax = Math.abs(x),
      /* from the ears down along the jaw, up to the cheek; and a strip under the nose */
      cheek = lerp(-0.052, -0.012, smooth(clamp((ax - 0.05) / 0.05, 0, 1))),
      jaw = smooth(clamp((cheek - y) / 0.012, 0, 1)) * smooth(clamp((0.042 - z) / 0.03, 0, 1)),
      tash =
        z < 0 ? smooth(clamp((0.0095 - Math.abs(y + 0.0425 - ax * 0.12)) / 0.005, 0, 1)) * smooth(clamp((0.047 - ax) / 0.012, 0, 1)) : 0,
      lips = z < 0 ? Math.exp(-((x / 0.024) ** 4) - ((y + 0.0605) / 0.0125) ** 4) : 0,
      m = Math.max(jaw * (1 - lips), tash),
      strand = 0.8 + 0.35 * Math.sin(ax * 260 + y * 90) * Math.sin(y * 170 + ax * 40),
      chin = Math.exp(-((x / 0.05) ** 2)) * smooth(clamp((-0.075 - y) / 0.05, 0, 1)),
      d = m > 0.03 ? (0.0045 + 0.0085 * m + 0.012 * chin) * strand : -0.006;
    seen[i] = d > 0;
    q.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d - chin * 0.03 * m, z + n.getZ(i) * d - chin * 0.006 * m);
  }
  g.computeVertexNormals();
  return prune(g, seen);
}
/* a long scarf laid twice round the neck, its folds falling on the shoulders */
export const cowl = () =>
  loft(
    [
      [0.045, 0.074, 0.078, 0, 0.012],
      [0.052, 0.094, 0.098, 0, 0.01],
      [0.034, 0.112, 0.116, 0, 0.008],
      [0.008, 0.113, 0.117, 0, 0.008],
      [-0.018, 0.128, 0.13, 0, 0.006],
      [-0.052, 0.143, 0.14, 0, 0.004],
      [-0.086, 0.185, 0.156, 0, 0.004],
      [-0.12, 0.232, 0.17, 0, 0.006],
      [-0.152, 0.25, 0.178, 0, 0.008]
    ].map((q, i) => [0.052 - (i / 8) * 0.204, ...q.slice(1)]),
    28,
    38,
    (y, a) => {
      const down = clamp((0.05 - y) / 0.2, 0, 1),
        wind = Math.sin(y * 105 + Math.sin(a) * 2.6 + Math.sin(a * 2 + 0.8) * 0.8);
      return wind * 0.0095 * (1 - down * 0.45) + Math.sin(a * 7 + y * 30) * 0.007 * down + Math.sin(a * 15 - y * 24) * 0.0022;
    }
  );
/* short hair: what shows under a turban, behind the ears and down to the nape */
export function hairShape() {
  const g = headShape(),
    q = g.attributes.position,
    n = g.attributes.normal,
    seen = [];
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i),
      y = q.getY(i),
      z = q.getZ(i),
      line = lerp(-0.085, 0.052, smooth(clamp((0.075 - z) / 0.13, 0, 1))),
      m = smooth(clamp((y - line) / 0.014, 0, 1)),
      d = m > 0.02 ? 0.007 * m * (0.85 + 0.3 * Math.sin(x * 240) * Math.sin(y * 190 + z * 120)) : -0.006;
    seen[i] = d > 0;
    q.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
  }
  g.computeVertexNormals();
  return prune(g, seen);
}
/* The shoulder cloth of a head scarf. It hangs from the head, lies over the shoulders and the collar of the cloak, and runs
   down to a point between the shoulder blades. border: only its lowest strip, a finger outside */
export function drape(border) {
  const K = [
      [0.7, 0.116, 0.12, 0, 0],
      [0.655, 0.136, 0.14, 0, 0],
      [0.615, 0.176, 0.17, 0, 0.012],
      [0.58, 0.236, 0.2, 0, 0.018],
      [0.54, 0.288, 0.218, 0, 0.022],
      [0.495, 0.326, 0.226, 0, 0.024],
      [0.45, 0.342, 0.23, 0, 0.026]
    ],
    g = loft(K, border ? 48 : 22, 46, (y, a) => {
      const d = clamp((0.62 - y) / 0.17, 0, 1);
      return d * (0.008 * Math.sin(a * 9 + 0.6) + 0.004 * Math.sin(a * 16 + y * 40)) + (border ? 0.005 : 0);
    }),
    q = g.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i),
      y = q.getY(i),
      z = q.getZ(i),
      d = clamp((0.6 - y) / 0.15, 0, 1),
      back = Math.max(0, z / Math.hypot(x, z));
    /* over the shoulder blades it stands off, so that the arms can swing back under it */
    const side = z > 0 ? (2 * Math.abs(x) * z) / (x * x + z * z) : 0,
      out = 1 + 0.13 * d * side * side;
    q.setX(i, x * (1 + (out - 1) * 0.4));
    q.setY(i, y - 0.1 * d * d * back * back);
    q.setZ(i, z * out + 0.018 * d * back);
  }
  if (border) {
    const I = Array.from(g.index.array),
      out = [];
    for (let i = 0; i < I.length; i++) if (Math.floor(i / (46 * 6)) >= 42) out.push(I[i]);
    g.setIndex(out);
  }
  g.computeVertexNormals();
  return g;
}
/* a cloth tied over nose and mouth and tucked in at the neck */
export const veil = () =>
  loft(
    [
      [0.092, 0.13, 0.15, 0, -0.024],
      [0.05, 0.135, 0.157, 0, -0.024],
      [0.0, 0.13, 0.152, 0, -0.022],
      [-0.045, 0.112, 0.128, 0, -0.012],
      [-0.085, 0.094, 0.102, 0, 0.002],
      [-0.12, 0.09, 0.094, 0, 0.008]
    ],
    22,
    30,
    (y, a) => {
      const low = clamp((0.07 - y) / 0.12, 0, 1);
      return 0.0055 * low * Math.sin(y * 92 + Math.cos(a) * 2.2 + Math.sin(a * 2) * 0.9) + 0.003 * low * Math.sin(a * 11 + y * 20);
    }
  );
