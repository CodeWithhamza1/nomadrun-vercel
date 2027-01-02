import * as THREE from 'three';
import { seeded } from '../core/helpers.js';
import { M4, cliff, cyl, merge, part, rock } from '../render/geometry.js';

/* Heaps of stone and fallen wood that every natural land is strewn with */
/* a great standing rock: two or three faces of one cliff, stepping back as they rise */
export function crag(seed, h, r, colour, n = 3) {
  const q = seeded(seed * 53 + 7);
  return merge(
    Array.from({ length: n }, (_, i) =>
      part(
        cliff(r * (i ? 1.2 + q() * 0.5 : 1.9), h * (i ? 0.45 + q() * 0.35 : 1), r * (1 + q() * 0.4), seed * 9 + i, {
          taper: 0.22 + q() * 0.25
        }),
        new THREE.Color(colour).multiplyScalar(0.84 + q() * 0.3),
        M4(i ? (i % 2 ? 1 : -1) * r * (0.7 + q() * 0.4) : 0, 0, i ? (q() - 0.3) * r * 0.9 : 0, 0, (q() - 0.5) * 1.1, 0)
      )
    )
  );
}
export const boulders = (seed, colour, n = 3) => {
  const q = seeded(seed * 71 + 5);
  return merge(
    Array.from({ length: n }, (_, i) =>
      part(
        rock(i ? 0.5 + q() * 0.4 : 1.1, 0.26, seed * 11 + i, i ? 0 : 1),
        new THREE.Color(colour).multiplyScalar(0.85 + q() * 0.3),
        M4(i ? (q() - 0.5) * 3 : 0, i ? 0.1 : 0.35, i ? (q() - 0.5) * 3 : 0, 0, q() * 6, 0, 1, 0.8, 1)
      )
    )
  );
};
export const pebbles = (seed, colour) => {
  const q = seeded(seed * 37 + 3);
  return merge(
    Array.from({ length: 9 }, () => {
      const k = 0.05 + q() * q() * 0.22;
      return part(
        new THREE.IcosahedronGeometry(k, 0),
        new THREE.Color(colour).multiplyScalar(0.7 + q() * 0.6),
        M4((q() - 0.5) * 2, k * 0.25, (q() - 0.5) * 2, q() * 3, q() * 3, 0, 1, 0.65, 1),
        0,
        1,
        true
      );
    })
  );
};
/* a trunk that came down in some old storm, with stubs of branches and shelf fungus */
export function fallenLog(seed, len, r, bark, moss) {
  const q = seeded(seed * 19 + 1),
    a = [part(cyl(r * 0.86, r, len, 12, 4).rotateZ(Math.PI / 2), bark, M4(), 0, 3)];
  for (const k of [-1, 1]) {
    a.push(part(cyl(r * 0.8, r * 0.8, 0.03, 12).rotateZ(Math.PI / 2), 0xc9a26e, M4(k * (len / 2 + 0.01), 0, 0)));
    a.push(part(cyl(r * 0.42, r * 0.42, 0.04, 10).rotateZ(Math.PI / 2), 0xa67c4c, M4(k * (len / 2 + 0.02), 0, 0)));
  }
  for (let i = 0; i < len * 1.3; i++) {
    const t = q() * 3.6 - 0.3;
    a.push(
      part(
        cyl(r * 0.1, r * 0.2, r * (0.9 + q()), 6),
        bark,
        M4((q() - 0.5) * len * 0.85, Math.sin(t) * r * 1.1, Math.cos(t) * r * 1.1, 1.57 - t, 0, (q() - 0.5) * 0.7)
      )
    );
  }
  if (moss)
    for (let i = 0; i < len * 2.4; i++)
      a.push(
        part(
          new THREE.SphereGeometry(r * (0.4 + q() * 0.4), 9, 6),
          new THREE.Color(moss).multiplyScalar(0.8 + q() * 0.4),
          M4((q() - 0.5) * len * 0.94, r * 0.74, (q() - 0.5) * r * 0.8, 0, 0, 0, 1.25, 0.5, 1)
        )
      );
  return a;
}
