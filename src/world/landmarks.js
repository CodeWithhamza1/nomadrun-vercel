import * as THREE from 'three';
import { BIOME_LEN } from '../core/constants.js';
import { pick, rand, seeded } from '../core/helpers.js';
import { mode } from '../race/mode.js';
import { biomeAt } from '../data/biomes.js';
import { of } from '../data/realms.js';
import { G } from '../game/state.js';
import { M4, boxUV, cliff, cone, cyl, merge, part, rock } from '../render/geometry.js';
import { stdMat } from '../render/shaders.js';
import { wearRock } from '../render/photos.js';
import { stage } from '../render/stage.js';
import { block, horn } from './models.js';
import { sheet, terrace } from './jungle.js';
import { fallenLog } from './heaps.js';
import { river } from './rivers.js';
import { clearing, terrainAt } from './terrain.js';

/* Things that were here before the runner, a few hundred metres apart: what a caravan left behind, a tower nobody mans,
   the bones of something too large. Each says what kind of place this is and how small a person is in it.
   x      distance from the middle of the trail, 0 = it spans the trail (never lower than 8 m over it)
   lands  where it may stand, tint its colour there */
const box = (w, h, d, c, m, g) => part(boxUV(new THREE.BoxGeometry(w, h, d)), c, m, g);
const WOOD = 0x6e5138,
  PALE = 0xe8dfcc,
  STONE = 0xb4aa9c;

/* a cedar that fell across the valley in some great storm and stayed there; the trail goes underneath */
function giant() {
  return merge([
    ...fallenLog(71, 46, 2, WOOD, 0x6a8a3a).map((g) => g.applyMatrix4(M4(-1, 10.8, 0, 0, 0.16, 0.12))),
    ...Array.from({ length: 11 }, (_, i) => {
      const t = (i / 11) * 6.283;
      return part(
        cone(0.5, 5.5, 6),
        WOOD,
        M4(-25 + Math.cos(t) * 0.6, 7.6 + Math.sin(t) * 2.6, Math.cos(t) * 2.6, Math.cos(t) * 0.9, 0, 1.4),
        0,
        2
      );
    }),
    part(cliff(7, 7, 6, 72, { taper: 0.4 }), 0x8f8a7c, M4(16, 1, 0)),
    part(cliff(8, 6, 7, 73, { taper: 0.4 }), 0x8f8a7c, M4(-20, 0, 0))
  ]);
}
/* ribs over the trail, a spine half under the sand, and the skull beside it */
function bones() {
  const a = [];
  for (let i = 0; i < 8; i++) {
    const h = 11.6 - Math.abs(i - 3) * 0.7,
      z = -i * 4.6;
    for (const k of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(k * 6.4, -1.4, z),
        new THREE.Vector3(k * 8.1, h * 0.42, z - 0.4),
        new THREE.Vector3(k * 6, h * 0.84, z - 0.9),
        new THREE.Vector3(k * (i === 5 ? 3.4 : 1.1), h, z - 1.3)
      ]);
      a.push(
        part(
          horn(
            c.points.map((v) => [v.x, v.y, v.z]),
            (t) => 0.5 - 0.26 * t + 0.05 * Math.sin(t * 11 + i),
            14,
            8,
            0.7
          ),
          new THREE.Color(PALE).multiplyScalar(0.86 + (i % 3) * 0.07)
        )
      );
    }
    if (i !== 5) a.push(part(rock(0.95, 0.16, 80 + i, 1), PALE, M4(0, h + 0.1, z - 1.2, 0, i, 0, 0.9, 0.8, 1.5)));
  }
  a.push(part(rock(3.1, 0.12, 95, 2), PALE, M4(10.5, 2, 5, 0.12, 0.7, 0, 0.85, 0.8, 1.35)));
  a.push(part(rock(1.6, 0.12, 96, 1), PALE, M4(12.4, 0.8, 8.4, 0.2, 0.7, 0, 1, 0.6, 1.6)));
  for (const k of [-1, 1]) a.push(part(new THREE.SphereGeometry(0.72, 12, 9), 0x231d1a, M4(10.5 + k * 1.5 + 0.5, 2.7, 6.9 - k * 1.2)));
  for (const k of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(10.5 + k * 1.7, 3.6, 4.4),
      new THREE.Vector3(10.5 + k * 4.4, 5.8, 3.4),
      new THREE.Vector3(10.5 + k * 5.2, 8.6, 6)
    ]);
    a.push(part(new THREE.TubeGeometry(c, 12, 0.34, 7), 0xcdbfa4));
  }
  return merge(a);
}
/* a round watchtower with its crown gone and a stair that leads nowhere */
function tower() {
  const q = seeded(41),
    a = [];
  for (let r = 0; r < 13; r++)
    for (let i = 0; i < 13; i++) {
      if (r > 9 && q() < (r - 8) * 0.24) continue;
      if (r < 3 && i === 3) continue; // the door
      const t = ((i + (r % 2) * 0.5) / 13) * 6.283,
        R = 4.3 - r * 0.075;
      a.push(
        part(
          boxUV(new THREE.BoxGeometry(2.05 - r * 0.03, 1.5, 0.95)),
          new THREE.Color(STONE).multiplyScalar(0.92 + q() * 0.12),
          M4(Math.sin(t) * R, r * 1.48 - 0.4, Math.cos(t) * R, 0, t + (q() - 0.5) * 0.05, 0)
        )
      );
    }
  a.push(part(new THREE.CylinderGeometry(3.45, 4.1, 13.6, 18, 1, true), 0x7d756a, M4(0, 6.4, 0), 0, 3));
  for (let i = 0; i < 9; i++)
    a.push(part(rock(0.6 + q() * 0.7, 0.24, 120 + i, 0), STONE, M4((q() - 0.5) * 13, 0.2, 4 + q() * 5, q(), q() * 6)));
  a.push(box(0.25, 5, 0.25, WOOD, M4(0.6, 19.5, 0, 0.1, 0, 0.12)));
  a.push(part(new THREE.PlaneGeometry(2.6, 1.4, 4, 2), 0x9a2a2a, M4(2, 21, 0.2, 0, 0.2, 0.12), 0.1));
  return merge(a);
}
/* columns of a road house, most of them down */
function ruin() {
  const q = seeded(57),
    a = [];
  for (let i = 0; i < 9; i++)
    for (const k of [0, 1]) {
      const h = [9.5, 9.5, 3.2, 6, 9.5, 1.6, 7.4, 9.5, 2.4][(i + k * 4) % 9],
        x = k * 8,
        z = -i * 4.6;
      a.push(block(1.55, h, 1.55, new THREE.Color(STONE).multiplyScalar(0.85 + q() * 0.25), M4(x, h / 2, z), i + k * 9));
      a.push(box(2.3, 0.7, 2.3, STONE, M4(x, 0.2, z)));
      if (h > 9) a.push(box(2.2, 0.8, 2.2, STONE, M4(x, h + 0.35, z)));
    }
  for (const z of [-2.3, -16.1]) a.push(box(2, 1.15, 6.6, STONE, M4(z < -10 ? 0 : 8, 10.7, z, 0, 0, 0.02)));
  a.push(part(cyl(0.78, 0.86, 8, 12, 3).rotateX(Math.PI / 2), STONE, M4(3.6, 0.6, -11, 0, 0.5), 0, 2));
  a.push(part(cyl(0.78, 0.86, 5, 12, 2).rotateZ(Math.PI / 2), STONE, M4(4.6, 0.55, -25, 0, 0.3), 0, 2));
  a.push(part(cliff(3, 6, 16, 58, { sz: 9, taper: 0.12 }), STONE, M4(12.4, 0, -20)));
  return merge(a);
}
/* a caravan that did not come back for its things */
function camp() {
  const q = seeded(66),
    a = [],
    wheel = (m) => [
      part(new THREE.TorusGeometry(0.78, 0.09, 6, 20), WOOD, m.clone()),
      ...[0, 1, 2, 3].map((i) => part(cyl(0.045, 0.045, 1.5, 5), WOOD, m.clone().multiply(M4(0, 0, 0, 0, 0, i * 0.785))))
    ];
  a.push(box(1.9, 0.14, 3.5, WOOD, M4(0, 0.95, 0, 0.06, 0.4, 0.22)));
  for (const k of [-1, 1]) a.push(box(0.1, 0.7, 3.5, 0x7d5c3e, M4(k * 0.95, 1.3, k * 0.36, 0.06, 0.4, 0.22)));
  a.push(...wheel(M4(1.2, 0.78, 1.4, 0, 1.97, 0)), ...wheel(M4(-1.5, 0.12, 1.9, 1.45, 0.3, 0)));
  /* the tent: poles and a cloth that has let go at one end */
  const cloth = new THREE.PlaneGeometry(4.6, 5.6, 8, 8).rotateX(-Math.PI / 2),
    p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    p.setY(i, Math.max(0.06, 2.9 - Math.abs(x) * 1.22 - Math.max(0, z) * 0.62 + Math.sin(x * 3 + z * 2) * 0.12));
  }
  cloth.computeVertexNormals();
  a.push(part(cloth, 0xb8432f, M4(4.6, 0, -3.4, 0, -0.5)));
  for (const z of [-2.4, 0.4]) a.push(part(cyl(0.07, 0.08, 3.4, 6), WOOD, M4(4.6 + z * 0.48, 1.5, -3.4 + z * 0.88, 0, 0, 0.06)));
  for (let i = 0; i < 6; i++)
    a.push(
      box(
        0.8 + q() * 0.4,
        0.6 + q() * 0.3,
        0.7,
        i % 2 ? 0x8a6a44 : 0x6e5138,
        M4(1.8 + q() * 3.4, 0.3 + (i > 4 ? 0.7 : 0), 0.4 + q() * 2.6, 0, q() * 3)
      )
    );
  for (let i = 0; i < 4; i++)
    a.push(
      part(new THREE.SphereGeometry(0.42, 12, 9), 0xa8583a, M4(-0.6 + q() * 2, 0.36, 3.2 + q() * 1.6, 0, 0, i ? 0.1 : 1.3, 1, 1.25, 1))
    );
  /* embers, still warm */
  for (let i = 0; i < 9; i++)
    a.push(part(rock(0.2, 0.25, 140 + i, 0), 0x6a625a, M4(2.2 + Math.cos(i * 0.7) * 0.75, 0.08, 5 + Math.sin(i * 0.7) * 0.75)));
  a.push(part(new THREE.IcosahedronGeometry(0.36, 0), 0xff6a24, M4(2.2, 0.06, 5, 0, 0, 0, 1.2, 0.4, 1.2), 1.4));
  return merge(a);
}
/* a dhow on her side, far from where the water is now or still in it */
function wreck() {
  const a = [],
    L = 26,
    N = 13;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1),
      w = Math.sin(Math.PI * (0.1 + u * 0.82)) * 3.6 + 0.4,
      h = 4 + Math.pow(Math.abs(u - 0.45) * 2, 2) * 2.4,
      z = (u - 0.5) * L;
    for (const k of [-1, 1]) {
      if (k > 0 && (i === 5 || i === 6 || i === 8)) continue;
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.4, z),
        new THREE.Vector3(k * w * 0.72, 0.8, z),
        new THREE.Vector3(k * w, h * 0.6, z),
        new THREE.Vector3(k * w * 1.05, h, z)
      ]);
      a.push(part(new THREE.TubeGeometry(c, 9, 0.17, 5), WOOD, null, 0, 3));
    }
  }
  for (let r = 0; r < 6; r++)
    for (const k of [-1, 1]) {
      if (k > 0 && r > 2) continue;
      const pts = Array.from({ length: 9 }, (_, i) => {
        const u = i / 8,
          w = Math.sin(Math.PI * (0.1 + u * 0.82)) * 3.6 + 0.4,
          h = 4 + Math.pow(Math.abs(u - 0.45) * 2, 2) * 2.4,
          t = (r + 1) / 6.5;
        return new THREE.Vector3(k * w * Math.min(1.02, 0.35 + t * 1.1), h * t * t + 0.2, (u - 0.5) * L);
      });
      a.push(
        part(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.3, 4),
          new THREE.Color(WOOD).multiplyScalar(0.75 + (r % 3) * 0.16),
          null,
          0,
          5
        )
      );
    }
  a.push(part(cyl(0.2, 0.32, 17, 8, 3), WOOD, M4(1.6, 7.6, 2, 0.1, 0, -0.22), 0, 3));
  a.push(part(cyl(0.1, 0.13, 13, 6, 2), WOOD, M4(3.2, 10.5, 2.6, 0.9, 0, -0.3), 0, 3));
  a.push(part(new THREE.PlaneGeometry(4.6, 6.4, 5, 6), 0xd8cdb4, M4(3.2, 8, 1, 0.3, 1.1, -0.35)));
  return merge(a).applyMatrix4(M4(0, 0, 0, 0, 0, 0.2));
}
/* the head of a statue, sunk to the chin, looking at the road */
function colossus() {
  const c = 0xb9ad98;
  return merge([
    part(rock(4.2, 0.07, 181, 2), c, M4(0, 5, 0, 0, 0, 0, 0.86, 1.18, 0.95)),
    part(cliff(7.6, 5.2, 7.2, 182, { taper: 0.5, sy: 5 }), c, M4(0, 7.6, -0.5)),
    box(5.3, 0.7, 0.9, c, M4(0, 6.5, 3.7, 0.2)),
    box(0.95, 2.7, 1.3, c, M4(0, 5, 4.2, -0.18)),
    box(2.5, 0.42, 0.7, new THREE.Color(c).multiplyScalar(0.86), M4(0, 2.75, 3.9)),
    box(2.1, 0.36, 0.7, c, M4(0, 2.25, 3.85)),
    ...[-1, 1].flatMap((k) => [
      part(
        new THREE.SphereGeometry(0.62, 14, 10),
        new THREE.Color(c).multiplyScalar(0.62),
        M4(k * 1.42, 5.55, 3.55, 0, 0, 0, 1.3, 0.62, 0.5)
      ),
      box(0.8, 2.6, 1.6, c, M4(k * 3.65, 5, 0.4, 0, k * 0.2)),
      box(1.5, 6.4, 2, c, M4(k * 4, 3.4, -1.4, 0, 0, k * -0.05))
    ]),
    part(rock(1.4, 0.2, 186, 1), c, M4(5.6, 0.4, 4.6)),
    part(rock(0.9, 0.2, 187, 1), c, M4(-5, 0.2, 5.4))
  ]);
}
/* hollows the underside of a slab into an arch */
function vault(g, y0) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / 10.5,
      y = p.getY(i),
      k = Math.max(0, 1 - (y - y0) / 7);
    if (Math.abs(x) < 1) p.setY(i, y + Math.sqrt(1 - x * x) * 4.6 * Math.min(1, k));
  }
  g.computeVertexNormals();
  return g;
}
/* a bridge the wind cut through a wall of rock */
function gateway() {
  return merge([
    part(cliff(9, 19, 13, 191, { taper: 0.1 }), 0xaaa296, M4(-12.2, 0, 0)),
    part(cliff(8, 17, 12, 192, { taper: 0.1 }), 0xb0a89c, M4(12, 0, 1)),
    vault(part(cliff(27, 9, 10, 193, { sx: 14, sy: 7, taper: 0.22 }), 0xc4bcae, M4(0, 13, 0)), 11.6),
    part(cliff(6, 27, 8, 194, { taper: 0.4 }), 0xa39b8f, M4(-19, 0, -3)),
    part(cliff(7, 8, 7, 195, { taper: 0.4 }), 0xb0a89c, M4(18, 0, 6))
  ]);
}
const KINDS = {
  giant: { make: giant, x: 0, tex: 'bark', lands: [8, 11, 1, 12, 17] },
  bones: { make: bones, x: 0, tex: 'rock', base: 0xb8a88c, lands: [0, 2, 3, 5, 13] },
  tower: { make: tower, x: 17, tex: 'rock', base: STONE, lands: [6, 9, 10, 11, 4, 13, 15] },
  ruin: { make: ruin, x: 9.6, tex: 'rock', base: STONE, lands: [0, 3, 4, 5, 9, 12, 14, 16] },
  camp: { make: camp, x: 6.6, tex: null, lands: [0, 4, 6, 8, 9, 10, 11, 13, 15, 16, 17] },
  wreck: { make: wreck, x: 17, tex: 'bark', lands: [7, 0, 2, 14] },
  colossus: { make: colossus, x: 15, tex: 'rock', base: STONE, lands: [0, 1, 3, 4, 5, 6, 12, 14, 16] },
  gateway: { make: gateway, x: 0, tex: 'rock', base: STONE, lands: [2, 5, 6, 10, 0, 15] },
  /* `own`: cut stone that brings its picture along; `flow`: what moves on it */
  falls: { make: terrace, x: 17, tex: 'rock', own: 'r_carve', flow: sheet, lands: [12] }
};
const TINT = [
  0xffe0b8,
  0x9a94c8,
  0xd4e8f8,
  0x9a7a70,
  0xe6ecc8,
  0xd8b8f8,
  0xa8b4c4,
  0xffffff,
  0xe4ecd4,
  0xf4ead0,
  0xf0ece6,
  0xeef4fa,
  0xc8d4b0,
  ...of('tint')
];

export const landmarks = {
  list: [],
  next: 0,
  last: '',
  build() {
    for (const k in KINDS) {
      const q = KINDS[k],
        m = new THREE.Mesh(
          q.make(),
          stdMat(q.own || (q.base ? 'r_granite' : q.tex), {
            ...(q.own ? { base: 0xa89f80 } : {}),
            lift: q.tex && !q.own ? 1.5 : 1,
            side: THREE.DoubleSide,
            ao: 0,
            ...(q.tex === 'bark' ? { mask: false } : {})
          })
        );
      m.frustumCulled = false;
      m.castShadow = true;
      m.visible = false;
      if (q.flow) m.add(q.flow());
      stage.scene.add(m);
      this.list.push({ k, m, s: -1e9, on: false });
    }
  },
  reset(dist) {
    for (const q of this.list) q.on = q.m.visible = false;
    clearing.s = -1e9;
    this.next = dist + rand(90, 150);
    this.last = '';
  },
  /* is there something here that hangs over the trail? A fork needs the sky */
  over(a, b) {
    return this.list.some((q) => q.on && !KINDS[q.k].x && q.s > a - 30 && q.s < b + 30);
  },
  place() {
    const s = this.next,
      run = s - G.start,
      into = ((run % BIOME_LEN) + BIOME_LEN) % BIOME_LEN;
    this.next += rand(170, 290);
    if (run > 100 && (into < 90 || into > BIOME_LEN - 90)) return;
    const wet = river.of(s);
    if (wet && Math.abs(wet.s - s) < 55) return;
    const b = biomeAt(run),
      c = this.list.filter((q) => !q.on && q.k !== this.last && KINDS[q.k].lands.includes(b) && (KINDS[q.k].x || !mode.on));
    if (!c.length) return;
    const q = pick(c),
      K = KINDS[q.k],
      side = Math.random() < 0.5 ? -1 : 1,
      x = K.x * side;
    q.on = true;
    q.s = s;
    this.last = q.k;
    if (q.k === 'falls') Object.assign(clearing, { s: s + 5, side, r: 17 });
    if (K.base) wearRock(q.m.material, b, K.base);
    else if (!K.own) q.m.material.color.setHex(TINT[b]);
    /* what stands on the left is the same thing turned round, so its good side always faces the trail */
    q.m.rotation.y = K.x
      ? q.k === 'ruin' || q.k === 'camp'
        ? side < 0
          ? Math.PI
          : 0
        : side * (q.k === 'wreck' ? 0.5 : q.k === 'falls' ? -0.95 : -0.65)
      : 0;
    q.m.position.set(x, K.own ? -0.4 : K.x ? Math.min(terrainAt(x, s), 5) - 0.3 : 0, 0);
  },
  update(dist) {
    if (this.next < dist + 260) this.place();
    for (const q of this.list) {
      if (!q.on) continue;
      const z = dist - q.s;
      q.m.position.z = z;
      q.m.visible = z > -245 && z < 48;
      if (z > 48) q.on = false;
    }
  }
};
