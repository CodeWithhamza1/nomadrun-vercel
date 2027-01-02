import * as THREE from 'three';
import { bend } from '../world/path.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { audio } from '../audio/audio.js';
import { seeded } from '../core/helpers.js';
import { BIOMES, LANDS } from '../data/biomes.js';
import { of } from '../data/realms.js';
import { debris } from './debris.js';
import { G, p } from './state.js';
import { TRAPS } from './traps.js';
import { M4, cone, cyl, lathe, merge, part, rock, cliff } from '../render/geometry.js';
import { BEND_GLSL, THREE_PROJECT, stdMat } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';
import { canvasOf } from '../render/textures.js';
import { weld } from '../render/weld.js';
import { natureDrop } from '../world/nature.js';
import { seaDrop } from '../world/sea.js';
import { block, spun, fluted, obstacleGeometry, pillarGeometry, shardGeometry, tumbleGeometry, ventGeometry } from '../world/models.js';

export const moteGlow = { value: new THREE.Color() };
export const GEO = {},
  OBMAT = [],
  pools = {};
export let gate, gateGlow, motesMesh, relicMesh, relicBeam;
export function buildTrack() {
  const D = { side: THREE.DoubleSide };
  OBMAT[0] = stdMat('r_sand', { mark: 0xff6a3a, base: 0xdc9c6e, ...D });
  OBMAT[1] = stdMat('b_cedar', { mark: 0xffc23a, base: 0x9a7fa8, glowK: 0.8, ...D });
  OBMAT[2] = stdMat('r_ice', { mark: 0xff7a2a, ice: 1, tint: 0x8fb4dc, ...D });
  OBMAT[3] = stdMat('r_basalt', { mark: 0xffb060, base: 0xc4b4b0, glow: 0xff5a12, glowK: 1.5, ...D });
  OBMAT[4] = stdMat('r_ruin', { mark: 0xff4f86, base: 0xd2c8a4, top: 0x4d5a2c, ...D });
  OBMAT[5] = stdMat('r_ice', { mark: 0xffd83a, ice: 1, tint: 0x9a7cf0, ...D });
  OBMAT[6] = stdMat('r_basalt', { mark: 0xffa62a, base: 0x78828c, glow: 0x4aa8ff, glowK: 1.2, ...D });
  /* natural hazards wear natural colours, so their lit edge carries the warning */
  OBMAT[7] = stdMat('r_sand', { mark: 0xff5a24, base: 0xd8bc92, ...D });
  OBMAT[8] = stdMat('b_cedar', { mark: 0xffb12e, base: 0x6b5038, ...D });
  OBMAT[9] = stdMat('b_pine', { mark: 0xff4a2a, base: 0x86694a, ...D });
  OBMAT[10] = stdMat('r_cliff', { mark: 0xff6a24, base: 0xa8a29a, ...D });
  OBMAT[11] = stdMat('b_pine', { mark: 0xff5a2a, base: 0x5c4a3e, ...D });
  OBMAT[12] = stdMat('r_carve', { mark: 0xff7a24, base: 0xa89f80, ...D });
  OBMAT[13] = stdMat('r_ice', { mark: 0xff7a2a, ice: 1, tint: 0xa8c8f0, ...D });
  OBMAT[14] = stdMat('r_carve', { mark: 0xff8a3a, base: 0xa89f80, tint: 0xe4f4ec, ...D });
  OBMAT[15] = stdMat('r_basalt', { mark: 0x4fd8ff, base: 0x8c8294, glowK: 1.1, ...D });
  OBMAT[16] = stdMat('r_carve', { mark: 0xff5a2a, base: 0xa89f80, tint: 0xffe6c4, ...D });
  OBMAT[17] = stdMat('b_palm', { mark: 0xff6a3a, base: 0xa8b070, ...D });
  for (let b = 0; b < LANDS; b++) {
    for (const t of ['low', 'over', 'block']) for (const w of t === 'block' ? [0] : [0, 1]) GEO[b + t + w] = obstacleGeometry(b, t, w);
    GEO[b + 'topple'] = pillarGeometry(b);
    GEO[b + 'boulder'] = part(
      rock(1.08, 0.13, 140 + b, 3),
      [
        0xf0b07a,
        0xc79adb,
        0x9fd0ff,
        0xe8d8d2,
        0xe6dcbc,
        0xffffff,
        0xc4d0dc,
        0xf0d8b0,
        0xa8a498,
        0xd6c096,
        0xc2bcb2,
        0xf0f6fc,
        0x9a9680,
        ...of('ball')
      ][b]
    );
  }
  /* a gallows of old red timber, pegged and braced */
  const red = 0x74412c;
  GEO.gallows = merge([
    ...[-1, 1].map((k) => block(0.62, 8.2, 0.62, red, M4(k * 5.4, 3.6, 0, 0, 0, k * 0.04), 11 + k)),
    block(12.2, 0.55, 0.6, 0x66392a, M4(0, 7.5, 0), 14),
    ...[-1, 1].map((k) => block(0.34, 2.9, 0.34, 0x7a4630, M4(k * 4.5, 6.6, 0, 0, 0, k * -0.8), 17 + k)),
    ...[-1, 1].map((k) =>
      part(new THREE.CylinderGeometry(0.4, 0.42, 0.18, 4, 1).rotateY(0.785), 0x4a4038, M4(k * 5.42, 6.1, 0, 0, 0, k * 0.04))
    )
  ]);
  GEO.flail = merge([
    /* a chain, and on it an iron ball with embers in its seams */
    ...Array.from({ length: 19 }, (_, i) =>
      part(new THREE.TorusGeometry(0.1, 0.032, 5, 9).scale(0.8, 1.35, 1), 0x3a3634, M4(0, -0.15 - i * 0.262, 0, 0, i % 2 ? 1.57 : 0))
    ),
    part(new THREE.SphereGeometry(0.64, 20, 14), 0x2a2624, M4(0, -5.55, 0)),
    ...[-0.34, 0, 0.34].map((h) =>
      part(new THREE.TorusGeometry(Math.sqrt(0.65 * 0.65 - h * h), 0.03, 5, 26), 0xff5a1c, M4(0, -5.55 + h, 0, Math.PI / 2 + 0.25), 1.5)
    ),
    ...[0, 1].map((i) => part(new THREE.TorusGeometry(0.655, 0.055, 5, 26), 0x4a4440, M4(0, -5.55, 0, 0.25, i * 1.57 + 0.4))),
    part(new THREE.CylinderGeometry(0.16, 0.22, 0.2, 10), 0x4a4440, M4(0, -4.91, 0))
  ]);
  GEO.tumble = tumbleGeometry();
  GEO.shard = shardGeometry();
  GEO.vent = ventGeometry();
  GEO.arrows = mergeGeometries(
    Array.from({ length: 5 }, (_, i) => {
      const g = new THREE.PlaneGeometry(1.5, 0.28);
      return [
        g.clone().applyMatrix4(M4(-0.45, 0.06, 3 + i * 2.1, -Math.PI / 2, 0, -0.6, 0.62, 1, 1)),
        g.applyMatrix4(M4(0.45, 0.06, 3 + i * 2.1, -Math.PI / 2, 0, 0.6, 0.62, 1, 1))
      ];
    }).flat()
  );
  GEO['0drop'] = part(rock(0.95, 0.2, 173, 2), 0xd9925f, M4(0, 0.85, 0, 0, 0, 0, 1, 1.05, 1));
  GEO['1drop'] = merge([
    part(
      lathe(
        [
          [0.001, 0],
          [0.6, 0.35],
          [0.78, 0.95],
          [0.5, 1.6],
          [0.12, 1.95],
          [0.001, 2]
        ],
        14
      ),
      0xb5487f,
      null,
      0,
      2
    ),
    ...Array.from({ length: 6 }, (_, i) =>
      part(
        new THREE.IcosahedronGeometry(0.13, 1),
        0x7dffe0,
        M4(Math.cos(i * 1.05) * 0.74, 0.8 + (i % 2) * 0.35, Math.sin(i * 1.05) * 0.74),
        1.5
      )
    )
  ]);
  GEO['4drop'] = merge([fluted(0.8, 1.5, 0xdfd5b4, M4(0, 0.8, 0, 0.1, 0, 0.12)), part(rock(0.35, 0.2, 320), 0x86a552, M4(0.3, 1.6, 0.1))]);
  GEO['5drop'] = merge([
    part(cone(0.7, 3, 6), 0xd9a8ff, M4(0, 1.45, 0, Math.PI), 0.25, 1, true),
    part(cone(0.36, 2.1, 6), 0xffffff, M4(0.45, 1.9, 0.1, Math.PI, 0, 0.1), 0.3, 1, true),
    part(cyl(0.75, 0.82, 0.12, 8), 0xffd0ff, M4(0, 0.06, 0), 1)
  ]);
  for (let b = 8; b < LANDS; b++) GEO[b + 'drop'] = natureDrop(b);
  GEO['7drop'] = seaDrop();
  GEO['6drop'] = merge([part(rock(0.95, 0.24, 330, 2), 0xaab6c2, M4(0, 0.85, 0)), part(cyl(1, 1.1, 0.08, 9), 0x8fd8ff, M4(0, 0.05, 0), 1)]);
  /* crystal beam emitters, dust devil, snapping plant, lightning mast */
  GEO.emitter = merge(
    [-1, 1].flatMap((k) => [
      part(rock(0.55, 0.2, 340 + k), 0x6a5a88, M4(k * 4.7, 0.2, 0), 0, 1),
      part(cyl(0.13, 0.2, 2.4, 6), 0xffffff, M4(k * 4.7, 1.2, 0), 0.25, 1, true)
    ])
  );
  GEO.node = merge([-1, 1].map((k) => part(new THREE.OctahedronGeometry(0.3, 0), 0xffb0ff, M4(k * 4.6, 0, 0, 0, 0, 0, 1, 1.4, 1), 1.6)));
  GEO.ray = mergeGeometries([new THREE.PlaneGeometry(9.2, 0.5), new THREE.PlaneGeometry(9.2, 0.5).applyMatrix4(M4(0, 0, 0, Math.PI / 2))]);
  GEO.core = cyl(0.05, 0.05, 9.2, 8).applyMatrix4(M4(0, 0, 0, 0, 0, Math.PI / 2));
  GEO.funnel = mergeGeometries(
    Array.from({ length: 9 }, (_, i) => {
      const u = i / 8,
        r = 0.28 + u * u * 1.25;
      return cyl(r * 1.12, r, 0.62, 18).applyMatrix4(
        M4(Math.sin(i * 1.3) * 0.1 * u, 0.25 + i * 0.44, Math.cos(i * 1.7) * 0.1 * u, 0.1 * Math.sin(i), i, 0.1 * Math.cos(i))
      );
    }).map((g) => {
      g = g.toNonIndexed();
      return g;
    })
  );
  const petal = (k) =>
      part(
        lathe(
          [
            [0.02, 0],
            [0.32, 0.16],
            [0.46, 0.55],
            [0.4, 1.05],
            [0.16, 1.5],
            [0.01, 1.62]
          ],
          12
        ),
        k ? 0xc43a6a : 0x4f9a3f,
        M4(0, 0, 0, 0, 0, 0, 1, 1, 0.32)
      ),
    teeth = Array.from({ length: 7 }, (_, i) =>
      part(cone(0.045, 0.26, 5), 0xfff3d0, M4((i - 3) * 0.115, 1.42 - Math.abs(i - 3) * 0.15, 0.06, 0.9), 0.1)
    );
  GEO.jaw = merge([
    petal(1),
    ...teeth,
    ...Array.from({ length: 5 }, (_, i) =>
      part(new THREE.SphereGeometry(0.05, 7, 5), 0xffe07a, M4((i - 2) * 0.13, 0.6 + (i % 2) * 0.2, 0.14), 0.8)
    )
  ]);
  GEO.stem = merge([
    part(rock(0.42, 0.2, 350), 0x3f6a34, M4(0, 0.05, 0, 0, 0, 0, 1.3, 0.5, 1.3)),
    ...Array.from({ length: 7 }, (_, i) => {
      const t = (i / 7) * 6.283;
      return part(cone(0.17, 1.2, 4), 0x5f9a3c, M4(Math.cos(t) * 0.5, 0.14, Math.sin(t) * 0.5, Math.sin(t) * 1.25, 0, -Math.cos(t) * 1.25));
    })
  ]);
  GEO.mast = merge([
    part(rock(0.55, 0.2, 360), 0x8896a4, M4(0, 0.1, 0, 0, 0, 0, 1.3, 0.5, 1.3)),
    part(cyl(1, 1.05, 0.06, 20), 0x8fd8ff, M4(0, 0.05, 0), 0.9),
    part(new THREE.TorusGeometry(0.5, 0.04, 6, 22), 0xffd27a, M4(0, 0.32, 0, Math.PI / 2), 0.5)
  ]);
  {
    const r = seeded(77),
      pts = [];
    let x = 0,
      z = 0;
    for (let i = 0; i <= 10; i++) {
      pts.push(new THREE.Vector3(x, i * 1.6, z));
      x += (r() - 0.5) * 1.3;
      z += (r() - 0.5) * 0.6;
    }
    GEO.bolt = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 34, 0.12, 5);
  }
  GEO['2drop'] = merge([
    part(cone(0.68, 3, 7), 0x2a6fc4, M4(0, 1.45, 0, Math.PI), 0.1, 1, true),
    part(cone(0.34, 2.1, 6), 0x4f9bea, M4(0.45, 1.9, 0.1, Math.PI, 0, 0.1), 0.12, 1, true),
    part(cone(0.3, 1.8, 6), 0x3a86dc, M4(-0.42, 2, 0, Math.PI, 0, -0.12), 0.12, 1, true),
    part(cyl(0.72, 0.8, 0.12, 9), 0x9fe2ff, M4(0, 0.06, 0), 0.8)
  ]);
  GEO['3drop'] = merge([
    part(rock(0.85, 0.24, 171, 1), 0xd0c0bc, M4(0, 0.8, 0)),
    part(rock(0.8, 0.1, 172, 0), 0xff5a12, M4(0, 0.72, 0, 0, 0, 0, 0.96, 0.9, 0.96), 1.4)
  ]);
  const puff = canvasOf(64),
    c = puff.getContext('2d'),
    g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,.85)');
  g.addColorStop(0.55, 'rgba(255,255,255,.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  const pt = new THREE.CanvasTexture(puff);
  const soft = (col, op, add, map = pt) => {
    const m = new THREE.MeshBasicMaterial({
      map,
      color: col,
      transparent: true,
      opacity: op,
      depthWrite: false,
      side: THREE.DoubleSide,
      /* these are flat: drawn in two passes, back and front, they look the same, and three.js looks up their shader anew for
         each pass of every picture */
      forceSinglePass: true,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, bend);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vNear;\n' + BEND_GLSL)
        .replace('#include <project_vertex>', THREE_PROJECT + '\nvNear=smoothstep(1.4,4.2,-mvPosition.z);');
      /* light and mist give way before they fill the camera */
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vNear;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a*=vNear;');
    };
    return m;
  };
  OBMAT.wood = stdMat('bark', { mark: 0xc06a2a, lift: 1.7, mask: false });
  OBMAT.iron = stdMat(null, { rough: 0.55, metal: 0.4, mark: 0xff6a2a, ao: 0 });
  OBMAT.tumble = stdMat(null, { rough: 0.9, mark: 0xffb02e });
  OBMAT.soft = soft;
  OBMAT.puff = soft(0xb26bff, 0.62, false);
  OBMAT.mote = soft(0x7dffe0, 1, true);
  OBMAT.jet = soft(0xffa060, 0.85, false);
  OBMAT.ring = soft(0xff5038, 0.95, true, null);
  OBMAT.ray = soft(0xff5cf0, 0.9, true);
  OBMAT.rayCore = soft(0xffe0ff, 1, true, null);
  OBMAT.wind = soft(0xd8c0a0, 0.3, false, puffStreak());
  OBMAT.bolt = soft(0xa8e4ff, 1, true, null);
  OBMAT.spout = soft(0xd8f4f0, 0.85, false);
  const q = seeded(5),
    quads = (n, r, s) => {
      const a = [];
      for (let i = 0; i < n; i++) {
        const k = s * (0.6 + q() * 0.7);
        a.push(new THREE.PlaneGeometry(k, k).applyMatrix4(M4((q() * 2 - 1) * r, (q() * 2 - 1) * r * 0.5, (q() * 2 - 1) * r * 0.6)));
      }
      return mergeGeometries(a);
    };
  GEO.puff = quads(11, 0.75, 1.35);
  GEO.dots = quads(16, 0.95, 0.17);
  GEO.jet = mergeGeometries(
    Array.from({ length: 9 }, (_, i) =>
      new THREE.PlaneGeometry(0.8 + i * 0.13, 1).applyMatrix4(M4((q() - 0.5) * 0.25, 0.3 + i * 0.42, i * 0.02))
    )
  );
  GEO.ring = mergeGeometries([new THREE.RingGeometry(0.86, 1, 30), new THREE.RingGeometry(0.42, 0.5, 24)]).applyMatrix4(
    M4(0, 0.07, 0, -Math.PI / 2)
  );
  /* corners that are the same become one: less memory, and less work in every picture */
  for (const k in GEO) GEO[k] = weld(GEO[k]);
  const mg = merge([
    part(new THREE.OctahedronGeometry(0.17, 0), 0xffffff, M4(0, 0, 0, 0, 0, 0, 1, 1.35, 1), 1),
    part(new THREE.TorusGeometry(0.29, 0.028, 4, 14, 4.6), 0xffffff, null, 0.9)
  ]);
  motesMesh = new THREE.InstancedMesh(mg, stdMat(null, { glowRef: moteGlow, glowK: 1.3, rough: 0.3, ao: 0 }), 90);
  motesMesh.frustumCulled = false;
  stage.scene.add(motesMesh);
  /* every 250 m two broken trunks stand beside the trail, a band of brass round each and a strip of red cloth */
  gate = new THREE.Mesh(
    merge(
      [-1, 1].flatMap((k) => {
        const m = M4(k * 5.7, 0, 0, 0.03 * k, k * 0.4, k * -0.05);
        return [
          part(
            spun(
              11,
              18,
              (t, a) => {
                /* split and weathered: the higher, the more of it is gone */
                const top =
                    4.7 + 1.9 * Math.pow(0.5 + 0.5 * Math.cos(a - 0.7 * k), 1.4) + 0.5 * Math.sin(a * 5 + k) + 0.3 * Math.sin(a * 9),
                  y = -0.6 + t * (top + 0.6),
                  w =
                    (0.62 - 0.036 * y + 0.34 * Math.exp(-Math.max(0, y) * 1.7) * (1 + 0.5 * Math.cos(a * 4 + k))) *
                    (1 + 0.07 * Math.sin(a * 7 + y * 0.4) + 0.045 * Math.sin(a * 13 - y * 0.6)) *
                    (t > 0.93 ? 0.5 : 1);
                return [Math.cos(a) * w, y, -Math.sin(a) * w * 0.86];
              },
              2,
              2.6
            ),
            0x7c6652
          ),
          part(new THREE.CylinderGeometry(0.55, 0.57, 0.24, 16, 1, true).scale(1, 1, 0.88), 0xc8902c, M4(0, 3.75, 0), 0.12),
          part(new THREE.PlaneGeometry(0.62, 1.7, 1, 3), 0xb3202c, M4(-k * 0.05, 2.85, 0.56, 0.06), 0.05),
          part(rock(0.7, 0.26, 515 + k, 0), 0x7d7468, M4(k * 0.9, 0.1, 0.5)),
          part(rock(0.5, 0.26, 518 + k, 0), 0x857b6e, M4(-k * 0.6, 0.05, 0.7))
        ].map((g) => g.applyMatrix4(m));
      })
    ),
    stdMat('bark', { side: THREE.DoubleSide, lift: 1.9, mask: false })
  );
  gate.frustumCulled = false;
  gate.castShadow = true;
  stage.scene.add(gate);
  gateGlow = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 3).translate(0, 0.9, 0), soft(0xffcf5e, 0.28, true));
  gateGlow.frustumCulled = false;
  gateGlow.renderOrder = 4;
  stage.scene.add(gateGlow);
  relicMesh = new THREE.Mesh(
    merge([
      part(new THREE.OctahedronGeometry(0.4, 0), 0xffffff, M4(0, 0, 0, 0, 0, 0, 0.75, 1.5, 0.75), 0.9, 1, true),
      part(new THREE.TorusGeometry(0.62, 0.035, 5, 22), 0xffe2a0, M4(0, 0, 0, 1.2), 0.9)
    ]),
    stdMat(null, { rough: 0.2, metal: 0.4, glowK: 1.3, ao: 0 })
  );
  relicMesh.frustumCulled = false;
  relicMesh.visible = false;
  stage.scene.add(relicMesh);
  relicBeam = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 9).translate(0, 4, 0), soft(0xffe2a0, 0.6, true));
  relicBeam.frustumCulled = false;
  relicBeam.visible = false;
  stage.scene.add(relicBeam);
}
/* streaked cloud used on the spinning funnel */
export function puffStreak() {
  const c = canvasOf(128, 64),
    g = c.getContext('2d'),
    r = seeded(9);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(255,255,255,${0.12 + r() * 0.4})`;
    g.fillRect(r() * 128, r() * 64, 20 + r() * 60, 1 + r() * 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
export function take(key, make) {
  const p = pools[key] || (pools[key] = []);
  const o = p.pop() || make();
  if (!o.parent) stage.scene.add(o);
  o.visible = true;
  o.rotation.set(0, 0, 0);
  o.scale.setScalar(1);
  o.userData.key = key;
  return o;
}
export function give(o) {
  /* parked objects leave the scene: left in, three would work out their matrices again for every picture */
  o.visible = false;
  o.removeFromParent();
  pools[o.userData.key].push(o);
}
export const solid = (g, m) => () => {
  const o = new THREE.Mesh(g, m);
  o.castShadow = true;
  o.frustumCulled = false;
  stage.scene.add(o);
  return o;
};
/* two-way arrow under anything that slides: the one cue that separates it from a rock that stays put */
export let _rail;
export function railTexture() {
  if (_rail) return _rail;
  const c = canvasOf(256, 64),
    g = c.getContext('2d');
  g.strokeStyle = '#fff';
  g.lineWidth = 9;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(40, 32);
  g.lineTo(216, 32);
  for (const k of [-1, 1]) {
    g.moveTo(128 + k * 84, 14);
    g.lineTo(128 + k * 108, 32);
    g.lineTo(128 + k * 84, 50);
  }
  g.stroke();
  return (_rail = new THREE.CanvasTexture(c));
}
const SPIRE = [
  0xc98556,
  0x8f7a9e,
  0xe8f7ff,
  0xd0c0bc,
  0xb9a06c,
  0xffffff,
  0xaab6c2,
  0xd8bf92,
  0x9a968a,
  0xcab48a,
  0xb0aaa0,
  0xe8f2fa,
  0xa89f80,
  ...of('spire')
];
export function hazardMesh(type, b) {
  if (type === 'tumble') return solid(GEO.tumble, OBMAT.tumble)();
  if (type === 'shard') return solid(GEO.shard, OBMAT[2])();
  if (type === 'topple') return solid(GEO[b + type], OBMAT[b])();
  const g = new THREE.Group(),
    sub = (geo, m, y) => {
      const o = new THREE.Mesh(geo, m);
      o.frustumCulled = false;
      o.position.y = y;
      g.add(o);
      return o;
    };
  if (TRAPS[type]) TRAPS[type].build(g, sub, b);
  if (type === 'spire') {
    sub(GEO[b + 'block0'], OBMAT[b], 0).castShadow = true;
    sub(
      GEO[b + 'spire'] || (GEO[b + 'spire'] = part(rock(1.15, 0.16, 190 + b, 2), SPIRE[b], M4(0, -5.4, 0, 0, 0, 0, 1, 5.2, 1))),
      OBMAT[b],
      0
    );
  }
  if (type === 'slider') {
    sub(GEO[b + 'block0'], OBMAT[b], 0).castShadow = true;
    g.userData.rail = sub(
      GEO.rail || (GEO.rail = new THREE.PlaneGeometry(5, 1.5).applyMatrix4(M4(0, 0.07, 0, -Math.PI / 2))),
      OBMAT.soft(parseInt('ffd27a', 16), 0.3, false, railTexture()),
      0
    );
    g.userData.rail.renderOrder = 3;
  }
  if (type === 'boulder') {
    g.userData.rock = sub(GEO[b + type], OBMAT[b], 0);
    g.userData.rock.castShadow = true;
    g.userData.arrows = sub(GEO.arrows, OBMAT.ring, 0);
    g.userData.arrows.renderOrder = 3;
  }
  if (type === 'spore') {
    sub(GEO.puff, OBMAT.puff, 0).renderOrder = 4;
    sub(GEO.dots, OBMAT.mote, 0).renderOrder = 5;
  }
  if (type === 'geyser') {
    const st = b === 6;
    sub(st ? GEO.mast : GEO.vent, OBMAT[b === 6 ? 6 : b === 3 ? 3 : b], 0).castShadow = true;
    g.userData.jet = sub(st ? GEO.bolt : GEO.jet, st ? OBMAT.bolt : b === 3 ? OBMAT.jet : OBMAT.spout, 0.2);
    g.userData.jet.renderOrder = 4;
  }
  if (type === 'beam') {
    sub(GEO.emitter, OBMAT[5], 0).castShadow = true;
    g.userData.node = sub(GEO.node, OBMAT[5], 1);
    g.userData.ray = sub(GEO.ray, OBMAT.ray, 1);
    g.userData.core = sub(GEO.core, OBMAT.rayCore, 1);
    g.userData.ray.renderOrder = g.userData.core.renderOrder = 5;
  }
  if (type === 'twister') {
    g.userData.f1 = sub(GEO.funnel, OBMAT.wind, 0);
    g.userData.f2 = sub(GEO.funnel, OBMAT.wind, 0);
    g.userData.f2.scale.set(0.72, 1.02, 0.72);
    g.userData.f1.renderOrder = g.userData.f2.renderOrder = 5;
  }
  if (type === 'snap') {
    sub(GEO.stem, OBMAT.tumble, 0);
    g.userData.j = [-1, 1].map((k) => {
      const h = new THREE.Group();
      h.position.set(0, 0.22, k * 0.06);
      h.rotation.y = k < 0 ? Math.PI : 0;
      const q = new THREE.Mesh(GEO.jaw, OBMAT.tumble);
      q.frustumCulled = false;
      q.castShadow = true;
      h.add(q);
      g.add(h);
      return h;
    });
  }
  if (type === 'swing') {
    sub(GEO.gallows, OBMAT.wood, 0).castShadow = true;
    g.userData.arm = sub(GEO.flail, OBMAT.iron, 7.3);
    g.userData.arm.castShadow = true;
  }
  if (type === 'drop') {
    g.userData.rock = sub(GEO[b + 'drop'], OBMAT[b], 0);
    g.userData.rock.castShadow = true;
    g.userData.ring = sub(GEO.ring, OBMAT.ring, 0);
    g.userData.ring.renderOrder = 3;
  }
  stage.scene.add(g);
  return g;
}
export function shatter(o) {
  if (o.type === 'pit') return; // a hole stays a hole
  const z = G.dist - o.s;
  debris.spray(
    o.x,
    o.type === 'over' ? 1.6 : 0.9,
    z,
    o.type === 'low' ? 9 : 14,
    [
      0xd9925f,
      0x9a7fa8,
      0xdff2ff,
      0x5a4a46,
      0xdfd5b4,
      0xc48aff,
      0x8896a4,
      0x8a5a34,
      0x7a5c44,
      0xb09a70,
      0x9a948a,
      0xe8f0f8,
      0x8f8a74,
      ...of('bit')
    ][o.b],
    0,
    3,
    -G.speed * 0.35
  );
  stage.fx.burst(o.x, 1, z, 12, BIOMES[o.b].dust, 5, 0.32, 0.9);
  o.passed = o.gone = true;
  audio.play('smash');
}
