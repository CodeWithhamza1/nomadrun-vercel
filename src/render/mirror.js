import * as THREE from 'three';
import { DROOP } from '../world/path.js';
import { perf } from './performance.js';
import { U, stage } from './stage.js';

/* A true mirror for flat ground: the lake of the races and the wet road across it.

   Before the picture itself is drawn, everything worth mirroring is drawn once more at half the size, seen by a camera as far
   under the surface as the real one is above it. That camera is turned over sideways as well, so what it sees is right-handed
   again and nothing has to be drawn inside out. A point on the surface then finds what it mirrors at its own place on the
   screen, counted from the other side.

   Only what stands on layer 3 is drawn here: the runner, the others, gates, lamps, trees, mountains and sky, never the grass
   or the road. On weak phones the mirror is off and the surface shows the plain sky. */
const LAYER = 3,
  HIDDEN = 1 << 31;
export const reflects = (o) => {
  o.traverse((q) => q.layers.mask !== HIDDEN && q.layers.enable(LAYER));
  return o;
};
const over = new THREE.Matrix4().makeScale(1, -1, 1),
  side = new THREE.Matrix4().makeScale(-1, 1, 1),
  _plane = new THREE.Vector4(),
  _q = new THREE.Vector4(),
  _n = new THREE.Vector3();

export const mirror = {
  on: false,
  rt: null,
  k: 0,
  init() {
    this.cam = new THREE.PerspectiveCamera();
    this.cam.matrixAutoUpdate = false;
    this.cam.layers.set(LAYER);
    /* until there is a picture: one pixel */
    this.none = new THREE.DataTexture(new Uint8Array([90, 110, 130, 255]), 1, 1);
    this.none.needsUpdate = true;
    U.uMir.value = this.none;
  },
  /* its own memory is made only for a race */
  size(w, h, format) {
    this.want = [Math.max(2, w >> 1), Math.max(2, h >> 1), format];
    if (this.rt) this.make();
  },
  make() {
    const [w, h, format] = this.want;
    if (this.rt && this.rt.width === w && this.rt.height === h) return;
    if (this.rt) this.rt.dispose();
    this.rt = new THREE.WebGLRenderTarget(w, h, {
      ...format,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter
    });
    U.uMir.value = this.none;
    this.k = 0;
  },
  /* called right before the picture. `view` is the part of the big buffer in use */
  draw(view) {
    const k = this.on ? perf.soft.reflect : 0;
    U.uMirS.value.z = 0;
    if (k < 0.01) return;
    if (!this.rt) this.make();
    const c = this.cam,
      e = stage.camera,
      r = stage.renderer;
    c.matrix.multiplyMatrices(over, e.matrixWorld).multiply(side);
    c.matrixWorld.copy(c.matrix);
    c.matrixWorldInverse.copy(c.matrix).invert();
    c.projectionMatrix.copy(e.projectionMatrix);
    /* cut off everything under the surface: the near plane is laid into it */
    _n.set(0, 1, 0).transformDirection(c.matrixWorldInverse);
    const o = _q.set(0, 0.02, 0, 1).applyMatrix4(c.matrixWorldInverse);
    _plane.set(_n.x, _n.y, _n.z, -(_n.x * o.x + _n.y * o.y + _n.z * o.z));
    const P = c.projectionMatrix.elements;
    _q.set((Math.sign(_plane.x) + P[8]) / P[0], (Math.sign(_plane.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    _plane.multiplyScalar(2 / _plane.dot(_q));
    P[2] = _plane.x;
    P[6] = _plane.y;
    P[10] = _plane.z + 1;
    P[14] = _plane.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    /* the shadows of the picture before this one will do, and the ground falls away upwards down there */
    const shade = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    U.uBendD.value = -DROOP;
    U.uMir.value = this.none;
    U.uMirS.value.w = 1;
    r.setRenderTarget(this.rt);
    r.render(stage.scene, c);
    r.shadowMap.autoUpdate = shade;
    U.uBendD.value = DROOP;
    U.uMir.value = this.rt.texture;
    U.uMirS.value.set(1 / view.z, 1 / view.w, k, 0);
  }
};
