import * as THREE from 'three';
import { M4, cone, cyl, merge, part } from '../../render/geometry.js';

/* Five small things, one for each outer realm. About half a metre, standing on their middle. */
const petal = (w, l, c, m, g) => {
  const q = new THREE.SphereGeometry(0.5, 10, 7).applyMatrix4(M4(0, 0.5, 0, 0, 0, 0, w, 1, 0.16));
  return part(q.applyMatrix4(M4(0, 0, 0, 0, 0, 0, l)), c, m, g);
};
export const tokens = {
  highlands: () =>
    merge([
      ...Array.from({ length: 6 }, (_, i) =>
        petal(0.42, 0.44, i % 2 ? 0xffffff : 0xbfe6ff, M4(0, 0, 0, 0, i * 1.047).multiply(M4(0, 0, 0, 0.95)), 0.5)
      ),
      ...Array.from({ length: 5 }, (_, i) =>
        petal(0.34, 0.34, 0xe6f8ff, M4(0, 0.03, 0, 0, i * 1.257 + 0.4).multiply(M4(0, 0, 0, 0.42)), 0.7)
      ),
      part(new THREE.SphereGeometry(0.075, 10, 8), 0xffe28a, M4(0, 0.16, 0), 1.2),
      part(cyl(0.025, 0.03, 0.5, 6), 0x6f9a86, M4(0, -0.26, 0))
    ]),
  kingdom: () =>
    merge([
      part(new THREE.SphereGeometry(0.2, 20, 14), 0xf4fffa, M4(0, 0.02, 0.05), 0.9),
      ...[-1, 1].flatMap((s) =>
        Array.from({ length: 7 }, (_, i) =>
          part(
            cone(0.085, 0.5, 6).translate(0, 0.25, 0),
            i % 2 ? 0xffb9a4 : 0xffe6d6,
            M4(0, -0.18, -0.1, s > 0 ? -0.5 : 1.25, 0, (i - 3) * 0.3, 1, 1, 0.5),
            0.2
          )
        )
      )
    ]),
  peaks: () =>
    merge([
      part(cyl(0.012, 0.028, 1.05, 6), 0xfff0d0, M4(0, 0, 0, 0, 0, 0.35), 0.5),
      ...Array.from({ length: 11 }, (_, i) => {
        const u = i / 10,
          y = -0.3 + u * 0.78,
          l = 0.24 * Math.sin((0.15 + u * 0.8) * Math.PI) + 0.06;
        return [-1, 1].map((s) =>
          part(
            new THREE.PlaneGeometry(l, 0.085).translate(s * l * 0.5, 0, 0),
            i > 7 ? 0x8fd8ff : 0xffc46a,
            M4(0, 0, 0, 0, 0, 0.35).multiply(M4(0, y, 0, 0, 0, s * 0.6)),
            0.45 + (i > 7 ? 0.6 : 0)
          )
        );
      }).flat()
    ]),
  citadel: () =>
    merge([
      part(cyl(0.36, 0.36, 0.1, 24), 0xffbe54, M4(0, 0, 0, Math.PI / 2), 0.35),
      part(new THREE.TorusGeometry(0.36, 0.045, 7, 28), 0xffe0a0, null, 0.5),
      part(new THREE.TorusGeometry(0.22, 0.02, 6, 24), 0x8c4a1c, M4(0, 0, 0.055)),
      ...Array.from({ length: 8 }, (_, i) =>
        part(new THREE.BoxGeometry(0.035, 0.2, 0.03), 0xff8a3c, M4(0, 0, 0.06, 0, 0, i * 0.785).multiply(M4(0, 0.1, 0)), 0.9)
      ),
      part(cyl(0.05, 0.05, 0.2, 8), 0x8c2a24, M4(0, 0.44, 0))
    ]),
  bamboo: () =>
    merge([
      petal(0.5, 0.72, 0x58d07a, M4(0, -0.3, 0, 0, 0, 0.35), 0.45),
      petal(0.4, 0.5, 0xa4f0a0, M4(0.02, -0.26, 0.05, 0, 0, -0.7), 0.5),
      part(cyl(0.012, 0.018, 0.8, 5), 0xeaffd8, M4(-0.12, 0.06, 0.06, 0, 0, 0.35), 0.8),
      part(new THREE.TorusGeometry(0.06, 0.018, 6, 14), 0xffd27a, M4(-0.02, -0.34, 0), 0.5)
    ])
};
