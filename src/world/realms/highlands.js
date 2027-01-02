import * as THREE from 'three';
import { seeded } from '../../core/helpers.js';
import { clump } from '../../render/flora.js';
import { M4, cliff, cone, cyl, merge, part, rock } from '../../render/geometry.js';
import { ribs, horn } from '../models.js';
import { boulders, crag, pebbles } from '../heaps.js';

/* The Frozen Highlands: a high moor under the northern light. People once marked the way with standing stones; the ice has taken
   everything else. Waterfalls hang frozen from the crags, and the trail is an old river, polished by the wind. */
const ROCK = 0x8494a8,
  ICE = 0xd6ecff,
  RUNE = 0x7fe8ff;
/* icicles of every length, side by side: what is left of a waterfall, or the fringe under a ledge */
function curtain(seed, w, h, n, r = 0.5) {
  const q = seeded(seed * 37 + 3);
  return Array.from({ length: n }, (_, i) => {
    const u = (i + 0.5) / n,
      l = h * (0.45 + 0.55 * Math.sin(u * Math.PI)) * (0.55 + q() * 0.5),
      k = r * (0.6 + q() * 0.7);
    return part(
      new THREE.ConeGeometry(k, l, 7, 3).rotateX(Math.PI),
      ICE,
      M4((u - 0.5) * w, h - l / 2, (q() - 0.5) * r * 2.4, 0, q() * 6, (q() - 0.5) * 0.04),
      0,
      1
    );
  });
}
/* a standing stone; a line of light runs up it, cut by people nobody remembers */
function menhir(seed, h) {
  const q = seeded(seed * 41 + 9),
    a = [part(cliff(h * 0.34, h, h * 0.2, 1200 + seed, { taper: 0.34 }), ROCK)],
    pts = Array.from({ length: 34 }, (_, i) => {
      const t = i / 33,
        s = t * 15,
        R = h * 0.085 * (1 - t);
      return new THREE.Vector3(Math.cos(s) * R, h * 0.58 + Math.sin(s) * R, h * 0.105);
    });
  a.push(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, h * 0.008, 4), RUNE, null, 0.9));
  for (let i = 0; i < 4; i++)
    a.push(
      part(
        new THREE.BoxGeometry(h * (0.06 + q() * 0.07), h * 0.013, 0.05),
        RUNE,
        M4(0, h * (0.2 + i * 0.07), h * 0.118, 0, 0, (q() - 0.5) * 0.5),
        0.9
      )
    );
  return a;
}
/* three stones and a slab on top, large enough to ride through */
function dolmen(seed) {
  return merge([
    ...menhir(seed, 4.4).map((g) => g.applyMatrix4(M4(0, 0, -2.2, 0, 0.1))),
    ...menhir(seed + 1, 4.2).map((g) => g.applyMatrix4(M4(0.1, 0, 2.2, 0, -0.1))),
    part(cliff(1.9, 1, 7.4, 1230 + seed, { taper: 0.12 }), ROCK, M4(0, 4, 0, 0.02)),
    part(rock(0.7, 0.24, 1240 + seed, 0), ROCK, M4(1.6, 0.2, -0.6))
  ]);
}
/* what the wind leaves of a snow field: blades of ice that all lean the same way */
function blades(seed) {
  const q = seeded(seed * 61 + 1);
  return merge(
    Array.from({ length: 7 }, (_, i) => {
      const h = 0.9 + q() * 2.3;
      return part(
        new THREE.ConeGeometry(0.3 + q() * 0.25, h, 5, 2).scale(1, 1, 0.45),
        ICE,
        M4((i - 3) * 0.62 + (q() - 0.5) * 0.4, h * 0.36, (q() - 0.5) * 1.5, 0.12, q() * 0.7, -0.5 - q() * 0.25),
        0,
        1,
        true
      );
    })
  );
}
/* a camp that never made it over the pass: a tent under snow, a sledge, a lantern that somehow still burns */
function camp() {
  const a = [],
    hide = 0xa8603a;
  for (const k of [-1, 1]) {
    a.push(part(new THREE.PlaneGeometry(3.4, 2.6, 4, 3).rotateX(-0.72 * k).translate(0, 0.95, k * 0.82), hide, M4(0, 0, 0), 0));
    a.push(part(cyl(0.05, 0.06, 2.9, 6), 0x4a3626, M4(k * 1.7, 1.2, 0, 0, 0, 0)));
  }
  a.push(part(cyl(0.05, 0.05, 3.8, 6).rotateZ(Math.PI / 2), 0x4a3626, M4(0, 2.05, 0)));
  a.push(part(new THREE.SphereGeometry(1, 12, 7), 0xf2f8ff, M4(0, 0.1, 0.9, 0, 0, 0, 2.3, 0.45, 1.1)));
  for (const k of [-1, 1])
    a.push(
      part(
        horn(
          [
            [3.1, 0.1, k * 0.4 + 0.4],
            [4.6, 0.12, k * 0.4 + 0.4],
            [5.4, 0.3, k * 0.4 + 0.4],
            [5.6, 0.75, k * 0.4 + 0.4]
          ],
          () => 0.06,
          10,
          5
        ),
        0x5a3a24
      )
    );
  for (let i = 0; i < 5; i++) a.push(part(new THREE.BoxGeometry(0.16, 0.05, 1), 0x6e4a30, M4(3.3 + i * 0.4, 0.34, 0.4)));
  a.push(part(new THREE.BoxGeometry(1, 0.5, 0.7), 0x7a5234, M4(3.9, 0.6, 0.4, 0, 0.1)));
  a.push(part(cyl(0.05, 0.06, 1.5, 6), 0x4a3626, M4(-2.3, 0.7, 1.2, 0, 0, 0.12)));
  a.push(part(new THREE.OctahedronGeometry(0.2, 0), 0xffb04a, M4(-2.4, 1.5, 1.2, 0, 0, 0, 1, 1.4, 1), 2.2));
  return merge(a);
}
/* a crag with a waterfall on it that froze as it fell */
const fall = () =>
  merge([
    part(cliff(8.5, 17, 5.6, 1216, { taper: 0.16 }), 0x6c88ac),
    part(cliff(5, 9, 4.6, 1217, { taper: 0.3 }), 0x5c789c, M4(4.4, 0, 0.8)),
    ...curtain(1211, 6.6, 15.4, 13, 0.62).map((g) => g.applyMatrix4(M4(0, 0, 2.6))),
    ...curtain(1218, 5, 9, 8, 0.5).map((g) => g.applyMatrix4(M4(0.8, 0, 3.5)))
  ]).applyMatrix4(M4(0, 0, 0, 0, TURN));
const TURN = Math.PI / 2; // what has a face looks along +x, which is turned to the trail
const ice = { ice: 1, tint: 0xd2e2ee };
export function layers(kit, T) {
  return [
    {
      geo: crag(1210, 40, 8.6, ROCK),
      tex: 'r_cliff',
      base: ROCK,
      top: 0xf0f7ff,
      step: 19,
      tall: 18,
      r: 16,
      x: [17, 62],
      k: [0.7, 1.5],
      reach: 235,
      low: 1.5,
      cast: true
    },
    {
      geo: fall(),
      tex: 'r_ice',
      step: 15,
      r: 9,
      x: [13.5, 30],
      k: [0.7, 1.4],
      reach: 210,
      low: 0.1,
      square: 0.5,
      mat: ice
    },
    {
      geo: merge(menhir(3, 6.4)).applyMatrix4(M4(0, 0, 0, 0, TURN - 0.5)),
      tex: 'r_cliff',
      base: ROCK,
      top: 0xf0f7ff,
      step: 13,
      x: [7.4, 16],
      pw: 1.4,
      k: [0.6, 1.35],
      reach: 190,
      low: 0.4,
      cast: true,
      square: 0.5,
      mat: { glowK: 1.7 }
    },
    {
      geo: dolmen(5),
      tex: 'r_cliff',
      base: ROCK,
      top: 0xf0f7ff,
      step: 74,
      x: [9.5, 12],
      k: [0.95, 1.2],
      reach: 200,
      low: 0.2,
      cast: true,
      square: 0.35,
      mat: { glowK: 1.7 }
    },
    T(kit.rime, { step: 6.5, r: 2, tall: 5, x: [7.6, 40], pw: 1.3, k: [0.55, 1.2], reach: 175 }),
    { geo: blades(6), tex: 'r_ice', step: 4.6, x: [5.9, 20], pw: 1.5, k: [0.45, 1.25], reach: 120, low: 0.1, mat: ice, square: 0.3 },
    {
      geo: merge(ribs(7, 3.6, 1.5, 0xd8dcd8, 8)),
      tex: null,
      step: 97,
      x: [10, 13],
      k: [1, 1.5],
      reach: 170,
      low: 0.5,
      cast: true,
      mat: { rough: 0.85 }
    },
    {
      geo: camp(),
      tex: null,
      step: 131,
      x: [8.2, 10],
      k: [1, 1.1],
      reach: 150,
      low: 0.08,
      cast: true,
      square: 0.4,
      mat: { side: THREE.DoubleSide, rough: 0.95, glowK: 1.2 }
    },
    {
      geo: boulders(1212, ROCK),
      tex: 'r_cliff',
      base: ROCK,
      top: 0xf4f8fc,
      step: 5.5,
      x: [6.8, 30],
      k: [0.6, 2.8],
      reach: 150,
      cast: true,
      low: 0.45
    },
    {
      geo: clump(1213, 0.5, 0.95, 'grass', 0x8f9aa0, [0xcfd8d8, 0xf0f6fa], { n: 3, spread: 1 }),
      flora: true,
      step: 0.9,
      x: [4.4, 15],
      pw: 1.5,
      k: [0.6, 1.3],
      reach: 46,
      sway: '0.34'
    },
    { geo: pebbles(1214, 0xdfe8f0), tex: 'v_snow', base: 0xe8eef4, step: 2.2, x: [3.9, 9], pw: 1.5, k: [0.8, 2], reach: 56 }
  ];
}

/* ---- on the trail ---- */
export function obstacle(type, wide) {
  const w = wide ? 7.6 : 2.2,
    q = seeded(type.length * 7 + (wide ? 5 : 2) + 1300),
    a = [];
  if (type === 'low') {
    /* a pressure ridge: plates of river ice pushed up against each other */
    const n = wide ? 9 : 3;
    for (let i = 0; i < n; i++)
      a.push(
        part(
          rock(0.5, 0.26, 1310 + i, 1),
          i % 3 ? ICE : 0xa8d0f8,
          M4(((i + 0.5) / n - 0.5) * w, 0.27, (q() - 0.5) * 0.2, 0.2, q() * 6, (q() - 0.5) * 0.5, (w / n) * 1.25, 0.78, 0.8),
          0.06
        )
      );
    return merge(a);
  }
  if (type === 'block')
    return merge([
      part(cliff(1.9, 3.1, 1.4, 1320, { taper: 0.34 }), ICE, null, 0.05),
      part(cliff(1, 1.9, 1, 1321, { taper: 0.5 }), 0xa8d0f8, M4(0.6, 0, 0.45, 0, 0.4, -0.16), 0.08),
      part(cone(0.3, 1.5, 6), ICE, M4(-0.8, 0.6, 0.4, 0, 0, 0.28), 0.08, 1, true),
      part(rock(0.4, 0.24, 1322, 0), ICE, M4(0.9, 0.15, 0.6))
    ]);
  /* over: a beam of ice between two stumps, icicles along it */
  const sx = w / 2 - 0.2;
  for (const k of [-1, 1]) {
    a.push(part(cliff(0.62, 2.1, 0.6, 1330 + k, { taper: 0.2 }), 0xa8d0f8, M4(k * sx, 0, 0), 0.05));
    a.push(part(rock(0.4, 0.24, 1332 + k, 0), ICE, M4(k * sx, 0.1, 0.2)));
  }
  const n = Math.max(2, Math.round(w / 1.3));
  for (let i = 0; i < n; i++)
    a.push(
      part(rock(0.5, 0.2, 1335 + i, 1), ICE, M4(((i + 0.5) / n - 0.5) * (w + 0.4), 2.1, 0, 0, q() * 6, 0, (w / n) * 1.3, 0.72, 0.9), 0.05)
    );
  const m = Math.round(w * 2.6);
  for (let i = 0; i <= m; i++) {
    const l = 0.16 + q() * 0.34;
    a.push(part(cone(0.06, l, 6).rotateX(Math.PI), ICE, M4((i / m - 0.5) * (w - 0.5), 1.8 - l / 2, (q() - 0.5) * 0.4), 0.12));
  }
  return merge(a);
}
export const pillar = () =>
  merge([
    part(new THREE.CylinderGeometry(0.3, 0.5, 3.9, 7, 5), ICE, M4(0, 1.95, 0), 0.05, 1, true),
    ...[0.6, 1.5, 2.5, 3.3].map((y, i) => part(rock(0.42 - i * 0.05, 0.25, 1340 + i, 0), 0xa8d0f8, M4(0, y, 0, 0, i * 1.7), 0.05)),
    part(cone(0.3, 0.9, 6), ICE, M4(0, 4.1, 0), 0.1, 1, true)
  ]);
export const drop = () =>
  merge([
    ...Array.from({ length: 6 }, (_, i) =>
      part(
        cone(0.2 + (i % 3) * 0.08, 1.5 + (i % 2) * 0.5, 6).rotateX(Math.PI),
        ICE,
        M4(Math.cos(i * 1.05) * 0.42, 1, Math.sin(i * 1.05) * 0.42, 0, i),
        0.15,
        1,
        true
      )
    ),
    part(cone(0.34, 2.3, 6).rotateX(Math.PI), 0xa8d0f8, M4(0, 1.15, 0), 0.15, 1, true),
    part(rock(0.72, 0.2, 1350, 1), 0xf2f8ff, M4(0, 1.95, 0, 0, 0, 0, 1, 0.5, 1))
  ]);
/* two stones as tall as houses, a lintel, and the ice that has grown between them */
export function arch() {
  const a = [];
  for (const k of [-1, 1]) {
    a.push(part(cliff(4.4, 13, 3.4, 1360 + k, { taper: 0.26 }), ROCK, M4(k * 8.6, 0, 0)));
    a.push(part(cliff(3, 5, 3, 1363 + k, { taper: 0.4 }), ROCK, M4(k * 11.4, 0, 0.6)));
  }
  a.push(part(cliff(21, 2.6, 3.6, 1366, { taper: 0.1 }), ROCK, M4(0, 12.4, 0)));
  a.push(...curtain(1367, 13, 4, 20, 0.34).map((g) => g.applyMatrix4(M4(0, 8.6, 0.3))));
  /* snow lies on it in humps */
  for (const [x, r, h] of [
    [-6.4, 3, 0.9],
    [-2.2, 3.6, 1.25],
    [2.6, 3.4, 1.1],
    [6.6, 2.9, 0.8]
  ])
    a.push(part(new THREE.SphereGeometry(1, 14, 9), 0xffffff, M4(x, 14.5, 0, 0, 0, x * 0.01, r, h, 1.9), 0.06));
  return merge(a);
}
