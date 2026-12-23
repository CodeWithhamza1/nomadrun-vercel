import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lerp, seeded } from '../core/helpers.js';
import { TABLE } from './textures.js';

export const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );
/* tag a primitive with colour / glow so many can be merged into one draw call */
export function part(g, col, m, glow = 0, uv = 1, flat = false) {
  g = g.index ? g.toNonIndexed() : g;
  if (m) g.applyMatrix4(m);
  if (flat && !g.userData.smooth) {
    g.computeVertexNormals();
    boxUV(g);
  }
  const n = g.attributes.position.count,
    c = new THREE.Color(col),
    C = new Float32Array(n * 3),
    G = new Float32Array(n).fill(glow),
    t = g.attributes.uv;
  for (let i = 0; i < n; i++) {
    C[i * 3] = c.r;
    C[i * 3 + 1] = c.g;
    C[i * 3 + 2] = c.b;
  }
  if (uv !== 1) for (let i = 0; i < n; i++) t.setXY(i, t.getX(i) * uv, t.getY(i) * uv);
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('aGlow', new THREE.BufferAttribute(G, 1));
  return g;
}
export const merge = (a) => mergeGeometries(a);
/* 3D value noise */
export const h3 = (x, y, z) => TABLE[(x * 157 + y * 7919 + z * 3571 + 40000) & 65535];
export function vn3(x, y, z) {
  const a = Math.floor(x),
    b = Math.floor(y),
    c = Math.floor(z),
    f = (t) => t * t * (3 - 2 * t),
    u = f(x - a),
    v = f(y - b),
    w = f(z - c),
    m = lerp;
  return m(
    m(m(h3(a, b, c), h3(a + 1, b, c), u), m(h3(a, b + 1, c), h3(a + 1, b + 1, c), u), v),
    m(m(h3(a, b, c + 1), h3(a + 1, b, c + 1), u), m(h3(a, b + 1, c + 1), h3(a + 1, b + 1, c + 1), u), v),
    w
  );
}
/* world-scale box projection: no stretched textures on irregular shapes */
export function boxUV(g, k = 0.42) {
  g = g.index ? g.toNonIndexed() : g;
  const p = g.attributes.position,
    uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const ax = p.getX(i + 1) - p.getX(i),
      ay = p.getY(i + 1) - p.getY(i),
      az = p.getZ(i + 1) - p.getZ(i),
      bx = p.getX(i + 2) - p.getX(i),
      by = p.getY(i + 2) - p.getY(i),
      bz = p.getZ(i + 2) - p.getZ(i);
    const nx = Math.abs(ay * bz - az * by),
      ny = Math.abs(az * bx - ax * bz),
      nz = Math.abs(ax * by - ay * bx);
    for (let j = i; j < i + 3; j++) {
      const x = p.getX(j),
        y = p.getY(j),
        z = p.getZ(j);
      uv[j * 2] = (ny > nx && ny > nz ? x : nx > nz ? z : x) * k;
      uv[j * 2 + 1] = (ny > nx && ny > nz ? z : y) * k;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
/* boulder: an icosphere cut by random planes, then roughened, so it has real chiselled faces and soft edges */
export function rock(r, amp = 0.25, seed = 1, det = 1) {
  let g = new THREE.IcosahedronGeometry(r, det + 2);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, r * 0.001);
  const q = seeded(seed * 131 + 17),
    cuts = Array.from({ length: 11 }, () => {
      const t = q() * 6.283,
        z = q() * 2 - 1,
        k = Math.sqrt(1 - z * z);
      return [Math.cos(t) * k, z, Math.sin(t) * k, r * lerp(1 - amp * 1.7, 1 - amp * 0.3, q())];
    }),
    p = g.attributes.position,
    f = 2.4 / r;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    for (const c of cuts) {
      const d = x * c[0] + y * c[1] + z * c[2] - c[3];
      if (d > 0) {
        x -= c[0] * d;
        y -= c[1] * d;
        z -= c[2] * d;
      }
    }
    const k = 1 + (vn3(x * f + seed, y * f, z * f) - 0.5) * amp * 0.7 + (vn3(x * f * 3, y * f * 3 + seed, z * f * 3) - 0.5) * amp * 0.28;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  g = boxUV(g, 0.42);
  g.userData.smooth = true;
  return g;
}
export const cyl = (a, b, h, s = 8, hs = 1) => new THREE.CylinderGeometry(a, b, h, s, hs);
export const cone = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s);
export const lathe = (pts, s = 14) =>
  new THREE.LatheGeometry(
    pts.map((p) => new THREE.Vector2(p[0], p[1])),
    s
  );
