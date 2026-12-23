import * as THREE from 'three';
import { rand } from '../core/helpers.js';
import { part, rock } from '../render/geometry.js';
import { stdMat } from '../render/shaders.js';
import { stage } from '../render/stage.js';
import { _m, _q, _s } from '../world/scenery.js';

/* Rigid fragments thrown by smashed obstacles: ballistic flight, spin, bounce and friction */
export const debris = {
  n: 84,
  i: 0,
  list: [],
  init() {
    this.mesh = new THREE.InstancedMesh(part(rock(0.24, 0.3, 5, 0), 0xffffff), stdMat(null, { rough: 0.9, ao: 0 }), this.n);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    const c = new THREE.Color(1, 1, 1);
    for (let i = 0; i < this.n; i++) {
      this.list.push({ l: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1 });
      this.mesh.setColorAt(i, c);
    }
    stage.scene.add(this.mesh);
  },
  spray(x, y, z, n, col, vx, vy, vz, size = 1) {
    const c = new THREE.Color(col);
    for (let k = 0; k < n; k++) {
      const i = (this.i = (this.i + 1) % this.n),
        d = this.list[i];
      d.l = rand(1.2, 2.2);
      d.p.set(x + rand(-0.7, 0.7), Math.max(0.2, y + rand(-0.8, 0.8)), z + rand(-0.4, 0.4));
      d.v.set(vx + rand(-4, 4), vy + rand(0, 5), vz + rand(-5, 2));
      d.w.set(rand(-14, 14), rand(-14, 14), rand(-14, 14));
      d.s = rand(0.5, 1.6) * size;
      this.mesh.setColorAt(i, c);
    }
    this.mesh.instanceColor.needsUpdate = true;
  },
  update(dt, dz) {
    let live = false;
    this.list.forEach((d, i) => {
      if (d.l > 0) {
        live = true;
        d.l -= dt;
        d.v.y -= 21 * dt;
        d.p.addScaledVector(d.v, dt);
        d.p.z += dz;
        const r = 0.16 * d.s;
        if (d.p.y < r) {
          d.p.y = r;
          if (d.v.y < 0) d.v.y *= -0.42;
          d.v.x *= 0.74;
          d.v.z *= 0.74;
          d.w.multiplyScalar(0.7);
        }
        d.r.x += d.w.x * dt;
        d.r.y += d.w.y * dt;
        d.r.z += d.w.z * dt;
      }
      _m.compose(d.p, _q.setFromEuler(d.r), _s.setScalar(d.l > 0 ? d.s * Math.min(1, d.l * 3) : 0));
      this.mesh.setMatrixAt(i, _m);
    });
    this.mesh.visible = live;
    if (live) this.mesh.instanceMatrix.needsUpdate = true;
  }
};
