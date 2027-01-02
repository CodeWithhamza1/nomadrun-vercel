import * as THREE from 'three';
import { LANE } from '../core/constants.js';
import { HIGHLANDS } from '../data/biomes.js';
import { REALMS } from '../data/realms.js';
import { errands } from './errands.js';
import { hoard } from './hoard.js';
import { OBMAT, give, take } from './obstacles.js';
import { G, p } from './state.js';
import { M4, cyl, merge, part } from '../render/geometry.js';
import { tokens } from '../world/realms/tokens.js';
import { stdMat } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';

/* Things worth going out of one's way for: keys, chests of wood and iron, and what stands in a treasure chamber.
   They lie beside the dangers, never on the easy line. */
let gold, wood, ice, beam, iceBeam;
const GOLD = 0xffc64a,
  IRON = 0x4a505c;
const key = () =>
  merge([
    part(new THREE.TorusGeometry(0.2, 0.055, 8, 20), GOLD, M4(0, 0.36, 0), 0.35),
    part(new THREE.TorusGeometry(0.09, 0.03, 6, 14), GOLD, M4(0, 0.62, 0), 0.35),
    part(cyl(0.045, 0.045, 0.62, 8), GOLD, M4(0, -0.12, 0), 0.35),
    part(new THREE.BoxGeometry(0.2, 0.07, 0.06), GOLD, M4(0.11, -0.36, 0), 0.35),
    part(new THREE.BoxGeometry(0.14, 0.07, 0.06), GOLD, M4(0.08, -0.22, 0), 0.35)
  ]);
/* a brilliant: flat table, eight-sided crown, deep point */
const gem = () => {
  const g = new THREE.LatheGeometry(
    [
      [0.001, -0.42],
      [0.36, 0.06],
      [0.24, 0.24],
      [0.001, 0.241]
    ].map((q) => new THREE.Vector2(...q)),
    8
  ).toNonIndexed();
  g.computeVertexNormals();
  return merge([part(g, 0x9fe8ff, M4(0, 0, 0), 0.55), part(new THREE.OctahedronGeometry(0.12, 0), 0xffffff, M4(0, 0.02, 0), 1)]);
};
function chest(iron) {
  const body = iron ? IRON : 0x7a4a26,
    trim = iron ? GOLD : 0x3b3230,
    a = [
      part(new THREE.BoxGeometry(1.5, 0.62, 0.92), body, M4(0, 0.33, 0), 0, 1.4),
      part(
        new THREE.CylinderGeometry(0.46, 0.46, 1.5, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2),
        body,
        M4(0, 0.64, 0),
        0,
        1.4
      )
    ];
  for (const x of [-0.6, 0, 0.6]) {
    a.push(part(new THREE.BoxGeometry(0.12, 0.66, 0.98), trim, M4(x, 0.33, 0), iron ? 0.18 : 0));
    a.push(part(new THREE.TorusGeometry(0.47, 0.04, 6, 16, Math.PI).rotateY(Math.PI / 2), trim, M4(x, 0.64, 0), iron ? 0.18 : 0));
  }
  a.push(part(new THREE.BoxGeometry(0.3, 0.32, 0.1), GOLD, M4(0, 0.6, 0.5), 0.3));
  a.push(part(new THREE.BoxGeometry(0.07, 0.13, 0.12), 0x1a1512, M4(0, 0.58, 0.51)));
  return merge(a);
}
const BUILD = {
  key: () => [key(), gold, 1.15],
  gem: () => [gem(), ice, 1.2],
  wood: () => [chest(false), wood, 0],
  iron: () => [chest(true), gold, 0]
};
/* the tokens of the outer realms, one kind for each (data/realms.js) */
REALMS.forEach((r, i) => {
  BUILD['token' + (HIGHLANDS + i)] = () => [tokens[r.id](), ice, 1.2];
});
const _to = new THREE.Vector3();
export const finds = {
  list: [],
  build() {
    gold = stdMat(null, { rough: 0.32, metal: 0.55 });
    wood = stdMat(null, { rough: 0.8 });
    ice = stdMat(null, { rough: 0.08, metal: 0.1 });
    iceBeam = OBMAT.soft(0x8fe4ff, 0.6, true);
    beam = OBMAT.soft(0xffd98a, 0.5, true);
    /* one of each now, so that nothing has to be made during a run */
    for (const k in BUILD) give(this.mesh(k));
  },
  mesh(k) {
    return take('find_' + k, () => {
      const [geo, mat, y] = BUILD[k](),
        g = new THREE.Group(),
        m = new THREE.Mesh(geo, mat),
        b = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 7).translate(0, 3.2, 0), k === 'gem' || k.startsWith('token') ? iceBeam : beam);
      m.castShadow = true;
      m.position.y = y;
      m.frustumCulled = b.frustumCulled = false;
      g.add(m, b);
      g.userData.m = m;
      g.userData.b = b;
      stage.scene.add(g);
      return g;
    });
  },
  add(k, s, lane, free) {
    this.list.push({ k, s, x: (lane - 1) * LANE, free, o: this.mesh(k) });
  },
  clear() {
    for (const f of this.list) give(f.o);
    this.list.length = 0;
  },
  near(s, r) {
    return this.list.some((f) => Math.abs(f.s - s) < r);
  },
  update(dist) {
    const t = U.uTime.value;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i],
        z = dist - f.s;
      /* what he picks up shrinks into his hand, and its light closes */
      const k = f.done ? (t - f.at) / 0.24 : 0,
        { m, b } = f.o.userData;
      m.scale.setScalar(Math.max(0.001, 1 - k * k));
      b.scale.set(Math.max(0.001, 1 - k), 1, 1);
      if (z > 8 || k >= 1) {
        give(f.o);
        this.list.splice(i, 1);
        continue;
      }
      f.o.visible = z > -170;
      f.o.position.set(f.x, 0, z);
      if (k) f.o.position.lerp(_to.set(p.x, p.y, 0), Math.min(1, k));
      if (f.k === 'key' || f.k === 'gem' || f.k.startsWith('token')) {
        f.o.userData.m.rotation.y = t * 2.4;
        f.o.userData.m.position.y = 1.15 + Math.sin(t * 2.6) * 0.1;
      }
    }
  },
  collect() {
    for (const f of this.list) {
      if (f.done || f.seen || f.s - G.dist > 0.5) continue;
      if (Math.abs(f.x - p.x) > 1.25 || p.y > 2.3) {
        if (f.s < G.dist - 1.5) f.seen = true;
        continue;
      }
      f.seen = true;
      if (f.k === 'iron' && !f.free && !hoard.spend()) {
        hoard.locked();
        continue;
      }
      f.done = true;
      f.at = U.uTime.value;
      stage.fx.burst(f.x, 1, 0, 24, f.k === 'gem' ? 0xa8ecff : 0xffd27a, 4, 0.1, 1, -2);
      if (f.k === 'key') hoard.key();
      else if (f.k === 'gem') hoard.gem();
      else if (f.k.startsWith('token')) errands.token();
      else hoard.open(f.k === 'iron');
    }
  }
};
