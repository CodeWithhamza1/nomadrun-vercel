import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { LANE } from '../core/constants.js';
import { buzz, clamp, damp, pick, rand, seeded } from '../core/helpers.js';
import { LANDS } from '../data/biomes.js';
import { levelOf, tune } from '../data/levels.js';
import { of } from '../data/realms.js';
import { coinValue } from './coin-value.js';
import { director } from './director.js';
import { finds } from './finds.js';
import { hoard } from './hoard.js';
import { give, take } from './obstacles.js';
import { powers } from './powerups.js';
import { satchel } from './satchel.js';
import { G, p } from './state.js';
import { profile } from '../player/profile.js';
import { M4, boxUV, cliff, cone, cyl, merge, part, rock, vn3 } from '../render/geometry.js';
import { stdMat } from '../render/shaders.js';
import { toned, wearRock } from '../render/photos.js';
import { stage } from '../render/stage.js';
import { landmarks } from '../world/landmarks.js';
import { ui } from '../ui/ui.js';

/* Where the trail splits. A ridge rises in the middle and the runner has to choose a side, and stay on it:

   trail    a quiet path, or a row of traps with silver, gold and a chest at the end
   vault    an iron door that takes a key; behind it the best treasure there is. Or keep the key and go round
   water    a torrent to wade, which costs a shield (or the storm gains), against the long way round
   shelter  a surge of the storm is coming: the lee of the cliff is safe but trapped, the open side pays whoever dashes through it
   secret   no sign at all, only a few fireflies

   The two sides are laid out at the same time and every one of them can be run. Going to the wrong side never kills. */
export const SIDES = {
  trail: [
    ['Quiet path', 'feather'],
    ['Traps and treasure', 'chest']
  ],
  vault: [
    ['Way round', 'feather'],
    ['Costs a key', 'key']
  ],
  water: [
    ['Long way, storm gains', 'gust'],
    ['Torrent, needs a shield', 'shield']
  ],
  shelter: [
    ['Shelter', 'shield'],
    ['Open: dash through', 'rush']
  ]
};
const STONE = [
    0xb98a5c,
    0x57457c,
    0xa9c8dc,
    0x5a4c48,
    0xa08a5e,
    0x8d74b0,
    0x68727c,
    0xb8a27c,
    0x7d7a6c,
    0xa89468,
    0x8f8a84,
    0xa3b2c0,
    0x868268,
    ...of('stone')
  ],
  TOP = [
    0xd9b48c,
    0x2fa89a,
    0xf0f8ff,
    0x8a3a24,
    0x6f8a4a,
    0xd8a8ff,
    0x8a949e,
    0x5fa08a,
    0x5f8236,
    0xb8a84a,
    0xa8a49c,
    0xf4f8fc,
    0x4f7434,
    ...of('top')
  ];
const LEN = 5.2, // one block of the ridge
  MAX = 60;
/* what has settled on a stone: moss, snow or ash, wherever it lies flat enough, thinner towards the edges */
function settled(g, b) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    c = g.attributes.color,
    t = new THREE.Color(TOP[b]).multiplyScalar(SNOWY.includes(b) ? 1.9 : 1.1),
    v = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const k = clamp((n.getY(i) - 0.42 + (vn3(p.getX(i) * 2.3, p.getY(i) * 1.7, p.getZ(i) * 1.9 + b) - 0.5) * 0.7) * 2.6, 0, 1);
    if (!k) continue;
    v.fromBufferAttribute(c, i).lerp(t, k * 0.88);
    c.setXYZ(i, v.r, v.g, v.b);
  }
  return g;
}
const SNOWY = [2, 11, 13],
  GRASSY = [4, 8, 9, 12, 14, 17];
/* a ridge that has always been there: one long outcrop of bedded rock, rubble at its foot, and whatever the land grows on top */
function ridge(b) {
  const q = seeded(b * 97 + 3),
    stone = (k) => new THREE.Color(STONE[b]).multiplyScalar(k),
    a = [
      part(cliff(1.9, 1.75, LEN * 1.12, 900 + b * 9, { sx: 3, sy: 5, sz: 8, taper: 0.42, fine: true }), stone(0.95)),
      part(cliff(1.35, 2.5, LEN * 0.4, 903 + b * 9, { sx: 3, sy: 5, sz: 4, taper: 0.4 }), STONE[b], M4(0.1, 0, LEN * 0.22, 0, 0.2))
    ];
  for (let i = 0; i < 9; i++)
    a.push(
      part(
        rock(0.2 + q() * 0.22, 0.26, 930 + i, 0),
        stone(0.8 + q() * 0.35),
        M4((i % 2 ? 1 : -1) * (0.72 + q() * 0.3), 0.06, (q() - 0.5) * LEN, 0, q() * 6)
      )
    );
  /* loose stones that lie half sunk on its back */
  for (let i = 0; i < 6; i++)
    a.push(
      part(
        rock(0.14 + q() * 0.16, 0.26, 950 + i, 0),
        stone(0.85 + q() * 0.3),
        M4((q() - 0.5) * 0.7, 1.5 + q() * 0.14, (q() - 0.5) * LEN, q(), q() * 6)
      )
    );
  const all = [settled(merge(a), b)];
  if (GRASSY.includes(b))
    for (let i = 0; i < 16; i++) {
      const x = (q() - 0.5) * (i % 2 ? 1 : 2.1),
        z = (q() - 0.5) * LEN,
        y = i % 2 ? 1.5 : 0.02;
      for (let k = 0; k < 6; k++)
        all.push(
          part(
            new THREE.ConeGeometry(0.022, 0.3 + q() * 0.3, 3, 2).translate(0, 0.18, 0),
            new THREE.Color(TOP[b]).multiplyScalar(0.8 + q() * 0.7),
            M4(x + (q() - 0.5) * 0.12, y, z + (q() - 0.5) * 0.12, (q() - 0.5) * 1.1, 0, (q() - 0.5) * 1.1)
          )
        );
    }
  return merge(all);
}
/* the other wall of a cleft */
const wall = (b) => part(cliff(5, 11, 9, 980 + b, { sx: 5, sy: 10, sz: 7, taper: 0.3 }), new THREE.Color(STONE[b]).multiplyScalar(0.9));
const post = () =>
  merge([
    part(cyl(0.09, 0.13, 3.7, 8), 0x5a4230, M4(0, 1.85, 0)),
    part(new THREE.BoxGeometry(1.25, 0.34, 0.09), 0x8a6a44, M4(-0.55, 3.2, 0.06, 0, 0, 0.07)),
    part(new THREE.BoxGeometry(1.25, 0.34, 0.09), 0x7a5c3a, M4(0.55, 2.78, 0.06, 0, 0, -0.06)),
    part(cone(0.24, 0.36, 4).rotateZ(Math.PI / 2), 0x8a6a44, M4(-1.3, 3.25, 0.06)),
    part(cone(0.24, 0.36, 4).rotateZ(-Math.PI / 2), 0x7a5c3a, M4(1.3, 2.73, 0.06))
  ]);
const cloth = (col) => part(new THREE.PlaneGeometry(0.62, 1.1, 2, 4).translate(0, -0.55, 0), col, null, 0.18);
/* a doorway of dressed stone with an iron leaf */
const frame = () => {
  const a = [];
  for (const k of [-1, 1]) {
    a.push(part(cliff(1.05, 4.3, 1.2, 960 + k, { sx: 3, sy: 8, sz: 3, taper: 0.12 }), 0xa89878, M4(k * 1.62, 0, 0)));
    a.push(part(boxUV(new THREE.BoxGeometry(0.42, 3.7, 0.9)), 0xb8a888, M4(k * 1.14, 1.75, 0)));
  }
  a.push(part(cliff(4.4, 1.5, 1.3, 967, { sx: 7, sy: 3, sz: 3, taper: 0.3 }), 0x9a8a6a, M4(0, 3.75, 0)));
  a.push(part(new THREE.TorusGeometry(0.3, 0.07, 8, 20), 0xffc64a, M4(0, 4.2, 0.72), 0.6));
  return merge(a);
};
const leaf = () => {
  const a = [part(new THREE.BoxGeometry(2, 3.5, 0.16), 0x3a3f4a, M4(1, 1.8, 0), 0, 1.2)];
  for (let i = 0; i < 4; i++) a.push(part(new THREE.BoxGeometry(2.04, 0.14, 0.22), 0x6a5a3a, M4(1, 0.4 + i * 0.95, 0), 0.1));
  a.push(part(new THREE.TorusGeometry(0.2, 0.05, 8, 18), 0xffc64a, M4(1, 1.75, 0.16), 0.7));
  return merge(a);
};
const wrap = (geos, mat) => () => {
  const g = new THREE.Group();
  for (const q of geos) {
    const m = new THREE.Mesh(q, mat);
    m.castShadow = true;
    m.frustumCulled = false;
    g.add(m);
  }
  stage.scene.add(g);
  return g;
};
let stoneMat, goldMat, water;
const ridges = [],
  walls = [];
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _v = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _e = new THREE.Euler();

export const forks = {
  cur: null,
  at: 0,
  last: '',
  storming: false,
  build() {
    stoneMat = stdMat('r_granite');
    goldMat = stdMat(null, { rough: 0.7, side: THREE.DoubleSide });
    water = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1, 1, 24).rotateX(-Math.PI / 2), stdMat(null, { rough: 0.08, metal: 0.35, ao: 0 }));
    water.geometry = part(water.geometry, 0x1c4a58, null, 0.04);
    water.visible = water.frustumCulled = false;
    stage.scene.add(water);
    this.post = wrap([post()], stdMat('bark', { lift: 1.5, mask: false }))();
    this.safe = new THREE.Mesh(cloth(0xf2ead6), goldMat);
    this.risk = new THREE.Mesh(cloth(0xb3202c), goldMat);
    this.post.add(this.safe, this.risk);
    this.post.visible = false;
    give(this.gate());
    /* never seen: it only stays in the scene so that the shader for single stone things is built at the start */
    wrap([leaf()], stoneMat)().visible = false;
  },
  gate() {
    return take('vaultgate', () => {
      const g = wrap([frame(), leaf()], stoneMat)();
      g.children[1].position.x = -1;
      return g;
    });
  },
  /* one mesh per land, made the first time a fork stands there; never more than two are kept drawn */
  ridge(b) {
    wearRock(stoneMat, b, toned(b, STONE[b]));
    if (!ridges[b]) {
      const m = new THREE.InstancedMesh(ridge(b), stoneMat, MAX);
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      stage.scene.add(m);
      ridges[b] = m;
    }
    return ridges[b];
  },
  wall(b) {
    if (!walls[b]) {
      const m = new THREE.InstancedMesh(wall(b), stoneMat, 24);
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      stage.scene.add(m);
      walls[b] = m;
    }
    return walls[b];
  },
  show(on) {
    for (const m of [...ridges, ...walls]) {
      m.count = on ? 1 : 0;
      m.visible = on;
    }
    this.post.visible = water.visible = on;
  },
  warm(b) {
    this.ridge(b % LANDS).visible = this.wall(b % LANDS).visible = false;
  },
  clear() {
    const q = this.cur;
    if (q) {
      if (q.gate) give(q.gate);
      this.ridge(q.b).visible = this.wall(q.b).visible = this.post.visible = water.visible = false;
    }
    this.cur = null;
    this.storming = false;
    ui.fork(null);
  },
  reset(start) {
    this.clear();
    this.at = start + rand(330, 420);
    this.last = '';
  },
  /* the road builder asks at every step: is it time, and is there room? Returns the length used, or 0 */
  plan(track, s, v, run, b, room) {
    if (this.cur || s < this.at) return 0;
    const len = v * 4.7,
      need = v * 1 + len + v * 0.9;
    if (need > room || landmarks.over(s, s + need)) return 0;
    const w = {
      trail: 3,
      vault: hoard.keys ? 2.4 : 0.7,
      water: [1, 2, 4, 7, 8, 9, 10, 11, 13, 14, 17].includes(b) ? 1.5 : 0,
      shelter: 1.4,
      secret: 1.1
    };
    let r = 0,
      kind = 'trail';
    const c = Object.entries(w).filter((k) => k[0] !== this.last && k[1]);
    r = rand(c.reduce((a, k) => a + k[1], 0));
    for (const k of c)
      if ((r -= k[1]) <= 0) {
        kind = k[0];
        break;
      }
    this.last = kind;
    this.lay(track, kind, s + v, len, v, run, b, need);
    this.at = s + need + v * rand(11, 17);
    return need;
  },
  lay(track, kind, s0, len, v, run, b) {
    const risk = pick([0, 2]),
      calm = 2 - risk,
      s1 = s0 + len,
      n = levelOf(run) + tune.lift,
      X = (l) => (l - 1) * LANE,
      line = (lane, from, count, step, danger, y = 0.85) => {
        for (let i = 0; i < count; i++) track.motes.push({ s: from + i * step, x: X(lane), y, c: coinValue(run, danger) });
      },
      trap = (lane, s) => track.add(b, pick(n > 5 ? ['low', 'over', 'spike', 'low'] : ['low', 'over']), lane, s),
      q = (this.cur = { kind, s0, s1, risk, calm, b, v, side: 0, in: false });
    if (kind === 'trail') {
      const m = n > 9 ? 4 : 3;
      for (let i = 0; i < m; i++) {
        const s = s0 + v * (0.75 + (i * 3.1) / m);
        trap(risk, s);
        line(risk, s + v * 0.34, 2, v * 0.12, 2);
      }
      finds.add('wood', s1 - v * 0.35, risk);
      line(calm, s0 + v * 0.9, 4, v * 0.5, 0);
      if (n > 6) trap(calm, s0 + v * 3.4);
    }
    if (kind === 'vault') {
      q.gate = this.gate();
      q.gate.children[1].rotation.y = 0;
      q.door = s0 + v * 0.5;
      line(risk, s0 + v * 1.5, 5, v * 0.28, 2);
      finds.add('iron', s1 - v * 0.5, risk, true);
      line(calm, s0 + v, 3, v * 0.5, 0);
      trap(calm, s0 + v * 3);
    }
    if (kind === 'water') {
      q.w0 = s0 + v * 1.2;
      q.w1 = s0 + v * 3;
      line(risk, q.w1 + v * 0.25, 4, v * 0.16, 2);
      track.item || (track.item = { s: s1 - v * 0.2, x: X(risk), k: satchel.roll() });
      trap(calm, s0 + v * 1.3);
      trap(calm, s0 + v * 2.9);
    }
    if (kind === 'shelter') {
      q.hit = s0 + v * 3;
      trap(calm, s0 + v * 1.5);
      line(risk, s0 + v, 3, v * 0.3, 1);
      line(risk, q.hit + v * 0.35, 3, v * 0.16, 2);
    }
    if (kind === 'secret') {
      for (let i = 0; i < 4; i++) track.motes.push({ s: s0 - v * 0.5 + i * v * 0.3, x: X(risk) * clamp(i / 2, 0, 1), y: 1.1 });
      finds.add(Math.random() < 0.45 ? 'key' : 'wood', s1 - v * 0.8, risk);
      trap(calm, s0 + v * 2.2);
    }
    const mesh = this.ridge(b),
      k = Math.min(MAX - 20, Math.ceil(len / LEN)),
      rnd = seeded(Math.floor(s0));
    let m = 0;
    for (let i = 0; i < k; i++) {
      const h = i ? 0.75 + rnd() * 0.5 : 1.25;
      _m.compose(
        _v.set(0, 0, -(i + 0.35) * (len / k)),
        _q.setFromEuler(_e.set(0, rnd() < 0.5 ? 0 : Math.PI, 0)),
        _s.set(0.92 + rnd() * 0.16, h, ((len / k) * 1.12) / LEN)
      );
      mesh.setMatrixAt(m++, _m);
    }
    /* the lee: a cliff on the outer side as well, so that lane becomes a cleft in the rock */
    const side = this.wall(b),
      lane = kind === 'shelter' ? calm : risk;
    side.count = kind === 'shelter' || kind === 'vault' ? Math.min(24, Math.ceil((len * 0.86) / 6.4)) : 0;
    for (let i = 0; i < side.count; i++) {
      _m.compose(
        _v.set(Math.sign(X(lane)) * (6.7 + rnd() * 0.9), 0, -v * 0.6 - i * ((len * 0.86) / side.count)),
        _q.setFromEuler(_e.set(0, rnd() < 0.5 ? 0 : Math.PI, 0)),
        _s.set(1, 0.6 + rnd() * 0.75, 0.95)
      );
      side.setMatrixAt(i, _m);
    }
    side.instanceMatrix.needsUpdate = true;
    mesh.count = m;
    mesh.instanceMatrix.needsUpdate = true;
    this.post.visible = kind !== 'secret';
    this.safe.position.set(Math.sign(X(calm)) * 0.62, calm ? 2.6 : 3, 0.12);
    this.risk.position.set(Math.sign(X(risk)) * 0.62, risk ? 2.6 : 3, 0.12);
  },
  /* may he change to this lane now? */
  open(to) {
    const q = this.cur;
    if (!q || G.dist < q.s0 - q.v * 0.12 || G.dist > q.s1) return true;
    return to !== 1;
  },
  send(lane) {
    if (p.lane === lane) return;
    p.from = p.prevX = p.x;
    p.prevLane = p.lane;
    p.lane = lane;
    p.to = (lane - 1) * LANE;
    p.lt = 0;
  },
  update(dt, dist) {
    const q = this.cur;
    this.storming = false;
    if (!q) return;
    const z = dist - q.s0,
      mesh = this.ridge(q.b);
    mesh.visible = z > -230;
    mesh.position.z = z;
    const side = this.wall(q.b);
    side.visible = side.count > 0 && z > -230;
    side.position.z = z;
    this.post.position.set(0, 0, z + 1.4);
    this.post.visible = q.kind !== 'secret' && z > -200 && z < 6;
    this.safe.rotation.y = Math.sin(dist * 0.06) * 0.35;
    this.risk.rotation.y = Math.sin(dist * 0.06 + 1) * 0.35;
    const eta = -z / Math.max(8, G.speed);
    if (q.kind !== 'secret') {
      if (eta < 2.9 && z < 0) ui.fork(q, hoard.keys);
      else ui.fork(null);
    }
    if (q.gate) {
      q.gate.visible = z > -200;
      q.gate.position.set((q.risk - 1) * LANE, 0, dist - q.door);
      const D = q.gate.children[1];
      D.rotation.y = damp(D.rotation.y, q.paid ? -1.75 : 0, 9, dt);
    }
    if (q.kind === 'water') {
      water.visible = z > -200;
      water.position.set((q.risk - 1) * LANE, 0.06, dist - (q.w0 + q.w1) / 2);
      water.scale.z = q.w1 - q.w0;
    }
    /* the fork itself: whoever is still in the middle is carried to the quiet side */
    if (z > -q.v * 0.24 && !q.in) {
      q.in = true;
      if (p.lane === 1) this.send(p.x * (q.risk - 1) > 0.3 ? q.risk : q.calm);
      if (q.kind === 'vault' && p.lane === q.risk) {
        if (hoard.spend()) {
          q.paid = true;
          audio.play('vaultOpen');
          ui.toast('The key turns\n' + hoard.keys + ' left', 'relic');
        } else {
          hoard.locked();
          this.send(q.calm);
          p.stumble = 0.35;
          p.safe = Math.max(p.safe, 0.8);
        }
      }
      q.side = p.lane;
      if (q.side === q.risk) profile.add('fork');
    }
    const mine = q.side === q.risk;
    if (q.kind === 'water' && q.in && !q.done) {
      if (!mine && z > 0) G.gap = Math.max(4, G.gap - dt * 2.6);
      if (mine && dist > q.w0) {
        q.done = true;
        const dry = p.shield || p.fly > 0 || powers.on('tide') || powers.on('veil');
        audio.play('splash');
        stage.fx.burst(p.x, 0.3, -0.6, 34, 0xe8f8ff, 6, 0.2, 0.9, -9);
        if (dry) {
          if (p.shield && !(p.fly > 0) && !powers.on('tide') && !powers.on('veil')) powers.absorb();
          G.score += 400;
          ui.toast('Through the torrent', 'relic');
        } else {
          p.stumble = 0.7;
          p.chill = 2;
          G.gap = Math.max(5, G.gap - 24);
          director.bad();
          buzz(60);
          stage.shake = Math.max(stage.shake, 0.5);
          ui.toast('The current takes you\nthe storm gains', 'warn');
        }
      }
    }
    if (q.kind === 'shelter') {
      const t = (q.hit - dist) / Math.max(8, G.speed);
      this.storming = t < 2.4 && t > -1.2;
      if (this.storming && !q.warned) {
        q.warned = true;
        audio.play('thunder');
        if (q.side !== q.calm) ui.toast('Storm surge\nshelter, or dash through it', 'warn');
      }
      if (t <= 0 && !q.done) {
        q.done = true;
        audio.play('dust');
        stage.shake = Math.max(stage.shake, 0.7);
        for (let i = 0; i < 3; i++) stage.fx.burst(rand(-5, 5), 1.6, -6, 18, 0xd8c0a0, 9, 0.5, 1.2, 0);
        if (!mine) ui.toast('Safe in the lee', 'power');
        else if (p.dash > 0 || p.fly > 0 || powers.on('veil') || powers.on('gust')) {
          G.score += 900;
          G.gap = Math.min(100, G.gap + 20);
          ui.toast('Through the storm  +900', 'relic');
        } else if (p.shield) powers.absorb();
        else {
          G.gap = Math.max(5, G.gap - 34);
          p.haze = 1.8;
          p.stumble = 0.4;
          director.bad();
          buzz(80);
          ui.toast('The surge hits\nthe storm gains', 'warn');
        }
      }
    }
    if (dist > q.s1 + 12) this.clear();
  },
  /* steering by tilt still has to respect the rock */
  hold() {
    const q = this.cur;
    if (!q || !q.in || G.dist > q.s1 || p.fly > 0) return;
    const k = Math.sign((q.side - 1) * LANE);
    if (p.x * k < 1.62) {
      p.x = k * 1.62;
      if (p.lv * k < 0) p.lv = 0;
    }
  },
  /* a jinn, an earthquake or a ravine wants the road: take away a fork the runner has not reached */
  drop() {
    if (this.cur && !this.cur.in) this.clear();
  }
};
