import * as THREE from 'three';
import { BIOME_LEN, LOOK_IN, LOOK_OUT } from '../core/constants.js';
import { lerp, smooth } from '../core/helpers.js';
import { BIOMES, LAKE, biomeAt } from '../data/biomes.js';
import { G, state } from '../game/state.js';
import { U } from '../render/stage.js';
import { bits } from './bits.js';
import { herds } from './herds.js';
import { landmarks } from './landmarks.js';
import { reseed } from './scenery.js';
import { setGround, zone } from './terrain.js';

export const look = {};
// current interpolated environment values
export let lookT = -1,
  biome = 0;
export const COLS = [
    'sky',
    'haze',
    'sun',
    'hemiS',
    'hemiG',
    'rim',
    'path',
    'cloud',
    'sil',
    'mote',
    'refl',
    'lift',
    'gain',
    'shaft',
    'mist',
    'strata',
    'dust'
  ],
  NUMS = ['sunI', 'hemiI', 'rimI', 'fog', 'ice', 'wet', 'sat', 'shaftA', 'mistA', 'glare', 'wild'];
export function readLook(b) {
  const s = BIOMES[b],
    o = {};
  for (const c of COLS) o[c] = new THREE.Color(s[c]);
  for (const n of NUMS) o[n] = s[n];
  if (s.wild === undefined) o.wild = 1; // how strongly the trail winds here
  o.dir = new THREE.Vector3(...s.sunDir).normalize();
  o.stars = s.p[1];
  o.aurora = s.p[2];
  o.clouds = s.p[0];
  o.air = new THREE.Vector4(0, 0, 0, 0).setComponent(s.air || 0, s.airK === undefined ? 1 : s.airK);
  return o;
}
/* a race may have its own light (race/sky.js) */
let over = null;
export function dress(f) {
  over = f;
  lookT = -1;
}
export function mixLook(a, b, t) {
  for (const c of COLS) (look[c] || (look[c] = new THREE.Color())).lerpColors(a[c], b[c], t);
  for (const n of [...NUMS, 'stars', 'aurora', 'clouds']) look[n] = lerp(a[n], b[n], t);
  (look.air || (look.air = new THREE.Vector4())).lerpVectors(a.air, b.air, t);
  (look.dir || (look.dir = new THREE.Vector3())).lerpVectors(a.dir, b.dir, t).normalize();
  if (over) over(look);
}
export const LOOKS = BIOMES.map((_, b) => readLook(b));
/* read the road: which border is near, and how far through it we are */
export function syncZone(dist) {
  if (state === 'menu') G.start = dist + 16.2;
  const r = dist - G.start,
    k = Math.max(0, Math.round((r - 75) / BIOME_LEN)),
    bd = k * BIOME_LEN,
    on = G.order.length > 1 && k > 0 && r > bd - 285 && r < bd + 130,
    a = on ? biomeAt(bd - 1) : biomeAt(r),
    b = on ? biomeAt(bd + 1) : a,
    key = a + '|' + b + '|' + on + '|' + (state === 'menu' ? 0 : G.start.toFixed(1) + G.order);
  if (key !== zone.key) {
    const run = key.split('|')[3];
    if (run !== zone.run) {
      /* leaving the menu keeps the land he is standing in: only what lies out of sight is laid afresh */
      const same = zone.run && zone.run[0] === '0' && run[0] !== '0' && zone.a === a;
      zone.run = run;
      reseed(dist, same);
      if (!same) landmarks.reset(dist);
      herds.reset(dist);
      bits.reset(dist);
    }
    zone.key = key;
    setGround('A', a);
    setGround('B', b);
    U.uMix.value = on ? 1 : 0;
    lookT = -1;
  }
  zone.a = a;
  zone.b = b;
  zone.on = on;
  zone.bd = U.uBd.value = G.start + bd;
  const t = on ? smooth((r - bd + LOOK_IN) / (LOOK_IN + LOOK_OUT)) : 0;
  if (t !== lookT) {
    lookT = zone.t = t;
    mixLook(LOOKS[a], LOOKS[b], t);
  }
}
/* gameplay's idea of the current biome; the picture follows the road by itself */
export function setBiome(b, fresh) {
  biome = b;
  if (fresh) zone.key = zone.run = '';
}
