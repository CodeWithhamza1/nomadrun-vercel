import * as THREE from 'three';
import { seeded } from '../../core/helpers.js';
import { Plant, bush, clump } from '../../render/flora.js';
import { M4, cone, cyl, merge, part, rock } from '../../render/geometry.js';
import { bigleaf } from '../jungle.js';
import { boulders, pebbles } from '../heaps.js';
import { block } from '../models.js';

/* The Bamboo Wilderness: canes as tall as towers, green light, and never more than thirty metres of view. Somebody kept this
   place once: lanterns, a moon gate, white walls with tiles. Somebody else lives here now. */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const STONE = 0x8f967e,
  MOSS = 0x5f8a34,
  CANE = [0x6f9a34, 0x86ac40, 0x5a8430, 0xa0b452, 0x7aa23a];
/* the blades of the grass in the plant picture, without the turf at their foot */
const SPRAY = [0.012, 0.2, 0.24, 0.49];
/* a stand of bamboo: jointed canes that bow at the top under their own leaves */
export function bamboo(seed, h, n, o = {}) {
  const P = new Plant(seed),
    q = P.q,
    lo = new THREE.Color(0x26401a),
    hi = [0x8fb444, 0xa8c456, 0x74a038, 0xc0c868].map((c) => new THREE.Color(c));
  for (let i = 0; i < n; i++) {
    const t = i * 2.4 + q(),
      R = (o.spread || 1) * (0.25 + 0.75 * Math.sqrt(q())) * 1.25,
      H = h * (0.74 + q() * 0.34),
      r = H * 0.0062 * (o.thin || 1) * (0.85 + q() * 0.4),
      way = V(Math.cos(t + q() - 0.5), 0, Math.sin(t + q() - 0.5)),
      foot = V(Math.cos(t) * R, -0.4, Math.sin(t) * R),
      bow = H * (0.1 + q() * 0.16),
      at = (u) => V(foot.x + way.x * bow * u ** 2.6, foot.y + H * (u - 0.1 * u ** 4), foot.z + way.z * bow * u ** 2.6),
      col = CANE[Math.floor(q() * CANE.length)],
      K = 8;
    for (let k = 0; k < K; k++) {
      const a = at(k / K),
        b = at((k + 1) / K),
        w = r * (1 - 0.72 * (k / K)),
        w1 = r * (1 - 0.72 * ((k + 1) / K));
      P.limb(a, b, w, w1, new THREE.Color(col).multiplyScalar(1.7), 5, 0.82);
      /* the joint: a pale ring */
      if (k)
        P.limb(
          a.clone().addScaledVector(V(0, 1, 0), -w * 0.5),
          a.clone().addScaledVector(V(0, 1, 0), w * 0.5),
          w * 1.28,
          w * 1.28,
          0xd8dcae,
          5,
          1
        );
    }
    const m = o.leaves || 11;
    for (let k = 0; k < m; k++) {
      const u = 0.4 + 0.6 * ((k + q() * 0.7) / m),
        c = at(u),
        L = H * (0.13 + q() * 0.07) * (1.15 - u * 0.35),
        f = q() * 6.283,
        d = V(Math.cos(f), 0, Math.sin(f)),
        s = V(-d.z, 0, d.x).multiplyScalar(L * 0.42),
        droop = 0.25 + q() * 0.55,
        e = c
          .clone()
          .addScaledVector(d, L)
          .add(V(0, -L * droop, 0));
      P.quad(
        [c.clone().sub(s.clone().multiplyScalar(0.25)), c.clone().add(s.clone().multiplyScalar(0.25)), e.clone().add(s), e.clone().sub(s)],
        SPRAY,
        lo.clone().lerp(hi[k % 4], 0.35),
        hi[Math.floor(q() * 4)],
        V(c.x, c.y - 2, c.z),
        0.7
      );
    }
  }
  return P.build();
}
const pad = (q, n, x, y, z, w, d, r = 0.16) =>
  Array.from({ length: n }, () =>
    part(
      new THREE.SphereGeometry(r * (0.6 + q() * 0.7), 8, 5),
      new THREE.Color(MOSS).multiplyScalar(0.7 + q() * 0.5),
      M4(x + (q() - 0.5) * w, y, z + (q() - 0.5) * d, 0, q() * 3, 0, 1.5, 0.5, 1.2)
    )
  );
/* a garden lantern: foot, post, fire box with four windows, a roof that curls up at its corners */
function lantern(seed, k = 1) {
  const q = seeded(seed * 13 + 5),
    roof = new THREE.ConeGeometry(0.72, 0.42, 6, 3),
    p = roof.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i));
    p.setY(i, p.getY(i) + Math.max(0, r - 0.4) ** 2 * 1.7);
  }
  const a = [
    part(cyl(0.44, 0.52, 0.22, 6), STONE, M4(0, 0.08, 0), 0, 1, true),
    part(cyl(0.15, 0.19, 0.95, 8), STONE, M4(0, 0.64, 0), 0, 1, true),
    part(cyl(0.44, 0.24, 0.2, 6), STONE, M4(0, 1.18, 0), 0, 1, true),
    ...[0, 1, 2].map((i) => part(new THREE.BoxGeometry(0.1, 0.42, 0.6), STONE, M4(0, 1.48, 0, 0, (i * Math.PI) / 3 + 0.52), 0, 1, true)),
    part(cyl(0.2, 0.2, 0.34, 6), 0xffb45a, M4(0, 1.47, 0), 2.4),
    part(roof, STONE, M4(0, 1.88, 0), 0, 1, true),
    part(new THREE.SphereGeometry(0.1, 8, 6), STONE, M4(0, 2.16, 0, 0, 0, 0, 1, 1.3, 1)),
    ...pad(q, 6, 0, 1.92, 0, 0.8, 0.8, 0.13),
    ...pad(q, 4, 0, 0.2, 0, 0.8, 0.8, 0.14)
  ];
  return a.map((g) => g.applyMatrix4(M4(0, 0, 0, 0, 0, 0, k)));
}
/* a piece of the old garden wall, white under grey tiles, with a round gate in it; seen from the trail */
function moonGate(seed) {
  const q = seeded(seed * 17 + 2),
    s = new THREE.Shape(),
    W = 4.6,
    H = 4.1;
  s.moveTo(-W, 0);
  s.lineTo(W, 0);
  s.lineTo(W, H);
  s.lineTo(-W, H);
  s.lineTo(-W, 0);
  const hole = new THREE.Path();
  hole.absarc(0, 1.82, 1.62, 0, 6.2832, true);
  s.holes.push(hole);
  const wall = new THREE.ExtrudeGeometry(s, { depth: 0.44, bevelEnabled: false, curveSegments: 22 }).translate(0, -0.1, -0.22),
    a = [
      part(wall, 0xd8d6c4, null, 0, 0.3),
      part(new THREE.TorusGeometry(1.64, 0.13, 6, 36), STONE, M4(0, 1.72, 0.2)),
      part(new THREE.TorusGeometry(1.64, 0.13, 6, 36), STONE, M4(0, 1.72, -0.2)),
      part(new THREE.BoxGeometry(W * 2 + 0.1, 0.34, 0.56), 0x6e705e, M4(0, 0.1, 0))
    ];
  /* two rows of round tiles, a few of them gone */
  for (let i = 0; i < 24; i++) {
    const x = -W + 0.2 + i * 0.385;
    for (const k of [-1, 1]) if (q() > 0.1) a.push(part(cyl(0.11, 0.11, 0.74, 6).rotateX(1.05 * k), 0x4f5a58, M4(x, H + 0.12, k * 0.32)));
  }
  a.push(part(cyl(0.13, 0.13, W * 2 + 0.2, 8).rotateZ(Math.PI / 2), 0x5a6462, M4(0, H + 0.36, 0)));
  a.push(...pad(q, 9, 0, 0.3, 0.3, 8, 0.3, 0.2));
  return merge(a);
}
/* canes somebody cut, long ago, and the water that stands in them */
const stumps = (seed) => {
  const q = seeded(seed * 29 + 4);
  return merge(
    Array.from({ length: 6 }, (_, i) => {
      const h = 0.3 + q() * 0.8,
        x = Math.cos(i * 2.4) * (0.2 + q() * 0.6),
        z = Math.sin(i * 2.4) * (0.2 + q() * 0.6);
      return [
        part(cyl(0.085, 0.09, h, 8), 0x8fa850, M4(x, h / 2 - 0.05, z, (q() - 0.5) * 0.2, 0, (q() - 0.5) * 0.2)),
        part(cyl(0.1, 0.1, 0.05, 8), 0xd8dcae, M4(x, h * 0.55, z))
      ];
    }).flat()
  );
};
const stone = { tex: 'r_moss', base: STONE };
export function layers(kit, T) {
  return [
    T(kit.bamboo, { step: 1.15, r: 0.9, tall: 4, x: [7.2, 62], pw: 1.45, k: [0.75, 1.3], reach: 150, sway: '0.075', swap: 46 }),
    T(kit.cane, { step: 1.5, r: 0.7, tall: 2, x: [6.1, 30], pw: 1.4, k: [0.65, 1.2], reach: 105, sway: '0.09', swap: 40 }),
    {
      geo: bigleaf(1401, 1.7, 7, 0x24481a, 0x6fa23c),
      flora: true,
      step: 2.4,
      x: [5.8, 18],
      pw: 1.5,
      k: [0.5, 1.15],
      reach: 66,
      sway: '0.1'
    },
    {
      geo: clump(1402, 0.95, 0.62, 'fern', 0x1c3612, [0x5f9238, 0x7aac48, 0x4a7a2e], { n: 9, spread: 0.3 }),
      flora: true,
      step: 0.55,
      x: [4.9, 17],
      pw: 1.7,
      k: [0.6, 1.4],
      reach: 50,
      sway: '0.16'
    },
    {
      geo: clump(1403, 0.5, 0.8, 'grass', 0x30481c, [0x7ca040, 0x94b452, 0x6a8c38], { n: 4, spread: 1 }),
      flora: true,
      step: 0.24,
      x: [4.3, 15],
      pw: 1.6,
      k: [0.6, 1.3],
      reach: 42,
      sway: '0.35'
    },
    {
      geo: clump(1404, 0.3, 0.55, 'grass', 0x36481e, [0x7c9a42, 0x90ac50], { n: 3, spread: 0.9 }),
      flora: true,
      step: 0.45,
      x: [3.35, 4.9],
      k: [0.5, 1.2],
      reach: 44,
      sway: '0.4'
    },
    {
      geo: bush(1405, 1.2, { n: 8, dark: 0x1c3a12, light: 0x86ac44 }),
      flora: true,
      step: 3.6,
      x: [6, 20],
      k: [0.6, 1.4],
      reach: 78,
      sway: '0.05'
    },
    {
      geo: merge(lantern(1406)),
      ...stone,
      step: 18,
      x: [5.5, 6.1],
      k: [0.95, 1.2],
      reach: 130,
      cast: true,
      low: 0.05,
      square: 0.2,
      mat: { glowK: 1.5 }
    },
    {
      geo: moonGate(1407).applyMatrix4(M4(0, 0, 0, 0, Math.PI / 2 - 0.35)),
      ...stone,
      base: 0xb8b8a4,
      step: 57,
      x: [9.5, 12],
      k: [1, 1.15],
      reach: 150,
      cast: true,
      low: 0.1,
      square: 0.16,
      turn: 1
    },
    { geo: stumps(1408), tex: 'b_palm', base: 0x8fa850, step: 5, x: [4.9, 9], k: [0.8, 1.3], reach: 56, low: 0.02 },
    { geo: boulders(1409, STONE), ...stone, top: 0x5f8a34, step: 8, x: [6.6, 24], k: [0.6, 2.3], reach: 110, cast: true, low: 0.35 },
    { geo: pebbles(1410, 0x8a907a), tex: 'r_moss', base: 0x9a9f8a, step: 2, x: [3.9, 9], pw: 1.5, k: [0.7, 1.6], reach: 52 }
  ];
}

/* ---- on the trail ---- */
/* one cane lying or standing, joints and all */
const cane = (len, r, m, seed = 1) => {
  const a = [],
    n = Math.max(2, Math.round(len / 0.62)),
    c = new THREE.Color(CANE[seed % 5]).multiplyScalar(1.15);
  a.push(part(cyl(r, r, len, 10, 1), c, null, 0, 1));
  for (let i = 0; i <= n; i++) a.push(part(cyl(r * 1.16, r * 1.16, 0.05, 10), 0xe0e0b0, M4(0, (i / n - 0.5) * (len - 0.05), 0)));
  for (const g of a) g.applyMatrix4(m);
  return a;
};
const rope = (x, y, z, r, ry = 0) => part(new THREE.TorusGeometry(r, 0.035, 5, 14), 0xb8863a, M4(x, y, z, 0, Math.PI / 2 + ry, 0, 1));
export function obstacle(type, wide) {
  const w = wide ? 7.6 : 2.2,
    q = seeded(type.length * 7 + (wide ? 5 : 2) + 1500),
    a = [],
    lie = Math.PI / 2;
  if (type === 'low') {
    /* a raft of cut canes, tied */
    for (const [y, z, r] of [
      [0.17, -0.2, 0.17],
      [0.17, 0.18, 0.17],
      [0.5, 0, 0.18]
    ])
      a.push(...cane(w, r, M4((q() - 0.5) * 0.1, y, z, 0, 0, lie), Math.floor(q() * 5)));
    for (let i = 0; i < (wide ? 5 : 2); i++) a.push(rope(((i + 0.5) / (wide ? 5 : 2) - 0.5) * w, 0.33, 0, 0.4));
    return merge(a);
  }
  if (type === 'block')
    return merge([
      part(block(2, 0.55, 1.7, STONE, null, 1510), STONE, M4(0, 0.25, 0)),
      ...lantern(1511, 1.34).map((g) => g.applyMatrix4(M4(0, 0.5, 0))),
      part(rock(0.42, 0.24, 1512, 0), STONE, M4(0.85, 0.2, 0.7))
    ]);
  /* over: a pole across two posts, strips of red cloth on it */
  const sx = w / 2 - 0.14;
  for (const k of [-1, 1]) a.push(...cane(2.9, 0.12, M4(k * sx, 1.3, 0, 0, 0, k * 0.03), 1), rope(k * sx, 2.02, 0, 0.2));
  a.push(...cane(w + 0.9, 0.16, M4(0, 2.02, 0, 0, 0, lie + 0.01), 3), ...cane(w + 0.5, 0.11, M4(0, 2.34, 0, 0, 0, lie - 0.015), 2));
  const n = Math.round(w * 1.1);
  for (let i = 0; i < n; i++)
    a.push(
      part(
        new THREE.PlaneGeometry(0.2, 0.3, 1, 2),
        i % 3 ? 0xc8342a : 0xf0e2c0,
        M4(((i + 0.5) / n - 0.5) * (w - 0.4), 1.86, 0.14, 0.1, (q() - 0.5) * 0.3, 0),
        0.12
      )
    );
  return merge(a);
}
export const pillar = () =>
  merge([
    ...cane(3.9, 0.3, M4(0, 1.95, 0), 1),
    ...cane(3.3, 0.16, M4(0.34, 1.6, 0.06, 0, 0, 0.04), 3),
    ...cane(2.9, 0.14, M4(-0.3, 1.4, 0.1, 0, 0, -0.05), 0),
    rope(0, 0.9, 0, 0.1)
  ]);
export const drop = () =>
  merge([
    part(rock(0.92, 0.24, 1520, 2), STONE, M4(0, 0.85, 0)),
    part(rock(0.4, 0.24, 1521, 1), STONE, M4(0.7, 0.35, 0.3)),
    ...pad(seeded(1522), 7, 0, 1.55, 0, 1, 1, 0.2)
  ]);
/* canes bound together into a great gate that leans over the trail */
export function arch() {
  const a = [],
    q = seeded(1530);
  for (const k of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const x0 = k * (8 + q() * 2.6),
        z0 = (q() - 0.5) * 2.2,
        pts = [
          V(x0, -1, z0),
          V(x0 - k * 0.3, 5, z0),
          V(k * (5.6 + q()), 9.4 + q(), z0 * 0.7),
          V(k * (0.6 - q() * 2), 11.6 + q() * 1.4, z0 * 0.4)
        ],
        c = new THREE.CatmullRomCurve3(pts);
      a.push(part(new THREE.TubeGeometry(c, 16, 0.15 + q() * 0.07, 7), CANE[i % 5], null, 0, 1));
      for (let j = 1; j < 9; j++) {
        const v = c.getPoint(j / 9);
        a.push(part(new THREE.SphereGeometry(0.23, 7, 5), 0xe0e0b0, M4(v.x, v.y, v.z, 0, 0, 0, 1, 0.34, 1)));
      }
    }
  for (const [x, y, r] of [
    [-8.6, 3.2, 1.7],
    [8.6, 3.2, 1.7]
  ])
    for (let i = 0; i < 3; i++) a.push(part(new THREE.TorusGeometry(r, 0.09, 6, 22).rotateX(Math.PI / 2), 0xb8863a, M4(x, y + i * 0.2, 0)));
  for (let i = 0; i < 60; i++) {
    const u = q(),
      x = (u - 0.5) * 15,
      y = 11.9 - Math.abs(x) * 0.42;
    a.push(
      part(
        cone(0.16, 1.5 + q(), 3)
          .rotateX(Math.PI)
          .scale(1, 1, 0.25),
        new THREE.Color(0x86ac44).multiplyScalar(0.7 + q() * 0.6),
        M4(x, y - 0.5, (q() - 0.5) * 2, (q() - 0.5) * 0.9, q() * 6, (q() - 0.5) * 0.9)
      )
    );
  }
  return merge(a);
}
