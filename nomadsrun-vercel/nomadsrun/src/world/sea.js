import * as THREE from 'three';
import { seeded } from '../core/helpers.js';
import { M4, boxUV, cone, cyl, lathe, merge, part, rock } from '../render/geometry.js';
import { palm } from './models.js';

/* Everything built for the Arabian Sea: a stone causeway between coral, palms, moorings and wrecks. */
const WOOD = 0x8a5a34,
  DARK = 0x5d3a20,
  ROPE = 0xd8b880,
  STONE = 0xe6d2ac,
  CORAL = [0xff7a6a, 0xffb36a, 0xd96aa8, 0xfff0dc];
const plank = (w, h, d, col, m) => part(boxUV(new THREE.BoxGeometry(w, h, d)), col, m, 0, 1, true);
const branch = (q, x, z, h, col) =>
  Array.from({ length: 6 }, (_, i) => {
    const t = (i / 6) * 6.283 + q(),
      l = h * (0.6 + q() * 0.5);
    return part(
      cyl(0.05, 0.11, l, 6),
      col,
      M4(x + Math.cos(t) * 0.18, l / 2, z + Math.sin(t) * 0.18, Math.sin(t) * 0.55, 0, -Math.cos(t) * 0.55)
    );
  });
const barrel = (m) =>
  [
    part(
      lathe(
        [
          [0.001, 0],
          [0.36, 0],
          [0.46, 0.5],
          [0.36, 1],
          [0.001, 1]
        ],
        14
      ),
      WOOD,
      m,
      0,
      2
    ),
    ...[0.16, 0.84].map((y) =>
      part(new THREE.TorusGeometry(0.41, 0.035, 5, 18).rotateX(Math.PI / 2), 0x3a3f4e, m.clone().multiply(M4(0, y, 0)))
    )
  ].flat();

export function seaScenery() {
  const q = seeded(777);
  return [
    /* a sea stack with a palm or two on its back */
    merge([
      part(rock(2.6, 0.2, 500, 2), STONE, M4(0, 0.3, 0, 0, 0, 0, 1.25, 0.8, 1)),
      part(rock(1.7, 0.22, 501, 2), 0xd8bf92, M4(1.7, 0.1, 0.8, 0, 1)),
      part(rock(1.2, 0.2, 502, 1), 0xcdb58a, M4(-2.2, -0.1, -0.5)),
      ...palm(4.6, 1.2, 9).map((g) => g.applyMatrix4(M4(0.3, 1.8, 0))),
      ...palm(3.4, -0.9, 12).map((g) => g.applyMatrix4(M4(-0.7, 1.6, 0.4)))
    ]),
    /* mooring post, rope and lantern */
    merge([
      part(cyl(0.13, 0.17, 2.7, 8), DARK, M4(0, 0.75, 0), 0, 2),
      ...[0, 1, 2].map((i) => part(new THREE.TorusGeometry(0.18, 0.045, 5, 14).rotateX(Math.PI / 2), ROPE, M4(0, 1.32 + i * 0.09, 0))),
      part(cyl(0.035, 0.035, 0.75, 6), DARK, M4(0.32, 2.02, 0, 0, 0, Math.PI / 2)),
      part(new THREE.SphereGeometry(0.17, 10, 8), 0xffc46a, M4(0.62, 1.74, 0, 0, 0, 0, 1, 1.25, 1), 1.5),
      part(cone(0.2, 0.2, 8), 0xb98a4a, M4(0.62, 2, 0))
    ]),
    /* coral heads standing in the shallows */
    merge([
      part(rock(0.8, 0.22, 503, 1), 0xcdb58a, M4(0, 0, 0, 0, 0, 0, 1.3, 0.6, 1)),
      ...branch(q, 0.2, 0.1, 1.5, CORAL[0]),
      ...branch(q, -0.7, 0.3, 1.1, CORAL[1]),
      ...branch(q, 0.75, -0.4, 1.2, CORAL[2]),
      ...Array.from({ length: 3 }, (_, i) =>
        part(new THREE.SphereGeometry(0.34, 12, 8), CORAL[i + 1], M4(-0.3 + i * 0.5, 0.45, 0.7 - i * 0.2, 0, 0, 0, 1, 0.7, 1), 0, 3)
      )
    ])
  ];
}
export function seaCover(blade, q) {
  const a = [];
  for (let i = 0; i < 9; i++) blade(0.3 + q() * 0.45, 0.03, i % 3 ? 0x5f8f4a : 0xb7a860, 0, 0.7);
  a.push(
    part(new THREE.SphereGeometry(0.09, 10, 6), 0xffe0c8, M4(0.2, 0.05, 0.1, 0, 0, 0, 1, 0.6, 1.2)),
    part(cone(0.07, 0.2, 7), 0xffa98a, M4(-0.16, 0.05, 0.2, 1.4, 0.6))
  );
  return a;
}
/* the ribs of a wrecked ship */
export function seaArch() {
  const q = seeded(71),
    a = [];
  for (let r = 0; r < 3; r++)
    for (const k of [-1, 1])
      a.push(
        part(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3(
              [
                [k * 7.4, -2, 0],
                [k * 9.6, 3, 0.2],
                [k * 7.8, 7.4, 0.1],
                [k * (r === 1 ? 0.3 : 3.4), 10 - (r % 2) * 0.4, 0]
              ].map((v) => new THREE.Vector3(v[0], v[1], v[2] + r * 2.4 - 2.4))
            ),
            18,
            0.42,
            8
          ),
          r % 2 ? WOOD : DARK,
          null,
          0,
          3
        )
      );
  a.push(plank(1, 0.7, 6.6, DARK, M4(0, 10.2, 0)));
  for (let i = 0; i < 7; i++) {
    const k = i % 2 ? 1 : -1;
    a.push(plank(0.16, 0.6, 5.4, i % 3 ? WOOD : DARK, M4(k * (9.5 - (i % 3) * 0.4), 1.2 + i * 0.75, q() * 0.6, 0, 0, k * -0.12)));
  }
  return merge(a);
}
export function seaObstacle(type, wide) {
  const w = wide ? 7.6 : 2.2,
    n = wide ? 9 : 3,
    q = seeded(type.length * 31 + (wide ? 5 : 2)),
    a = [];
  if (type === 'low') {
    /* a tarred mooring line over coral heads */
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * w - w / 2;
      a.push(part(rock(0.44, 0.2, 510 + i), i % 2 ? CORAL[0] : CORAL[1], M4(x, 0.24, 0, 0, q() * 3, 0, 1, 0.95, 0.85)));
      if (i % 2) a.push(...branch(q, x, 0.05, 0.62, CORAL[2]));
    }
    a.push(part(cyl(0.1, 0.1, w + 0.2, 8).rotateZ(Math.PI / 2), ROPE, M4(0, 0.62, 0.2), 0, 4));
    return merge(a);
  }
  if (type === 'block')
    return merge([
      ...barrel(M4(-0.5, 0, 0.1)),
      ...barrel(M4(0.5, 0, -0.05, 0, 1)),
      ...barrel(M4(0.02, 1.02, 0, 0, 2)),
      plank(1.05, 0.95, 0.95, WOOD, M4(0.05, 2.5, 0, 0, 0.35)),
      plank(1.1, 0.1, 1, DARK, M4(0.05, 2.5, 0, 0, 0.35)),
      part(new THREE.TorusGeometry(0.34, 0.09, 6, 18).rotateX(1.3), ROPE, M4(0.7, 1.15, 0.45))
    ]);
  /* over: a yard-arm hung with a net */
  const sx = w / 2 - 0.2;
  for (const k of [-1, 1]) a.push(part(cyl(wide ? 0.17 : 0.11, wide ? 0.24 : 0.15, 2.5, 8), DARK, M4(k * sx, 1.1, 0), 0, 2));
  a.push(
    part(cyl(0.17, 0.17, w + 0.7, 10).rotateZ(Math.PI / 2), WOOD, M4(0, 2.18, 0), 0, 3),
    part(cyl(0.1, 0.1, w, 8).rotateZ(Math.PI / 2), ROPE, M4(0, 1.5, 0.06), 0, 4)
  );
  const c = Math.round(w / 0.38);
  for (let i = 0; i <= c; i++) {
    const x = (i / c) * (w - 0.5) - (w - 0.5) / 2;
    for (const k of [-1, 1]) a.push(part(cyl(0.02, 0.02, 0.86, 4), ROPE, M4(x, 1.82, 0.03, 0, 0, k * 0.5)));
    if (i % 3 === 0) a.push(part(new THREE.SphereGeometry(0.11, 10, 8), i % 2 ? 0xffb02e : 0xff5a24, M4(x, 1.46, 0.1), 0.35));
  }
  return merge(a);
}
/* a ship's mast with its crow's nest, 3.9 m */
export const seaPillar = () =>
  merge([
    part(cyl(0.24, 0.42, 3.9, 10), WOOD, M4(0, 1.95, 0), 0, 3),
    ...[0.6, 1.7, 2.8].map((y) => part(cyl(0.4 - y * 0.03, 0.42 - y * 0.03, 0.22, 10), ROPE, M4(0, y, 0), 0, 3)),
    part(cyl(0.6, 0.44, 0.5, 10), DARK, M4(0, 3.45, 0), 0, 2),
    part(new THREE.PlaneGeometry(0.9, 0.5), 0xd3283a, M4(0.66, 3.95, 0), 0.3)
  ]);
export const seaDrop = () =>
  merge([
    part(cyl(0.13, 0.15, 2, 8), 0x3a3f4e, M4(0, 1.35, 0)),
    part(new THREE.TorusGeometry(0.72, 0.15, 7, 20, Math.PI).rotateZ(Math.PI), 0x3a3f4e, M4(0, 0.95, 0)),
    ...[-1, 1].map((k) => part(cone(0.24, 0.5, 4), 0x4c5264, M4(k * 0.76, 1.06, 0, 0, 0, k * -0.3))),
    part(cyl(0.09, 0.09, 1.2, 8).rotateZ(Math.PI / 2), DARK, M4(0, 2.1, 0)),
    part(new THREE.TorusGeometry(0.2, 0.06, 6, 16), 0x3a3f4e, M4(0, 2.5, 0)),
    part(rock(0.3, 0.2, 520), CORAL[0], M4(0.2, 0.5, 0.1))
  ]);
