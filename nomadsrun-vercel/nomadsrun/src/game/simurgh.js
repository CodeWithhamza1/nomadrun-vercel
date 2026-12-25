import * as THREE from 'three';
import { clamp, damp, pick, rand } from '../core/helpers.js';
import { powers } from './powerups.js';
import { p, state } from './state.js';
import { M4, cone, merge, part } from '../render/geometry.js';
import { stdMat } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';

/* The Simurgh of the Shahnameh: a great bird with a crest and a long, eyed tail. She carries the runner while the rush lasts. */
const FIRE = [0xd8401f, 0xf07a1e, 0xffc23a];
const feather = (L, W, col, m, glow) =>
  part(new THREE.SphereGeometry(0.5, 8, 5), col, m.clone().multiply(M4(0, 0, L / 2, 0, 0, 0, W, 0.05, L)), glow);

export const simurgh = {
  k: 0,
  build() {
    const mat = stdMat(null, { rough: 0.7, ao: 0, glowK: 0.9, side: THREE.DoubleSide });
    const mesh = (parts) => {
      const o = new THREE.Mesh(merge(parts), mat);
      o.frustumCulled = false;
      o.castShadow = true;
      return o;
    };
    const wing = (s) =>
      mesh([
        part(new THREE.SphereGeometry(0.5, 10, 7), FIRE[0], M4(s * 0.75, 0, 0, 0, 0, 0, 1.6, 0.16, 0.5), 0.05),
        /* three rows of quills, longest at the wing tip */
        ...[0, 1, 2].flatMap((row) =>
          Array.from({ length: 9 }, (_, i) => {
            const u = i / 8;
            return feather(
              (0.55 + u * 0.75) * (1 - row * 0.24),
              0.24,
              FIRE[row],
              M4(s * (0.25 + u * 1.45), 0.02 + row * 0.035, 0.02, 0.05, s * u * 0.85, 0),
              0.08 + row * 0.14
            );
          })
        )
      ]);
    this.root = new THREE.Group();
    this.l = wing(-1);
    this.r = wing(1);
    this.root.add(
      mesh([
        part(new THREE.SphereGeometry(0.5, 14, 10), FIRE[1], M4(0, 0, 0, 0, 0, 0, 0.72, 0.56, 1.7), 0.06),
        part(new THREE.SphereGeometry(0.5, 12, 8), FIRE[2], M4(0, 0.2, -0.95, -0.5, 0, 0, 0.36, 0.36, 0.95), 0.1),
        part(new THREE.SphereGeometry(0.17, 12, 9), FIRE[1], M4(0, 0.47, -1.38), 0.1),
        part(cone(0.055, 0.3, 6), 0xffe2a0, M4(0, 0.44, -1.62, -1.7), 0.3),
        ...[-1, 0, 1].map((i) => part(cone(0.035, 0.46, 5), FIRE[2], M4(i * 0.07, 0.68, -1.27, 0.55, 0, -i * 0.3), 0.9)),
        ...[-1, 1].map((k) => part(new THREE.SphereGeometry(0.035, 8, 6), 0xffffff, M4(k * 0.13, 0.52, -1.47), 1.6)),
        /* tail: five long plumes, each ending in an eye */
        ...[-2, -1, 0, 1, 2].flatMap((i) => {
          const L = 2.7 - Math.abs(i) * 0.35,
            m = M4(i * 0.09, 0.02, 0.7, 0.06, i * 0.2);
          return [
            feather(L, 0.2, FIRE[Math.abs(i) % 3], m, 0.2),
            part(new THREE.SphereGeometry(0.13, 10, 6), 0x1f8f9a, m.clone().multiply(M4(0, 0.03, L - 0.22, 0, 0, 0, 1, 0.2, 1.3)), 0.6),
            part(new THREE.SphereGeometry(0.065, 8, 5), 0xffe07a, m.clone().multiply(M4(0, 0.055, L - 0.22, 0, 0, 0, 1, 0.2, 1.3)), 1.4)
          ];
        })
      ]),
      this.l,
      this.r
    );
    this.root.visible = false;
    stage.scene.add(this.root);
  },
  update(dt) {
    const on = state === 'playing' && powers.on('rush'),
      t = U.uTime.value;
    this.k = damp(this.k, on ? 1 : 0, on ? 7 : 5, dt);
    this.root.visible = this.k > 0.02;
    if (!this.root.visible) return;
    this.root.scale.setScalar(1.12);
    /* swoops in from behind and leaves upwards */
    this.root.position.set(p.x, p.y - 0.34 + (on ? 0 : (1 - this.k) * 7), on ? (1 - this.k) * 8 : -(1 - this.k) * 14);
    this.root.rotation.set(0.04, 0, -clamp(p.vx * 0.05, -0.45, 0.45));
    const f = Math.sin(t * 7.5) * 0.42 + 0.08;
    this.l.rotation.z = -f;
    this.r.rotation.z = f;
    if (on && Math.random() < dt * 26)
      stage.fx.add(
        p.x + rand(-1.8, 1.8),
        p.y - 0.2,
        rand(0.5, 2.5),
        0,
        rand(-0.2, 0.4),
        6,
        0.06,
        0.6,
        pick([0xffc23a, 0xff8a3a]),
        0,
        1,
        0.3
      );
  }
};
