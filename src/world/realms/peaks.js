import * as THREE from 'three';
import { seeded } from '../../core/helpers.js';
import { clump } from '../../render/flora.js';
import { M4, cyl, lathe, merge, part, rock } from '../../render/geometry.js';
import { pebbles } from '../heaps.js';
import { hexColumns, horn } from '../models.js';

/* The Thunder Peaks: a ridge walk above the clouds. Needles of black basalt stand out of them as far as the eye reaches; the
   lightning comes up from below. Whoever lived here built for the wind: harps, bells, and shrines with heavy roofs. */
const ROCK = 0x8c8294,
  IRON = 0x3c3a48,
  BRONZE = 0xb07a3c,
  SPARK = 0x8fd8ff,
  WOOD = 0x6a4a38,
  RED = 0xa83a2c;
/* a bundle of six-sided columns, tall in the middle */
function needle(seed, h, r, n) {
  const q = seeded(seed * 47 + 3),
    list = [];
  for (let i = 0; i < n; i++) {
    const t = i * 2.39996,
      d = Math.sqrt(i / n) * r;
    list.push([Math.cos(t) * d, Math.sin(t) * d, h * (1 - 0.72 * (d / r) ** 1.4) * (0.8 + q() * 0.3), (r / Math.sqrt(n)) * 1.16]);
  }
  return hexColumns(list, ROCK);
}
/* a wind harp: two bent horns of bronze, strings that hum, bells under them */
function harp(seed) {
  const a = [part(cyl(0.5, 0.66, 0.5, 8), ROCK, M4(0, 0.2, 0), 0, 1, true)];
  for (const k of [-1, 1])
    a.push(
      part(
        horn(
          [
            [k * 0.15, 0.3, 0],
            [k * 1.25, 1.9, 0],
            [k * 1.35, 3.6, 0],
            [k * 0.75, 4.9, 0]
          ],
          (t) => 0.12 - 0.05 * t,
          14,
          7,
          1
        ),
        BRONZE
      )
    );
  a.push(part(cyl(0.05, 0.05, 2.7, 6).rotateZ(Math.PI / 2), BRONZE, M4(0, 3.9, 0)));
  for (let i = 0; i < 7; i++)
    a.push(part(cyl(0.012, 0.012, 3.1 - Math.abs(i - 3) * 0.36, 4), 0xe8f4ff, M4((i - 3) * 0.3, 2.3 + Math.abs(i - 3) * 0.18, 0), 0.5));
  for (const k of [-1, 1])
    a.push(
      part(
        lathe(
          [
            [0.02, 0.34],
            [0.1, 0.3],
            [0.15, 0.1],
            [0.2, 0]
          ],
          10
        ),
        BRONZE,
        M4(k * 1.05, 3.45, 0),
        0.1
      )
    );
  a.push(part(new THREE.OctahedronGeometry(0.16, 0), SPARK, M4(0, 5.25, 0, 0, 0, 0, 1, 1.5, 1), 2));
  return merge(a);
}
/* a rod that calls the lightning, rings on it, blackened stones at its foot */
function rod(seed) {
  const q = seeded(seed * 11 + 1),
    a = [part(cyl(0.05, 0.13, 7.4, 7), IRON, M4(0, 3.5, 0))];
  for (let i = 0; i < 4; i++)
    a.push(part(new THREE.TorusGeometry(0.34 - i * 0.05, 0.035, 5, 18).rotateX(Math.PI / 2), BRONZE, M4(0, 4.4 + i * 0.6, 0), 0.1));
  a.push(part(new THREE.SphereGeometry(0.17, 10, 8), SPARK, M4(0, 7.35, 0), 2.6));
  for (let i = 0; i < 6; i++)
    a.push(
      part(rock(0.3 + q() * 0.3, 0.26, seed + i, 0), 0x4a4250, M4(Math.cos(i * 1.05) * 0.6, 0.1, Math.sin(i * 1.05) * 0.6, 0, q() * 6))
    );
  /* cloth torn to strips by the wind, all streaming one way */
  for (let i = 0; i < 4; i++)
    a.push(
      part(
        new THREE.PlaneGeometry(1.3 + q(), 0.17, 5, 1).translate(0.8, 0, 0),
        i % 2 ? RED : 0xe8dcc8,
        M4(0, 3.3 + i * 0.27, 0, 0, 0.3 + q() * 0.3, (q() - 0.5) * 0.3),
        0.08
      )
    );
  return merge(a);
}
/* a shrine of three roofs, each smaller than the one below, its eaves turned up */
function shrine(seed) {
  const a = [];
  const roof = (r, y, h) => {
    const g = new THREE.ConeGeometry(r, h, 4, 5).rotateY(Math.PI / 4),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const d = Math.hypot(p.getX(i), p.getZ(i)) / r;
      p.setY(i, p.getY(i) * (1 - 0.2 * d) + Math.max(0, d - 0.55) ** 2 * h * 1.3);
    }
    return part(g, 0x4c3a48, M4(0, y, 0), 0, 3);
  };
  a.push(part(new THREE.BoxGeometry(4.2, 0.9, 4.2), ROCK, M4(0, 0.2, 0), 0, 1, true));
  for (let i = 0; i < 3; i++) {
    const w = 2.5 - i * 0.6,
      y = 0.7 + i * 2.35;
    a.push(part(new THREE.BoxGeometry(w, 1.5, w), i ? 0x8a3a2c : RED, M4(0, y + 0.7, 0), 0, 1, true));
    for (const x of [-1, 1]) for (const z of [-1, 1]) a.push(part(cyl(0.09, 0.1, 1.55, 7), WOOD, M4(x * w * 0.54, y + 0.72, z * w * 0.54)));
    a.push(part(new THREE.BoxGeometry(w * 0.34, 0.9, w * 1.03), 0xffb04a, M4(0, y + 0.66, 0), 1.3));
    a.push(part(new THREE.BoxGeometry(w * 1.03, 0.9, w * 0.3), 0xffb04a, M4(0, y + 0.66, 0), 1.3));
    a.push(roof(w * 1.28, y + 1.95, 1.25));
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        a.push(
          part(
            lathe(
              [
                [0.01, 0.2],
                [0.07, 0.16],
                [0.11, 0]
              ],
              8
            ),
            BRONZE,
            M4(x * w * 0.86, y + 1.36, z * w * 0.86),
            0.15
          )
        );
  }
  a.push(part(cyl(0.03, 0.06, 1.6, 6), BRONZE, M4(0, 8.9, 0), 0.2), part(new THREE.SphereGeometry(0.14, 8, 6), BRONZE, M4(0, 8.5, 0), 0.2));
  return merge(a);
}
/* the nest of something that carries off goats: whole trees woven into a ring, three eggs, a few bones */
function nest(seed) {
  const q = seeded(seed * 71 + 9),
    a = [];
  for (let i = 0; i < 34; i++) {
    const t = (i / 34) * 6.283 + q() * 0.3,
      r = 2.5 + q() * 0.5,
      l = 2 + q() * 1.9;
    a.push(
      part(
        cyl(0.05, 0.12, l, 5).rotateZ(Math.PI / 2),
        new THREE.Color(WOOD).multiplyScalar(0.7 + q() * 0.7),
        M4(Math.cos(t) * r, 0.3 + q() * 1, Math.sin(t) * r, 0, -t + Math.PI / 2 + (q() - 0.5) * 0.7, (q() - 0.5) * 0.5)
      )
    );
  }
  a.push(part(cyl(2.7, 2.2, 0.5, 18), 0x5a4434, M4(0, 0.2, 0)));
  for (let i = 0; i < 3; i++)
    a.push(
      part(
        new THREE.SphereGeometry(0.62, 14, 10),
        0xd8cfe4,
        M4(Math.cos(i * 2.1) * 0.8, 0.95, Math.sin(i * 2.1) * 0.8, 0.3, i, 0.25, 1, 1.35, 1),
        0.05
      )
    );
  for (let i = 0; i < 4; i++)
    a.push(
      part(
        horn(
          [
            [0, 0, 0],
            [0.3, 0.6, 0],
            [0.9, 0.9, 0]
          ],
          (t) => 0.09 * (1.1 - t * 0.7),
          6,
          5,
          1
        ),
        0xe8e0cc,
        M4(2.9 + q(), 0, (q() - 0.5) * 3, 0, q() * 6)
      )
    );
  return merge(a);
}
const stone = { tex: 'r_basalt', base: ROCK };
export function layers(kit, T) {
  return [
    {
      geo: merge(needle(2201, 62, 6.4, 19)),
      ...stone,
      step: 15,
      tall: 8,
      x: [19, 84],
      pw: 1.1,
      k: [0.55, 1.35],
      reach: 235,
      y: -24,
      cast: false
    },
    { geo: merge(needle(2202, 24, 3.2, 14)), ...stone, step: 11, tall: 3, x: [11.5, 26], k: [0.7, 1.3], reach: 200, y: -9.5, cast: true },
    { geo: merge(needle(2203, 4.6, 1.5, 9)), ...stone, step: 7, x: [6.4, 9.5], k: [0.55, 1.25], reach: 140, low: 0.5, cast: true },
    {
      geo: rod(2204),
      tex: null,
      step: 29,
      x: [5.9, 7],
      k: [0.9, 1.2],
      reach: 165,
      low: 0.1,
      cast: true,
      mat: { side: THREE.DoubleSide, glowK: 1.4, rough: 0.8 }
    },
    {
      geo: harp(2205),
      tex: null,
      step: 37,
      x: [5.9, 6.6],
      k: [0.9, 1.15],
      reach: 130,
      low: 0.1,
      cast: true,
      square: 0.5,
      mat: { glowK: 1, rough: 0.55, metal: 0.25 }
    },
    {
      geo: shrine(2206),
      tex: null,
      step: 83,
      x: [9.5, 11],
      k: [0.95, 1.2],
      reach: 205,
      y: -1.1,
      cast: true,
      square: 0.15,
      mat: { glowK: 1.1, rough: 0.9 }
    },
    { geo: nest(2207), tex: null, step: 119, x: [8.6, 9.6], k: [1, 1.2], reach: 150, y: -0.5, cast: true, mat: { rough: 0.95 } },
    T(kit.juniper, { step: 6, r: 1.2, x: [6.2, 12], pw: 1.3, k: [0.35, 0.8], reach: 130 }),
    {
      geo: clump(2208, 0.5, 0.85, 'grass', 0x4a4434, [0xa08c5c, 0x8c8456, 0xb49a68], { n: 4, spread: 1 }),
      flora: true,
      step: 0.5,
      x: [4.3, 9],
      pw: 1.3,
      k: [0.6, 1.3],
      reach: 46,
      sway: '0.55'
    },
    { geo: pebbles(2209, 0x746a78), tex: 'r_basalt', base: 0x8a8090, step: 1.3, x: [3.9, 8], pw: 1.3, k: [0.7, 1.9], reach: 54 }
  ];
}

/* ---- on the trail ---- */
export function obstacle(type, wide) {
  const w = wide ? 7.6 : 2.2,
    q = seeded(type.length * 7 + (wide ? 5 : 2) + 2300),
    a = [];
  if (type === 'low') {
    /* columns that broke off and rolled into the trail */
    const n = wide ? 4 : 1;
    for (let i = 0; i < n; i++) {
      const g = hexColumns([[0, 0, w / n - 0.05, 0.4]], ROCK)[0];
      a.push(g.applyMatrix4(M4(((i + 1) / n - 0.5) * w, 0.35, (q() - 0.5) * 0.12, 0, (q() - 0.5) * 0.05, Math.PI / 2)));
    }
    for (let i = 0; i < w * 1.2; i++)
      a.push(part(rock(0.16 + q() * 0.1, 0.26, 2310 + i, 0), ROCK, M4((q() - 0.5) * w, 0.08, 0.42 + q() * 0.15)));
    return merge(a);
  }
  if (type === 'block')
    return merge([
      ...hexColumns(
        [
          [0, 0, 3.3, 0.5],
          [0.62, 0.15, 2.7, 0.42],
          [-0.6, 0.1, 2.2, 0.44],
          [0.22, 0.62, 1.7, 0.4],
          [-0.35, 0.66, 1.2, 0.36],
          [-0.2, -0.5, 2.5, 0.4]
        ],
        ROCK
      ),
      /* the last bolt is still in it */
      ...[0, 1, 2].map((i) =>
        part(
          new THREE.BoxGeometry(0.05, 0.75, 0.05),
          SPARK,
          M4(0.1 + (i % 2) * 0.16, 0.9 + i * 0.66, 0.52 - i * 0.05, 0, 0, i % 2 ? 0.5 : -0.5),
          1.6
        )
      )
    ]);
  /* over: a rope bridge's gate, its beam hung with bells */
  const sx = w / 2 - 0.16;
  for (const k of [-1, 1]) {
    a.push(part(cyl(0.13, 0.17, 2.8, 8), WOOD, M4(k * sx, 1.3, 0, 0, 0, k * 0.02)));
    a.push(part(rock(0.34, 0.24, 2330 + k, 0), ROCK, M4(k * sx, 0.1, 0.1)));
  }
  a.push(
    part(new THREE.BoxGeometry(w + 0.9, 0.3, 0.34), RED, M4(0, 2.12, 0)),
    part(new THREE.BoxGeometry(w + 1.3, 0.13, 0.5), 0x4c3a48, M4(0, 2.38, 0))
  );
  const n = Math.round(w * 1.3);
  for (let i = 0; i < n; i++)
    a.push(
      part(
        lathe(
          [
            [0.02, 0.2],
            [0.07, 0.17],
            [0.1, 0.05],
            [0.13, 0]
          ],
          9
        ),
        BRONZE,
        M4(((i + 0.5) / n - 0.5) * (w - 0.5), 1.75, 0),
        0.2
      )
    );
  return merge(a);
}
export const pillar = () =>
  merge(
    hexColumns(
      [
        [0, 0, 3.9, 0.36],
        [0.42, 0.1, 3, 0.26],
        [-0.38, 0.12, 2.3, 0.26],
        [0.05, -0.4, 3.3, 0.24]
      ],
      ROCK
    )
  );
export const drop = () =>
  merge([
    part(rock(0.95, 0.26, 2340, 2), 0x746a78, M4(0, 0.85, 0)),
    part(rock(0.42, 0.24, 2341, 1), 0x8c8294, M4(0.7, 0.35, 0.3)),
    ...[0, 1, 2].map((i) =>
      part(
        new THREE.BoxGeometry(0.045, 0.5, 0.045),
        SPARK,
        M4(-0.35 + i * 0.35, 0.9, 0.86 - Math.abs(i - 1) * 0.1, 0, 0, i % 2 ? 0.6 : -0.5),
        1.4
      )
    )
  ]);
/* two needles that lean together above the ridge */
export function arch() {
  const a = [];
  for (const k of [-1, 1]) {
    const list = [];
    const q = seeded(2350 + k);
    for (let i = 0; i < 12; i++)
      list.push([
        Math.cos(i * 2.4) * Math.sqrt(i / 12) * 2,
        Math.sin(i * 2.4) * Math.sqrt(i / 12) * 1.6,
        17 - Math.sqrt(i) * 2.4 - q() * 2,
        0.66
      ]);
    a.push(...hexColumns(list, ROCK).map((g) => g.applyMatrix4(M4(k * 9.6, -3, 0, 0, 0, k * 0.4))));
  }
  a.push(part(rock(1.7, 0.22, 2360, 2), ROCK, M4(0, 12.6, 0, 0, 0, 0, 1.5, 0.8, 1)));
  for (let i = 0; i < 9; i++)
    a.push(
      part(
        lathe(
          [
            [0.02, 0.5],
            [0.16, 0.44],
            [0.24, 0.12],
            [0.32, 0]
          ],
          10
        ),
        BRONZE,
        M4((i - 4) * 0.95, 9.9 - Math.abs(i - 4) * 0.34, 0.2),
        0.2
      ),
      part(cyl(0.02, 0.02, 2, 4), IRON, M4((i - 4) * 0.95, 11.2 - Math.abs(i - 4) * 0.34, 0.2))
    );
  return merge(a);
}
