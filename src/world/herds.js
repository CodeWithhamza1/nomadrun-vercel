import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { BIOME_LEN } from '../core/constants.js';
import { clamp, damp, pick, rand } from '../core/helpers.js';
import { biomeAt } from '../data/biomes.js';
import { G, state } from '../game/state.js';
import { stage } from '../render/stage.js';
import { animalDepth, animalMesh, animalMat } from './animals.js';
import { look } from './look.js';
import { river } from './rivers.js';
import { terrainAt } from './terrain.js';

/* What lives beside the trail. Grazing animals lift their heads when the runner comes near and bolt, some of them along the
   trail, so that for a few seconds he runs with a herd. None of them ever comes onto it. Travellers walk with their camels and do not mind him.
   size  how many    x  how far from the middle    run  top speed when fleeing, 0 = does not flee    along  flees along the trail */
const KINDS = {
  horse: { n: [4, 6], x: [5.8, 9], run: 24, along: 1, lands: [9, 6], stride: 4.6 },
  gazelle: { n: [5, 8], x: [5.2, 8.6], run: 24, along: 0.85, lands: [0, 9, 16], stride: 3.4 },
  deer: { n: [3, 5], x: [5.2, 7.4], run: 22, along: 0.85, lands: [8, 4, 11, 17], stride: 3.6 },
  oryx: { n: [2, 4], x: [5.6, 9], run: 20, along: 0.75, lands: [0, 7], stride: 3.6 },
  ibex: { n: [3, 5], x: [5.2, 8], run: 18, along: 0.7, lands: [10, 2, 3, 13, 15], stride: 2.8 },
  fox: { n: [1, 2], x: [4.8, 6.4], run: 18, along: 0.9, lands: [11, 2, 5, 13], stride: 1.7 },
  camel: { n: [2, 4], x: [5.1, 5.7], run: 0, lands: [0, 7, 4, 9, 10, 16], stride: 2.1, file: 4.4 }
};
const PACE = 1.25; // a caravan on foot, m/s
const MAX = 8;
const FAR = '-far',
  VERGE = 4.7, // metres from the middle: the trail is his, no animal sets foot on it
  NEAR = 42; // metres ahead up to which they are drawn in full and drop a shadow
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _v = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _e = new THREE.Euler();

export const herds = {
  mesh: {},
  list: [],
  next: 0,
  last: '',
  build() {
    const coat = animalMat(),
      cloth = animalMat(true),
      depth = animalDepth();
    for (const k of [...Object.keys(KINDS), 'walkerA', 'walkerB'])
      for (const far of [0, 1]) {
        const m = animalMesh(k, MAX, k.startsWith('walker') ? cloth : coat, depth, far);
        m.count = 0;
        m.visible = false;
        stage.scene.add(m);
        this.mesh[far ? k + FAR : k] = m;
      }
  },
  show(on) {
    for (const k in this.mesh) {
      this.mesh[k].count = on ? 1 : 0;
      this.mesh[k].visible = on;
    }
  },
  reset(dist) {
    this.list.length = 0;
    this.next = dist + rand(50, 90);
    this.last = '';
  },
  place(s, kind) {
    const run = s - G.start,
      into = ((run % BIOME_LEN) + BIOME_LEN) % BIOME_LEN,
      b = biomeAt(run),
      c = kind
        ? [kind]
        : Object.keys(KINDS).filter((k) => KINDS[k].lands.includes(b) && k !== this.last && !this.list.some((h) => h.k === k));
    if (!c.length || (!kind && run > 100 && (into < 70 || into > BIOME_LEN - 110))) return;
    const wet = river.of(s);
    if (wet && Math.abs(wet.s - s) < 40) return;
    const k = pick(c),
      q = KINDS[k],
      side = Math.random() < 0.5 ? -1 : 1,
      n = Math.round(rand(q.n[0], q.n[1])),
      way = q.file && Math.random() < 0.5 ? 1 : -1, // -1 the way he runs, 1 towards him
      base = rand(q.x[0], q.x[1]);
    this.last = k;
    const one = (kind2, i) => ({
      k: kind2,
      s: q.file ? s + i * q.file : s + rand(-7, 7),
      x: side * (q.file ? base + Math.sin(i * 1.7) * 0.25 : clamp(base + rand(-2, 2.4), q.x[0], q.x[1] + 1)),
      yaw: q.file ? (way > 0 ? Math.PI : 0) : rand(0, 6.28),
      size: rand(0.86, 1.08),
      ph: rand(0, 6.28),
      v: q.file ? PACE : 0,
      amp: q.file ? 0.34 : 0,
      down: q.file ? 0 : Math.random() < 0.75 ? 1 : 0,
      look: rand(1, 5),
      run: 0,
      hold: rand(0, 0.5),
      off: Math.random() < q.along ? 0 : 1
    });
    const all = Array.from({ length: n }, (_, i) => one(k, i));
    if (q.file) {
      all.push(one('walkerA', way > 0 ? -0.55 : n - 0.4));
      if (n > 2) all.push(one('walkerB', way > 0 ? n - 0.4 : -0.55));
    }
    this.list.push({ k, q, way, side, all });
  },
  update(dt, dist) {
    if (state !== 'menu' && this.next < dist + 230) {
      this.place(this.next);
      this.next += rand(110, 210);
    }
    const n = {};
    for (let i = this.list.length - 1; i >= 0; i--) {
      const h = this.list[i];
      let gone = true;
      for (const a of h.all) {
        const q = h.q,
          z = dist - a.s;
        if (z < 14 && z > -400) gone = false;
        else continue;
        if (q.run) {
          const near = z > -(24 + G.speed * 1.05) - a.hold * 12 && state !== 'menu';
          if (near && !a.run) {
            a.run = 1;
            if (!h.fled) audio.play('bolt', 0, { kind: a.k, at: [a.x, z], still: 1 });
            h.fled = true;
          }
          if (a.run) {
            /* away from the trail first, then with it. He is a little faster, so the herd falls behind in the end */
            const top = Math.min(q.run, Math.max(9, G.speed * 0.86)) * (0.94 + a.hold * 0.12);
            a.v = damp(a.v, top, 1.9, dt);
            a.down = damp(a.down, 0, 9, dt);
            const side = Math.sign(a.x) || h.side,
              out = a.x * side,
              /* most of them keep to the verge, side by side with the trail, where he can see them; the rest make for the open */
              want = a.off ? -side * 0.6 : side * clamp((out - VERGE - a.hold * 3.4) * 0.22, out < VERGE ? -0.9 : -0.35, 0.3);
            a.yaw = turnTo(a.yaw, want, 3.6 * dt);
            /* never on the trail itself */
            if (out < VERGE) a.x += side * Math.min(VERGE - out, 9 * dt);
          } else {
            a.look -= dt;
            if (a.look < 0) {
              a.look = rand(1.5, 6);
              a.want = Math.random() < 0.7 ? 1 : 0;
            }
            if (z > -60) a.want = 0;
            a.down = damp(a.down, a.want === undefined ? a.down : a.want, 2.2, dt);
          }
        } else if (!h.fled && z > -18 && state !== 'menu') {
          h.fled = true;
          audio.play('caravan', 0, { at: [a.x, z] });
        }
        a.s += Math.cos(a.yaw) * a.v * dt;
        a.x -= Math.sin(a.yaw) * a.v * dt;
        const gallop = clamp((a.v - 5) / 5, 0, 1);
        a.amp = damp(a.amp, a.v < 0.2 ? 0 : q.file ? 0.33 : 0.42 + gallop * 0.3, 5, dt);
        a.ph += (a.v / (q.stride * (0.55 + gallop * 0.6) * a.size)) * 6.283 * dt;
        if (z < -260) continue;
        const id = z < -NEAR ? a.k + FAR : a.k,
          m = this.mesh[id],
          j = n[id] || 0;
        if (j >= MAX) continue;
        n[id] = j + 1;
        _m.compose(_v.set(a.x, terrainAt(a.x, a.s) - 0.03, z), _q.setFromEuler(_e.set(0, a.yaw, 0)), _s.setScalar(a.size));
        m.setMatrixAt(j, _m);
        m.userData.gait.setXYZW(j, a.ph, a.amp, a.down, gallop);
        if (a.run && a.v > 6 && z > -45 && Math.random() < dt * 7)
          stage.fx.add(a.x, 0.15, z + 0.5, rand(-0.6, 0.6), rand(0.4, 1.3), 2, 0.3, 0.7, DUST(), -1, 2, 0);
      }
      if (gone) this.list.splice(i, 1);
    }
    for (const k in this.mesh) {
      const m = this.mesh[k],
        c = n[k] || 0;
      m.visible = c > 0;
      if (m.count !== c) m.count = c;
      if (c) m.instanceMatrix.needsUpdate = m.userData.gait.needsUpdate = true;
    }
  }
};
const turnTo = (a, b, k) => {
  let d = (b - a) % 6.28318;
  if (d > 3.14159) d -= 6.28318;
  if (d < -3.14159) d += 6.28318;
  return a + clamp(d, -k, k);
};
const DUST = () => look.dust;
