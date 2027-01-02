import * as THREE from 'three';
import { seeded } from '../../core/helpers.js';
import { M4, cone, cyl, lathe, merge, part, rock } from '../../render/geometry.js';
import { stdMat } from '../../render/shaders.js';
import { COURSE, ROSE, cut } from '../jungle.js';

/* The Cursed Stone Guardian: one of the kings that line the avenue (world/realms/citadel.js), got down from his plinth. What
   holds the pieces together shows in the cracks. Below the robe there are no feet, only stones that turn.
   Metres; it looks along +z. arms and head are joints of their own. */
const SAND = 0xa89f80,
  LIGHT = 0xbcb294,
  DARK = 0x857c62,
  GOLD = 0xd8a040,
  FIRE = 0xff8a2c;
const box = (w, h, d, c, m, g = 0) => part(new THREE.BoxGeometry(w, h, d), c, m, g, 1, true);
/* a crack with light in it: short pieces, each turned a little from the last */
function crack(seed, at, len) {
  const q = seeded(seed),
    a = [];
  let x = 0,
    y = 0,
    t = -1.5 + q();
  for (let i = 0; i < 6; i++) {
    const l = (len / 6) * (0.7 + q() * 0.6);
    t += (q() - 0.5) * 1.5;
    const nx = x + Math.cos(t) * l,
      ny = y + Math.sin(t) * l;
    a.push(
      part(
        new THREE.BoxGeometry(l * 1.1, 0.055 - i * 0.006, 0.05),
        FIRE,
        at.clone().multiply(M4((x + nx) / 2, (y + ny) / 2, 0, 0, 0, t)),
        2.6
      )
    );
    x = nx;
    y = ny;
  }
  return a;
}
let mats = null;
export function guardian() {
  mats ||= {
    stone: stdMat('r_carve', { base: 0xb0a888, ao: 0, glowK: 1, lift: 1.15 }),
    plain: stdMat(null, { rough: 0.5, metal: 0.25, ao: 0, glowK: 1.2 })
  };
  const torso = merge([
    part(
      lathe(
        [
          [0.25, -0.5],
          [0.8, 0],
          [0.98, 0.5],
          [0.84, 1.3],
          [0.66, 2.2],
          [0.74, 2.7],
          [0.96, 3.2],
          [0.8, 3.7],
          [0.3, 3.95]
        ],
        24
      ),
      SAND,
      null,
      0,
      3
    ),
    ...Array.from({ length: 18 }, (_, i) => {
      const t = (i / 18) * 6.283;
      return part(
        cyl(0.04, 0.1, 2.2, 5),
        LIGHT,
        M4(Math.sin(t) * 0.9, 1.15, Math.cos(t) * 0.9, -0.13 * Math.cos(t), 0, 0.13 * Math.sin(t))
      );
    }),
    /* belt, chest plate and shoulders */
    part(new THREE.TorusGeometry(0.72, 0.1, 6, 26).rotateX(Math.PI / 2), GOLD, M4(0, 2.28, 0), 0.05),
    cut(1.5, 0.95, 0.5, ROSE, LIGHT, M4(0, 3.1, 0.62, -0.1), 2461),
    cut(2.5, 0.5, 1, COURSE, DARK, M4(0, 3.68, 0), 2462),
    ...[-1, 1].map((k) => part(new THREE.SphereGeometry(0.5, 14, 10), LIGHT, M4(k * 1.22, 3.72, 0, 0, 0, 0, 1.05, 0.95, 1.1))),
    ...crack(5, M4(-0.5, 3.5, 0.9, -0.1), 1.5),
    ...crack(8, M4(0.35, 2.1, 0.74, -0.05), 1.3),
    ...crack(11, M4(-0.2, 1.3, 0.93, 0.1), 1.2)
  ]);
  const head = merge([
    part(new THREE.SphereGeometry(0.46, 18, 14), 0x15100c, M4(0, 0.5, 0.02, 0, 0, 0, 0.9, 1.1, 0.95)),
    part(
      lathe(
        [
          [0.56, 0.42],
          [0.56, 0.72],
          [0.44, 1.02],
          [0.18, 1.3],
          [0.03, 1.6]
        ],
        18
      ),
      LIGHT
    ),
    part(new THREE.CylinderGeometry(0.57, 0.5, 0.5, 18, 1, true, 0.62, 5.04), SAND, M4(0, 0.2, 0)),
    box(0.14, 0.62, 0.16, LIGHT, M4(0, 0.5, 0.54)),
    ...[-1, 1].map((k) => part(new THREE.SphereGeometry(0.085, 10, 8), 0xffc860, M4(k * 0.19, 0.55, 0.42), 3)),
    ...Array.from({ length: 9 }, (_, i) =>
      part(cone(0.08, 0.5, 4), GOLD, M4(Math.cos(i * 0.698) * 0.53, 0.95, Math.sin(i * 0.698) * 0.53, 0, 0, 0), 0.3)
    )
  ]);
  /* the arm hangs along -y from the shoulder; fore is the joint at the elbow */
  const upper = merge([
      part(cyl(0.3, 0.24, 1.15, 12), SAND, M4(0, -0.6, 0)),
      part(new THREE.TorusGeometry(0.29, 0.07, 6, 16).rotateX(Math.PI / 2), GOLD, M4(0, -0.5, 0), 0.05),
      part(new THREE.SphereGeometry(0.3, 12, 9), LIGHT, M4(0, -1.2, 0))
    ]),
    fore = (sword) =>
      merge([
        part(cyl(0.22, 0.3, 1.1, 12), LIGHT, M4(0, -0.6, 0)),
        part(new THREE.SphereGeometry(0.32, 12, 9), SAND, M4(0, -1.26, 0)),
        ...[-1, 0, 1].map((k) => box(0.15, 0.3, 0.3, DARK, M4(k * 0.16, -1.42, 0.14))),
        ...crack(20 + (sword ? 1 : 0), M4(0, -0.2, 0.28), 0.8)
      ]),
    /* a stone sword four metres long, its edge still bright */
    blade = merge([
      cut(0.5, 4.1, 0.16, COURSE, LIGHT, M4(0, 0, 2.5, Math.PI / 2), 2470),
      part(cone(0.35, 0.9, 4).scale(1, 1, 0.34), LIGHT, M4(0, 0, 4.95, Math.PI / 2, Math.PI / 4)),
      ...[-1, 1].map((k) => box(0.035, 0.07, 4.3, FIRE, M4(k * 0.26, 0, 2.55), 1.8)),
      box(1.5, 0.2, 0.28, DARK, M4(0, 0, 0.36)),
      part(cyl(0.08, 0.08, 0.9, 8), 0x3a2a20, M4(0, 0, -0.08, Math.PI / 2)),
      part(new THREE.SphereGeometry(0.16, 10, 8), GOLD, M4(0, 0, -0.56), 0.3)
    ]);
  const root = new THREE.Group(),
    hips = new THREE.Group(),
    mk = (g, m, to) => {
      const o = new THREE.Mesh(g, m);
      o.castShadow = true;
      o.frustumCulled = false;
      to.add(o);
      return o;
    };
  mk(torso, mats.stone, hips);
  hips.position.y = 1.15;
  root.add(hips);
  const skull = new THREE.Group();
  skull.position.y = 3.95;
  mk(head, mats.stone, skull);
  hips.add(skull);
  const arm = [-1, 1].map((k) => {
    const a = new THREE.Group(),
      e = new THREE.Group();
    a.position.set(k * 1.3, 3.66, 0);
    e.position.y = -1.2;
    mk(upper, mats.stone, a);
    mk(fore(k < 0), mats.stone, e);
    a.add(e);
    hips.add(a);
    return [a, e];
  });
  /* the sword is in the hand that is on the runner's right when it faces him */
  const sword = new THREE.Group();
  mk(blade, mats.stone, sword);
  sword.position.set(0, -1.34, 0.05);
  arm[0][1].add(sword);
  /* what it moves on */
  const q = seeded(91),
    N = 16,
    chips = new THREE.InstancedMesh(part(rock(0.34, 0.3, 2480, 0), DARK), mats.stone, N),
    way = Array.from({ length: N }, () => [0.4 + q() * 1.2, q() * 6.28, 0.15 + q() * 1, 1.6 + q() * 2.4, 0.4 + q() * 0.9]);
  chips.frustumCulled = false;
  chips.castShadow = true;
  root.add(chips);
  const _m = new THREE.Matrix4();
  return {
    root,
    hips,
    skull,
    arm,
    sword,
    chips,
    stir(t) {
      way.forEach(([r, a, y, w, s], i) => {
        _m.makeRotationFromEuler(new THREE.Euler(t * w, t * w * 0.7, i));
        _m.scale(new THREE.Vector3(s, s * 0.8, s));
        _m.setPosition(Math.cos(a + t * w) * r, y + 0.15 * Math.sin(t * 3 + i), Math.sin(a + t * w) * r);
        chips.setMatrixAt(i, _m);
      });
      chips.instanceMatrix.needsUpdate = true;
    }
  };
}
