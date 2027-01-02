import * as THREE from 'three';
import { BIOME_LEN } from '../core/constants.js';
import { clamp, lerp, rand, seeded } from '../core/helpers.js';
import { perf } from '../render/performance.js';
import { SAVE } from '../core/save.js';
import { BIOMES, LAKE, NB, SEA, natural } from '../data/biomes.js';
import { G, ahead, state } from '../game/state.js';
import { M4, merge, part, rock } from '../render/geometry.js';
import { floraDepth, floraMat, shots, verge } from '../render/flora.js';
import { layerMat, natureArch, natureLayers } from './nature.js';
import { look } from './look.js';
import { river } from './rivers.js';
import { depthMat, stdMat } from '../render/shaders.js';
import { photos } from '../render/photos.js';
import { stage } from '../render/stage.js';
import { weld } from '../render/weld.js';
import { archGeometry, coverGeometry, mushroom, sceneryGeometries } from './models.js';
import { reflects } from '../render/mirror.js';
import { clearing, open, scenery, terrainAt, zoneAt } from './terrain.js';

export const CELL = 2,
  SNAP = 8;
/* ground rows, back to front: 2 m apart near the runner, then 4 m, then 8 m out to the horizon */
export const ROWS = [];
for (let z = 64; z > -96; z -= 2) ROWS.push(z);
for (let z = -96; z > -208; z -= 4) ROWS.push(z);
for (let z = -208; z >= -392; z -= 8) ROWS.push(z);
export let PROP_MATS;
/* Scenery pools. Every slot knows its place on the road and which biome owns that place; only slots that are both
   in range and owned are copied to the GPU, nearest first, so shadows can stop early. */
export const stride = (i, n) => (i * 7) % n;
// even spread, so thinning never leaves a gap
export const REACH = { 0: 205, 1: 185, 2: 120, 6: 62, 7: 95, 8: 210, 9: 130 },
  FAR = {};
for (const v in REACH) FAR[v] = { value: REACH[v] };
export const SHADOW_REACH = 46;
/* How far a thing reaches sideways and upwards from where it stands. A crown is still in view when its trunk is behind the
   camera, and a tall tree throws its shadow onto the road long before he gets to it. */
function bulk(geo, spec) {
  if (!spec) return { wide: 0, high: 0 };
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  return { wide: Math.max(-min.x, max.x, -min.z, max.z) * spec.k[1], high: max.y * spec.k[1] };
}
/* how far a thing of size 1 reaches towards the trail at the height of a runner, whichever way it is turned. Plants give way, and what
   hangs higher than his head may hang there */
function girth(geo, l) {
  if (!l || l.flora || l.kerb || l.float || l.r) return 0;
  const p = geo.attributes.position,
    low = l.low || 0,
    big = (l.k[0] + l.k[1]) / 2;
  let w = 0;
  for (let i = 0; i < p.count; i++) {
    const y = (p.getY(i) - low) * big;
    if (y < 0.3 || y > 2.6) continue;
    const x = Math.abs(p.getX(i)),
      z = Math.abs(p.getZ(i));
    w = Math.max(w, l.square ? x + z * Math.sin(l.square) : Math.hypot(x, z));
  }
  return w;
}
export function pool(b, v, geo, mat, step, cast, spec) {
  const reach = spec ? spec.reach : REACH[v],
    n = Math.ceil((reach + 44) / step),
    m = new THREE.InstancedMesh(weld(geo), mat, n);
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  let k = n;
  while (k % 7 === 0) k--; // stride needs a slot count that 7 does not divide
  m.userData = {
    b,
    v,
    reach,
    spec,
    step,
    n: k,
    span: k * step,
    s: new Float32Array(k),
    live: new Uint8Array(k),
    on: new Uint8Array(k).fill(1), // planted at this level of detail
    ...bulk(geo, spec),
    girth: girth(geo, spec),
    M: new Float32Array(k * 16),
    at: -1e9,
    near: 0
  };
  if (cast) {
    m.castShadow = true;
    m.customDepthMaterial =
      (spec && spec.flora) || mat.userData.flora
        ? floraDepth({ far: spec ? spec.far0 : FAR[v] })
        : depthMat({ far: spec ? spec.far0 : FAR[v] });
    m.onBeforeShadow = () => {
      m.count = m.userData.near;
    };
    m.onAfterShadow = () => {
      m.count = m.userData.all;
    };
  }
  if (spec && spec.far) {
    /* the same plants, further off, as pictures of themselves */
    const l = new THREE.InstancedMesh(spec.far, shots.material(spec.far0), n);
    l.frustumCulled = false;
    l.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.userData.lod = l;
    if (spec.mirror) reflects(l);
    stage.scene.add(l);
  }
  if (spec && spec.mirror) reflects(m);
  stage.scene.add(m);
  scenery.push(m);
}
/* lands whose verge is plants rather than crystals or coral */
const GREEN = [0, 1, 3, 4, 6];
export function buildScenery() {
  const F = (v) => ({ far: FAR[v] });
  PROP_MATS = [
    (b) => stdMat('r_sand', Object.assign({ base: 0xdcaa80 }, b)),
    (b) => stdMat('b_cedar', Object.assign({ base: 0x9a80a8, glow: 0x2ff0c0, glowK: 1.1, vglow: 1 }, b)),
    (b) => stdMat('r_ice', Object.assign({ ice: 1, tint: 0x86acd8, top: 0xe4ecf4 }, b)),
    (b) => stdMat('r_basalt', Object.assign({ base: 0xb8a8a4, glowK: 1.4, glow: 0xff5a12 }, b)),
    (b) => stdMat('r_ruin', Object.assign({ base: 0xd2c8a4, top: 0x4d5a2c }, b)),
    (b) => stdMat('r_ice', Object.assign({ ice: 1, tint: 0x6f78e0 }, b)),
    (b) => stdMat('r_basalt', Object.assign({ base: 0x78828c, glow: 0x4aa8ff, glowK: 0.8 }, b)),
    (b) => stdMat('r_sand', Object.assign({ base: 0xd8bc92, glowK: 0.9 }, b)),
    (b) => stdMat('b_cedar', Object.assign({ base: 0x7a5c44 }, b)),
    (b) => stdMat('b_pine', Object.assign({ base: 0x9a7c58 }, b)),
    (b) => stdMat('r_cliff', Object.assign({ base: 0xbab4ac }, b)),
    (b) => stdMat('r_granite', Object.assign({ base: 0xb8c4d0, top: 0xf4f8fc }, b)),
    (b) => stdMat('r_carve', Object.assign({ base: 0xa89f80 }, b)),
    (b) => stdMat('r_cliff', Object.assign({ base: 0x8494a8, top: 0xf0f7ff }, b)),
    (b) => stdMat('r_carve', Object.assign({ base: 0xa89f80, tint: 0xe4f4ec }, b)),
    (b) => stdMat('r_basalt', Object.assign({ base: 0x8c8294 }, b)),
    (b) => stdMat('r_carve', Object.assign({ base: 0xa89f80, tint: 0xffe6c4 }, b)),
    (b) => stdMat('b_palm', Object.assign({ base: 0xa8b070 }, b))
  ];
  for (let b = 0; b < NB; b++) {
    if (natural(b)) {
      if (b !== LAKE) pool(b, 8, natureArch(b), PROP_MATS[b](Object.assign({ side: THREE.DoubleSide, ao: 0 }, F(8))), 230, true);
      natureLayers(b).forEach((l, i) => {
        l.far0 = { value: l.reach };
        pool(b, 10 + i, l.geo, layerMat(b, l, l.far0), l.step, l.cast, l);
      });
      continue;
    }
    pool(b, 8, archGeometry(b), PROP_MATS[b](Object.assign({ side: THREE.DoubleSide, ao: 0 }, F(8))), 230, true);
    sceneryGeometries(b).forEach((geo, v) => {
      /* the palms of the oasis are plants, everything else here is stone, ice or fungus */
      const leafy = b === 4 && v === 0;
      const mat = leafy
        ? floraMat({ far: FAR[v], stiff: true, sway: '0.05' })
        : v === 1 && b === 2
          ? stdMat('r_cliff', { base: 0xe6c6a0, top: 0xeef4fa, ...F(v) })
          : v === 1 && b === 5
            ? stdMat('r_cliff', { base: 0xdcee8f, top: 0xcfc4e0, ...F(v) })
            : v === 2 && b === 1
              ? stdMat(null, { rough: 0.6, glowK: 0.8, ao: 0, ...F(v) })
              : PROP_MATS[b](F(v));
      pool(
        b,
        v,
        geo,
        mat,
        v === 0
          ? 9
          : v === 1 && (b === 2 || b === 5)
            ? 4
            : v === 2 && b === 1
              ? 2.2
              : v === 1 && b === 0
                ? 14
                : v === 1 && b === 4
                  ? 4.4
                  : 6.5,
        v < 2
      );
    });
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
    /* loose stones are stone, also where the great shapes are ice */
    const rubble = (o) =>
      b === 2 ? stdMat('r_cliff', { base: 0xe6c6a0, ...o }) : b === 5 ? stdMat('r_cliff', { base: 0xe0e694, ...o }) : PROP_MATS[b](o);
    pool(b, 6, merge(a), rubble({ ao: 0, ...F(6) }), 1.6);
    pool(
      b,
      7,
      GREEN.includes(b) ? verge(b) : coverGeometry(b),
      GREEN.includes(b)
        ? floraMat({ far: FAR[7], sway: '0.3' })
        : stdMat(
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
    pool(
      b,
      9,
      geo,
      b === 2 || b === 5
        ? stdMat('r_cliff', { base: b === 2 ? 0xe6c6a0 : 0xdcee8f, top: b === 2 ? 0xdfe8f2 : 0, ...F(9) })
        : PROP_MATS[b](F(9)),
      1.6
    );
  }
}
export const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _v = new THREE.Vector3(),
  _s = new THREE.Vector3();
/* how much larger than their models the great shapes of the first eight lands stand */
const HUGE = [2.5, 2.1, 1.9, 2.1, 1.75, 1.8, 2, 1];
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
  if (d.spec) {
    const l = d.spec;
    x = side * lerp(l.x[0], l.x[1], Math.pow(Math.random(), l.pw || 1));
    k = rand(l.k[0], l.k[1]);
    /* giants stand back from a clearing and crowd in where the land closes */
    if (l.tall) {
      const o = open(d.b, s);
      x += side * o * l.tall * Math.max(0, 1 - Math.abs(x) / 60);
    }
    /* cut stone set along the road: in line, one after the other, never by chance */
    if (l.kerb) {
      _m.makeRotationY(side > 0 ? 0 : Math.PI).setPosition(side * l.x[0], 0, -s);
      _m.toArray(d.M, i * 16);
      return;
    }
    /* what grows low keeps off the trail; a crown high above it may meet the one across */
    if (l.r) x = side * Math.max(Math.abs(x), 4.8 + l.r * k * 0.8);
    else if (d.girth) x = side * Math.max(Math.abs(x), 4.5 + d.girth * k);
    if (side === clearing.side && Math.abs(s - clearing.s) < clearing.r && Math.abs(x) < 26 && l.reach > 70) {
      d.live[i] = 0;
      return;
    }
    const water = BIOMES[d.b].level === undefined ? -1.35 : BIOMES[d.b].level,
      y = l.y !== undefined ? l.y : l.float ? water + 0.02 : terrainAt(x, s);
    /* some things do not stand in water, some stand here and not there, some lie only on it */
    if ((l.dry && y < water + 0.15) || (l.float && terrainAt(x, s) > -1.5) || (l.miss && Math.random() < l.miss)) {
      d.live[i] = 0;
      return;
    }
    /* nothing grows in a stream, and trees keep clear of its banks */
    if (river.of(s) && Math.abs(river.offset(x, s)) < river.of(s).hw * (l.reach > 100 ? 1.7 : 1.25) + (l.reach > 100 ? 2 : 0)) {
      d.live[i] = 0;
      return;
    }
    /* what people built stands square to the road, its good side towards it */
    _e.set(0, l.square ? (side > 0 ? Math.PI : 0) + rand(-l.square, l.square) : rand(6.28), 0);
    _m.compose(_v.set(x, y - (l.low || 0) * k, -s), _q.setFromEuler(_e), _s.set(k, l.square ? k : k * rand(0.86, 1.18), k)).toArray(
      d.M,
      i * 16
    );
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
    k = rand(0.8, 1.35) * HUGE[d.b];
    x = side * (lava ? rand(7.4, 10) + HUGE[d.b] : rand(8, 13) + HUGE[d.b] * rand(1.6, 9));
  } else {
    x = side * (lava ? rand(6, 7) : d.b === 1 && d.v === 2 ? 5 + 7 * Math.random() ** 2 : rand(6.6, 17));
    k = rand(0.7, 1.7);
  }
  let low = d.v > 5 ? 0 : d.v === 1 && (d.b === 2 || d.b === 5) ? 1.25 * k : 0.25,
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
let phase = 0;
export function reseed(dist, keep) {
  lands(dist);
  for (const m of scenery) {
    const d = m.userData;
    if (d.v !== 8 && !awake.has(d.b)) {
      /* laid out when its turn comes */
      if (keep && d.all) continue;
      for (let i = 0; i < d.n; i++) {
        d.s[i] = dist - 42 - stride(i, d.n) * d.step - 1e-3;
        d.live[i] = 0;
      }
      d.asleep = true;
      d.all = m.count = 0;
      m.visible = false;
      if (d.lod) d.lod.visible = false;
      continue;
    }
    for (let i = 0; i < d.n; i++) {
      if (keep && d.v !== 8 && d.s[i] < dist + 160 && d.s[i] > dist - 60) continue;
      placeProp(
        m,
        i,
        d.v === 8
          ? SAVE.focus
            ? G.start + (Math.max(0, Math.floor((dist - G.start) / BIOME_LEN)) + 1 + i) * BIOME_LEN + 12
            : Math.round(dist) + 130 + i * 230
          : keep
            ? d.s[i]
            : dist - 42 + stride(i, d.n) * d.step
      );
    }
    /* spread the copying: pools take turns instead of all doing it in the same frame */
    d.at = -1e9;
    d.asleep = false;
  }
  phase = 0;
}
/* The lands that will be in reach soon. How soon depends on how fast he runs: a pool needs a few seconds to be laid out. */
const awake = new Set();
function lands(dist) {
  awake.clear();
  const reach = 330 + G.speed * 5;
  for (let s = dist - 60; s < dist + reach + 60; s += 60) {
    const z = zoneAt(Math.min(s, dist + reach));
    awake.add(z[0]);
    awake.add(z[1]);
  }
  /* once he is down, the first land of the next journey can start loading */
  const next = state === 'gameover' && ahead ? [...awake, ahead[0]] : [...awake],
    race = G.order.length === 1, // its walls and planks are the same in every land
    key = next.join() + race;
  if (key !== wanted) {
    wanted = key;
    photos.want(next, race ? ['r_granite', 'b_pine'] : []);
  }
}
let wanted = '';
/* one matrix from place i to place j. A view of the list for each plant would be hundreds of small objects in every picture */
function move(from, i, to, j) {
  for (let a = i * 16, b = j * 16, end = a + 16; a < end;) to[b++] = from[a++];
}
export function updateScenery(dist) {
  const back = state === 'menu' || stage.camT < 0.98 ? 42 : 11,
    thin = perf.soft.thin,
    step = clamp(G.speed * 0.14, 3, 7); // copy the instances less often when the ground goes by faster
  lands(dist);
  let wake = 1;
  for (const m of scenery) {
    const d = m.userData;
    /* A land that is nowhere near costs nothing at all. When it comes into reach its pools are woken one a frame, far
       beyond what can be seen, so there is never a frame with all the work in it. */
    if (d.v !== 8) {
      if (!awake.has(d.b) && (d.asleep || !d.all)) {
        d.asleep = true;
        continue;
      }
      if (d.asleep) {
        if (!wake) continue;
        wake--;
        d.asleep = false;
      }
    }
    m.position.z = dist;
    if (d.lod) d.lod.position.z = dist;
    let dirty = Math.abs(dist - d.at) > step || d.back !== back || (d.thin !== thin && state !== 'playing');
    for (let i = 0; i < d.n; i++)
      if (d.s[i] < dist - 42) {
        placeProp(m, i, d.s[i] + (d.v === 8 && SAVE.focus ? BIOME_LEN * 2 : Math.ceil((dist - 42 - d.s[i]) / d.span) * d.span));
        dirty = true;
      }
    if (!dirty) continue;
    d.at = d.at < -1e8 ? dist - ((phase += 0.618) % 1) * step : dist;
    d.back = back;
    d.thin = thin;
    /* shadows fall this far towards him, so that is how much earlier a tall thing has to start casting */
    const cast = SHADOW_REACH + (d.high > 6 ? Math.min(34, d.high * clamp(-look.dir.z / Math.max(0.2, look.dir.y), 0, 1.4) * 0.8) : 0),
      behind = Math.min(42, Math.max(back, 10 + d.wide));
    const A = m.instanceMatrix.array,
      lim = d.v === 8 ? d.n : Math.max(4, Math.round(d.n * thin)),
      L = d.lod,
      /* pictures take over from the plants nearer to him on slower phones, but the border moves a few metres at a time */
      goal = L ? d.spec.swap * (thin < 0.9 ? 0.65 : 1) : 1e9,
      swap = (d.swap = d.swap && state === 'playing' ? d.swap + clamp(goal - d.swap, -3, 3) : goal),
      edge = d.reach * 0.96;
    let c = 0,
      e = 0;
    for (let ring = 0; ring < 2; ring++) {
      for (let i = 0; i < d.n; i++) {
        const z = d.s[i] - dist;
        /* a slower phone gets fewer plants: they are left out where they would grow from nothing, never taken away in view */
        if (!ring && (z > edge || z < -behind || state !== 'playing')) d.on[i] = +(i < lim);
        if (!d.on[i] || !d.live[i] || z < -behind || z > d.reach + step || z < cast === !!ring) continue;
        if (z > swap) {
          move(d.M, i, L.instanceMatrix.array, e);
          e++;
          continue;
        }
        move(d.M, i, A, c);
        c++;
      }
      if (!ring) d.near = c;
    }
    if (L) {
      L.count = e;
      L.visible = e > 0;
      if (e) {
        L.instanceMatrix.clearUpdateRanges();
        L.instanceMatrix.addUpdateRange(0, e * 16);
        L.instanceMatrix.needsUpdate = true;
      }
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
