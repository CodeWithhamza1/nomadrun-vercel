import * as THREE from 'three';
import { seeded } from '../core/helpers.js';
import { clump } from '../render/flora.js';
import { M4, cyl, merge, part, rock } from '../render/geometry.js';
import { lotus } from './jungle.js';
import { block } from './models.js';

/* The lake of the races: a causeway of pale granite, a kerb and a lantern every few steps, still water on both sides and high
   snow far behind it. Calm on purpose, so that nothing but the race asks for attention. */
export const GRANITE = 0xb9b4ac,
  PALE = 0xd2cbc0,
  BRONZE = 0x6b4e2c,
  FLAME = 0xffb45a;

/* two metres of kerb; it reaches down into the water and is the wall of the causeway as well */
const kerb = (seed) =>
  merge([
    part(new THREE.BoxGeometry(0.42, 1.5, 1.98), GRANITE, M4(0, -0.58, 0)),
    block(0.5, 0.12, 1.96, PALE, M4(0, 0.2, 0), seed + 1),
    part(rock(0.42, 0.24, seed + 2, 0), 0x8d8a84, M4(0.42, -0.42, 0.3, 0, seed, 0, 1.2, 0.7, 1.4))
  ]);
/* a lantern on a short pillar: light from the inside, through four bronze bars */
export function lantern() {
  const a = [
    block(0.62, 0.3, 0.62, GRANITE, M4(0, 0.36, 0), 5),
    block(0.4, 0.9, 0.4, PALE, M4(0, 0.92, 0), 6),
    block(0.56, 0.12, 0.56, GRANITE, M4(0, 1.42, 0), 7),
    part(new THREE.CylinderGeometry(0.12, 0.15, 0.36, 10), FLAME, M4(0, 1.68, 0), 1),
    part(new THREE.ConeGeometry(0.36, 0.26, 4, 1).rotateY(0.785), BRONZE, M4(0, 2.03, 0)),
    part(new THREE.SphereGeometry(0.05, 8, 6), BRONZE, M4(0, 2.2, 0)),
    part(new THREE.BoxGeometry(0.4, 0.05, 0.4), BRONZE, M4(0, 1.5, 0)),
    part(new THREE.BoxGeometry(0.42, 0.05, 0.42), BRONZE, M4(0, 1.88, 0))
  ];
  for (const x of [-1, 1]) for (const z of [-1, 1]) a.push(part(cyl(0.022, 0.022, 0.4, 5), BRONZE, M4(x * 0.18, 1.69, z * 0.18)));
  return merge(a);
}
const stones = (seed) => {
  const q = seeded(seed * 17 + 3);
  return merge(
    Array.from({ length: 4 }, (_, i) =>
      part(
        rock(i ? 0.4 + q() * 0.4 : 1, 0.25, seed * 5 + i, i ? 0 : 1),
        new THREE.Color(0x8f8b84).multiplyScalar(0.8 + q() * 0.35),
        M4(i ? (q() - 0.5) * 3.4 : 0, 0.1, i ? (q() - 0.5) * 3.4 : 0, 0, q() * 6, 0, 1, 0.7, 1)
      )
    )
  );
};
export const lakeLayers = (kit, T) => {
  const cut = { tex: 'r_granite', base: 0x9c968c, dry: false, y: 0, low: 0, k: [1, 1] };
  return [
    /* the far shore: only ever seen as pictures of trees */
    T(kit.snowpine, { step: 1.6, x: [96, 176], pw: 1, k: [0.45, 0.8], reach: 235, swap: -60, dry: true, mirror: true, cast: false }),
    T(kit.pine, { step: 0.5, x: [62, 150], pw: 1.3, k: [0.5, 1], reach: 235, swap: -60, dry: true, mirror: true, cast: false }),
    /* islands */
    T(kit.juniper, { step: 1.3, x: [17, 60], k: [0.5, 1.2], reach: 210, dry: true, mirror: true }),
    {
      geo: stones(90),
      tex: 'r_granite',
      base: 0xa8a49c,
      step: 5,
      x: [12, 46],
      pw: 1.4,
      k: [0.6, 1.7],
      reach: 180,
      float: true,
      low: 0.22,
      mirror: true,
      miss: 0.4
    },
    { geo: kerb(70), ...cut, step: 1, x: [5.0, 5.0], reach: 150, cast: true, kerb: true },
    { geo: lantern(), ...cut, step: 8, x: [5.02, 5.02], reach: 210, cast: true, mirror: true, glow: FLAME, glowK: 5.5, kerb: true },
    {
      geo: clump(91, 1.5, 0.7, 'reed', 0x3c4a22, [0x8a9a4e, 0xa8a45c, 0x6f8440], { n: 7, spread: 0.7 }),
      flora: true,
      step: 1.5,
      x: [6.3, 12],
      pw: 2.2,
      k: [0.6, 1.25],
      reach: 90,
      sway: '0.1',
      float: true,
      low: 0.15,
      miss: 0.45,
      mirror: true
    },
    { geo: lotus(92), tex: null, step: 2.4, x: [7, 22], pw: 1.3, k: [0.7, 1.5], reach: 60, float: true, miss: 0.35 }
  ];
};
