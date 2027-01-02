import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '../core/helpers.js';
import { Plant, UV, broadleaf, bush, clump, palmTree } from '../render/flora.js';
import { M4, cone, cyl, merge, part, rock } from '../render/geometry.js';
import { U } from '../render/stage.js';
import { block } from './models.js';
import { BEND_GLSL, bend } from './path.js';

/* The Deep Jungle: a drowned temple city. A causeway of worn slabs runs through still green water, with what is left of its
   balustrade on both sides; pillars, arches and walls stand in the shallows, and the forest has grown over all of it.

   All cut stone wears one picture (r_carve) of four fields: a rosette, a lattice of stars, a frieze over plain courses, and
   plain courses. `cut` gives each side of a block the field it should show. */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const STONE = 0xa89f80;
const PALE = 0xb9b090,
  DIM = 0x8b8469,
  MOSS = 0x5f7a30;
export const ROSE = [0.008, 0.008, 0.492, 0.492],
  STAR = [0.508, 0.008, 0.992, 0.492],
  FRIEZE = [0.004, 0.506, 0.496, 0.744],
  PLAIN = [0.51, 0.51, 0.99, 0.99],
  COURSE = [0.01, 0.756, 0.49, 0.99];
export function cut(w, h, d, field, colour, m, seed = 1, top = COURSE) {
  const g = block(w, h, d, colour, null, seed),
    p = g.attributes.position,
    n = g.attributes.normal,
    t = g.attributes.uv,
    k = (v, s) => Math.min(1, Math.max(0, v / s + 0.5));
  for (let i = 0; i < p.count; i += 3) {
    const x = Math.abs(n.getX(i)),
      y = Math.abs(n.getY(i)),
      z = Math.abs(n.getZ(i)),
      f = y > x && y > z ? top : field;
    for (let j = i; j < i + 3; j++) {
      const a = y > x && y > z ? k(p.getX(j), w) : x > z ? k(p.getZ(j), d) : k(p.getX(j), w),
        b = y > x && y > z ? k(p.getZ(j), d) : 1 - k(p.getY(j), h);
      t.setXY(j, f[0] + (f[2] - f[0]) * a, f[1] + (f[3] - f[1]) * b);
    }
  }
  return m ? g.applyMatrix4(m) : g;
}
/* cushions of moss along the top of something */
const moss = (q, n, x, y, z, w, d, r = 0.2) =>
  Array.from({ length: n }, () =>
    part(
      new THREE.SphereGeometry(r * (0.6 + q() * 0.7), 8, 5),
      new THREE.Color(MOSS).multiplyScalar(0.7 + q() * 0.5),
      M4(x + (q() - 0.5) * w, y, z + (q() - 0.5) * d, 0, q() * 3, 0, 1.5, 0.5, 1.2)
    )
  );
/* a pillar: plinth, carved drums, frieze and slab. `h` metres tall; broken ones end where something hit them */
function pillar(seed, h, broken, k = 1, at = M4()) {
  const q = seeded(seed * 31 + 9),
    a = [
      cut(1.75 * k, 0.75, 1.75 * k, COURSE, DIM, M4(0, 0.1, 0), seed),
      cut(1.45 * k, 0.42, 1.45 * k, FRIEZE, STONE, M4(0, 0.66, 0), seed + 1)
    ],
    W = 1.12 * k,
    n = Math.max(1, Math.round((h - 1.5) / W));
  let y = 0.86;
  for (let i = 0; i < n; i++, y += W)
    a.push(
      cut(
        W,
        W * 1.035,
        W,
        i % 3 === 1 ? STAR : i % 3 === 2 && q() < 0.5 ? PLAIN : ROSE,
        i % 2 ? STONE : PALE,
        M4((q() - 0.5) * 0.05, y + W / 2, (q() - 0.5) * 0.05, 0, (q() - 0.5) * 0.07, 0),
        seed + i + 2
      )
    );
  if (broken) {
    a.push(part(rock(0.62 * k, 0.26, seed + 40, 1), DIM, M4(0.05, y + 0.08, 0, 0, q() * 6, 0.2, 1, 0.7, 1)));
    a.push(...moss(q, 5, 0, y + 0.42, 0, 0.8, 0.8, 0.24));
  } else {
    a.push(cut(1.45 * k, 0.46, 1.45 * k, FRIEZE, PALE, M4(0, y + 0.22, 0), seed + 20));
    a.push(cut(1.8 * k, 0.4, 1.8 * k, COURSE, STONE, M4(0, y + 0.64, 0), seed + 21));
    a.push(...moss(q, 7, 0, y + 0.86, 0, 1.4 * k, 1.4 * k, 0.26));
  }
  for (const g of a) g.applyMatrix4(at);
  return a;
}
/* a pointed arch of cut stones: inside half width r, springing at height y0. from..to in 0..1 leaves the rest of it fallen */
export function arch(seed, r, y0, w, d, from = 0, to = 1, field = ROSE) {
  const q = seeded(seed * 17 + 3),
    a = [],
    R = r * 1.28, // each side is part of a wider circle, so that they meet in a point
    end = Math.acos((R - r) / R),
    n = Math.max(4, Math.round((R * end) / (w * 0.98)));
  for (const k of [-1, 1])
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n,
        whole = k < 0 ? u / 2 : 1 - u / 2;
      if (whole < from || whole > to) continue;
      const t = u * end,
        x = k * (Math.cos(t) * (R + w / 2) - (R - r)),
        y = y0 + Math.sin(t) * (R + w / 2);
      a.push(
        cut(
          w * (0.98 + q() * 0.06),
          ((R + w) * end) / n + 0.03,
          d * (0.97 + q() * 0.06),
          i % 2 ? PLAIN : field,
          i % 2 ? STONE : PALE,
          M4(x, y, (q() - 0.5) * 0.06, 0, 0, k * t),
          seed + i * 3 + k
        )
      );
    }
  return a;
}
/* a wall of the city: two pillars, an arch between them, a cornice with stars above, half of it gone */
function facade(seed) {
  const q = seeded(seed * 53 + 1),
    a = [
      ...pillar(seed, 6.4, false, 1.05, M4(-3.3, 0, 0)),
      ...pillar(seed + 7, seed % 2 ? 6.4 : 3.6, !(seed % 2), 1.05, M4(3.3, 0, 0)),
      ...arch(seed, 2.65, 4.6, 0.8, 1, 0, seed % 2 ? 1 : 0.62)
    ];
  const n = seed % 2 ? 5 : 3;
  for (let i = 0; i < n; i++) {
    a.push(cut(1.62, 1.5, 1.05, STAR, i % 2 ? STONE : PALE, M4(-3.4 + i * 1.66, 9.35, 0, 0, (q() - 0.5) * 0.04, 0), seed + 60 + i));
    a.push(cut(1.7, 0.5, 1.4, FRIEZE, PALE, M4(-3.4 + i * 1.66, 10.3, 0, 0, 0, (q() - 0.5) * 0.02), seed + 70 + i));
  }
  a.push(...moss(q, 12, -1.6, 10.6, 0, 5, 1, 0.34));
  for (let i = 0; i < 4; i++)
    a.push(
      cut(0.9, 0.8, 0.9, i % 2 ? ROSE : PLAIN, DIM, M4((q() - 0.5) * 7, 0.15, 1.2 + q() * 2, q() * 0.5, q() * 3, q() * 0.6), seed + 80 + i)
    );
  /* it stands along the road, its face to it */
  return merge(a).applyMatrix4(M4(0, 0, 0, 0, Math.PI / 2));
}
/* what is left of the balustrade: a post with a rosette, a rail on pointed openings */
function rail(seed, whole) {
  const q = seeded(seed * 71 + 2),
    a = [
      cut(0.6, 1.15, 0.6, ROSE, PALE, M4(0, 0.5, -2.05), seed),
      cut(0.76, 0.2, 0.76, COURSE, STONE, M4(0, 1.16, -2.05), seed + 1),
      ...moss(q, 5, 0, 1.28, -2.05, 0.5, 0.5, 0.16),
      cut(0.44, 0.26, 4.1, COURSE, DIM, M4(0, 0.02, 0.1), seed + 2)
    ],
    n = whole ? 6 : 3;
  for (let i = 0; i < n; i++) a.push(cut(0.2, 0.62, 0.22, PLAIN, STONE, M4(0, 0.42, -1.45 + i * 0.6), seed + 3 + i));
  a.push(cut(0.4, 0.24, whole ? 3.7 : 1.9, FRIEZE, PALE, M4(0, 0.83, whole ? 0.12 : -0.85, whole ? 0 : 0.05), seed + 12));
  if (!whole) a.push(cut(0.4, 0.24, 1.5, FRIEZE, STONE, M4(0.35, 0.12, 1.1, 0.1, 0.5, 0.2), seed + 13));
  a.push(...moss(q, whole ? 7 : 3, 0, 0.95, whole ? 0.1 : -0.9, 0.3, whole ? 3.4 : 1.6, 0.13));
  return merge(a);
}
function rubble(seed) {
  const q = seeded(seed * 91 + 5),
    a = [];
  for (let i = 0; i < 5; i++) {
    const k = 0.45 + q() * 0.75;
    a.push(
      cut(
        k,
        k * (0.7 + q() * 0.4),
        k,
        [ROSE, PLAIN, STAR, FRIEZE][i % 4],
        i % 2 ? STONE : DIM,
        M4((q() - 0.5) * 3.4, k * 0.2, (q() - 0.5) * 3.4, (q() - 0.5) * 0.8, q() * 3, (q() - 0.5) * 0.8),
        seed + i
      )
    );
  }
  a.push(part(cyl(0.5, 0.52, 1.5, 14).rotateZ(1.5), STONE, M4(0.6, 0.3, -1.4, 0, 0.8), 0, 0.45));
  a.push(...moss(q, 6, 0, 0.5, 0, 3, 3, 0.26));
  return merge(a);
}

/* ---- what grows ---- */
/* leaves as long as a man, bending under their own weight. The bark strip of the plant picture gives them their veins */
export function bigleaf(seed, h, n, c0, c1) {
  const P = new Plant(seed),
    q = P.q,
    U = UV.bark,
    A = new THREE.Color(c0),
    B = new THREE.Color(c1),
    nrm = V(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const t = i * 2.39996 + q() * 0.5,
      L = h * (0.75 + q() * 0.5),
      w = L * (0.17 + q() * 0.05),
      d = V(Math.cos(t), 0, Math.sin(t)),
      s = V(-d.z, 0, d.x),
      R = [],
      K = 5;
    let p = V(d.x * 0.08, 0, d.z * 0.08),
      e = 1.35 - (i / n) * 0.55;
    /* the stalk */
    const foot = p.clone();
    for (let j = 0; j < 2; j++)
      p = p
        .clone()
        .addScaledVector(d, Math.cos(e) * L * 0.18)
        .add(V(0, Math.sin(e) * L * 0.18, 0));
    P.limb(foot, p, L * 0.016, L * 0.009, c0, 3, 1);
    for (let j = 0; j <= K; j++) {
      const u = j / K,
        W = w * Math.sin(Math.min(1, u * 0.86 + 0.14) * Math.PI) ** 0.75;
      R.push([
        p
          .clone()
          .addScaledVector(s, -W)
          .add(V(0, W * 0.35, 0)),
        p.clone(),
        p
          .clone()
          .addScaledVector(s, W)
          .add(V(0, W * 0.35, 0)),
        u
      ]);
      p = p
        .clone()
        .addScaledVector(d, (Math.cos(e) * L * 0.72) / K)
        .add(V(0, (Math.sin(e) * L * 0.72) / K, 0));
      e -= 0.28 + 0.09 * j;
    }
    const tint = 0.8 + q() * 0.4,
      /* one smooth surface: the light turns over the length of the leaf, and a little to each side of its rib */
      way = R.map((_, j) => {
        const a = R[Math.max(0, j - 1)][1],
          b = R[Math.min(K, j + 1)][1];
        return s.clone().cross(b.clone().sub(a)).normalize();
      });
    for (const v of way) if (v.y < 0) v.negate();
    for (let j = 0; j < K; j++)
      for (const side of [0, 1]) {
        const a = R[j][side],
          b = R[j][side + 1],
          c = R[j + 1][side + 1],
          f = R[j + 1][side],
          v0 = U[1] + (U[3] - U[1]) * R[j][3],
          v1 = U[1] + (U[3] - U[1]) * R[j + 1][3],
          um = (U[0] + U[2]) / 2,
          u0 = side ? um : U[0],
          u1 = side ? U[2] : um,
          lit = side ? 1 : 0.86;
        for (const [pt, uu, vv, cc, jj] of [
          [a, u0, v0, A, j],
          [b, u1, v0, A, j],
          [c, u1, v1, B, j + 1],
          [a, u0, v0, A, j],
          [c, u1, v1, B, j + 1],
          [f, u0, v1, B, j + 1]
        ])
          P.vert(
            pt,
            nrm
              .copy(way[jj])
              .addScaledVector(s, side ? -0.35 : 0.35)
              .normalize(),
            uu,
            vv,
            cc,
            tint * lit * 1.9
          );
      }
  }
  return P.build();
}
/* creepers that hang from the crown: long cards of the vine in the plant picture */
function lianas(seed, n, r0, r1, y0, y1, len) {
  const P = new Plant(seed),
    q = P.q,
    a = new THREE.Color(0x2c4a1e),
    b = new THREE.Color(0x6c9440);
  for (let i = 0; i < n; i++) {
    const t = q() * 6.283,
      r = r0 + (r1 - r0) * q(),
      y = y0 + (y1 - y0) * q(),
      L = len * (0.55 + q() * 0.6),
      w = L * 0.13,
      x = Math.cos(t) * r,
      z = Math.sin(t) * r,
      f = q() * 3.14,
      dx = Math.cos(f) * w,
      dz = Math.sin(f) * w;
    P.quad([V(x - dx, y - L, z - dz), V(x + dx, y - L, z + dz), V(x + dx, y, z + dz), V(x - dx, y, z - dz)], UV.vine, b, a, V(0, y, 0));
  }
  return P.build();
}
/* a kapok: roots like walls, a trunk that needs ten men to reach round it, creepers down to the water */
function kapok(seed, h, r) {
  const P = new Plant(seed + 3),
    q = P.q;
  for (let i = 0; i < 7; i++) {
    const t = (i / 7) * 6.283 + q() * 0.4,
      d = V(Math.cos(t), 0, Math.sin(t));
    P.limb(
      V(d.x * h * 0.095, -1.2, d.z * h * 0.095),
      V(d.x * h * 0.012, h * (0.12 + q() * 0.07), d.z * h * 0.012),
      h * 0.013,
      h * 0.018,
      0x6f6650,
      4,
      0.6
    );
  }
  return mergeGeometries([
    broadleaf(seed, h, r, { fork: 0.6, thick: 1.6, n: 46, bark: 0x7a7059, dark: 0x163312, light: 0x62943a, leaf: 0.86 }),
    P.build(),
    lianas(seed + 9, 16, r * 0.25, r * 0.95, h * 0.62, h * 0.8, h * 0.42)
  ]);
}
/* lotus: leaves that lie on the water, and a flower or two */
export function lotus(seed) {
  const q = seeded(seed * 13 + 7),
    a = [];
  for (let i = 0; i < 8; i++) {
    const r = 0.22 + q() * 0.34,
      g = new THREE.CircleGeometry(r, 12, 0.25, 5.8).rotateX(-Math.PI / 2);
    a.push(
      part(
        g,
        new THREE.Color(0x4f8a3a).multiplyScalar(0.75 + q() * 0.5),
        M4((q() - 0.5) * 3, 0.01 + i * 0.004, (q() - 0.5) * 3, 0, q() * 6)
      )
    );
  }
  for (let i = 0; i < 2; i++) {
    const x = (q() - 0.5) * 2.2,
      z = (q() - 0.5) * 2.2;
    for (let k = 0; k < 8; k++)
      a.push(
        part(
          cone(0.055, 0.26, 4),
          k % 2 ? 0xffd0e0 : 0xf08ab4,
          M4(x, 0.05, z)
            .multiply(M4(0, 0, 0, 0, k * 0.785, 0))
            .multiply(M4(0.08, 0.1, 0, 0, 0, -0.5 - (k % 2) * 0.3))
        )
      );
    a.push(part(new THREE.SphereGeometry(0.05, 6, 5), 0xffd85a, M4(x, 0.14, z), 0.3));
  }
  return merge(a);
}
/* trees that are photographed for the distance, together with those of the other lands (world/nature.js) */
export const jungleTrees = (tree) => ({
  kapok: tree(kapok(51, 38, 11.5), 42, 38),
  palm: tree(palmTree(52, 13.5, 2.4, { dark: 0x1f4218, light: 0x7aa845, n: 16 }), 17, 15),
  under: tree(broadleaf(53, 13, 4.6, { fork: 0.36, thick: 0.75, n: 26, bark: 0x6e6550, dark: 0x17360f, light: 0x74a441 }), 15, 14)
});
export function jungleLayers(kit, T) {
  const cutStone = { tex: 'r_carve', base: STONE };
  return [
    T(kit.kapok, { step: 6.5, r: 3.4, tall: 5, x: [12, 78], pw: 1.35, k: [0.72, 1.3], reach: 225 }),
    T(kit.palm, { step: 4, r: 1.1, x: [8.2, 46], pw: 1.5, k: [0.6, 1.3], reach: 160, dry: true }),
    T(kit.under, { step: 2.2, r: 2.4, x: [9.5, 62], pw: 1.3, k: [0.6, 1.4], reach: 180, dry: true }),
    {
      geo: bigleaf(54, 2.3, 9, 0x2c5a20, 0x79b044),
      flora: true,
      step: 1.15,
      x: [6, 21],
      pw: 1.5,
      k: [0.55, 1.35],
      reach: 74,
      sway: '0.1',
      dry: true
    },
    {
      geo: bush(55, 1.6, { n: 9, dark: 0x17340f, light: 0x5f9238 }),
      flora: true,
      step: 2.1,
      x: [6.4, 24],
      k: [0.7, 1.7],
      reach: 84,
      sway: '0.05',
      dry: true
    },
    {
      geo: clump(56, 1.05, 0.66, 'fern', 0x17300f, [0x4f8234, 0x68a040, 0x3f702c], { n: 9, spread: 0.3 }),
      flora: true,
      step: 0.46,
      x: [5, 17],
      pw: 1.7,
      k: [0.6, 1.4],
      reach: 54,
      sway: '0.16',
      dry: true
    },
    {
      geo: clump(57, 0.3, 0.55, 'grass', 0x2a3f18, [0x64883a, 0x7a9c46], { n: 3, spread: 0.8 }),
      flora: true,
      step: 0.55,
      x: [3.7, 5.6],
      k: [0.5, 1.15],
      reach: 44,
      sway: '0.35'
    },
    {
      geo: merge(pillar(58, 6.6, false)),
      ...cutStone,
      step: 13,
      x: [6.9, 11],
      k: [0.8, 1.15],
      reach: 190,
      cast: true,
      low: 0.35,
      square: 0.08
    },
    {
      geo: merge(pillar(61, 4, true)),
      ...cutStone,
      step: 11,
      x: [6.6, 13],
      k: [0.7, 1.2],
      reach: 150,
      cast: true,
      low: 0.45,
      square: 0.25
    },
    { geo: facade(63), ...cutStone, step: 31, x: [11.5, 15], k: [0.95, 1.3], reach: 215, cast: true, low: 0.4, square: 0.12, turn: 1 },
    {
      geo: rail(64, true),
      ...cutStone,
      step: 4.4,
      x: [4.98, 5.02],
      k: [1, 1],
      reach: 120,
      cast: true,
      low: 0.05,
      square: 0.012,
      miss: 0.3
    },
    { geo: rubble(65), ...cutStone, step: 6, x: [6.4, 13], k: [0.7, 1.35], reach: 110, cast: true, low: 0.15 },
    { geo: lotus(66), tex: null, step: 1.9, x: [8, 24], k: [0.8, 1.6], reach: 62, float: true }
  ];
}

/* ---- what stands in the road ---- */
export function jungleObstacle(type, wide) {
  const w = wide ? 7.6 : 2.2,
    q = seeded(type.length * 7 + (wide ? 5 : 2) + 400),
    a = [];
  if (type === 'low') {
    /* a fallen column, lying across */
    const n = Math.round(w / 1.25);
    for (let i = 0; i < n; i++)
      a.push(
        cut(
          w / n - 0.03,
          0.72,
          0.72,
          i % 2 ? PLAIN : ROSE,
          i % 2 ? STONE : PALE,
          M4(((i + 0.5) / n - 0.5) * w, 0.36, (q() - 0.5) * 0.1, 0, (q() - 0.5) * 0.06, 0),
          410 + i
        )
      );
    a.push(...moss(q, Math.round(w * 2), 0, 0.74, 0, w * 0.92, 0.5, 0.15));
    return merge(a);
  }
  if (type === 'block') {
    a.push(cut(2, 0.6, 1.5, COURSE, DIM, M4(0, 0.28, 0), 420));
    a.push(cut(1.6, 1.25, 1.2, ROSE, PALE, M4(0.03, 1.2, 0, 0, 0.05), 421));
    a.push(cut(1.45, 1, 1.1, STAR, STONE, M4(-0.06, 2.3, 0, 0, -0.08), 422));
    a.push(part(rock(0.55, 0.26, 423, 1), DIM, M4(0.1, 2.95, 0, 0, 1, 0.2, 1.1, 0.6, 1)));
    a.push(cut(0.6, 0.5, 0.6, PLAIN, DIM, M4(0.95, 0.2, 0.75, 0.2, 0.7, 0.1), 424));
    a.push(...moss(q, 10, 0, 2.85, 0, 1.3, 1, 0.2), ...moss(q, 6, 0, 0.62, 0.6, 1.8, 0.2, 0.17));
    return merge(a);
  }
  /* over: a lintel that still stands on two stumps, creepers hanging from it */
  const sx = w / 2 - 0.2,
    n = Math.max(2, Math.round(w / 1.3));
  for (const k of [-1, 1]) {
    a.push(cut(0.5, 1.8, 0.62, STAR, STONE, M4(k * sx, 0.85, 0, 0, 0, k * -0.02), 430 + k));
    a.push(cut(0.72, 0.26, 0.86, COURSE, DIM, M4(k * sx, 0.08, 0), 433 + k));
  }
  for (let i = 0; i < n; i++)
    a.push(
      cut(
        (w + 0.4) / n - 0.03,
        0.62,
        0.8,
        FRIEZE,
        i % 2 ? STONE : PALE,
        M4(((i + 0.5) / n - 0.5) * (w + 0.4), 2.04, 0, 0, 0, (q() - 0.5) * 0.02),
        440 + i
      )
    );
  a.push(...moss(q, Math.round(w * 2.2), 0, 2.38, 0, w, 0.6, 0.18));
  const m = Math.round(w * 2.4);
  for (let i = 0; i <= m; i++) {
    const x = (i / m - 0.5) * (w - 0.6),
      l = 0.16 + q() * 0.26;
    a.push(part(cyl(0.016, 0.01, l, 4), 0x3f5a26, M4(x, 1.72 - l / 2, (q() - 0.5) * 0.4)));
    a.push(part(new THREE.SphereGeometry(0.07, 6, 4), i % 3 ? 0x5f8a34 : 0x7da548, M4(x, 1.72 - l, (q() - 0.5) * 0.4, 0, 0, 0, 1, 1.6, 1)));
  }
  return merge(a);
}
/* a pillar that topples, 3.9 m */
export const junglePillar = () => {
  const q = seeded(77),
    a = [cut(1.15, 0.4, 1.15, COURSE, DIM, M4(0, 0.15, 0), 450)];
  for (let i = 0; i < 4; i++)
    a.push(
      cut(0.78, 0.8, 0.78, [ROSE, STAR, ROSE, PLAIN][i], i % 2 ? STONE : PALE, M4(0, 0.72 + i * 0.8, 0, 0, (q() - 0.5) * 0.06), 451 + i)
    );
  a.push(cut(1.1, 0.34, 1.1, FRIEZE, PALE, M4(0, 3.72, 0), 456), ...moss(q, 7, 0, 3.92, 0, 0.8, 0.8, 0.16));
  return merge(a);
};
export const jungleDrop = () =>
  merge([
    cut(1.5, 1.35, 1.5, ROSE, PALE, M4(0, 0.78, 0, 0.12, 0.3, 0.1), 460),
    cut(0.6, 0.55, 0.6, PLAIN, DIM, M4(0.85, 0.2, 0.5, 0.3, 1, 0.2), 461),
    ...moss(seeded(78), 6, 0, 1.46, 0, 1.1, 1.1, 0.18)
  ]);
/* the gate over the causeway: two piers and a pointed arch, its crown still whole in most places */
export function jungleArch() {
  const q = seeded(79),
    a = [];
  for (const k of [-1, 1]) {
    a.push(cut(3, 1.2, 2.9, COURSE, DIM, M4(k * 7.5, -0.4, 0), 470 + k));
    for (let i = 0; i < 4; i++)
      a.push(
        cut(
          2.4,
          1.72,
          2.2,
          [ROSE, STAR, PLAIN, ROSE][i],
          i % 2 ? STONE : PALE,
          M4(k * 7.5, 1.05 + i * 1.74, 0, 0, (q() - 0.5) * 0.02),
          475 + i + k
        )
      );
    a.push(cut(2.9, 0.6, 2.7, FRIEZE, PALE, M4(k * 7.5, 7.4, 0), 485 + k));
    a.push(...moss(q, 8, k * 7.5, 7.74, 0, 2.4, 2, 0.34));
  }
  a.push(...arch(490, 6.15, 7.6, 1.5, 1.9, 0, 0.93, ROSE));
  a.push(...arch(491, 7.75, 7.7, 0.62, 2.2, 0.08, 0.8, FRIEZE));
  a.push(...moss(q, 22, -1, 15.6, 0, 6, 1.6, 0.4));
  /* creepers */
  for (let i = 0; i < 26; i++) {
    const x = (q() - 0.5) * 11,
      y = 7.6 + Math.sqrt(Math.max(0, 1 - (x / 6.6) ** 2)) * 6.4,
      l = 0.6 + q() * 2.6;
    a.push(part(cyl(0.03, 0.02, l, 4), 0x3f5a26, M4(x, y - l / 2, (q() - 0.5) * 1.6, 0, 0, (q() - 0.5) * 0.08)));
    for (let j = 0; j < 3; j++)
      a.push(
        part(
          new THREE.IcosahedronGeometry(0.2 + q() * 0.16, 0),
          new THREE.Color(0x5f8a34).multiplyScalar(0.7 + q() * 0.6),
          M4(x + (q() - 0.5) * 0.3, y - l * (0.3 + j * 0.35), (q() - 0.5) * 1.6, q(), q() * 3, 0, 1, 1.3, 0.6)
        )
      );
  }
  return merge(a);
}
/* water that falls over a terrace of the city: the stone (the sheet of water itself is drawn by world/landmarks.js) */
export function terrace() {
  const q = seeded(81),
    a = [];
  for (let s = 0; s < 3; s++)
    for (let i = 0; i < 6; i++)
      a.push(
        cut(
          3.1,
          3,
          3.2,
          (i + s) % 3 ? PLAIN : STAR,
          (i + s) % 2 ? STONE : DIM,
          M4(-7.8 + i * 3.12, 1.2 + s * 3, -s * 1.7 - 1, 0, (q() - 0.5) * 0.04, 0),
          500 + s * 7 + i
        )
      );
  for (let i = 0; i < 7; i++) a.push(cut(2.75, 0.55, 3.9, FRIEZE, PALE, M4(-8.2 + i * 2.75, 9, -4.6), 530 + i));
  a.push(...pillar(541, 6, false, 1.1, M4(-9.8, 8.8, -4.4)), ...pillar(542, 3.6, true, 1.1, M4(9.6, 8.8, -4.4)));
  a.push(...moss(q, 40, 0, 9.35, -4, 18, 2.4, 0.5));
  for (let i = 0; i < 16; i++)
    a.push(part(rock(0.5 + q() * 0.9, 0.24, 550 + i, 0), DIM, M4((q() - 0.5) * 17, -0.6, 1.6 + q() * 4, 0, q() * 6), 0, 0.5));
  return merge(a);
}
/* The sheet of water on that terrace, three steps of it. One picture of noise runs down it at two speeds; where it falls it
   tears into white strands, where it lies on a step it is green and thin */
export function sheet() {
  const L = [
      [-6, 9.3],
      [-2.9, 9.22],
      [-2.45, 8.2],
      [-2.2, 5.86],
      [-1.2, 5.78],
      [-0.75, 4.9],
      [-0.5, 2.86],
      [0.5, 2.78],
      [1, 1.8],
      [1.35, -1.4]
    ],
    W = 11.6,
    N = 8,
    pos = [],
    uv = [],
    idx = [];
  let s = 0;
  L.forEach(([z, y], j) => {
    if (j) s += Math.hypot(z - L[j - 1][0], y - L[j - 1][1]);
    const fall = [0, 0.15, 1, 1, 0.35, 1, 1, 0.35, 1, 1][j];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      pos.push((u - 0.5) * W * (1 - s * 0.006), y, z + Math.sin(u * 9) * 0.12);
      uv.push(u + (fall > 0.5 ? 2 : 0), s);
    }
  });
  for (let j = 0; j < L.length - 1; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i;
      idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(
      uv.map((v, i) => (i % 2 ? v : v % 2)),
      2
    )
  );
  g.setAttribute(
    'aFall',
    new THREE.Float32BufferAttribute(
      uv.filter((_, i) => !(i % 2)).map((v) => (v >= 2 ? 1 : 0)),
      1
    )
  );
  g.setIndex(idx);
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      uniforms: { ...bend, uNoise: U.uNoise, uTime: U.uTime, uSunC: U.uSunC, uHazeC: U.uHazeC, uFogD: U.uFogD, uDim: U.uDim },
      vertexShader: `${BEND_GLSL} attribute float aFall; varying vec3 vU; varying float vD; void main(){ vU=vec3(uv,aFall); vec4 mv=bendView(modelViewMatrix*vec4(position,1.0)); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D uNoise; uniform vec3 uSunC,uHazeC; uniform float uTime,uFogD,uDim; varying vec3 vU; varying float vD;
      void main(){ vec2 p=vec2(vU.x*11.6,vU.y); float a=texture2D(uNoise,vec2(p.x*0.21,p.y*0.035-uTime*0.21)).r, b=texture2D(uNoise,vec2(p.x*0.63+0.3,p.y*0.055-uTime*0.34)).g, c=texture2D(uNoise,vec2(p.x*0.09,p.y*0.01-uTime*0.02)).b;
        float strand=smoothstep(0.34,0.72,a*0.55+b*0.5+(c-0.5)*0.5), edge=smoothstep(0.0,0.07,vU.x+(b-0.5)*0.07)*smoothstep(1.0,0.93,vU.x+(a-0.5)*0.07);
        vec3 col=mix(vec3(0.16,0.34,0.30),vec3(0.86,0.96,0.95),mix(strand*0.55,0.25+strand*0.75,vU.z))*(uHazeC*0.55+uSunC*0.5+0.12)*uDim;
        float f=1.0-exp(-uFogD*uFogD*vD*vD); col=mix(col,uHazeC,f);
        gl_FragColor=vec4(col,edge*mix(0.62,0.28+strand*0.72,vU.z));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    })
  );
  m.frustumCulled = false;
  m.renderOrder = 2;
  return m;
}
