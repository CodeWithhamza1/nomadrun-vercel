import * as THREE from 'three';
import { lerp, rand, seeded } from '../core/helpers.js';
import { SEA, natural } from '../data/biomes.js';
import { natureObstacle, naturePillar } from './nature.js';
import { seaArch, seaCover, seaObstacle, seaPillar, seaScenery } from './sea.js';
import { M4, boxUV, cone, cyl, lathe, merge, part, rock } from '../render/geometry.js';

export function mushroom(h, r, capCol, stemCol, seed = 1) {
  /* small ones never fill more than a few pixels */
  const round = h < 1 ? 8 : h < 3 ? 12 : 16;
  const a = [
    part(
      lathe(
        [
          [r * 0.34, -1],
          [r * 0.27, 0],
          [r * 0.16, h * 0.4],
          [r * 0.14, h * 0.8],
          [r * 0.2, h]
        ],
        h < 1 ? 6 : 10
      ),
      stemCol,
      null,
      0,
      2
    )
  ];
  a.push(
    part(
      lathe(
        [
          [r * 0.16, h * 0.9],
          [r * 0.6, h * 0.9],
          [r, h * 0.84],
          [r * 1.03, h * 0.9],
          [r * 0.88, h * 1.02],
          [r * 0.5, h * 1.13],
          [0.001, h * 1.17]
        ],
        round
      ),
      capCol,
      null,
      0,
      2
    )
  );
  a.push(
    part(
      lathe(
        [
          [r * 0.18, h * 0.885],
          [r * 0.95, h * 0.835]
        ],
        round
      ),
      0x2ff0c0,
      null,
      0.55
    )
  ); // luminous gills
  const q = seeded(seed * 31 + 1);
  for (let i = 0; i < 7; i++) {
    const t = q() * 6.28,
      d = r * (0.25 + q() * 0.55),
      y = h * (1.15 - 0.13 * (d / r) * (d / r) * 1.6);
    a.push(
      part(
        new THREE.IcosahedronGeometry(r * (0.05 + q() * 0.07), h < 3 ? 0 : 1),
        0x7dffe0,
        M4(Math.cos(t) * d, y, Math.sin(t) * d, 0, 0, 0, 1, 0.5, 1),
        1.1
      )
    );
  }
  return a;
}
export function iceSpire(h, r, x, z, tilt, ry) {
  return part(
    merge([
      cyl(r * 0.72, r, h * 0.7, 5).toNonIndexed(),
      cone(r * 0.72, h * 0.45, 5)
        .applyMatrix4(M4(0, h * 0.575, 0))
        .toNonIndexed()
    ]),
    0xffffff,
    M4(x, h * 0.3, z, tilt, ry, tilt * 0.6),
    0,
    1.5,
    true
  );
}
export function hexColumns(list, col = 0xffffff) {
  return list.map(([x, z, h, r]) => part(cyl(r, r, h + 1, 6), col, M4(x, h / 2 - 0.5, z, 0, x * 3), 0, 1.3, true));
}
/* fluted column drum and palm, used by the oasis */
export const fluted = (r, h, col, m, seg = 20) => {
  const g = cyl(r * 0.92, r, h, seg * 2, 1).toNonIndexed(),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      a = Math.atan2(z, x),
      k = 1 - 0.07 * (0.5 + 0.5 * Math.cos(a * seg));
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  return part(boxUV(g, 0.5), col, m, 0, 1, true);
};
export function palm(h, lean, seed) {
  const q = seeded(seed),
    a = [
      part(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(
            [
              [0, -0.5, 0],
              [lean * 0.15, h * 0.35, 0],
              [lean * 0.5, h * 0.7, 0.1],
              [lean, h, 0.1]
            ].map((v) => new THREE.Vector3(...v))
          ),
          12,
          0.17,
          7
        ),
        0x9a7a52,
        null,
        0,
        5
      )
    ];
  for (let i = 0; i < 11; i++) {
    const t = (i / 11) * 6.283 + q() * 0.4,
      L = 2 + q() * 0.9,
      dr = 0.5 + q() * 0.8,
      pts = [0, 0.33, 0.66, 1].map(
        (u) => new THREE.Vector3(lean + Math.cos(t) * L * u, h + Math.sin(u * 2.4) * 0.75 - u * u * dr * 1.5, 0.1 + Math.sin(t) * L * u)
      ),
      c = new THREE.CatmullRomCurve3(pts),
      pos = [],
      N = 8;
    for (let k = 0; k < N; k++) {
      const A = c.getPoint(k / N),
        B = c.getPoint((k + 1) / N),
        w0 = Math.sin(Math.min(1, k / N + 0.12) * 3) * 0.34,
        w1 = Math.sin(Math.min(1, (k + 1) / N + 0.12) * 3) * 0.34,
        sx = -Math.sin(t),
        sz = Math.cos(t);
      for (const s of [-1, 1])
        pos.push(
          A.x,
          A.y,
          A.z,
          B.x,
          B.y,
          B.z,
          A.x + sx * w0 * s,
          A.y - 0.16 * w0 * 3,
          A.z + sz * w0 * s,
          B.x,
          B.y,
          B.z,
          B.x + sx * w1 * s,
          B.y - 0.16 * w1 * 3,
          B.z + sz * w1 * s,
          A.x + sx * w0 * s,
          A.y - 0.16 * w0 * 3,
          A.z + sz * w0 * s
        );
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2).fill(0.3), 2));
    g.computeVertexNormals();
    a.push(part(g, i % 2 ? 0x4f8f3a : 0x6fae45));
  }
  for (let i = 0; i < 4; i++)
    a.push(
      part(new THREE.IcosahedronGeometry(0.13, 1), 0xb5602a, M4(lean + Math.cos(i * 1.6) * 0.2, h - 0.18, 0.1 + Math.sin(i * 1.6) * 0.2))
    );
  return a;
}
/* roadside scenery: three variants per biome */
export function sceneryGeometries(b) {
  if (b === SEA) return seaScenery();
  const q = seeded(b * 17 + 3);
  if (b === 4)
    return [
      merge(palm(5.6, 1.1, 5)),
      merge([
        fluted(0.62, 3.6, 0xd9cfae, M4(0, 1.5, 0)),
        part(boxUV(new THREE.BoxGeometry(1.7, 0.4, 1.7)), 0xcfc4a0, M4(0, -0.05, 0), 0, 1, true),
        part(boxUV(new THREE.BoxGeometry(1.5, 0.34, 1.5)), 0xe2d9ba, M4(0.04, 3.4, 0, 0.06, 0.2, 0.05), 0, 1, true),
        fluted(0.6, 1.7, 0xc9bf9a, M4(1.5, 0.25, 0.7, Math.PI / 2, 0, 0.5))
      ]),
      merge([
        ...Array.from({ length: 12 }, () => {
          const h = 1 + q() * 1.6,
            x = q() * 1.6 - 0.8,
            z = q() * 1.6 - 0.8;
          return [
            part(cyl(0.018, 0.03, h, 5), 0x5f8a3e, M4(x, h / 2, z, q() * 0.2 - 0.1, 0, q() * 0.2 - 0.1)),
            part(cyl(0.055, 0.055, 0.3, 7), 0x7a4a26, M4(x, h, z))
          ];
        }).flat(),
        ...Array.from({ length: 8 }, (_, i) =>
          part(
            cone(0.13, 0.5, 4),
            0xff9ab8,
            M4(1.2 + Math.cos(i * 0.785) * 0.2, 0.2, Math.sin(i * 0.785) * 0.2, Math.sin(i * 0.785) * 0.9, 0, -Math.cos(i * 0.785) * 0.9),
            0.15
          )
        )
      ])
    ];
  if (b === 5)
    return [
      merge([
        iceSpire(7.5, 0.9, 0, 0, 0.12, 0),
        iceSpire(5, 0.75, 1.3, 0.3, -0.38, 1),
        iceSpire(4.2, 0.65, -1.2, 0.3, 0.42, 2),
        iceSpire(2.4, 0.5, 0.5, 1.2, 0.3, 3),
        part(rock(1.5, 0.2, 61), 0x5a4a78, M4(0, -0.2, 0))
      ]),
      merge([
        part(rock(1.7, 0.18, 62, 2), 0x5a4a78, M4(0, 0.5, 0)),
        ...Array.from({ length: 9 }, () =>
          part(
            cone(0.16, 0.9 + q() * 0.7, 6),
            0xffd9ff,
            M4(q() * 1.4 - 0.7, 1.5, q() * 1.4 - 0.7, q() * 1 - 0.5, 0, q() * 1 - 0.5),
            0.55,
            1,
            true
          )
        )
      ]),
      merge([iceSpire(2.8, 0.42, 0, 0, 0.25, 0), iceSpire(2, 0.35, 0.6, 0.1, -0.5, 1), iceSpire(1.6, 0.3, -0.5, 0.2, 0.55, 2)])
    ];
  if (b === 6)
    return [
      merge([
        ...[0, 1, 2, 3, 4].map((i) =>
          part(
            rock(1.35 - i * 0.16, 0.2, 70 + i, 1),
            i % 2 ? 0xaab6c2 : 0x8896a4,
            M4(Math.sin(i * 2) * 0.14, 0.3 + i * 1.25, Math.cos(i * 2) * 0.14, 0, i, 0, 1, 0.82, 1)
          )
        ),
        part(cyl(0.05, 0.09, 3.4, 7), 0xb98a4a, M4(0, 7, 0)),
        part(new THREE.SphereGeometry(0.17, 12, 9), 0x8fd8ff, M4(0, 8.7, 0), 2),
        ...[0, 1, 2].map((i) =>
          part(new THREE.TorusGeometry(0.22 - i * 0.04, 0.025, 5, 18), 0xd9a55a, M4(0, 6.6 + i * 0.5, 0, Math.PI / 2))
        )
      ]),
      merge(
        [0, 1, 2, 3].map((i) =>
          part(
            boxUV(new THREE.BoxGeometry(2.4 - i * 0.35, 0.42, 1.7 - i * 0.2)),
            i % 2 ? 0x9aa6b2 : 0x7f8c99,
            M4(q() * 0.3, i * 0.42, q() * 0.3, 0, q() * 0.8, q() * 0.08 - 0.04),
            0,
            1,
            true
          )
        )
      ),
      merge(
        Array.from({ length: 9 }, () => {
          const t = q() * 6.28;
          return part(
            cyl(0.015, 0.05, 1.2 + q(), 4),
            0x4a4038,
            M4(Math.cos(t) * 0.3, 0.6, Math.sin(t) * 0.3, Math.sin(t) * 0.7, 0, -Math.cos(t) * 0.7)
          );
        })
      )
    ];
  if (b === 0)
    return [
      merge([
        part(rock(1.5, 0.16, 2, 2), 0xe8c39c, M4(0, 0.3, 0, 0, 0, 0, 1, 1.1, 1), 0, 1, true),
        part(rock(1, 0.16, 3, 2), 0xdca77c, M4(0.1, 2, 0, 0, 0, 0, 0.95, 1.3, 0.95), 0, 1, true),
        part(rock(1.7, 0.14, 4, 2), 0xf0cfa8, M4(0.25, 3.7, 0.1, 0, 0, 0.1, 1, 0.5, 1), 0, 1, true),
        part(rock(0.8, 0.2, 5), 0xc98f68, M4(0.5, 4.6, 0, 0, 0, 0, 1, 0.6, 1), 0, 1, true)
      ]),
      merge(
        Array.from({ length: 8 }, (_, i) =>
          part(
            cone(0.22 + q() * 0.25, 1 + q() * 1.9, 5),
            0xfffaf0,
            M4(q() * 2 - 1, 0.5, q() * 2 - 1, q() * 0.8 - 0.4, q() * 3, q() * 0.8 - 0.4),
            0,
            1,
            true
          )
        )
      ),
      merge(
        Array.from({ length: 5 }, (_, i) =>
          part(
            new THREE.TorusGeometry(1.5 - Math.abs(i - 1.6) * 0.22, 0.1, 5, 12, Math.PI * 0.92),
            0xf4ead8,
            M4(0, -0.1, i * 0.75 - 1.5, 0, 0, 0.12),
            0,
            1
          )
        ).concat([part(cyl(0.13, 0.1, 3.8, 6), 0xf4ead8, M4(-0.1, 1.4, 0, Math.PI / 2 + 0.05), 0)])
      )
    ];
  if (b === 1)
    return [
      merge(mushroom(6.5, 3, 0x7a3f9c, 0xb9a9c4, 1)),
      merge([
        ...mushroom(2.4, 1.1, 0x2f7f8a, 0xa8b8bb, 2),
        ...mushroom(1.5, 0.75, 0x9c4f8f, 0xa8b8bb, 3).map((g) => g.applyMatrix4(M4(1.3, 0, 0.5, 0, 0, -0.12))),
        ...mushroom(1.1, 0.6, 0x2f7f8a, 0xa8b8bb, 4).map((g) => g.applyMatrix4(M4(-1, 0, 0.8, 0, 0, 0.15)))
      ]),
      merge(
        Array.from({ length: 7 }, (_, i) => {
          const h = 1.2 + q() * 1.8,
            x = q() * 1.6 - 0.8,
            z = q() * 1.6 - 0.8;
          return [
            part(cyl(0.03, 0.07, h, 5), 0x4a6a72, M4(x, h / 2, z)),
            part(new THREE.IcosahedronGeometry(0.13, 1), 0x7dffe0, M4(x, h, z), 1.5)
          ];
        }).flat()
      )
    ];
  if (b === 2)
    return [
      merge([
        iceSpire(6.5, 1, 0, 0, 0.08, 0),
        iceSpire(4.2, 0.75, 1.2, 0.4, -0.25, 1),
        iceSpire(3.2, 0.65, -1.1, 0.3, 0.3, 2),
        iceSpire(2, 0.5, 0.3, 1.2, 0.2, 3)
      ]),
      merge([
        part(rock(1.5, 0.2, 6), 0xffffff, M4(0, 0.4, 0, 0, 0, 0, 1.2, 0.9, 1), 0, 1, true),
        part(rock(0.8, 0.2, 7), 0xffffff, M4(1.5, 0.2, 0.5), 0, 1, true)
      ]),
      merge([iceSpire(2.6, 0.5, 0, 0, 0.2, 0), iceSpire(1.8, 0.4, 0.7, 0.1, -0.4, 1), iceSpire(1.5, 0.35, -0.6, 0.2, 0.45, 2)])
    ];
  const br = (x, y, z, h, rx, rz) => part(cyl(0.04, 0.1, h, 5), 0x6b5a58, M4(x, y, z, rx, 0, rz));
  return [
    merge(
      hexColumns([
        [0, 0, 5.2, 0.75],
        [1.2, 0.3, 3.9, 0.7],
        [-1.15, 0.4, 4.4, 0.7],
        [0.5, 1.1, 2.6, 0.7],
        [-0.6, 1.25, 1.8, 0.7],
        [1.7, 1.3, 1.3, 0.65]
      ])
    ),
    merge([
      part(cyl(0.12, 0.26, 3.4, 6), 0x6b5a58, M4(0, 1.4, 0, 0, 0, 0.06)),
      br(0.5, 2.7, 0, 1.5, 0, -0.9),
      br(-0.5, 2.3, 0.1, 1.3, 0.2, 0.8),
      br(0.1, 3.4, 0.3, 1.3, 0.6, -0.2),
      br(-0.2, 3.2, -0.3, 1.1, -0.7, 0.3)
    ]),
    merge([
      part(
        lathe(
          [
            [1.8, -0.6],
            [1.2, 0.5],
            [0.62, 1.35],
            [0.45, 1.3],
            [0.35, 0.9]
          ],
          9
        ),
        0xffffff,
        null,
        0,
        2,
        true
      ),
      part(cyl(0.42, 0.42, 0.1, 9), 0xff6a1c, M4(0, 1.05, 0), 2.2)
    ])
  ];
}
/* small plants, crystals and cinders that dress the verge */
export function coverGeometry(b) {
  const a = [],
    q = seeded(b * 53 + 19),
    blade = (h, r, col, glow, lean) => {
      const t = q() * 6.283,
        d = q() * 0.42;
      a.push(
        part(
          cone(r, h, 4).translate(0, h / 2, 0),
          col,
          M4(Math.cos(t) * d, -0.03, Math.sin(t) * d, Math.sin(t) * lean, 0, -Math.cos(t) * lean),
          glow
        )
      );
    };
  if (b === SEA) return merge([...seaCover(blade, q), ...a]);
  if (b === 4) {
    for (let i = 0; i < 16; i++) blade(0.4 + q() * 0.6, 0.03, i % 3 ? 0x5f9a3c : 0x86b84e, 0, 0.6);
    for (let i = 0; i < 3; i++)
      a.push(
        part(
          new THREE.SphereGeometry(0.07, 7, 5),
          [0xff8fb0, 0xfff0a8, 0xffffff][i],
          M4(q() * 0.8 - 0.4, 0.35 + q() * 0.3, q() * 0.8 - 0.4),
          0.2
        )
      );
  }
  if (b === 5) for (let i = 0; i < 8; i++) blade(0.25 + q() * 0.6, 0.08, i % 3 ? 0xb070ff : 0x7dffe0, i % 3 ? 0.35 : 0.7, 0.7);
  if (b === 6) for (let i = 0; i < 12; i++) blade(0.35 + q() * 0.45, 0.02, i % 3 ? 0x6b7a72 : 0x8a9488, 0, 0.8);
  if (b === 0) for (let i = 0; i < 13; i++) blade(0.4 + q() * 0.55, 0.022, i % 3 ? 0xb89a55 : 0x8d7a3e, 0, 0.55);
  if (b === 1) {
    for (let i = 0; i < 9; i++) blade(0.35 + q() * 0.5, 0.03, 0x2f6f78, 0.12, 0.5);
    for (let i = 0; i < 4; i++) {
      const x = q() * 0.8 - 0.4,
        z = q() * 0.8 - 0.4,
        h = 0.2 + q() * 0.3;
      a.push(
        part(cyl(0.015, 0.025, h, 4), 0x9fb7b0, M4(x, h / 2, z)),
        part(new THREE.SphereGeometry(0.085, 8, 5, 0, 6.3, 0, 1.6), i % 2 ? 0x7dffe0 : 0xe08aff, M4(x, h, z), 0.9)
      );
    }
  }
  if (b === 2) for (let i = 0; i < 8; i++) blade(0.3 + q() * 0.6, 0.085, 0x8fd0ff, 0.06, 0.5);
  if (b === 3) {
    for (let i = 0; i < 9; i++) blade(0.3 + q() * 0.5, 0.02, 0x2c2422, 0, 0.7);
    for (let i = 0; i < 4; i++)
      a.push(part(rock(0.09 + q() * 0.08, 0.25, i + 200, 0), 0xff6a1c, M4(q() * 0.9 - 0.45, 0.04, q() * 0.9 - 0.45), 0.9));
  }
  return merge(a);
}
/* one monumental gateway per biome, spanning the whole path */
export function archGeometry(b) {
  if (b === SEA) return seaArch();
  const a = [],
    q = seeded(b * 29 + 7),
    R = 9.2,
    N = 15;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI,
      x = Math.cos(t) * R,
      y = Math.sin(t) * R * 1.02,
      th = 1.5 + Math.abs(Math.cos(t)) * 1.3 + q() * 0.4;
    if (b === 4)
      a.push(
        part(
          boxUV(new THREE.BoxGeometry(2.1, 1.75, 2.1 + q() * 0.5)),
          [0xd9cfae, 0xc4b98f, 0xe6dcbc][i % 3],
          M4(x, y, q() * 0.4 - 0.2, 0, 0, t + (q() - 0.5) * 0.12),
          0,
          1,
          true
        )
      );
    if (b === 0 || b === 6)
      a.push(
        part(
          rock(th, 0.2, i + 60, 2),
          b ? [0x9aa8b6, 0x7e8b99, 0xb2bfca][i % 3] : [0xe2a878, 0xcf8c5c, 0xefc096][i % 3],
          M4(x, y - 0.4, q() - 0.5, 0, q() * 3, t, 1, 0.85, 1.1)
        )
      );
    if (b === 2 || b === 5) a.push(part(rock(th * 0.95, 0.26, i + 90, 1), 0xf2fbff, M4(x, y - 0.4, q() - 0.5, q(), q() * 3, t)));
    if (b === 3)
      a.push(
        part(
          boxUV(cyl(th * 0.62, th * 0.66, 2.6 + q() * 1.6, 6)),
          0xcfc0bc,
          M4(x, y - 0.3, q() * 0.8 - 0.4, 0, q() * 3, (t - Math.PI / 2) * 0.35),
          0,
          1,
          true
        )
      );
  }
  if (b === 4) {
    for (const k of [-1, 1])
      a.push(
        fluted(1, 6, 0xe2d9ba, M4(k * 9.3, 2.4, 1.6)),
        part(boxUV(new THREE.BoxGeometry(2.6, 0.5, 2.6)), 0xcfc4a0, M4(k * 9.3, 5.6, 1.6), 0, 1, true)
      );
    for (let i = 0; i < 26; i++) {
      const t = lerp(0.35, 2.8, q()),
        l = 1 + q() * 2.6;
      a.push(
        part(cyl(0.03, 0.05, l, 4), 0x4f8f3a, M4(Math.cos(t) * 8.6, Math.sin(t) * 8.8 - l / 2, q() * 2 - 1)),
        part(
          new THREE.IcosahedronGeometry(0.16, 0),
          i % 3 ? 0x6fae45 : 0xff9ab8,
          M4(Math.cos(t) * 8.6, Math.sin(t) * 8.8 - l, q() * 2 - 1),
          0.1
        )
      );
    }
  }
  if (b === 6)
    for (const k of [-1, 1])
      a.push(
        part(cyl(0.06, 0.1, 4, 7), 0xb98a4a, M4(k * 4.5, 10.4, 0, 0, 0, k * -0.2)),
        part(new THREE.SphereGeometry(0.22, 12, 9), 0x8fd8ff, M4(k * 4.9, 12.4, 0), 2.2)
      );
  if (b === 0)
    a.push(
      part(rock(2.6, 0.2, 77, 2), 0xe9b586, M4(-R - 0.6, 2.2, 0.4, 0, 0, 0, 1, 1.7, 1.1)),
      part(rock(2.3, 0.2, 78, 2), 0xd4935f, M4(R + 0.8, 1.9, -0.3, 0, 0, 0, 1, 1.8, 1.1))
    );
  if (b === 1) {
    const root = (pts, r, c) =>
      a.push(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 26, r, 9), c, null, 0, 5));
    root(
      [
        [-11, -1, 0.6],
        [-9.4, 4, -0.4],
        [-6, 8.6, 0.4],
        [0, 10.6, 0],
        [6, 8.2, -0.5],
        [9.6, 3.6, 0.4],
        [11, -1, 0]
      ],
      0.85,
      0x9a7fae
    );
    root(
      [
        [-9.6, -1, -0.8],
        [-9.8, 5, 0.9],
        [-5, 9.8, -0.6],
        [1, 10.1, 0.8],
        [7, 8.6, 0.5],
        [8.8, 3, -0.8],
        [10, -1, 1]
      ],
      0.42,
      0x7f6b96
    );
    for (let i = 0; i < 26; i++) {
      const t = lerp(0.55, 2.6, q()),
        x = Math.cos(t) * 8.8,
        y = Math.sin(t) * 10.1,
        l = 1 + q() * 3;
      a.push(
        part(cyl(0.02, 0.035, l, 4), 0x5fd8c0, M4(x, y - l / 2, q() - 0.5), 0.5),
        part(new THREE.IcosahedronGeometry(0.1 + q() * 0.07, 1), i % 4 ? 0x7dffe0 : 0xe08aff, M4(x, y - l, q() - 0.5), 1.7)
      );
    }
    a.push(
      ...mushroom(4.2, 2.1, 0xb5487f, 0xc9b8d0, 21).map((g) => g.applyMatrix4(M4(-9.6, 0.2, 1.6, 0, 0, 0.16))),
      ...mushroom(3.2, 1.7, 0x7a3f9c, 0xc9b8d0, 22).map((g) => g.applyMatrix4(M4(9.4, 0.2, 1.2, 0, 0, -0.2)))
    );
  }
  if (b === 2 || b === 5)
    for (let i = 0; i < 34; i++) {
      const t = lerp(0.4, 2.75, q()),
        l = 0.8 + q() * 2.6;
      a.push(
        part(
          cone(0.13 + q() * 0.16, l, 6),
          0xffffff,
          M4(Math.cos(t) * 8.6, Math.sin(t) * 8.6 - l * 0.4, q() * 1.6 - 0.8, Math.PI),
          0,
          1,
          true
        )
      );
    }
  if (b === 3)
    for (const k of [-1, 1])
      for (let i = 0; i < 3; i++)
        a.push(
          part(
            new THREE.PlaneGeometry(0.35 + q() * 0.5, 8 + q() * 3).translate(0, 4.5, 0),
            0xff6a1c,
            M4(k * (8.4 + i * 0.8), -0.5, 1.9 + i * 0.08, -0.04),
            1.9
          )
        );
  return merge(a);
}
/* Track obstacles. type: low | over | block; wide = spans all three lanes */
export function obstacleGeometry(b, type, wide) {
  if (natural(b)) return natureObstacle(b, type, wide);
  if (b === SEA) return seaObstacle(type, wide);
  if (b === 5) return obstacleGeometry(2, type, wide);
  if (b === 6) return obstacleGeometry(0, type, wide);
  const w = wide ? 7.6 : 2.2,
    q = seeded(b * 41 + type.length * 7 + (wide ? 3 : 1)),
    a = [],
    n = wide ? 9 : 3;
  if (b === 4) {
    const S = 0xdfd5b4,
      D = 0xc4b98f;
    if (type === 'low') {
      const c = wide ? 3 : 1,
        L = w / c;
      for (let i = 0; i < c; i++)
        a.push(fluted(0.43, L * 0.96, i % 2 ? D : S, M4((i + 0.5) * L - w / 2, 0.4, (i % 2) * 0.1, 0, 0, Math.PI / 2), 14));
      for (let i = 0; i < n; i++) a.push(part(rock(0.16, 0.2, i + 300, 0), 0x7fae52, M4(((i + 0.5) / n) * w - w / 2, 0.84, 0.05)));
      return merge(a);
    }
    if (type === 'block')
      return merge([
        fluted(0.85, 1.1, S, M4(0, 0.45, 0)),
        fluted(0.8, 1.05, D, M4(0.05, 1.5, 0, 0.03)),
        fluted(0.76, 0.9, S, M4(-0.04, 2.45, 0, 0, 0, 0.05)),
        part(boxUV(new THREE.BoxGeometry(2, 0.32, 1.7)), D, M4(0, 3.05, 0, 0, 0.1, 0.04), 0, 1, true),
        part(rock(0.4, 0.2, 311), 0x7fae52, M4(0.6, 3.25, 0.2))
      ]);
    const sx = w / 2 - 0.25;
    for (const k of [-1, 1]) a.push(fluted(wide ? 0.36 : 0.2, 1.9, D, M4(k * sx, 0.85, 0), 12));
    a.push(
      part(boxUV(new THREE.BoxGeometry(w + 0.2, 0.66, 0.95)), S, M4(0, 1.78, 0, 0, 0, 0.008), 0, 1, true),
      part(boxUV(new THREE.BoxGeometry(w + 0.5, 0.2, 1.15)), D, M4(0, 2.2, 0), 0, 1, true)
    );
    for (let i = 0; i < n + 3; i++)
      a.push(part(cyl(0.02, 0.035, 0.3, 4), 0x5f9a3c, M4(((i + 0.5) / (n + 3)) * (w - 0.6) - w / 2 + 0.3, 1.42, 0.3)));
    for (let i = 0; i < (wide ? 6 : 2); i++) {
      const k = wide ? 6 : 2;
      a.push(
        part(
          new THREE.PlaneGeometry(0.26, 0.5),
          i % 2 ? 0xf4e7c6 : 0xd3283a,
          M4(((i + 0.5) / k) * (w - 1) - (w - 1) / 2, 1.64, 0.56, -0.1),
          0.25
        )
      );
    }
    return merge(a);
  }
  if (type === 'low') {
    if (b === 0)
      for (let i = 0; i < n; i++)
        a.push(
          part(
            rock(0.62, 0.2, i + 9),
            i % 2 ? 0xd98e5f : 0xe9ab79,
            M4(((i + 0.5) / n) * w - w / 2, 0.28, q() * 0.2 - 0.1, 0, q() * 3, 0, 1, 1, 0.85),
            0,
            1,
            true
          )
        );
    if (b === 1) {
      a.push(part(cyl(0.42, 0.48, w, 9), 0x9a7fa8, M4(0, 0.42, 0, 0, 0, Math.PI / 2), 0, 2));
      for (let i = 0; i < n; i++)
        a.push(part(cyl(0.42, 0.2, 0.1, 9), 0xffb35a, M4(((i + 0.5) / n) * w - w / 2, 0.5 + q() * 0.25, 0.42, 0.15), 0.7));
    }
    if (b === 2)
      for (let i = 0; i < n * 2; i++)
        a.push(
          part(
            cone(0.34, 0.75 + q() * 0.4, 5),
            0xe8f7ff,
            M4(((i + 0.5) / (n * 2)) * w - w / 2, 0.4, q() * 0.3 - 0.15, q() * 0.3 - 0.15, q() * 3, q() * 0.5 - 0.25),
            0,
            1,
            true
          )
        );
    if (b === 3) {
      for (let i = 0; i < n; i++)
        a.push(part(rock(0.6, 0.22, i + 20), 0xd8c8c4, M4(((i + 0.5) / n) * w - w / 2, 0.24, 0, 0, q() * 3, 0, 1.05, 1, 0.8), 0, 1, true));
      a.push(part(new THREE.BoxGeometry(w * 0.95, 0.1, 0.9), 0xff5a12, M4(0, 0.06, 0), 1.6));
    }
  } else if (type === 'over') {
    const s = w / 2 - (wide ? 0.1 : 0.12),
      H0 = 1.42,
      th = 0.75,
      r = wide ? 0.42 : 0.2;
    const cy = H0 + th / 2;
    if (b === 0) {
      for (const k of [-1, 1])
        for (let i = 0; i < 4; i++)
          a.push(part(rock(r * 1.25, 0.16, i + k + 30), 0xdc9c6e, M4(k * s, i * 0.55, 0, 0, i, 0, 1, 1, 1), 0, 1, true));
      for (let i = 0; i < n + 2; i++)
        a.push(
          part(
            rock(0.52, 0.15, i + 40),
            i % 2 ? 0xe9b184 : 0xd4905f,
            M4(((i + 0.5) / (n + 2)) * w - w / 2, cy + 0.05, 0, 0, i, 0, 1.1, 0.74, 0.9),
            0,
            1,
            true
          )
        );
    }
    if (b === 1) {
      for (const k of [-1, 1]) a.push(part(cyl(r * 0.8, r * 1.3, cy + 0.4, 8), 0x8f7a9e, M4(k * s, cy / 2, 0, 0, 0, k * 0.06), 0, 2));
      a.push(part(cyl(0.34, 0.34, w, 9), 0x9a84aa, M4(0, cy, 0, 0, 0, Math.PI / 2), 0, 2));
      for (let i = 0; i < n * 2; i++) {
        const l = 0.2 + q() * 0.22,
          x = ((i + 0.5) / (n * 2)) * (w - 0.8) - w / 2 + 0.4;
        a.push(part(cyl(0.025, 0.05, l, 5), 0xd06bff, M4(x, H0 + 0.06, 0.1), 0.9));
      }
    }
    if (b === 2) {
      for (const k of [-1, 1]) a.push(part(cyl(r * 0.8, r * 1.2, cy + 0.5, 6), 0xffffff, M4(k * s, cy / 2, 0), 0, 1, true));
      a.push(part(new THREE.BoxGeometry(w, th * 0.8, 0.8), 0xe8f7ff, M4(0, cy + 0.1, 0), 0, 1, true));
      for (let i = 0; i < n * 3; i++)
        a.push(
          part(
            cone(0.1, 0.3 + q() * 0.25, 5),
            0xffffff,
            M4(((i + 0.5) / (n * 3)) * (w - 0.5) - w / 2 + 0.25, H0 + 0.02, q() * 0.4 - 0.2, Math.PI),
            0,
            1,
            true
          )
        );
    }
    if (b === 3) {
      for (const k of [-1, 1]) a.push(part(cyl(r, r * 1.15, cy + 0.5, 6), 0xffffff, M4(k * s, cy / 2, 0), 0, 1, true));
      a.push(part(new THREE.BoxGeometry(w + 0.3, th * 0.85, 0.95), 0xe0d2ce, M4(0, cy + 0.05, 0, 0, 0, 0.015), 0, 1, true));
      a.push(part(new THREE.BoxGeometry(w * 0.9, 0.05, 0.7), 0xff5a12, M4(0, H0 - 0.02, 0), 1.5));
    }
    /* courier's cloth markers: the same "duck here" sign in every biome */
    for (let i = 0; i < (wide ? 6 : 2); i++) {
      const k = wide ? 6 : 2;
      a.push(
        part(
          new THREE.PlaneGeometry(0.26, 0.5),
          i % 2 ? 0xf4e7c6 : 0xd3283a,
          M4(((i + 0.5) / k) * (w - 1) - (w - 1) / 2, H0 + 0.22, 0.56, -0.1),
          0.25
        )
      );
    }
  } else {
    if (b === 0) {
      a.push(
        part(rock(1, 0.16, 50, 2), 0xd9925f, M4(0, 0.5, 0, 0, 0, 0, 1, 1, 0.8), 0, 1, true),
        part(rock(0.75, 0.16, 51, 2), 0xc97a4c, M4(0, 1.6, 0, 0, 0, 0, 1, 1.2, 0.9), 0, 1, true),
        part(rock(1.05, 0.14, 52, 2), 0xecb585, M4(0, 2.75, 0, 0, 0, 0, 1, 0.55, 0.9), 0, 1, true)
      );
    }
    if (b === 1) a.push(...mushroom(2.7, 1.2, 0xb5487f, 0xc9b8d0, 9), part(cyl(0.5, 0.75, 1.6, 9), 0xc9b8d0, M4(0, 0.6, 0), 0, 2));
    if (b === 2)
      a.push(iceSpire(3.4, 0.7, 0, 0, 0.05, 0), iceSpire(2.5, 0.5, 0.62, 0.1, -0.16, 1), iceSpire(2.2, 0.5, -0.62, 0.1, 0.18, 2));
    if (b === 3) {
      a.push(
        ...hexColumns([
          [0, 0, 3.1, 0.52],
          [0.7, 0.15, 2.4, 0.48],
          [-0.7, 0.15, 2.7, 0.48],
          [0.3, 0.6, 1.5, 0.42],
          [-0.4, 0.6, 1.2, 0.42]
        ])
      );
      a.push(part(cyl(1.15, 1.25, 0.08, 8), 0xff5a12, M4(0, 0.05, 0.1), 1.4));
    }
  }
  return merge(a);
}
export function tumbleGeometry() {
  const a = [],
    q = seeded(77);
  for (let i = 0; i < 15; i++)
    a.push(
      part(
        new THREE.TorusGeometry(0.62 + q() * 0.14, 0.028, 4, 11),
        i % 3 ? 0x8a5a2c : 0xb98542,
        M4(q() * 0.16 - 0.08, q() * 0.16 - 0.08, q() * 0.16 - 0.08, q() * 6, q() * 6, q() * 6)
      )
    );
  return merge(a);
}
export function shardGeometry() {
  return merge([
    part(new THREE.OctahedronGeometry(0.62, 0), 0xffffff, M4(0, 1.15, 0, 0, 0, 0.15, 0.8, 1.75, 0.8), 0, 1, true),
    part(new THREE.OctahedronGeometry(0.35, 0), 0xdff4ff, M4(0.55, 0.8, 0.1, 0, 0, -0.4, 0.7, 1.5, 0.7), 0, 1, true),
    part(new THREE.OctahedronGeometry(0.3, 0), 0xdff4ff, M4(-0.5, 1.35, 0, 0, 0, 0.5, 0.7, 1.4, 0.7), 0, 1, true)
  ]);
}
export function ventGeometry() {
  return merge([
    part(
      lathe(
        [
          [1.15, 0],
          [0.85, 0.16],
          [0.5, 0.34],
          [0.4, 0.3],
          [0.34, 0.1]
        ],
        10
      ),
      0xe0d0cc,
      null,
      0,
      2,
      true
    ),
    part(cyl(0.38, 0.38, 0.06, 10), 0xff7a22, M4(0, 0.2, 0), 2.4)
  ]);
}
// hits that stagger instead of ending the run

export function pillarGeometry(b) {
  if (natural(b)) return naturePillar(b);
  if (b === SEA) return seaPillar();
  if (b === 4)
    return merge([
      fluted(0.5, 1.3, 0xdfd5b4, M4(0, 0.65, 0), 14),
      fluted(0.48, 1.3, 0xc4b98f, M4(0, 1.95, 0), 14),
      fluted(0.46, 1.3, 0xdfd5b4, M4(0, 3.25, 0), 14)
    ]);
  if (b === 5) return pillarGeometry(2);
  if (b === 6) return pillarGeometry(0);
  // hinged at its foot, 3.9 m tall
  if (b === 0)
    return merge(
      [0, 1, 2, 3, 4].map((i) =>
        part(rock(0.62 - i * 0.03, 0.16, i + 120), i % 2 ? 0xd9925f : 0xecb585, M4(0, 0.45 + i * 0.74, 0, 0, i, 0, 1, 0.82, 1))
      )
    );
  if (b === 1)
    return merge([
      part(
        lathe(
          [
            [0.62, -0.2],
            [0.46, 0.3],
            [0.4, 1.8],
            [0.42, 3.3],
            [0.36, 3.9],
            [0.001, 3.95]
          ],
          12
        ),
        0x9a7fa8,
        null,
        0,
        3
      ),
      ...[0, 1, 2, 3].map((i) =>
        part(new THREE.SphereGeometry(0.19, 10, 7), 0xffb35a, M4(0.3 * (i % 2 ? 1 : -1), 0.8 + i * 0.75, 0.28, 0, 0, 0, 1, 0.7, 1), 0.6)
      )
    ]);
  if (b === 2)
    return merge([
      part(cyl(0.42, 0.6, 3.9, 6), 0xf2fbff, M4(0, 1.95, 0), 0, 1, true),
      iceSpire(1.5, 0.3, 0.4, 0.1, -0.2, 1),
      iceSpire(1.2, 0.3, -0.4, 0.1, 0.25, 2)
    ]);
  return merge(
    [0, 1, 2]
      .map((i) => part(boxUV(cyl(0.5, 0.52, 1.34, 6)), 0xe0d0cc, M4(rand(-0.04, 0.04), 0.65 + i * 1.3, 0, 0, i * 0.3), 0, 1, true))
      .concat([0, 1].map((i) => part(cyl(0.47, 0.47, 0.07, 6), 0xff5a12, M4(0, 1.3 + i * 1.3, 0), 1.8)))
  );
}
