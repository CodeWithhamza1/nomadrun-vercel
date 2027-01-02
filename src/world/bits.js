import * as THREE from 'three';
import { clamp, pick, rand } from '../core/helpers.js';
import { biomeAt } from '../data/biomes.js';
import { of } from '../data/realms.js';
import { audio } from '../audio/audio.js';
import { G, p, state } from '../game/state.js';
import { part, rock } from '../render/geometry.js';
import { stdMat } from '../render/shaders.js';
import { stage } from '../render/stage.js';
import { river } from './rivers.js';

/* What lies loose on the trail and answers to him. Stones are kicked away by the foot that strikes them: they fly, bounce,
   roll and come to rest somewhere else. Leaves weigh nothing: they lie flat until he rushes past, then the air he drags
   along lifts them, turns them over and lets them sink behind him. Everything stays where it ends up. */
const N = 58,
  SPAN = 84;
/* for each land: colours of its stones and how many of the slots they fill, the same for its leaves */
const LAND = [
  [[0xcaa27a, 0xa87a56, 0xe6d6bc], 1, [0xb08a4e, 0x8a6a3c], 0.25],
  [[0x6a5f86, 0x4a4468], 0.6, [0x8f5fc0, 0x4fb8a0, 0x5a3a8a], 0.7],
  [[0xb8dcf0, 0xe8f6ff, 0x7fb0cc], 0.9, [0xffffff], 0],
  [[0x3c3230, 0x5a4a46, 0x241d1c], 1, [0x2a2220, 0x6a5a54], 0.7],
  [[0xa89a72, 0x7c7456], 0.7, [0x7a9a3c, 0xb0a04a, 0x4f7a34], 0.8],
  [[0x9a6ad0, 0xc79af0, 0x5a3a94], 0.9, [0xffffff], 0],
  [[0x6e7884, 0x4a525c], 1, [0x5a6068, 0x7a7a70], 0.4],
  [[0xf2e6d0, 0xe8b8a0, 0xcfd8d4], 0.9, [0x6a8a4a, 0x8a6a3a], 0.3],
  [[0x7c756a, 0x5c564c], 0.6, [0xa8662a, 0x8a4a1e, 0xc79a3a, 0x6a7a34], 1],
  [[0xb09a78, 0x8a7a60], 0.7, [0xd0922c, 0xb86a24, 0xe0b84a, 0x9a8a3a], 1],
  [[0x9a948c, 0x74706a, 0xb8b0a4], 1, [0x9a7a44, 0x7a6a3a], 0.3],
  [[0xf4f8fc, 0xd4e0ec], 0.7, [0x5a4a30, 0x7a5a34], 0.2],
  [[0x9a927c, 0x6f6a58], 0.8, [0xd8b02c, 0x6f8a2c, 0xb8862a, 0x4f7a2a], 1],
  ...of('bag'),
  [[0xffffff], 0, [0xffffff], 0] // nothing lies on a road that is raced on
];
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _v = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _c = new THREE.Color();
/* a leaf: folded along the middle, curled at the edges */
function leaf() {
  const g = new THREE.PlaneGeometry(1, 1, 4, 5);
  g.rotateX(-Math.PI / 2);
  const q = g.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const v = q.getZ(i) + 0.5,
      w = Math.sin(Math.min(1, v * 0.94 + 0.06) * Math.PI) ** 0.8 * (1 - 0.25 * v) * 0.62,
      x = q.getX(i) * 2 * w * 0.5;
    q.setXYZ(i, x, Math.abs(x) * 0.42 + 0.08 * Math.sin(v * 3), q.getZ(i));
  }
  g.computeVertexNormals();
  return part(g, 0xffffff);
}
class Heap {
  constructor(geo, mat, light) {
    this.light = light;
    this.mesh = new THREE.InstancedMesh(geo, mat, N);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.list = Array.from({ length: N }, (_, i) => ({
      i,
      s: -1e9,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      vs: 0,
      r: [0, 0, 0],
      w: [0, 0, 0],
      k: 0,
      on: false,
      t: 0
    }));
    this.mesh.setColorAt(0, _c);
    stage.scene.add(this.mesh);
  }
  lay(o, s) {
    const L = LAND[biomeAt(s - G.start)],
      cols = this.light ? L[2] : L[0],
      share = this.light ? L[3] : L[1];
    o.s = s;
    o.on = false;
    /* more of it at the edges, where nobody walks */
    o.x = (Math.random() < 0.5 ? -1 : 1) * 4.5 * Math.pow(Math.random(), 0.72);
    o.k = Math.random() < share && !river.blocks(s) ? (this.light ? rand(0.13, 0.25) : 0.035 + 0.085 * Math.random() ** 2.2) : 0;
    o.y = this.light ? 0.014 : o.k * 0.3;
    o.r[0] = this.light ? rand(-0.12, 0.12) : rand(6.28);
    o.r[1] = rand(6.28);
    o.r[2] = this.light ? rand(-0.12, 0.12) : rand(6.28);
    this.mesh.setColorAt(o.i, _c.set(pick(cols)).multiplyScalar(rand(0.75, 1.15)));
    this.mesh.instanceColor.needsUpdate = true;
    this.put(o);
  }
  put(o) {
    _m.compose(_v.set(o.x, o.y, -o.s), _q.setFromEuler(_e.set(o.r[0], o.r[1], o.r[2])), _s.setScalar(o.k));
    this.mesh.setMatrixAt(o.i, _m);
    this.dirty = true;
  }
}
export const bits = {
  build() {
    this.stones = new Heap(part(rock(1, 0.3, 9, 1), 0xffffff), stdMat(null, { rough: 0.95, ao: 0, lift: 1.25 }), false);
    this.leaves = new Heap(leaf(), stdMat(null, { rough: 0.8, ao: 0, side: THREE.DoubleSide }), true);
  },
  reset(dist) {
    for (const h of [this.stones, this.leaves]) for (const o of h.list) h.lay(o, dist - 8 + ((o.i + Math.random()) / N) * SPAN);
  },
  /* a foot comes down at x: whatever lies under it goes flying ahead */
  step(x, dist) {
    for (const o of this.stones.list) {
      if (!o.k || o.on) continue;
      const dx = o.x - x,
        ds = o.s - dist;
      if (Math.abs(dx) > 0.42 || ds < -0.35 || ds > 0.6) continue;
      const light = clamp(0.06 / o.k, 0.4, 1.5);
      o.on = true;
      o.t = 0;
      o.vx = (dx * 5 + rand(-1.6, 1.6)) * light;
      o.vy = rand(1.4, 3.6) * light;
      o.vs = G.speed * rand(0.75, 1.3);
      for (let j = 0; j < 3; j++) o.w[j] = rand(-16, 16);
      audio.play('pebble', 0, { vol: light, pan: clamp(o.x / 4, -1, 1) });
    }
  },
  update(dt, dist, gust) {
    for (const h of [this.stones, this.leaves]) {
      h.mesh.position.z = dist;
      for (const o of h.list) {
        if (o.s < dist - 9 || o.s > dist + SPAN + 40)
          h.lay(o, (o.s < dist - 60 || o.s > dist + SPAN + 40 ? dist - 8 + (o.i / N) * SPAN : o.s + SPAN) + rand(-0.6, 0.6));
        if (!o.k) continue;
        if (h.light) this.blow(h, o, dt, dist, gust);
        else if (o.on) this.roll(h, o, dt);
      }
      if (h.dirty) h.mesh.instanceMatrix.needsUpdate = true;
      h.dirty = false;
    }
  },
  roll(h, o, dt) {
    const rest = o.k * 0.3;
    o.t += dt;
    o.vy -= 9.81 * 1.3 * dt;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.s += o.vs * dt;
    for (let j = 0; j < 3; j++) o.r[j] += o.w[j] * dt;
    if (o.y < rest) {
      o.y = rest;
      /* hard ground gives back a third; what is left goes into rolling, and the ground eats that too */
      o.vy = o.vy < -0.8 ? -o.vy * rand(0.25, 0.42) : 0;
      const hold = o.vy ? 0.66 : Math.exp(-5.5 * dt);
      o.vx = o.vx * hold + (o.vy ? rand(-0.5, 0.5) : 0);
      o.vs *= hold;
      o.w[0] = -o.vs / Math.max(o.k * 0.8, 0.04);
      o.w[1] *= hold;
      o.w[2] = -o.vx / Math.max(o.k * 0.8, 0.04);
      if (!o.vy && Math.abs(o.vs) < 0.25 && Math.abs(o.vx) < 0.25) o.on = false;
    }
    if (Math.abs(o.x) > 5.2) o.vx *= -0.4;
    h.put(o);
  },
  blow(h, o, dt, dist, gust) {
    const dx = o.x - p.x,
      ds = o.s - dist,
      /* the wake: strongest just behind him, reaching further the faster he goes */
      near = state === 'menu' ? 0 : Math.exp(-((dx / 1.05) ** 2) - ((ds + 0.7) / 1.25) ** 2) * clamp(1.4 - p.y * 0.7, 0, 1),
      pull = near * G.speed;
    if (!o.on) {
      if (pull < 3.2 && !(gust > 0.55 && Math.random() < dt * 0.25)) return;
      o.on = true;
      o.t = rand(6.28);
      o.vy = 0.6;
      for (let j = 0; j < 3; j++) o.w[j] = rand(-7, 7);
    }
    o.t += dt;
    const drag = Math.exp(-2.6 * dt),
      up = o.y > 0.03;
    /* carried along, thrown outwards, sucked in again behind */
    o.vs += pull * 3.4 * dt;
    o.vx += (Math.sign(dx || 1) * near * 9 * (ds > -0.6 ? 1 : -0.8) + Math.sin(o.t * 5.3 + o.i) * (up ? 5 : 0) + gust * 2.4) * dt;
    o.vy += (near * 17 - 3.4 + Math.sin(o.t * 7.1) * (up ? 2.2 : 0)) * dt;
    o.vs *= drag;
    o.vx *= drag;
    o.vy = Math.max(o.vy * drag, -1.3);
    o.s += o.vs * dt;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    const spin = up ? 1 : 0.2;
    for (let j = 0; j < 3; j++) o.r[j] += o.w[j] * spin * dt * clamp(Math.abs(o.vs) * 0.3 + 0.5, 0.4, 1.6);
    if (o.y <= 0.014) {
      o.y = 0.014;
      o.vy = Math.max(0, o.vy);
      /* settles flat */
      o.r[0] *= Math.exp(-9 * dt);
      o.r[2] *= Math.exp(-9 * dt);
      if (pull < 1 && Math.abs(o.vs) < 0.3 && Math.abs(o.vx) < 0.3) {
        o.on = false;
        o.r[0] = rand(-0.12, 0.12);
        o.r[2] = rand(-0.12, 0.12);
      }
    }
    h.put(o);
  }
};
