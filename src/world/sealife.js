import * as THREE from 'three';
import { clamp, rand } from '../core/helpers.js';
import { SEA } from '../data/biomes.js';
import { G } from '../game/state.js';
import { M4, boxUV, cone, cyl, merge, part } from '../render/geometry.js';
import { stdMat } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';
import { biomeAt } from '../data/biomes.js';

/* What lives and sails beside the causeway. Nothing here can be touched: it is there so that the sea feels inhabited. */
const LEVEL = -1.35;
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _v = new THREE.Vector3(),
  _s = new THREE.Vector3();
let dhows, dolphins, arms, whale;

/* a tapering arm with a curl at the tip and two rows of suckers; also used by the tentacle that strikes the road */
export function armGeometry(L = 6, r = 0.46) {
  const c = new THREE.CatmullRomCurve3(
      [
        [0, -1.2, 0],
        [0.1, L * 0.3, 0],
        [-0.12, L * 0.62, 0.05],
        [0.05, L * 0.88, 0],
        [0.42, L * 1.0, 0],
        [0.62, L * 0.9, 0]
      ].map((v) => new THREE.Vector3(...v))
    ),
    N = 30,
    R = 10,
    g = new THREE.TubeGeometry(c, N, r, R),
    p = g.attributes.position,
    a = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const u = Math.floor(i / (R + 1)) / N,
      o = c.getPointAt(u),
      k = (1 - u * 0.86) * (1 + 0.05 * Math.sin(u * 60));
    a.fromBufferAttribute(p, i).sub(o).multiplyScalar(k).add(o);
    p.setXYZ(i, a.x, a.y, a.z);
  }
  g.computeVertexNormals();
  const cups = [];
  for (let i = 1; i < 15; i++) {
    const u = 0.16 + (i / 15) * 0.74,
      o = c.getPointAt(u),
      k = r * (1 - u * 0.86);
    for (const s of [-1, 1])
      cups.push(
        part(new THREE.SphereGeometry(k * 0.34, 8, 6), 0xffd9c8, M4(o.x + k * 0.86, o.y, o.z + s * k * 0.42, 0, 0, 0, 0.5, 1, 1), 0.08)
      );
  }
  return merge([part(g, 0xa8324f), ...cups]);
}
export function buildSealife() {
  const mat = stdMat(null, { rough: 0.7, ao: 0, side: THREE.DoubleSide }),
    many = (geo, n, m = mat) => {
      const o = new THREE.InstancedMesh(geo, m, n);
      o.frustumCulled = false;
      o.visible = false;
      stage.scene.add(o);
      return o;
    };
  /* a dhow: long raked hull and one great slanting sail */
  const sail = new THREE.BufferGeometry(),
    pts = [],
    at = (u, v) => {
      const x = -3.1 + u * 5.2 - v * 0.4,
        y = 1.3 + v * (6.4 - u * 5.4);
      return [x, y, Math.sin(u * 3.14) * Math.sin(Math.min(1, v + 0.1) * 3.14) * 0.9];
    };
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 5; j++) {
      const A = at(i / 6, j / 5),
        B = at((i + 1) / 6, j / 5),
        C = at((i + 1) / 6, (j + 1) / 5),
        D = at(i / 6, (j + 1) / 5);
      pts.push(...A, ...B, ...C, ...A, ...C, ...D);
    }
  sail.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  sail.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pts.length / 3) * 2), 2));
  sail.computeVertexNormals();
  const hull = new THREE.SphereGeometry(1, 20, 10, 0, 6.283, Math.PI / 2, Math.PI / 2);
  const h = hull.attributes.position;
  for (let i = 0; i < h.count; i++) {
    const x = h.getX(i);
    h.setXYZ(i, x * 4.4, h.getY(i) * 1.25 + 0.55 + Math.pow(Math.abs(x), 3) * (x > 0 ? 1.7 : 1), h.getZ(i) * 1.15);
  }
  hull.computeVertexNormals();
  dhows = many(
    merge([
      part(hull, 0x7a4a28),
      part(boxUV(new THREE.BoxGeometry(6, 0.12, 1.7)), 0xb58452, M4(-0.2, 0.55, 0)),
      part(boxUV(new THREE.BoxGeometry(1.5, 0.9, 1.5)), 0x8a5a34, M4(-2.9, 1.15, 0)),
      part(cyl(0.07, 0.13, 6.4, 7), 0x5d3a20, M4(-0.4, 3.4, 0, 0, 0, -0.1)),
      part(cyl(0.05, 0.08, 9, 6), 0x5d3a20, M4(-0.6, 4.8, 0.05, 0, 0, 0.86)),
      part(sail, 0xfff3dc, null, 0.12)
    ]),
    5
  );
  dhows.userData.p = Array.from({ length: 5 }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * rand(17, 46),
    s: i * 62,
    k: rand(0.9, 1.5),
    v: rand(-1.6, 1.6),
    a: rand(6.28)
  }));
  /* dolphins keep pace with the runner */
  const body = new THREE.SphereGeometry(0.5, 16, 10);
  body.applyMatrix4(M4(0, 0, 0, 0, 0, 0, 0.72, 0.78, 2.5));
  dolphins = many(
    merge([
      part(body, 0x3f6f96),
      part(new THREE.SphereGeometry(0.5, 14, 8), 0xe6f0f4, M4(0, -0.12, -0.1, 0, 0, 0, 0.6, 0.62, 2)),
      part(cone(0.13, 0.62, 8), 0x3f6f96, M4(0, -0.04, -1.42, -1.57)),
      part(cone(0.16, 0.6, 4), 0x2f587c, M4(0, 0.5, 0.15, 0.7, 0, 0, 0.35, 1, 1)),
      ...[-1, 1].flatMap((k) => [
        part(cone(0.13, 0.62, 4), 0x2f587c, M4(k * 0.42, -0.2, -0.45, 0.5, 0, k * 2.1, 1, 1, 0.3)),
        part(cone(0.17, 0.62, 4), 0x2f587c, M4(k * 0.24, 0, 1.36, 1.3, 0, k * -0.9, 1, 1, 0.25))
      ])
    ]),
    6
  );
  dolphins.userData.p = Array.from({ length: 6 }, (_, i) => ({
    side: i < 3 ? -1 : 1,
    x: rand(8.5, 13),
    z: -10 - (i % 3) * 7,
    o: (i % 3) * 0.42 + rand(0.2)
  }));
  /* the arms of something very large, far out */
  arms = many(armGeometry(11, 0.95), 6);
  arms.userData.p = Array.from({ length: 6 }, (_, i) => ({ a: (i / 6) * 6.283, r: rand(3, 6.5), k: rand(0.7, 1.15), o: rand(6.28) }));
  /* a whale that breaches now and then */
  const big = new THREE.SphereGeometry(1, 22, 14);
  big.applyMatrix4(M4(0, 0, 0, 0, 0, 0, 1.7, 1.55, 5.4));
  whale = many(
    merge([
      part(big, 0x34526e),
      part(new THREE.SphereGeometry(1, 18, 10), 0xdfe9ec, M4(0, -0.5, -0.9, 0, 0, 0, 1.42, 1.25, 4.1)),
      ...[-1, 1].flatMap((k) => [
        part(cone(0.55, 3, 5), 0x2a4660, M4(k * 2, -0.7, -1.6, 0.4, 0, k * 2.1, 1, 1, 0.25)),
        part(cone(0.8, 2.6, 5), 0x2a4660, M4(k * 1.1, 0.1, 5.7, 1.35, 0, k * -1, 1, 1, 0.22))
      ])
    ]),
    1
  );
}
let next = 4,
  leap = -1,
  wx = 26;
export function updateSealife(wt, dt) {
  const w = wt(SEA),
    on = w > 0.05;
  for (const m of [dhows, dolphins, arms, whale]) m.visible = on;
  if (!on) return;
  const t = U.uTime.value,
    /* only over the stretch of road that really is the sea */
    here = (z) => biomeAt(G.dist - z - G.start) === SEA,
    put = (m, i, x, y, z, rx, ry, rz, k) => {
      m.setMatrixAt(i, _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.setScalar(here(z) ? k : 0.0001)));
    };
  dhows.userData.p.forEach((q, i) => {
    const z = ((((G.dist * 0.55 - q.s + t * q.v) % 310) + 310) % 310) - 250;
    put(
      dhows,
      i,
      q.x,
      LEVEL + 0.35 + Math.sin(t * 0.9 + q.a) * 0.14,
      z,
      Math.sin(t * 0.7 + q.a) * 0.03,
      (q.x > 0 ? 0.5 : 2.7) + Math.sin(q.a) * 0.4,
      Math.sin(t * 0.8 + q.a) * 0.05,
      q.k
    );
  });
  dolphins.userData.p.forEach((q, i) => {
    const u = (t * 0.55 + q.o + (q.side > 0 ? 0.5 : 0)) % 2.2,
      y = LEVEL + Math.sin(clamp(u, 0, 1) * Math.PI) * 2.5 - 0.9 * (u > 1 ? 1 : 0),
      z = q.z - u * 7;
    put(dolphins, i, q.side * q.x, y, z, Math.cos(clamp(u, 0, 1) * Math.PI) * 0.8, q.side * -0.7, 0, u > 1 ? 0.0001 : 1);
    if (u < 0.04 || (u > 0.96 && u < 1))
      if (Math.random() < dt * 60 && here(z)) stage.fx.burst(q.side * q.x, LEVEL + 0.2, z, 4, 0xeafcff, 2.4, 0.22, 0.6, -5);
  });
  {
    const z = ((((G.dist - 210) % 420) + 420) % 420) - 230,
      x = Math.floor((G.dist - 210) / 420) % 2 ? 23 : -23;
    arms.userData.p.forEach((q, i) =>
      put(
        arms,
        i,
        x + Math.cos(q.a) * q.r,
        LEVEL - 1 + Math.sin(t * 0.5 + q.o) * 0.9,
        z + Math.sin(q.a) * q.r,
        Math.sin(t * 0.8 + q.o) * 0.22,
        q.a,
        Math.cos(t * 0.65 + q.o) * 0.24,
        q.k
      )
    );
  }
  if (leap < 0 && (next -= dt) < 0) {
    leap = 0;
    wx = (Math.random() < 0.5 ? -1 : 1) * rand(22, 34);
  }
  if (leap >= 0) {
    leap += dt * 0.34;
    const u = Math.min(1, leap),
      z = -88 + u * 14;
    put(whale, 0, wx, LEVEL - 3 + Math.sin(u * Math.PI) * 6.6, z, 1.05 - u * 2, wx > 0 ? 0.5 : -0.5, u * 0.5, 1);
    if (Math.abs(u - 0.93) < 0.02) stage.fx.burst(wx, LEVEL, z, 14, 0xeafcff, 8, 0.8, 1.4, -6);
    if (leap >= 1) {
      leap = -1;
      next = rand(9, 17);
    }
  } else put(whale, 0, 0, -50, -50, 0, 0, 0, 0.0001);
  for (const m of [dhows, dolphins, arms, whale]) m.instanceMatrix.needsUpdate = true;
}
