import * as THREE from 'three';
import { seeded } from '../core/helpers.js';
import { FOREST, JUNGLE, LAKE, PASS, SNOWS, STEPPE } from '../data/biomes.js';
import { bareTree, broadleaf, bush, clump, conifer, floraMat, flowers, shots } from '../render/flora.js';
import { M4, cliff, cone, cyl, merge, part, rock } from '../render/geometry.js';
import { stdMat } from '../render/shaders.js';
import { lakeLayers } from './lake.js';
import { jungleArch, jungleDrop, jungleLayers, jungleObstacle, junglePillar, jungleTrees } from './jungle.js';

/* The natural lands (the jungle has a file of its own: world/jungle.js). Each is a list of layers, from giants on the slopes down to blades at the runner's feet.

   geo    shape            far    simpler shape past `swap` metres
   step   one every n metres of road (left and right in turn)
   x      nearest and furthest distance from the middle of the trail, pw > 1 crowds them towards the trail
   k      smallest and largest size      low   how deep it is sunk
   tall   how far it stands back where the land opens      r  clear radius beside the trail
   reach  how far ahead it is drawn      cast  drops a shadow
   dry    never stands in water          float lies on it        miss  share of places left empty
   square stands square to the road, give or take this angle
   flora  true for painted plants, else the name of a stone texture                                             */
const STONE = { [FOREST]: 0x8f8e84, [STEPPE]: 0xb9a888, [PASS]: 0xa39f99, [SNOWS]: 0xaab4be };

/* a great standing rock: two or three faces of one cliff, stepping back as they rise */
function crag(seed, h, r, colour, n = 3) {
  const q = seeded(seed * 53 + 7);
  return merge(
    Array.from({ length: n }, (_, i) =>
      part(
        cliff(r * (i ? 1.2 + q() * 0.5 : 1.9), h * (i ? 0.45 + q() * 0.35 : 1), r * (1 + q() * 0.4), seed * 9 + i, {
          taper: 0.22 + q() * 0.25
        }),
        new THREE.Color(colour).multiplyScalar(0.84 + q() * 0.3),
        M4(i ? (i % 2 ? 1 : -1) * r * (0.7 + q() * 0.4) : 0, 0, i ? (q() - 0.3) * r * 0.9 : 0, 0, (q() - 0.5) * 1.1, 0)
      )
    )
  );
}
const boulders = (seed, colour, n = 3) => {
  const q = seeded(seed * 71 + 5);
  return merge(
    Array.from({ length: n }, (_, i) =>
      part(
        rock(i ? 0.5 + q() * 0.4 : 1.1, 0.26, seed * 11 + i, i ? 0 : 1),
        new THREE.Color(colour).multiplyScalar(0.85 + q() * 0.3),
        M4(i ? (q() - 0.5) * 3 : 0, i ? 0.1 : 0.35, i ? (q() - 0.5) * 3 : 0, 0, q() * 6, 0, 1, 0.8, 1)
      )
    )
  );
};
const pebbles = (seed, colour) => {
  const q = seeded(seed * 37 + 3);
  return merge(
    Array.from({ length: 9 }, () => {
      const k = 0.05 + q() * q() * 0.22;
      return part(
        new THREE.IcosahedronGeometry(k, 0),
        new THREE.Color(colour).multiplyScalar(0.7 + q() * 0.6),
        M4((q() - 0.5) * 2, k * 0.25, (q() - 0.5) * 2, q() * 3, q() * 3, 0, 1, 0.65, 1),
        0,
        1,
        true
      );
    })
  );
};
/* a trunk that came down in some old storm, with stubs of branches and shelf fungus */
export function fallenLog(seed, len, r, bark, moss) {
  const q = seeded(seed * 19 + 1),
    a = [part(cyl(r * 0.86, r, len, 12, 4).rotateZ(Math.PI / 2), bark, M4(), 0, 3)];
  for (const k of [-1, 1]) {
    a.push(part(cyl(r * 0.8, r * 0.8, 0.03, 12).rotateZ(Math.PI / 2), 0xc9a26e, M4(k * (len / 2 + 0.01), 0, 0)));
    a.push(part(cyl(r * 0.42, r * 0.42, 0.04, 10).rotateZ(Math.PI / 2), 0xa67c4c, M4(k * (len / 2 + 0.02), 0, 0)));
  }
  for (let i = 0; i < len * 1.3; i++) {
    const t = q() * 3.6 - 0.3;
    a.push(
      part(
        cyl(r * 0.1, r * 0.2, r * (0.9 + q()), 6),
        bark,
        M4((q() - 0.5) * len * 0.85, Math.sin(t) * r * 1.1, Math.cos(t) * r * 1.1, 1.57 - t, 0, (q() - 0.5) * 0.7)
      )
    );
  }
  if (moss)
    for (let i = 0; i < len * 2.4; i++)
      a.push(
        part(
          new THREE.SphereGeometry(r * (0.4 + q() * 0.4), 9, 6),
          new THREE.Color(moss).multiplyScalar(0.8 + q() * 0.4),
          M4((q() - 0.5) * len * 0.94, r * 0.74, (q() - 0.5) * r * 0.8, 0, 0, 0, 1.25, 0.5, 1)
        )
      );
  return a;
}

let kit = null;
export function natureLayers(b) {
  if (!kit) {
    /* tall things are photographed for the distance: [shape, height, width] */
    const tree = (geo, h, w) => ({ geo, far: shots.take(geo, h, w) });
    kit = {
      /* old cedars: no branch below thirteen metres, a trunk no one could reach round, crowns that meet over the trail */
      deodar: tree(conifer(1, 44, 9.6, { base: 0.3, tiers: 12, thick: 1.12 }), 45, 24),
      pine: tree(conifer(2, 27, 5.2, { base: 0.38, lift: 0.2, light: 0x557f3e, dark: 0x1c3a1c, tiers: 9, thick: 1.15 }), 27.6, 13.4),
      chinar: tree(broadleaf(3, 27, 10.4, { thick: 1.5, n: 46, fork: 0.5, mix: [0x86a83e, 0x9bb04a, 0xc79a3a] }), 31, 34),
      lone: tree(broadleaf(4, 16, 9.8, { fork: 0.46, thick: 1.5, n: 44, leaf: 0.72, dark: 0x3c4a1e, light: 0x93a04a }), 18.6, 30),
      birch: tree(broadleaf(5, 17, 4, { fork: 0.34, thick: 0.6, n: 28, bark: 0xe4e0d6, dark: 0x7a6a1e, light: 0xe0b83a }), 20, 13.4),
      juniper: tree(conifer(6, 8, 2.5, { base: 0.05, tiers: 8, light: 0x5d7a55, dark: 0x22382a }), 8.3, 6.6),
      snowpine: tree(conifer(7, 34, 7.6, { snow: 0.85, light: 0x4a6f58, dark: 0x17342c, base: 0.2, tiers: 12, thick: 1.1 }), 34.8, 19),
      ...jungleTrees(tree)
    };
  }
  const s = STONE[b],
    T = (t, o) => Object.assign({ flora: true, stiff: true, sway: '0.045', swap: 58, cast: true, low: 0.3 }, t, o);
  if (b === JUNGLE) return jungleLayers(kit, T);
  if (b === LAKE) return lakeLayers(kit, T);
  if (b === FOREST)
    return [
      T(kit.deodar, { step: 1.5, r: 1.6, tall: 13, x: [6.9, 84], pw: 1.7, k: [0.72, 1.3], reach: 235 }),
      T(kit.pine, { step: 2.1, r: 1.4, tall: 9, x: [6.6, 56], pw: 1.35, k: [0.6, 1.2], reach: 190 }),
      T(kit.chinar, { step: 11, r: 2, tall: 8, x: [7.6, 30], pw: 1.3, k: [0.75, 1.2], reach: 200 }),
      /* the young wood between the old trunks */
      {
        geo: conifer(16, 6.4, 2.1, { base: 0.06, tiers: 8, light: 0x62904a, dark: 0x1d3f22 }),
        flora: true,
        stiff: true,
        sway: '0.05',
        step: 1.7,
        r: 2.3,
        x: [6.8, 34],
        pw: 1.4,
        k: [0.45, 1.5],
        reach: 105,
        cast: true,
        low: 0.2
      },
      { geo: bush(8, 1.5, { n: 9 }), flora: true, step: 2, x: [6.2, 20], k: [0.7, 1.8], reach: 80, sway: '0.05' },
      {
        geo: clump(9, 1, 0.62, 'fern', 0x1c3014, [0x5a8038, 0x6f9444, 0x4a6e30], { n: 9, spread: 0.3 }),
        flora: true,
        step: 0.42,
        x: [4.9, 18],
        pw: 1.7,
        k: [0.7, 1.5],
        reach: 52,
        sway: '0.16'
      },
      {
        geo: clump(10, 0.52, 0.85, 'grass', 0x28381a, [0x6a8440, 0x7c944c, 0x5a7636], { n: 4, spread: 1.1 }),
        flora: true,
        step: 0.16,
        x: [4.4, 16],
        pw: 1.6,
        k: [0.6, 1.3],
        reach: 44,
        sway: '0.35'
      },
      {
        geo: clump(15, 0.34, 0.6, 'grass', 0x303f1e, [0x6c843e, 0x7c924a], { n: 3, spread: 0.9 }),
        flora: true,
        step: 0.34,
        x: [3.35, 4.9],
        k: [0.55, 1.25],
        reach: 46,
        sway: '0.4'
      },
      { geo: boulders(12, s), tex: 'granite', top: 0x55702f, step: 7, x: [7, 26], k: [0.8, 3.4], reach: 150, cast: true, low: 0.35 },
      {
        geo: merge(fallenLog(13, 15, 0.95, 0x6b5240, 0x5f7d34)),
        tex: 'b_cedar',
        base: 0x6b5240,
        step: 24,
        x: [14, 26],
        k: [0.7, 1.2],
        reach: 130,
        cast: true,
        low: -0.4
      },
      { geo: pebbles(14, 0x8a8478), tex: 'r_moss', base: 0x9a948a, step: 2.2, x: [3.9, 9], pw: 1.5, k: [0.7, 1.7], reach: 56 }
    ];
  if (b === STEPPE)
    return [
      T(kit.lone, { step: 17, r: 5, tall: 16, x: [10, 84], pw: 1.2, k: [0.75, 1.35], reach: 235 }),
      T(kit.birch, { step: 9, r: 3, tall: 20, x: [9, 62], pw: 1.2, k: [0.7, 1.25], reach: 210 }),
      {
        geo: clump(20, 0.95, 1.15, 'reed', 0x6a5c2c, [0xc8ae66, 0xa89c50, 0xd8c07c, 0x8f9446, 0xb8a458], { n: 5, spread: 1.7 }),
        flora: true,
        step: 0.05,
        x: [4.7, 30],
        pw: 1.45,
        k: [0.6, 1.35],
        reach: 74,
        sway: '0.34'
      },
      {
        geo: clump(21, 0.42, 0.6, 'grass', 0x59522a, [0xa89a54, 0x8c924c]),
        flora: true,
        step: 0.3,
        x: [3.6, 6.4],
        k: [0.6, 1.2],
        reach: 44,
        sway: '0.4'
      },
      {
        geo: flowers(22, 0.55, [0xe8483a, 0xf0b63a, 0xf4f0e0, 0x8a6ad0], 11, 1.2),
        flora: true,
        step: 1.3,
        x: [4.8, 15],
        pw: 1.5,
        k: [0.8, 1.5],
        reach: 46,
        sway: '0.3'
      },
      {
        geo: bush(23, 1.1, { dark: 0x4c4a22, light: 0x9a9a4e }),
        flora: true,
        step: 7,
        x: [7, 34],
        k: [0.6, 1.5],
        reach: 110,
        sway: '0.06'
      },
      {
        geo: clump(26, 0.34, 0.6, 'grass', 0x5f5a2e, [0xa8a058, 0x92984c], { n: 3, spread: 0.9 }),
        flora: true,
        step: 0.34,
        x: [3.35, 4.9],
        k: [0.55, 1.25],
        reach: 46,
        sway: '0.4'
      },
      { geo: boulders(24, s), tex: 'granite', step: 11, x: [7.4, 44], k: [0.7, 4.2], reach: 170, cast: true, low: 0.35 },
      { geo: pebbles(25, 0xb09a76), tex: 'granite', step: 2.4, x: [3.9, 9], pw: 1.5, k: [0.6, 1.5], reach: 56 }
    ];
  if (b === PASS)
    return [
      {
        geo: crag(30, 44, 8.4, s),
        tex: 'granite',
        step: 17,
        tall: 20,
        r: 17,
        x: [16, 60],
        k: [0.7, 1.5],
        reach: 235,
        low: 1.5,
        cast: true
      },
      {
        geo: crag(31, 15, 3.5, s),
        tex: 'granite',
        step: 8,
        tall: 12,
        r: 7.2,
        x: [8.4, 26],
        k: [0.6, 1.5],
        reach: 200,
        low: 0.4,
        cast: true
      },
      T(kit.juniper, { step: 4.2, r: 1.6, tall: 6, x: [7.6, 50], pw: 1.3, k: [0.6, 1.9], reach: 200 }),
      { geo: boulders(32, s, 4), tex: 'granite', step: 3.4, x: [6.8, 30], pw: 1.3, k: [0.6, 3.2], reach: 150, cast: true, low: 0.35 },
      {
        geo: clump(33, 0.42, 0.9, 'grass', 0x5a5630, [0xb8ae6c, 0x9ea05a]),
        flora: true,
        step: 0.7,
        x: [4.4, 16],
        pw: 1.4,
        k: [0.6, 1.3],
        reach: 46,
        sway: '0.3'
      },
      {
        geo: flowers(34, 0.32, [0xc86ad0, 0xf4f0e0, 0xf0d060], 8, 0.8),
        flora: true,
        step: 3,
        x: [4.8, 13],
        k: [0.8, 1.4],
        reach: 40,
        sway: '0.3'
      },
      { geo: cairn(), tex: 'r_cliff', base: 0xa89f96, step: 61, x: [6.4, 7.6], k: [0.9, 1.2], reach: 150, cast: true, low: 0.1 },
      { geo: pebbles(35, 0x9a948c), tex: 'granite', step: 1.1, x: [3.9, 11], pw: 1.4, k: [0.8, 2.1], reach: 60 }
    ];
  return [
    T(kit.snowpine, { step: 1.6, r: 2.6, tall: 15, x: [7.4, 84], pw: 1.5, k: [0.6, 1.35], reach: 235 }),
    {
      geo: conifer(17, 7, 2.3, { snow: 0.95, light: 0x4a6f58, dark: 0x17342c, base: 0.05, tiers: 8 }),
      flora: true,
      stiff: true,
      sway: '0.04',
      step: 3,
      r: 2.4,
      x: [7, 36],
      pw: 1.3,
      k: [0.4, 1.4],
      reach: 110,
      cast: true,
      low: 0.2
    },
    {
      geo: crag(40, 26, 6.6, s),
      tex: 'granite',
      top: 0xf2f7fc,
      step: 34,
      tall: 16,
      r: 13.5,
      x: [18, 58],
      k: [0.7, 1.6],
      reach: 235,
      low: 1,
      cast: true
    },
    {
      geo: bareTree(41, 8, 0x5c5048, 1),
      flora: true,
      stiff: true,
      sway: '0.03',
      step: 15,
      x: [8, 30],
      k: [0.7, 1.3],
      reach: 130,
      cast: true,
      low: 0.3
    },
    { geo: boulders(42, s), tex: 'granite', top: 0xf4f8fc, step: 6, x: [7, 30], k: [0.7, 3.2], reach: 150, cast: true, low: 0.45 },
    {
      geo: clump(44, 0.55, 0.95, 'grass', 0xa89a78, [0xe0d4b0, 0xf0f2f2]),
      flora: true,
      step: 1.5,
      x: [4.5, 14],
      pw: 1.4,
      k: [0.6, 1.3],
      reach: 46,
      sway: '0.3'
    },
    { geo: pebbles(45, 0xdfe8f0), tex: 'v_snow', base: 0xe8eef4, step: 2.4, x: [3.9, 9], pw: 1.5, k: [0.8, 2], reach: 56 }
  ];
}
function cairn() {
  const a = [];
  for (let i = 0; i < 6; i++)
    a.push(
      part(
        rock(0.62 - i * 0.085, 0.2, 350 + i, 0),
        i % 2 ? 0xb4aca2 : 0x99928a,
        M4(Math.sin(i * 2) * 0.05, 0.25 + i * 0.4, 0, 0, i * 1.3, 0, 1.1, 0.55, 1)
      )
    );
  /* prayer flags on a pole, as on every high pass */
  a.push(part(cyl(0.035, 0.05, 4.4, 6), 0x6b4a30, M4(0, 2.4, 0)));
  const F = [0x2f6fd0, 0xf4f0e6, 0xd8342c, 0x3a9a4a, 0xf0c23a];
  for (let i = 0; i < 10; i++)
    a.push(
      part(
        new THREE.PlaneGeometry(0.42, 0.34),
        F[i % 5],
        M4(0.25 + i * 0.42, 4.3 - i * 0.4 + Math.sin(i * 0.35) * -0.3, 0, 0, 0.1, -0.7),
        0.12
      )
    );
  a.push(part(cyl(0.012, 0.012, 6, 4), 0xd8c8a0, M4(2.1, 2.6, 0, 0, 0, 0.79)));
  return merge(a);
}
export const layerMat = (b, l, far) =>
  l.flora
    ? floraMat({ sway: l.sway, stiff: l.stiff, far })
    : stdMat(l.tex === 'granite' ? { [FOREST]: 'r_moss', [STEPPE]: 'r_granite', [PASS]: 'r_cliff', [SNOWS]: 'r_granite' }[b] : l.tex, {
        base: l.base || (l.tex === 'granite' ? STONE[b] : 0xffffff),
        far,
        top: l.top || 0,
        ao: l.reach > 100 && !l.kerb ? undefined : 0,
        ...(l.glow ? { glow: l.glow, glowK: l.glowK } : {})
      });

/* ---- what stands in the road ---- */
const LOOKS = {
  [FOREST]: { bark: 0x7a5c44, moss: 0x6a8a38, stone: 0xa09c90, leaf: 0x6f9440, hang: 0x5f8a3e },
  [STEPPE]: { bark: 0x9a7c58, moss: 0, stone: 0xd0ba92, leaf: 0xc8a648, hang: 0xb89a5a },
  [PASS]: { bark: 0x80695a, moss: 0, stone: 0xbab4ac, leaf: 0x8a8a4a, hang: 0x8c8478 },
  [SNOWS]: { bark: 0x6a5648, moss: 0xeef5fb, stone: 0xb8c4d0, leaf: 0xeaf2f8, hang: 0xcfe8f8 }
};
export function natureObstacle(b, type, wide) {
  if (b === JUNGLE) return jungleObstacle(type, wide);
  const c = LOOKS[b],
    w = wide ? 7.6 : 2.2,
    q = seeded(b * 31 + type.length * 7 + (wide ? 5 : 2));
  if (type === 'low') {
    if (b === PASS) {
      /* a rockfall across the path */
      const n = wide ? 11 : 4;
      return merge(
        Array.from({ length: n }, (_, i) =>
          part(
            rock(0.42 + q() * 0.1, 0.26, 700 + i, 1),
            new THREE.Color(c.stone).multiplyScalar(0.8 + q() * 0.35),
            M4(((i + 0.5) / n) * w - w / 2, 0.3, (q() - 0.5) * 0.25, 0, q() * 6, 0, 1, 0.98, 0.95)
          )
        )
      );
    }
    return merge(fallenLog(b * 3 + (wide ? 1 : 0), w, 0.37, c.bark, c.moss).map((g) => g.applyMatrix4(M4(0, 0.38, 0))));
  }
  if (type === 'block') {
    if (b === FOREST || b === SNOWS)
      /* the shattered stump of a giant */
      return merge([
        part(cyl(0.82, 1.08, 2.3, 14, 3), c.bark, M4(0, 1.05, 0), 0, 3),
        ...Array.from({ length: 11 }, (_, i) => {
          const t = (i / 11) * 6.283;
          return part(
            cone(0.24, 0.9 + q() * 1.1, 5),
            i % 3 ? c.bark : 0xc9a26e,
            M4(Math.cos(t) * 0.62, 2.4 + q() * 0.3, Math.sin(t) * 0.62, 0, t)
          );
        }),
        ...Array.from({ length: 7 }, (_, i) => {
          const t = (i / 7) * 6.283 + 0.3;
          return part(cyl(0.1, 0.3, 1.2, 7), c.bark, M4(Math.cos(t) * 1, 0.12, Math.sin(t) * 0.85, 0, -t, 1.15), 0, 2);
        }),
        ...Array.from({ length: 9 }, () => {
          const t = q() * 6.283;
          return part(
            new THREE.SphereGeometry(0.24 + q() * 0.16, 9, 6),
            c.moss,
            M4(Math.cos(t) * 0.92, 0.3 + q() * 1.7, Math.sin(t) * 0.92, 0, 0, 0, 1, 0.7, 1)
          );
        })
      ]);
    return merge([
      part(rock(1.18, 0.24, 720 + b, 2), c.stone, M4(0, 1.02, 0, 0, 0, 0, 0.98, 1.15, 0.95)),
      part(rock(0.8, 0.26, 730 + b, 1), new THREE.Color(c.stone).multiplyScalar(0.86), M4(0.12, 2.35, 0, 0.1, 1, 0, 1, 0.95, 1)),
      part(rock(0.42, 0.24, 740 + b, 1), c.stone, M4(-0.8, 0.25, 0.4)),
      part(rock(0.36, 0.24, 750 + b, 1), c.stone, M4(0.85, 0.2, 0.42))
    ]);
  }
  /* over: a tree that fell across the trail and came to rest on its neighbours */
  const sx = w / 2 - 0.12,
    a = [];
  for (const k of [-1, 1]) {
    a.push(part(cyl(0.15, 0.24, 2.7, 9), c.bark, M4(k * sx, 1.15, 0, 0, 0, k * -0.05), 0, 3));
    a.push(part(cyl(0.05, 0.1, 0.9, 6), c.bark, M4(k * (sx - 0.18), 2.5, 0.05, 0.2, 0, k * 0.7)));
    a.push(part(rock(0.36, 0.22, 760 + b + k, 0), c.stone, M4(k * sx, 0.12, 0.1)));
  }
  a.push(...fallenLog(b * 5 + 2, w + 0.8, 0.33, c.bark, c.moss).map((g) => g.applyMatrix4(M4(0, 1.98, 0, 0, 0, wide ? 0.02 : 0.06))));
  const n = Math.round(w * 2.6);
  for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * (w - 0.5),
      l = 0.22 + q() * 0.26;
    if (b === SNOWS) a.push(part(cone(0.06, l * 1.4, 6).rotateX(Math.PI), c.hang, M4(x, 1.72 - l * 0.5, (q() - 0.5) * 0.2), 0.15));
    else {
      a.push(part(cyl(0.018, 0.012, l, 4), c.hang, M4(x, 1.72 - l / 2, (q() - 0.5) * 0.3)));
      a.push(part(new THREE.SphereGeometry(0.075, 7, 5), c.leaf, M4(x, 1.72 - l, (q() - 0.5) * 0.3, 0, 0, 0, 1, 1.5, 1)));
    }
  }
  return merge(a);
}
/* a dead trunk that topples, 3.9 m */
export const naturePillar = (b) => {
  if (b === JUNGLE) return junglePillar();
  const c = LOOKS[b];
  return merge([
    part(cyl(0.26, 0.46, 3.9, 11, 4), c.bark, M4(0, 1.95, 0), 0, 3),
    ...[0.9, 1.7, 2.5, 3.2].map((y, i) =>
      part(
        cyl(0.04, 0.1, 0.9, 6),
        c.bark,
        M4(Math.cos(i * 2.2) * 0.5, y + 0.25, Math.sin(i * 2.2) * 0.5, Math.sin(i * 2.2) * 0.9, 0, -Math.cos(i * 2.2) * 0.9)
      )
    ),
    ...[0, 1, 2, 3, 4].map((i) => part(cone(0.13, 0.7, 5), 0xc9a26e, M4(Math.cos(i * 1.26) * 0.15, 4, Math.sin(i * 1.26) * 0.15))),
    ...(c.moss
      ? [0, 1, 2, 3].map((i) =>
          part(new THREE.SphereGeometry(0.2, 8, 6), c.moss, M4(Math.cos(i * 1.9) * 0.36, 0.4 + i * 0.8, Math.sin(i * 1.9) * 0.36))
        )
      : [])
  ]);
};
export const natureDrop = (b) => {
  if (b === JUNGLE) return jungleDrop();
  const c = LOOKS[b];
  return b === SNOWS
    ? part(rock(0.98, 0.14, 780, 2), 0xf2f8fd, M4(0, 0.86, 0))
    : merge([part(rock(0.95, 0.24, 780 + b, 2), c.stone, M4(0, 0.85, 0)), part(rock(0.4, 0.24, 790 + b, 1), c.stone, M4(0.7, 0.35, 0.3))]);
};
/* the arch between two lands: a natural bridge of stone, or two old trees leaning together */
export function natureArch(b) {
  if (b === JUNGLE) return jungleArch();
  const c = LOOKS[b],
    q = seeded(b * 13 + 1),
    a = [];
  if (b === FOREST || b === STEPPE) {
    for (const k of [-1, 1]) {
      const pts = [
          [k * 10.5, -2, 0],
          [k * 10, 4, 0.4],
          [k * 7.4, 9, 0.2],
          [k * 1.4, 12.2, k * 0.5]
        ].map((v) => new THREE.Vector3(...v)),
        curve = new THREE.CatmullRomCurve3(pts);
      a.push(part(new THREE.TubeGeometry(curve, 18, 0.85, 9), c.bark, null, 0, 5));
      for (let i = 0; i < 16; i++) {
        const v = curve.getPoint(0.3 + q() * 0.7);
        a.push(
          part(
            new THREE.IcosahedronGeometry(0.8 + q() * 1.1, 1),
            new THREE.Color(c.leaf).multiplyScalar(0.6 + q() * 0.6),
            M4(v.x + (q() - 0.5) * 2.4, v.y + 0.6 + q(), v.z + (q() - 0.5) * 2.6, q() * 3, q() * 3, 0, 1, 0.7, 1),
            0,
            1,
            true
          )
        );
      }
    }
    return merge(a);
  }
  for (let i = 0; i <= 14; i++) {
    const t = (i / 14) * Math.PI,
      r = 1.7 + q() * 0.9 + (i < 3 || i > 11 ? 1 : 0);
    a.push(
      part(
        rock(r, 0.25, 800 + b * 20 + i, 1),
        new THREE.Color(c.stone).multiplyScalar(0.8 + q() * 0.3),
        M4(Math.cos(t) * 10.6, Math.sin(t) * 11.4 - 1, (q() - 0.5) * 1.6, q(), q() * 3, 0, 1, 1.05, 1.15)
      )
    );
  }
  return merge(a);
}
