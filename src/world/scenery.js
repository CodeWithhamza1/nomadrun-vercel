import * as THREE from 'three';
import { BIOME_LEN } from '../core/constants.js';
import { rand, seeded } from '../core/helpers.js';
import { gfx } from '../core/quality.js';
import { SAVE } from '../core/save.js';
import { BIOMES, NB, SEA } from '../data/biomes.js';
import { G, state } from '../game/state.js';
import { M4, merge, part, rock } from '../render/geometry.js';
import { depthMat, stdMat } from '../render/shaders.js';
import { stage } from '../render/stage.js';
import { archGeometry, coverGeometry, mushroom, sceneryGeometries } from './models.js';
import { scenery, terrainAt, zoneAt } from './terrain.js';

export const CELL = 2,
  G_FRONT = -214,
  G_BACK = 66;
export let PROP_MATS;
/* Scenery pools. Every slot knows its place on the road and which biome owns that place; only slots that are both
   in range and owned are copied to the GPU, nearest first, so shadows can stop early. */
export const stride = (i, n) => (i * 7) % n;
// even spread, so thinning never leaves a gap
export const REACH = { 0: 205, 1: 185, 2: 120, 6: 62, 7: 95, 8: 210, 9: 130 },
  FAR = {};
for (const v in REACH) FAR[v] = { value: REACH[v] };
export const SHADOW_REACH = 46;
export function pool(b, v, geo, mat, step, cast) {
  const n = Math.ceil((REACH[v] + 44) / step),
    m = new THREE.InstancedMesh(geo, mat, n);
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  let k = n;
  while (k % 7 === 0) k--; // stride needs a slot count that 7 does not divide
  m.userData = {
    b,
    v,
    step,
    n: k,
    span: k * step,
    s: new Float32Array(k),
    live: new Uint8Array(k),
    M: new Float32Array(k * 16),
    at: -1e9,
    near: 0
  };
  if (cast) {
    m.castShadow = true;
    m.customDepthMaterial = depthMat({ far: FAR[v] });
    m.onBeforeShadow = () => {
      m.count = m.userData.near;
    };
    m.onAfterShadow = () => {
      m.count = m.userData.all;
    };
  }
  stage.scene.add(m);
  scenery.push(m);
}
export function buildScenery() {
  const F = (v) => ({ far: FAR[v] });
  PROP_MATS = [
    (b) => stdMat('strata', Object.assign({ top: 0xf0d9b4 }, b)),
    (b) => stdMat('bark', Object.assign({ glow: 0x2ff0c0, glowK: 1.1, vglow: 1 }, b)),
    (b) => stdMat('ice', Object.assign({ ice: 1, rough: 0.5, top: 0xf4faff }, b)),
    (b) => stdMat('basalt', Object.assign({ top: 0x5b4a48, glowK: 1.4, glow: 0xff5a12 }, b)),
    (b) => stdMat('strata', Object.assign({ tint: 0xe8efd0, top: 0x7d9a4c }, b)),
    (b) => stdMat('ice', Object.assign({ ice: 1, rough: 0.4, tint: 0xc58aff }, b)),
    (b) => stdMat('slate', Object.assign({ tint: 0xffffff, top: 0x707c88, glow: 0x4aa8ff, glowK: 1.1 }, b)),
    (b) => stdMat(null, Object.assign({ rough: 0.85, glowK: 0.9 }, b))
  ];
  for (let b = 0; b < NB; b++) {
    pool(b, 8, archGeometry(b), PROP_MATS[b](Object.assign({ side: THREE.DoubleSide, ao: 0 }, F(8))), 230, true);
    sceneryGeometries(b).forEach((geo, v) => pool(b, v, geo, PROP_MATS[b](F(v)), v === 0 ? 9 : 6.5, v < 2));
    const q = seeded(b * 71 + 3),
      col = [0xc98d62, 0x6d6080, 0x9fc6e4, 0x4e4240, 0xc9bf9a, 0xb48af0, 0x9aa6b2, 0xf0dcb8][b],
      a = [];
    for (let i = 0; i < 9; i++) {
      const k = 0.05 + q() * q() * 0.2,
        g = new THREE.IcosahedronGeometry(k, 0);
      a.push(
        part(
          g,
          new THREE.Color(col).multiplyScalar(0.7 + q() * 0.6),
          M4((q() - 0.5) * 1.7, k * 0.3, (q() - 0.5) * 1.7, q() * 3, q() * 3, 0, 1, 0.65 + q() * 0.3, 1),
          b === 3 && i > 6 ? 0.6 : 0,
          1,
          true
        )
      );
    }
    pool(b, 6, merge(a), PROP_MATS[b](Object.assign({ ao: 0 }, F(6))), 1.6);
    pool(
      b,
      7,
      coverGeometry(b),
      stdMat(
        null,
        Object.assign(
          {
            rough: 0.9,
            ao: 0,
            side: THREE.DoubleSide,
            sway:
              'transformed.xz+=vec2(sin(uTime*2.1+instanceMatrix[3].z*0.7+instanceMatrix[3].x),cos(uTime*1.6+instanceMatrix[3].z))*position.y*position.y*' +
              (b === 2 ? '0.0' : '0.22') +
              ';'
          },
          F(7)
        )
      ),
      1.25
    );
    /* kerb stones that frame the path */
    const geo =
      b === 1
        ? merge([
            part(rock(0.35, 0.2, 3, 0), 0x8a7f9a, M4(), 0, 1, true),
            ...mushroom(0.55, 0.3, 0xb5487f, 0xc9b8d0, 5).map((g) => g.applyMatrix4(M4(0.35, 0, 0.1)))
          ])
        : part(
            rock(0.42, 0.25, b + 4, 0),
            [0xe0b48c, 0, 0xffffff, 0xcfc0bc, 0xd6ccaa, 0xffffff, 0xa4b0bc, 0xf0dcb4][b],
            M4(0, 0.05),
            0,
            1,
            true
          );
    pool(b, 9, geo, PROP_MATS[b](F(9)), 1.6);
  }
}
export const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _v = new THREE.Vector3(),
  _s = new THREE.Vector3();
export function placeProp(m, i, s) {
  const d = m.userData,
    side = i & 1 ? 1 : -1,
    z = zoneAt(s),
    lava = BIOMES[d.b].lava;
  d.s[i] = s;
  d.live[i] = +((z[2] > 0 && Math.random() < z[2] ? z[1] : z[0]) === d.b);
  if (d.v === 8 && SAVE.focus && z[2] === 0) d.live[i] = 0;
  if (!d.live[i]) return;
  let x, k;
  if (d.v === 8) {
    _m.makeRotationY(i & 1 ? Math.PI : 0);
    _m.setPosition(0, 0, -s);
    _m.toArray(d.M, i * 16);
    return;
  }
  if (d.v === 9) {
    x = side * rand(4.75, 5.6);
    k = rand(0.5, 1.25);
  } else if (d.v === 6) {
    x = side * (3.9 + Math.pow(Math.random(), 1.5) * (lava ? 2.4 : 8));
    k = rand(0.7, 1.7);
  } else if (d.v === 7) {
    x = side * (4.9 + Math.pow(Math.random(), 1.8) * (lava ? 1.5 : 7));
    k = rand(0.8, 1.9);
  } else if (d.v === 0) {
    x = side * (lava ? rand(6.6, 8) : rand(9, 21));
    k = rand(0.75, 1.35);
  } else {
    x = side * (lava ? rand(6, 7) : rand(6.6, 17));
    k = rand(0.6, 1.2);
  }
  let low = d.v > 5 ? 0 : 0.25,
    turn = rand(6.28);
  if (d.b === SEA && d.v < 3) {
    /* stacks stand well out, moorings line the edge, coral keeps to the shallows */
    x = side * (d.v === 0 ? rand(15, 44) : d.v === 1 ? 5.5 : rand(8, 15));
    k = d.v === 1 ? 1 : k;
    if (d.v === 1) turn = side > 0 ? Math.PI : 0;
    low = d.v === 1 ? 0.1 : 0;
  }
  const y = d.b === SEA ? Math.max(terrainAt(x, s), -1.5) : terrainAt(x, s);
  _e.set(0, turn, 0);
  _m.compose(_v.set(x, y - low, -s), _q.setFromEuler(_e), _s.set(k, k * rand(0.85, 1.25), k)).toArray(d.M, i * 16);
}
export function reseed(dist) {
  for (const m of scenery) {
    const d = m.userData;
    for (let i = 0; i < d.n; i++)
      placeProp(
        m,
        i,
        d.v === 8
          ? SAVE.focus
            ? G.start + (Math.max(0, Math.floor((dist - G.start) / BIOME_LEN)) + 1 + i) * BIOME_LEN + 12
            : Math.round(dist) + 130 + i * 230
          : dist - 42 + stride(i, d.n) * d.step
      );
    d.at = -1e9;
  }
}
export function updateScenery(dist) {
  const back = state === 'menu' || stage.camT < 0.98 ? 42 : 11,
    thin = gfx().scenery;
  for (const m of scenery) {
    const d = m.userData;
    m.position.z = dist;
    let dirty = Math.abs(dist - d.at) > 3 || d.back !== back || d.thin !== thin;
    for (let i = 0; i < d.n; i++)
      if (d.s[i] < dist - 42) {
        placeProp(m, i, d.s[i] + (d.v === 8 && SAVE.focus ? BIOME_LEN * 2 : Math.ceil((dist - 42 - d.s[i]) / d.span) * d.span));
        dirty = true;
      }
    if (!dirty) continue;
    d.at = dist;
    d.back = back;
    d.thin = thin;
    const A = m.instanceMatrix.array,
      lim = d.v === 8 ? d.n : Math.max(4, Math.round(d.n * thin));
    let c = 0;
    for (let ring = 0; ring < 2; ring++) {
      for (let i = 0; i < lim; i++) {
        const z = d.s[i] - dist;
        if (!d.live[i] || z < -back || z > REACH[d.v] + 3 || z < SHADOW_REACH === !!ring) continue;
        A.set(d.M.subarray(i * 16, i * 16 + 16), c * 16);
        c++;
      }
      if (!ring) d.near = c;
    }
    m.count = d.all = c;
    m.visible = c > 0;
    if (c) {
      const I = m.instanceMatrix;
      I.clearUpdateRanges();
      I.addUpdateRange(0, c * 16);
      I.needsUpdate = true;
    }
  }
}
