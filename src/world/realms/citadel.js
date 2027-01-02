import * as THREE from 'three';
import { seeded } from '../../core/helpers.js';
import { bush, clump } from '../../render/flora.js';
import { M4, cone, cyl, lathe, merge, part, rock } from '../../render/geometry.js';
import { pebbles } from '../heaps.js';
import { COURSE, FRIEZE, PLAIN, ROSE, STAR, arch as vault, cut } from '../jungle.js';

/* The Forgotten Citadel: the avenue of a fortress that nobody took and nobody left. Walls on both sides, kings in stone along
   the way, and fire bowls that burn although there is no one to fill them. */
const SAND = 0xa89f80, // the stone of the carved picture as it is; the land's tint warms it
  LIGHT = 0xbcb294,
  DARK = 0x857c62,
  IRON = 0x3a3634,
  CLOTH = 0x9c2a24,
  GOLD = 0xd8a040;
const box = (w, h, d, c, m, g = 0) => part(new THREE.BoxGeometry(w, h, d), c, m, g, 1, true);
/* cloth that hangs, heavier at the foot, torn along it */
function banner(w, h, at, q) {
  const g = new THREE.PlaneGeometry(w, h, 4, 8).translate(0, -h / 2, 0),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = -p.getY(i) / h;
    p.setZ(i, Math.sin(p.getX(i) * 4 + t * 3) * 0.09 * t);
    if (t > 0.98) p.setY(i, p.getY(i) + q() * h * 0.16);
  }
  g.computeVertexNormals();
  return [
    part(g, CLOTH, at, 0.05),
    part(new THREE.RingGeometry(w * 0.2, w * 0.27, 24), GOLD, at.clone().multiply(M4(0, -h * 0.36, 0.1)), 0.25),
    part(new THREE.CircleGeometry(w * 0.1, 12), GOLD, at.clone().multiply(M4(0, -h * 0.36, 0.1)), 0.25)
  ];
}
/* sixteen metres of curtain wall. Courses below, a walk with battlements above; `gap` leaves a breach */
function wall(seed, gap) {
  const q = seeded(seed * 37 + 1),
    a = [],
    H = 8.4;
  for (let i = 0; i < 4; i++) {
    const z = -6 + i * 4,
      h = gap && i === 2 ? 3.1 : gap && i === 1 ? 6.4 : H;
    a.push(cut(1.9, h / 2, 4.04, PLAIN, i % 2 ? SAND : LIGHT, M4(0, h * 0.25, z), seed + i));
    a.push(cut(1.9, h / 2, 4.04, COURSE, i % 2 ? LIGHT : SAND, M4(0, h * 0.75, z), seed + 5 + i));
    if (h === H) {
      a.push(cut(2.3, 0.5, 4.04, FRIEZE, LIGHT, M4(-0.1, H + 0.2, z), seed + 10 + i));
      for (let k = 0; k < 2; k++)
        if (q() > 0.14) a.push(cut(0.8, 1.3, 1.2, PLAIN, SAND, M4(-0.75, H + 1.1, z - 1 + k * 2), seed + 20 + i * 2 + k));
      a.push(box(0.1, 1.5, 0.22, 0x1c1610, M4(-0.96, 5.2, z)));
    }
  }
  for (const z of [-7.8, 0]) a.push(cut(1.1, H * 0.8, 1.3, STAR, DARK, M4(-1.2, H * 0.4, z, 0, 0, -0.03), seed + 30 + z));
  if (gap)
    for (let i = 0; i < 7; i++) {
      const k = 0.7 + q() * 0.7;
      a.push(
        cut(
          k,
          k * 0.8,
          k,
          [PLAIN, ROSE, COURSE][i % 3],
          i % 2 ? SAND : DARK,
          M4(-1.6 - q() * 1.8, k * 0.3, 1 + (q() - 0.5) * 5, q() * 0.6, q() * 3, q() * 0.6),
          seed + 40 + i
        )
      );
    }
  else a.push(...banner(1.7, 4.4, M4(-1.02, 7.6, 4, 0, -Math.PI / 2), q));
  return merge(a);
}
/* a round tower at the wall, its roof half gone */
function tower(seed) {
  const a = [],
    q = seeded(seed * 13 + 2);
  for (let j = 0; j < 4; j++) {
    a.push(
      part(new THREE.CylinderGeometry(3.5 - j * 0.12, 3.6 - j * 0.12, 4.1, 20, 1, true), j % 2 ? SAND : LIGHT, M4(0, 2 + j * 4, 0), 0, 3)
    );
    a.push(part(new THREE.TorusGeometry(3.55 - j * 0.12, 0.17, 5, 22).rotateX(Math.PI / 2), LIGHT, M4(0, 4.05 + j * 4, 0)));
  }
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * 6.283;
    a.push(box(1.1, 1.4, 0.6, SAND, M4(Math.cos(t) * 3.5, 16.9, Math.sin(t) * 3.5, 0, Math.PI / 2 - t)));
  }
  a.push(part(cyl(3.6, 3.2, 0.7, 20), LIGHT, M4(0, 16, 0), 0, 2));
  a.push(part(new THREE.ConeGeometry(3, 4.6, 18, 3, true, 0, 4.6), 0x6a4434, M4(0, 19.4, 0), 0, 3));
  for (let i = 0; i < 9; i++)
    a.push(
      part(
        cyl(0.06, 0.06, 5, 5),
        0x4a3424,
        M4(Math.cos(i * 0.7) * 1.45, 19.4, Math.sin(i * 0.7) * 1.45, 0.5 * Math.sin(i * 0.7) * -1, 0, 0.5 * Math.cos(i * 0.7))
      )
    );
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 4; i++)
      a.push(
        box(
          0.4,
          1.4,
          0.3,
          0x1c1610,
          M4(Math.cos(i * 1.57 + j) * 3.5, 4.4 + j * 4, Math.sin(i * 1.57 + j) * 3.5, 0, Math.PI / 2 - i * 1.57 - j)
        )
      );
  a.push(
    ...banner(2, 6, M4(0, 14, 3.62), q),
    ...banner(2, 6, M4(3.62, 14, 0, 0, Math.PI / 2), q),
    ...banner(2, 6, M4(-3.62, 14, 0, 0, -Math.PI / 2), q)
  );
  return merge(a);
}
/* a king in stone, twice as tall as a house door: both hands on the sword that stands before him */
export function king(seed, whole = true) {
  const a = [
    cut(2.3, 0.7, 2.3, COURSE, DARK, M4(0, 0.25, 0), seed),
    cut(1.9, 1, 1.9, ROSE, LIGHT, M4(0, 1.05, 0), seed + 1),
    /* the robe, its folds cut deep */
    part(
      lathe(
        [
          [0.95, 0],
          [0.86, 0.4],
          [0.68, 1.5],
          [0.56, 2.3],
          [0.62, 2.7],
          [0.72, 3.1],
          [0.6, 3.45]
        ],
        22
      ),
      SAND,
      M4(0, 1.55, 0),
      0,
      3
    ),
    ...Array.from({ length: 13 }, (_, i) => {
      const t = -1.5 + i * 0.25;
      return part(
        cyl(0.035, 0.075, 2.1, 4),
        LIGHT,
        M4(Math.sin(t) * 0.78, 2.5, Math.cos(t) * 0.78, -0.13 * Math.cos(t), 0, 0.13 * Math.sin(t))
      );
    }),
    box(1.9, 0.55, 0.85, SAND, M4(0, 4.72, 0))
  ];
  for (const k of [-1, 1]) {
    a.push(part(new THREE.SphereGeometry(0.42, 12, 9), LIGHT, M4(k * 0.92, 4.75, 0, 0, 0, 0, 1, 0.9, 1)));
    a.push(part(cyl(0.2, 0.27, 1.35, 9), SAND, M4(k * 0.9, 4.1, 0.24, -0.45, 0, k * 0.1)));
    a.push(part(cyl(0.16, 0.2, 1.1, 9), SAND, M4(k * 0.52, 3.7, 0.72, -0.5, 0, k * -0.95)));
  }
  a.push(part(new THREE.SphereGeometry(0.24, 10, 8), LIGHT, M4(0, 3.62, 1.02)));
  a.push(
    box(0.2, 2.3, 0.09, LIGHT, M4(0, 2.45, 1.04)),
    box(0.86, 0.13, 0.17, DARK, M4(0, 3.4, 1.04)),
    part(new THREE.SphereGeometry(0.12, 8, 6), GOLD, M4(0, 3.95, 1.04), 0.2)
  );
  if (whole) {
    a.push(part(new THREE.SphereGeometry(0.43, 16, 12), SAND, M4(0, 5.5, 0.05, 0, 0, 0, 0.92, 1.15, 1)));
    /* helmet: a ridge, cheek pieces, and nothing to be seen behind the slit */
    a.push(
      part(
        lathe(
          [
            [0.5, 0],
            [0.5, 0.25],
            [0.4, 0.55],
            [0.16, 0.8],
            [0.03, 1.05]
          ],
          16
        ),
        LIGHT,
        M4(0, 5.5, 0.03)
      )
    );
    a.push(
      box(0.14, 0.5, 0.14, LIGHT, M4(0, 5.4, 0.48)),
      ...[-1, 1].map((k) => box(0.2, 0.52, 0.16, LIGHT, M4(k * 0.3, 5.26, 0.36, 0, k * 0.5)))
    );
    a.push(...[-1, 1].map((k) => box(0.17, 0.05, 0.06, 0xffc860, M4(k * 0.16, 5.53, 0.45), 1.6)));
    for (let i = 0; i < 7; i++) a.push(part(cone(0.07, 0.4, 4), GOLD, M4(Math.cos(i * 0.9) * 0.45, 5.95, Math.sin(i * 0.9) * 0.45), 0.25));
  } else a.push(part(rock(0.34, 0.28, seed + 9, 0), SAND, M4(0, 5.05, 0)));
  return merge(a);
}
/* a fire bowl on three legs */
function brazier() {
  const a = [
    part(
      lathe(
        [
          [0.05, 0],
          [0.34, 0.06],
          [0.52, 0.28],
          [0.56, 0.4],
          [0.48, 0.38],
          [0.3, 0.2]
        ],
        18
      ),
      IRON,
      M4(0, 1.25, 0)
    )
  ];
  for (let i = 0; i < 3; i++) {
    const t = i * 2.094;
    a.push(
      part(cyl(0.03, 0.05, 1.45, 6), IRON, M4(Math.cos(t) * 0.34, 0.66, Math.sin(t) * 0.34, Math.sin(t) * 0.22, 0, -Math.cos(t) * 0.22))
    );
  }
  a.push(part(new THREE.SphereGeometry(0.42, 12, 6), 0xff6a1c, M4(0, 1.58, 0, 0, 0, 0, 1, 0.3, 1), 2.2));
  /* the flame stands still in the model; the heat above it does not (world/life of the land: embers) */
  for (let i = 0; i < 6; i++)
    a.push(
      part(
        cone(0.13 - (i % 3) * 0.02, 0.62 + (i % 2) * 0.34, 6),
        i % 2 ? 0xffb03a : 0xff7a1c,
        M4(Math.cos(i * 1.05) * 0.17, 1.9 + (i % 2) * 0.1, Math.sin(i * 1.05) * 0.17, Math.sin(i) * 0.12, 0, Math.cos(i) * 0.12),
        2.6
      )
    );
  return merge(a);
}
const rubble = (seed) => {
  const q = seeded(seed * 3 + 1);
  return merge([
    ...Array.from({ length: 5 }, (_, i) => {
      const k = 0.5 + q() * 0.7;
      return cut(
        k,
        k * 0.75,
        k,
        [ROSE, PLAIN, FRIEZE, STAR, COURSE][i],
        i % 2 ? SAND : DARK,
        M4((q() - 0.5) * 3, k * 0.2, (q() - 0.5) * 3, q() * 0.6, q() * 3, q() * 0.6),
        seed + i
      );
    }),
    part(cyl(0.05, 0.05, 2.3, 6), 0x5a4230, M4(0.3, 0.5, 0.2, 0.3, 0, 1.2)),
    part(new THREE.CircleGeometry(0.52, 18), CLOTH, M4(-0.8, 0.5, 0.8, -0.7, 0.4)),
    part(new THREE.TorusGeometry(0.52, 0.05, 6, 20), GOLD, M4(-0.8, 0.5, 0.8, -0.7, 0.4), 0.15)
  ]);
};
const stone = { tex: 'r_carve', base: SAND, mat: { tint: 0xffe6c4, side: THREE.DoubleSide, glowK: 1.1 } };
export function layers() {
  return [
    { geo: wall(2401, false), ...stone, step: 8.05, x: [13.2, 13.2], k: [1, 1], reach: 235, kerb: true, cast: true, slot: 0 },
    { geo: tower(2402), ...stone, step: 41, x: [17.4, 18.4], k: [0.95, 1.25], reach: 235, low: 0.6, cast: true, square: 0.01 },
    {
      geo: king(2403).applyMatrix4(M4(0, 0, 0, 0, Math.PI / 2)),
      ...stone,
      step: 14,
      x: [7.5, 7.7],
      k: [1, 1.12],
      reach: 190,
      cast: true,
      low: 0.1,
      square: 0.03,
      turn: 1,
      miss: 0.26
    },
    {
      geo: king(2404, false).applyMatrix4(M4(0, 0, 0, 0, Math.PI / 2)),
      ...stone,
      step: 37,
      x: [9.6, 10.6],
      k: [0.9, 1],
      reach: 150,
      cast: true,
      low: 0.5,
      square: 0.5,
      turn: 1
    },
    { geo: brazier(), tex: null, step: 18, x: [5.5, 5.7], k: [1, 1.1], reach: 130, cast: true, low: 0.03, mat: { glowK: 1.5, rough: 0.7 } },
    { geo: rubble(2406), ...stone, step: 6, x: [6.1, 12], k: [0.6, 1.3], reach: 110, cast: true, low: 0.12 },
    {
      geo: bush(2407, 1, { n: 7, dark: 0x3c3a1c, light: 0x9a9448 }),
      flora: true,
      step: 4.2,
      x: [6, 12.2],
      k: [0.5, 1.3],
      reach: 84,
      sway: '0.06'
    },
    {
      geo: clump(2408, 0.5, 0.8, 'grass', 0x5a4c26, [0xc0a862, 0xa8984e, 0xd0b874], { n: 4, spread: 1 }),
      flora: true,
      step: 0.55,
      x: [4.4, 12],
      pw: 1.2,
      k: [0.5, 1.25],
      reach: 46,
      sway: '0.3'
    },
    { geo: pebbles(2409, 0xc4ae88), tex: 'r_ruin', base: 0xc4b894, step: 1.3, x: [3.9, 9], pw: 1.4, k: [0.6, 1.7], reach: 54 }
  ];
}

/* ---- on the trail ---- */
export function obstacle(type, wide) {
  const w = wide ? 7.6 : 2.2,
    q = seeded(type.length * 7 + (wide ? 5 : 2) + 2500),
    a = [];
  if (type === 'low') {
    /* a fallen cornice */
    const n = Math.round(w / 1.25);
    for (let i = 0; i < n; i++)
      a.push(
        cut(
          w / n - 0.03,
          0.7,
          0.74,
          FRIEZE,
          i % 2 ? SAND : LIGHT,
          M4(((i + 0.5) / n - 0.5) * w, 0.35, (q() - 0.5) * 0.1, 0, (q() - 0.5) * 0.06),
          2510 + i
        )
      );
    for (let i = 0; i < w; i++) a.push(part(rock(0.15 + q() * 0.08, 0.24, 2515 + i, 0), DARK, M4((q() - 0.5) * w, 0.07, 0.48)));
    return merge(a);
  }
  if (type === 'block')
    /* the upper half of a king */
    return merge([
      cut(1.95, 0.6, 1.5, COURSE, DARK, M4(0, 0.28, 0), 2520),
      part(
        lathe(
          [
            [0.84, 0],
            [0.7, 0.6],
            [0.78, 1.1],
            [0.62, 1.45]
          ],
          20
        ),
        SAND,
        M4(0, 0.55, 0),
        0,
        3
      ),
      box(1.85, 0.5, 0.8, SAND, M4(0, 1.8, 0)),
      ...[-1, 1].map((k) => part(new THREE.SphereGeometry(0.4, 12, 9), LIGHT, M4(k * 0.86, 1.82, 0, 0, 0, 0, 1, 0.9, 1))),
      part(new THREE.SphereGeometry(0.42, 16, 12), SAND, M4(0, 2.55, 0.05, 0, 0, 0, 0.92, 1.12, 1)),
      part(
        lathe(
          [
            [0.5, 0],
            [0.5, 0.25],
            [0.4, 0.52],
            [0.14, 0.72],
            [0.02, 0.9]
          ],
          16
        ),
        LIGHT,
        M4(0, 2.55, 0.03)
      ),
      box(0.13, 0.48, 0.14, LIGHT, M4(0, 2.45, 0.47)),
      ...[-1, 1].map((k) => box(0.17, 0.05, 0.06, 0xffa040, M4(k * 0.16, 2.58, 0.45), 1.8))
    ]);
  /* over: a portcullis that stuck half way */
  const sx = w / 2 - 0.16,
    bars = Math.round(w / 0.42);
  for (const k of [-1, 1]) a.push(cut(0.46, 3.2, 0.6, STAR, SAND, M4(k * sx, 1.55, 0), 2530 + k));
  a.push(cut(w + 0.5, 0.5, 0.74, FRIEZE, LIGHT, M4(0, 3.2, 0), 2533));
  for (let i = 0; i <= bars; i++) {
    const x = (i / bars - 0.5) * (w - 0.7);
    a.push(box(0.09, 1.3, 0.09, IRON, M4(x, 2.5, 0)), part(cone(0.075, 0.2, 4), 0xff7a3a, M4(x, 1.78, 0, Math.PI), 0.7));
  }
  for (const y of [2.1, 2.6]) a.push(box(w - 0.6, 0.1, 0.12, IRON, M4(0, y, 0)));
  return merge(a);
}
export const pillar = () => {
  const a = [cut(1.1, 0.4, 1.1, COURSE, DARK, M4(0, 0.15, 0), 2540)];
  for (let i = 0; i < 4; i++)
    a.push(cut(0.76, 0.8, 0.76, [STAR, ROSE, STAR, PLAIN][i], i % 2 ? SAND : LIGHT, M4(0, 0.72 + i * 0.8, 0), 2541 + i));
  a.push(cut(1.1, 0.32, 1.1, FRIEZE, LIGHT, M4(0, 3.72, 0), 2546));
  return merge(a);
};
export const drop = () =>
  merge([
    cut(1.5, 1.35, 1.1, PLAIN, LIGHT, M4(0, 0.78, 0, 0.12, 0.3, 0.1), 2550),
    cut(0.6, 0.55, 0.6, COURSE, DARK, M4(0.85, 0.2, 0.5, 0.3, 1, 0.2), 2551)
  ]);
/* the inner gate: two square towers, a deep arch, the portcullis drawn up */
export function arch() {
  const a = [],
    q = seeded(2560);
  for (const k of [-1, 1]) {
    for (let i = 0; i < 5; i++)
      a.push(cut(4.4, 2.9, 4.4, [COURSE, PLAIN, STAR, PLAIN, COURSE][i], i % 2 ? SAND : LIGHT, M4(k * 9, 0.6 + i * 2.9, 0), 2561 + i + k));
    a.push(cut(5, 0.6, 5, FRIEZE, LIGHT, M4(k * 9, 14.9, 0), 2570 + k));
    for (const x of [-1, 1])
      for (const z of [-1, 1]) a.push(cut(1.2, 1.3, 1.2, PLAIN, SAND, M4(k * 9 + x * 1.8, 15.8, z * 1.8), 2572 + x + z * 3));
    a.push(...banner(2.2, 7, M4(k * 9, 12.6, 2.3), q));
  }
  a.push(...vault(2580, 6.4, 6.6, 1.5, 2.6, 0, 1, PLAIN));
  a.push(cut(13.6, 1.1, 2.4, FRIEZE, LIGHT, M4(0, 15, 0), 2581));
  for (let i = 0; i < 15; i++)
    a.push(
      box(0.16, 1.6, 0.16, IRON, M4(-5.6 + i * 0.8, 12.9 - Math.abs(i - 7) * 0.5, 0)),
      part(cone(0.13, 0.5, 4), IRON, M4(-5.6 + i * 0.8, 11.9 - Math.abs(i - 7) * 0.5, 0, Math.PI))
    );
  return merge(a);
}
