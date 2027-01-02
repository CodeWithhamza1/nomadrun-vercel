import * as THREE from 'three';
import { GEO, OBMAT } from './obstacles.js';
import { M4, merge, part } from '../render/geometry.js';
import { stage } from '../render/stage.js';

/* Marks on the road, shared by everything that fights: the lane a blow will fall on, and the line something will sweep. */
const shapes = {};
const shape = (k, f) => shapes[k] || (shapes[k] = f());
const strip = () => shape('strip', () => new THREE.PlaneGeometry(2.2, 8).applyMatrix4(M4(0, 0.05, 0, -Math.PI / 2)));
const arrows = () =>
  shape('arrows', () => {
    const chevron = new THREE.PlaneGeometry(1.1, 0.24);
    return merge(
      [0, 1, 2, 3].flatMap((i) =>
        [-1, 1].map((k) => part(chevron.clone(), 0xffffff, M4(k * 0.36, 0.075, -2.6 + i * 1.5, -Math.PI / 2, 0, k * 0.65)))
      )
    );
  });
const put = (to, geo, m) => {
  const o = new THREE.Mesh(geo, m);
  o.frustumCulled = false;
  o.renderOrder = 4;
  to.add(o);
  return o;
};
export function laneMark() {
  const g = new THREE.Group();
  g.userData = {
    fill: put(g, strip(), OBMAT.soft(0xff5a24, 0.5, true)),
    ring: put(g, GEO.ring, OBMAT.soft(0xffc04a, 0.95, true, null)),
    arrows: put(g, arrows(), OBMAT.soft(0xffd070, 0.9, true, null))
  };
  g.visible = false;
  stage.scene.add(g);
  return g;
}
export function crossMark() {
  const o = put(
    stage.scene,
    shape('cross', () => new THREE.PlaneGeometry(8.8, 1.7).applyMatrix4(M4(0, 0.06, 0, -Math.PI / 2))),
    OBMAT.soft(0xff7a24, 0.55, true)
  );
  o.visible = false;
  return o;
}
/* the mark comes to him with the road. q 0..1 = how near the blow is, t = the clock */
export function pulse(m, x, z, q, t) {
  const D = m.userData;
  m.position.set(x, 0, Math.min(z, 0.2));
  D.fill.scale.z = 0.3 + q * 0.9;
  D.fill.material.opacity = 0.2 + q * 0.55;
  D.ring.scale.setScalar(1.9 - 0.85 * q + Math.sin(t * 22) * 0.05);
  D.arrows.material.opacity = 0.35 + 0.6 * Math.abs(Math.sin(t * 9));
}
