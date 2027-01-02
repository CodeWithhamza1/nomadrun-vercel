import * as THREE from 'three';
import { seeded } from '../../core/helpers.js';
import { clump } from '../../render/flora.js';
import { M4, cone, cyl, lathe, merge, part, rock } from '../../render/geometry.js';
import { COURSE, FRIEZE, PLAIN, ROSE, STAR, arch as vault, cut } from '../jungle.js';
import { pebbles } from '../heaps.js';
import { fluted, horn } from '../models.js';

/* The Sunken Kingdom: a marble capital that the sea took in one night. Its high road still stands a hand above the tide. Towers
   lean out of green water, bells hang in them, and coral has grown over the market. */
const MARBLE = 0xccd6ca,
  PALE = 0xdde4d6,
  DIM = 0x93a294,
  BRONZE = 0x5f9a86, // green with age
  GOLD = 0xd8a844,
  WEED = 0x3f7a52;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/* weed that the tide left hanging over an edge */
const weed = (q, n, x, y, z, w, d, l = 0.8) =>
  Array.from({ length: n }, () => {
    const h = l * (0.4 + q() * 0.8);
    return part(
      cone(0.07 + q() * 0.06, h, 4)
        .rotateX(Math.PI)
        .scale(1, 1, 0.4),
      new THREE.Color(WEED).multiplyScalar(0.7 + q() * 0.6),
      M4(x + (q() - 0.5) * w, y - h * 0.42, z + (q() - 0.5) * d, (q() - 0.5) * 0.15, q() * 3)
    );
  });
/* a fluted column on its base; a broken one ends ragged */
function column(seed, h, r, broken, at = M4()) {
  const q = seeded(seed * 23 + 1),
    a = [
      part(cyl(r * 1.45, r * 1.5, r * 0.5, 16), PALE, M4(0, r * 0.1, 0), 0, 1, true),
      part(new THREE.TorusGeometry(r * 1.1, r * 0.2, 7, 22).rotateX(Math.PI / 2), PALE, M4(0, r * 0.46, 0)),
      fluted(r, h, MARBLE, M4(0, h / 2 + r * 0.5, 0), 12)
    ];
  if (broken) a.push(part(rock(r * 0.92, 0.3, seed + 3, 1), MARBLE, M4(0, h + r * 0.5, 0, 0, q() * 6, 0.2, 1, 0.6, 1)));
  else {
    a.push(
      part(
        lathe(
          [
            [r * 0.86, 0],
            [r * 1.05, r * 0.3],
            [r * 1.5, r * 0.75],
            [r * 1.5, r * 0.95],
            [0.001, r * 0.95]
          ],
          18
        ),
        PALE,
        M4(0, h + r * 0.45, 0)
      )
    );
  }
  a.push(...weed(q, 5, 0, r * 0.9, r * 0.9, r * 2, 0.2, r * 1.4));
  return a.map((g) => g.applyMatrix4(at));
}
/* a row of columns that still carries part of its entablature */
function colonnade(seed) {
  const q = seeded(seed * 31 + 7),
    a = [];
  for (let i = 0; i < 4; i++) a.push(...column(seed + i, i === 2 ? 2.6 : 5.6, 0.42, i === 2, M4(0, 0, (i - 1.5) * 2.7)));
  for (let i = 0; i < 3; i++) {
    a.push(cut(1.1, 0.5, 1.34, COURSE, PALE, M4(0, 6.5, -4.6 + i * 1.36), seed + 20 + i));
    a.push(cut(1.2, 0.72, 1.34, FRIEZE, MARBLE, M4(0, 7.1, -4.6 + i * 1.36), seed + 24 + i));
  }
  a.push(cut(1.4, 0.3, 4.3, COURSE, PALE, M4(0, 7.6, -3.25), seed + 30));
  a.push(cut(1.1, 0.7, 1.3, FRIEZE, MARBLE, M4(1.2, 0.1, 1.6, 0.3, 0.5, 0.2), seed + 31));
  a.push(...weed(q, 16, 0.5, 7.4, -3.2, 0.5, 4, 1.5));
  return merge(a);
}
/* a tower of the palace, up to its windows in the sea, leaning a little. Its dome is bronze gone green */
function tower(seed, h, r) {
  const q = seeded(seed * 43 + 5),
    a = [],
    n = 10;
  for (let j = 0; j < 4; j++) {
    const y = (j / 4) * h,
      R = r * (1 - j * 0.045);
    a.push(part(new THREE.CylinderGeometry(R * 0.96, R, h / 4 - 0.2, n * 2, 1, true), j % 2 ? MARBLE : PALE, M4(0, y + h / 8, 0), 0, 2.4));
    a.push(part(new THREE.TorusGeometry(R * 1.01, 0.2, 4, n * 2).rotateX(Math.PI / 2), PALE, M4(0, y + h / 4, 0)));
    /* dark windows with a pointed head, and in a few of them light */
    for (let i = 0; i < 5; i++) {
      const t = (i / 5) * 6.283 + j * 0.6,
        lit = q() < 0.22;
      a.push(
        part(
          new THREE.CylinderGeometry(0.42, 0.42, 0.3, 3, 1)
            .rotateX(Math.PI / 2)
            .rotateZ(Math.PI)
            .scale(1, 1.1, 1),
          lit ? 0x7fffe0 : 0x12302e,
          M4(Math.cos(t) * R * 0.97, y + h * 0.17, Math.sin(t) * R * 0.97, 0, Math.PI / 2 - t),
          lit ? 1.5 : 0
        ),
        part(
          new THREE.BoxGeometry(0.72, h * 0.1, 0.3),
          lit ? 0x7fffe0 : 0x12302e,
          M4(Math.cos(t) * R * 0.97, y + h * 0.115, Math.sin(t) * R * 0.97, 0, Math.PI / 2 - t),
          lit ? 1.5 : 0
        )
      );
    }
  }
  /* an open gallery with a bell, then the dome */
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * 6.283;
    a.push(part(cyl(0.16, 0.18, 2.4, 7), PALE, M4(Math.cos(t) * r * 0.74, h + 1.2, Math.sin(t) * r * 0.74)));
  }
  a.push(
    part(
      lathe(
        [
          [0.05, 1.5],
          [0.35, 1.4],
          [0.5, 0.9],
          [0.62, 0.35],
          [0.85, 0]
        ],
        14
      ),
      GOLD,
      M4(0, h + 0.7, 0),
      0.15
    )
  );
  a.push(part(cyl(r * 0.92, r * 0.92, 0.35, n * 2), PALE, M4(0, h + 2.55, 0)));
  const dome = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    dome.push([
      Math.max(0.02, r * 0.86 * Math.sin(Math.PI * (0.36 + 0.64 * t)) ** 0.8 * (1 + 0.22 * Math.sin(t * 3.1))),
      h + 2.7 + t * r * 2.1
    ]);
  }
  a.push(part(lathe(dome, n * 2), BRONZE, null, 0, 3));
  for (let i = 0; i < 10; i++) {
    const t = (i / 10) * 6.283,
      c = new THREE.CatmullRomCurve3(
        dome.filter((_, j) => j % 3 === 0).map(([x, y]) => V(Math.cos(t) * x * 1.015, y, Math.sin(t) * x * 1.015))
      );
    a.push(part(new THREE.TubeGeometry(c, 9, 0.07, 4), 0x467a6c));
  }
  a.push(part(cyl(0.03, 0.07, 2.4, 6), GOLD, M4(0, h + 2.7 + r * 2.1 + 1, 0), 0.3));
  a.push(part(new THREE.SphereGeometry(0.24, 10, 8), GOLD, M4(0, h + 2.7 + r * 2.1 + 0.5, 0), 0.3));
  a.push(...weed(q, 26, 0, h * 0.13, 0, r * 2, r * 2, 2.6));
  return merge(a).applyMatrix4(M4(0, 0, 0, 0.05, 0, 0.09));
}
/* a dome that went down with everything under it */
const sunken = (seed) => {
  const q = seeded(seed * 7 + 2),
    R = 6.4,
    a = [part(new THREE.SphereGeometry(R, 30, 12, 0, 6.2832, 0, 1.35), BRONZE, M4(0, -2.3, 0), 0, 4)];
  for (let i = 0; i < 14; i++) {
    const t = (i / 14) * 6.283,
      c = new THREE.CatmullRomCurve3(
        Array.from({ length: 6 }, (_, j) =>
          V(
            Math.cos(t) * Math.sin(0.08 + j * 0.25) * R * 1.01,
            Math.cos(0.08 + j * 0.25) * R * 1.01 - 2.3,
            Math.sin(t) * Math.sin(0.08 + j * 0.25) * R * 1.01
          )
        )
      );
    a.push(part(new THREE.TubeGeometry(c, 12, 0.1, 4), 0x467a6c));
  }
  for (let i = 0; i < 6; i++) a.push(part(cyl(0.13, 0.15, 1.7, 7), PALE, M4(Math.cos(i * 1.05) * 0.95, 4.7, Math.sin(i * 1.05) * 0.95)));
  a.push(
    part(
      lathe(
        [
          [1.25, 0],
          [1.2, 0.35],
          [0.75, 0.95],
          [0.16, 1.5],
          [0.03, 2.3]
        ],
        16
      ),
      BRONZE,
      M4(0, 5.5, 0),
      0,
      2
    )
  );
  a.push(...weed(q, 20, 0, 1, 0, 11, 11, 1.6));
  return merge(a).applyMatrix4(M4(0, 0, 0, -0.16, 0, 0.2));
};
/* a branching coral: fans, antlers and brains */
function coral(seed) {
  const q = seeded(seed * 59 + 3),
    a = [],
    C = [0xff7a5a, 0xffb04a, 0xe85a8a, 0xc86ad0, 0xffe0b0][seed % 5];
  for (let i = 0; i < 7; i++) {
    const t = q() * 6.283,
      h = 0.7 + q() * 1.3,
      b = V(Math.cos(t) * 0.3, 0, Math.sin(t) * 0.3),
      e = V(Math.cos(t) * (0.5 + q() * 0.7), h, Math.sin(t) * (0.5 + q() * 0.7)),
      m = b
        .clone()
        .lerp(e, 0.5)
        .add(V(0, 0.15, 0));
    a.push(
      part(
        horn([b.toArray(), m.toArray(), e.toArray()], (u) => 0.11 * (1.1 - u * 0.6), 5, 5, 1),
        C,
        null,
        0.06
      )
    );
    for (let j = 0; j < 3; j++) {
      const s = m.clone().lerp(e, j / 3),
        u = V(s.x + (q() - 0.5) * 0.8, s.y + 0.25 + q() * 0.4, s.z + (q() - 0.5) * 0.8);
      a.push(
        part(
          horn([s.toArray(), s.clone().lerp(u, 0.5).toArray(), u.toArray()], (k) => 0.065 * (1.1 - k * 0.5), 3, 4, 1),
          C,
          null,
          0.1
        )
      );
      a.push(part(new THREE.OctahedronGeometry(0.066, 0), 0xfff0e0, M4(u.x, u.y, u.z), 0.3));
    }
  }
  for (let i = 0; i < 3; i++)
    a.push(
      part(
        new THREE.SphereGeometry(0.34 + q() * 0.2, 10, 7),
        [0xe0a070, 0x9ad0b0, 0xd87a9a][i],
        M4((q() - 0.5) * 1.8, 0.1, (q() - 0.5) * 1.8, 0, 0, 0, 1, 0.75, 1),
        0.04
      )
    );
  return merge(a);
}
/* the edge of the high road: bollards, a bronze chain, shells on them */
function kerb(seed) {
  const q = seeded(seed * 5 + 8),
    a = [
      part(cyl(0.2, 0.27, 0.95, 8), MARBLE, M4(0, 0.42, -2), 0, 1, true),
      part(new THREE.SphereGeometry(0.25, 10, 7), BRONZE, M4(0, 1.02, -2)),
      cut(0.5, 0.3, 4, COURSE, DIM, M4(0.02, 0.02, 0), seed)
    ];
  for (let i = 0; i < 15; i++) {
    const t = i / 15;
    a.push(
      part(
        new THREE.TorusGeometry(0.075, 0.024, 3, 6),
        BRONZE,
        M4(0, 0.82 - Math.sin(t * Math.PI) * 0.36, -2 + t * 4, i % 2 ? 0.8 : 0, i % 2 ? 0 : 1.57)
      )
    );
  }
  for (let i = 0; i < 9; i++)
    a.push(
      part(
        new THREE.SphereGeometry(0.07 + q() * 0.06, 5, 3),
        q() < 0.5 ? 0xe8e0d0 : 0xd8a890,
        M4((q() - 0.5) * 0.5, 0.18, (q() - 0.5) * 3.8, 0, 0, 0, 1, 0.6, 1)
      )
    );
  a.push(...weed(q, 7, 0.24, 0.2, 0, 0.06, 3.6, 0.5));
  return merge(a);
}
const rubble = (seed) => {
  const q = seeded(seed * 3 + 11);
  return merge([
    ...Array.from({ length: 4 }, (_, i) =>
      cut(
        0.8 + q() * 0.6,
        0.6,
        0.8 + q() * 0.5,
        [ROSE, PLAIN, FRIEZE, STAR][i],
        i % 2 ? MARBLE : DIM,
        M4((q() - 0.5) * 3, 0.1, (q() - 0.5) * 3, q() * 0.5, q() * 3, q() * 0.5),
        seed + i
      )
    ),
    fluted(0.42, 1.7, MARBLE, M4(0.5, 0.3, -1, 0, 0.7, 1.5), 12),
    ...weed(q, 9, 0, 0.55, 0, 2.6, 2.6, 0.6)
  ]);
};
/* little lights that live in the shallows */
const anemone = (seed) => {
  const q = seeded(seed * 19);
  return merge(
    Array.from({ length: 16 }, (_, i) => {
      const t = i * 2.4,
        r = 0.05 + q() * 0.22,
        h = 0.3 + q() * 0.3;
      return [
        part(cone(0.03, h, 4), 0x2a7a78, M4(Math.cos(t) * r, h / 2, Math.sin(t) * r, Math.sin(t) * 0.4, 0, -Math.cos(t) * 0.4)),
        part(new THREE.SphereGeometry(0.04, 5, 4), 0x7fffe6, M4(Math.cos(t) * (r + h * 0.36), h * 0.96, Math.sin(t) * (r + h * 0.36)), 1.9)
      ];
    }).flat()
  );
};
const stone = { tex: 'r_carve', base: 0xa89f80 };
export function layers() {
  return [
    {
      geo: tower(2001, 17, 2.7),
      ...stone,
      step: 12,
      tall: 2,
      x: [13, 46],
      pw: 1.5,
      k: [0.75, 1.5],
      reach: 235,
      cast: true,
      y: -2.2,
      mat: { glowK: 1.3 }
    },
    { geo: sunken(2002), ...stone, step: 47, x: [20, 52], k: [0.8, 1.5], reach: 225, y: -1.6 },
    { geo: colonnade(2003), ...stone, step: 15, x: [8.4, 12.5], k: [0.85, 1.15], reach: 205, cast: true, low: 0.3, square: 0.1 },
    {
      geo: merge(column(2010, 6.2, 0.52, false)),
      ...stone,
      step: 11,
      x: [13, 34],
      k: [0.8, 1.3],
      reach: 180,
      cast: true,
      y: -1.9,
      square: 0.4
    },
    {
      geo: merge(column(2011, 2.9, 0.5, true)),
      ...stone,
      step: 8,
      x: [6.9, 20],
      k: [0.7, 1.2],
      reach: 140,
      cast: true,
      low: 0.4,
      square: 0.6
    },
    { geo: kerb(2012), ...stone, step: 4.1, x: [4.95, 5.0], k: [1, 1], reach: 120, cast: true, low: 0.05, square: 0.012, miss: 0.24 },
    { geo: rubble(2013), ...stone, step: 7, x: [6.2, 12], k: [0.7, 1.3], reach: 105, cast: true, low: 0.15 },
    { geo: coral(2014), tex: null, step: 3.4, x: [5.9, 15], pw: 1.3, k: [0.6, 1.3], reach: 88, low: 0.1, mat: { rough: 0.8 } },
    { geo: coral(2015), tex: null, step: 4.3, x: [6.4, 19], pw: 1.3, k: [0.55, 1.15], reach: 82, low: 0.1, mat: { rough: 0.8 } },
    { geo: anemone(2016), tex: null, step: 2.9, x: [5.3, 13], k: [0.9, 1.9], reach: 58, mat: { glowK: 1.4 } },
    {
      geo: clump(2017, 1.5, 0.9, 'reed', 0x143a30, [0x3a7a56, 0x4f9468, 0x2f6a50], { n: 4, spread: 1.2 }),
      flora: true,
      step: 0.75,
      x: [5.3, 24],
      pw: 1.4,
      k: [0.6, 1.3],
      reach: 62,
      sway: '0.28'
    },
    {
      geo: clump(2018, 0.3, 0.55, 'grass', 0x1f4a3a, [0x4a8a64, 0x62a478], { n: 3, spread: 0.8 }),
      flora: true,
      step: 0.7,
      x: [3.9, 5.5],
      k: [0.5, 1.1],
      reach: 42,
      sway: '0.35'
    },
    { geo: pebbles(2019, 0xd8dccf), tex: 'r_ruin', base: 0xc8ccbc, step: 2.6, x: [3.9, 6], k: [0.6, 1.3], reach: 46 }
  ];
}

/* ---- on the trail ---- */
export function obstacle(type, wide) {
  const w = wide ? 7.6 : 2.2,
    q = seeded(type.length * 7 + (wide ? 5 : 2) + 2100),
    a = [];
  if (type === 'low') {
    /* a fluted column on its side */
    const n = wide ? 3 : 1;
    for (let i = 0; i < n; i++)
      a.push(
        fluted(
          0.37,
          w / n - 0.06,
          i % 2 ? MARBLE : PALE,
          M4(((i + 0.5) / n - 0.5) * w, 0.36, (q() - 0.5) * 0.12, 0, (q() - 0.5) * 0.05, Math.PI / 2),
          14
        )
      );
    for (let i = 0; i < Math.round(w * 2); i++)
      a.push(
        part(
          new THREE.SphereGeometry(0.06 + q() * 0.07, 6, 5),
          q() < 0.5 ? 0xff8a5a : 0xe8e0d0,
          M4((q() - 0.5) * w * 0.94, 0.62, (q() - 0.5) * 0.4, 0, 0, 0, 1, 0.7, 1),
          0.05
        )
      );
    a.push(...weed(q, Math.round(w * 2.4), 0, 0.72, 0.34, w * 0.94, 0.08, 0.5));
    return merge(a);
  }
  if (type === 'block') {
    /* a plinth and the urn that stood on it, with coral in its mouth */
    a.push(
      cut(1.95, 0.55, 1.5, COURSE, DIM, M4(0, 0.25, 0), 2110),
      cut(1.5, 0.95, 1.2, ROSE, PALE, M4(0, 1, 0, 0, 0.04), 2111),
      cut(1.75, 0.26, 1.4, COURSE, MARBLE, M4(0, 1.6, 0), 2112)
    );
    a.push(
      part(
        lathe(
          [
            [0.3, 0],
            [0.24, 0.16],
            [0.62, 0.55],
            [0.7, 0.85],
            [0.44, 1.15],
            [0.56, 1.3]
          ],
          18
        ),
        BRONZE,
        M4(0.02, 1.72, 0, 0, 0, 0.05),
        0,
        2
      )
    );
    for (let i = 0; i < 6; i++) {
      const t = i * 1.05;
      a.push(
        part(
          horn(
            [
              [0, 2.9, 0],
              [Math.cos(t) * 0.25, 3.25, Math.sin(t) * 0.25],
              [Math.cos(t) * 0.6, 3.4 + (i % 2) * 0.25, Math.sin(t) * 0.6]
            ],
            (u) => 0.08 * (1.1 - u * u * 0.95),
            4,
            5,
            1
          ),
          0xff7a5a,
          null,
          0.1
        )
      );
    }
    a.push(...weed(q, 9, 0, 1.55, 0.6, 1.5, 0.1, 0.8));
    return merge(a);
  }
  /* over: a length of architrave on two stumps, hung with weed */
  const sx = w / 2 - 0.22,
    n = Math.max(2, Math.round(w / 1.3));
  for (const k of [-1, 1])
    a.push(
      fluted(0.24, 1.75, MARBLE, M4(k * sx, 0.85, 0), 12),
      part(cyl(0.38, 0.42, 0.22, 12), PALE, M4(k * sx, 0.08, 0), 0, 1, true),
      part(cyl(0.42, 0.3, 0.16, 12), PALE, M4(k * sx, 1.72, 0), 0, 1, true)
    );
  for (let i = 0; i < n; i++)
    a.push(cut((w + 0.4) / n - 0.03, 0.6, 0.78, FRIEZE, i % 2 ? MARBLE : PALE, M4(((i + 0.5) / n - 0.5) * (w + 0.4), 2.1, 0), 2120 + i));
  for (let i = 0; i < Math.round(w * 3); i++) {
    const l = 0.12 + q() * 0.22;
    a.push(
      part(
        cone(0.06, l, 4).rotateX(Math.PI),
        new THREE.Color(WEED).multiplyScalar(0.8 + q() * 0.6),
        M4((q() - 0.5) * (w - 0.5), 1.8 - l / 2, (q() - 0.5) * 0.6)
      )
    );
  }
  return merge(a);
}
export const pillar = () =>
  merge([
    fluted(0.44, 3.1, MARBLE, M4(0, 1.9, 0), 14),
    part(cyl(0.62, 0.66, 0.34, 16), PALE, M4(0, 0.16, 0), 0, 1, true),
    part(
      lathe(
        [
          [0.4, 0],
          [0.5, 0.14],
          [0.72, 0.34],
          [0.72, 0.46],
          [0.001, 0.46]
        ],
        16
      ),
      PALE,
      M4(0, 3.44, 0)
    ),
    ...weed(seeded(2130), 8, 0, 3.5, 0.3, 1, 0.5, 0.8)
  ]);
export const drop = () =>
  merge([
    cut(1.45, 1.1, 1.45, ROSE, PALE, M4(0, 0.72, 0, 0.1, 0.3, 0.12), 2140),
    fluted(0.3, 1, MARBLE, M4(0.72, 0.35, 0.55, 0.4, 1, 1.2), 12),
    ...weed(seeded(2141), 7, 0, 1.3, 0.4, 1.2, 0.8, 0.5)
  ]);
/* the sea gate: two columns on each side, a pointed arch of carved stone, a bronze shell above it */
export function arch() {
  const a = [],
    q = seeded(2150);
  for (const k of [-1, 1]) {
    a.push(cut(4, 1.4, 3, COURSE, DIM, M4(k * 8.2, -0.5, 0), 2151 + k));
    a.push(...column(2153 + k, 6, 0.6, false, M4(k * 7.1, 0.1, 0.5)), ...column(2156 + k, 6, 0.6, false, M4(k * 9.3, 0.1, 0.5)));
    a.push(cut(4.1, 0.9, 2.4, FRIEZE, PALE, M4(k * 8.2, 7.7, 0), 2160 + k));
  }
  a.push(...vault(2165, 6, 8, 1.4, 1.9, 0, 1, ROSE), ...vault(2166, 7.5, 8.1, 0.6, 2.2, 0, 1, FRIEZE));
  for (let i = 0; i < 9; i++) {
    const t = -1.15 + (i / 8) * 2.3;
    a.push(part(cone(0.5, 3.4, 5).scale(1, 1, 0.35), BRONZE, M4(Math.sin(t) * 1.7, 16.1 + Math.cos(t) * 1.7, 0.2, 0, 0, -t)));
  }
  a.push(...weed(q, 34, 0, 8.4, 0.6, 17, 1.6, 2.2));
  return merge(a);
}
