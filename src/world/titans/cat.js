import * as THREE from 'three';
import { stage } from '../../render/stage.js';
import { animalDepth, animalMat, animalMesh } from '../animals.js';

/* Four-legged creatures that come onto the road: the panther of the bamboo and the beast of the highlands. Body and gait are
   those of the animals beside the trail (world/animals.js); here one animal at a time is led by hand.
   pose({ t, dt, turn, run, crouch, leap, rise, head, roll })
     turn   which way it looks (0 = the way he runs)     run     how hard it gallops, metres a second
     crouch 0..1 ready to spring                         leap    0..1 stretched out in the air; rise 0..1 how far through it
     head   how far down the head is                     roll    it lies on its side, 1 = flat */
let depth = null,
  coat = null;
export function walker(kind, size) {
  depth ||= animalDepth();
  coat ||= animalMat();
  const root = new THREE.Group(),
    tilt = new THREE.Group(),
    m = animalMesh(kind, 1, coat, depth, false),
    gait = m.userData.gait;
  m.count = 1;
  m.setMatrixAt(0, new THREE.Matrix4().makeScale(size, size, size));
  m.instanceMatrix.needsUpdate = true;
  tilt.add(m);
  root.add(tilt);
  stage.scene.add(root);
  let ph = 0;
  return {
    root,
    tilt,
    mesh: m,
    pose(o) {
      const run = o.run || 0,
        leap = o.leap || 0,
        crouch = o.crouch || 0;
      ph += (o.dt || 0) * (run ? 2.2 + run * (1.05 / size) * 0.36 : 0);
      root.rotation.y = o.turn || 0;
      /* in the air it is stretched out: fore legs forward, hind legs back, then gathers itself to land */
      const u = o.rise || 0,
        reach = leap ? 1.15 * Math.cos(u * Math.PI * 0.9) : 0;
      gait.setXYZW(
        0,
        leap ? (reach > 0 ? 1.57 : -1.57) : ph % 6.283,
        leap ? Math.abs(reach) : run ? Math.min(0.95, 0.35 + run * 0.022) : 0.02,
        (o.head || 0) + crouch * 0.42,
        run || leap ? 1 : 0
      );
      gait.needsUpdate = true;
      tilt.rotation.set(leap ? -0.55 * Math.cos(u * Math.PI) : crouch * 0.07, 0, (o.roll || 0) * 1.35);
      tilt.position.y = -crouch * 0.12 * size + (o.roll || 0) * 0.28 * size;
      tilt.scale.set(1, 1 - crouch * 0.1, 1);
    }
  };
}
export const cat = (size) => walker('panther', size);
