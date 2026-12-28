import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, lerp, seeded } from '../core/helpers.js';
import { stone } from './stones.js';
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
    t = g.attributes.uv,
    dark = g.userData.shade;
  for (let i = 0; i < n; i++) {
    const k = dark ? dark[i] : 1;
    C[i * 3] = c.r * k;
    C[i * 3 + 1] = c.g * k;
    C[i * 3 + 2] = c.b * k;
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
/* A boulder: one of the scanned ones, turned and stretched a little so that no two look alike. The smooth kinds (small amp)
   are wind-worn sandstone. Without the scans it is an icosphere cut by random planes, then roughened. */
const ROUGH = 'abcdefghijkl',
  WORN = ['cap1', 'drum1', 'cap2', 'drum2'];
export function rock(r, amp = 0.25, seed = 1, det = 1) {
  const s = stone(amp < 0.17 ? WORN[seed & 3] : ROUGH[Math.abs(Math.round(seed * 7)) % 12], r < 0.3 ? 2 : 2 - Math.min(det, 2), r);
  if (s) {
    const u = seeded(seed * 97 + 13),
      k = () => 0.9 + u() * 0.2;
    s.applyMatrix4(M4(0, 0, 0, 0, seed * 2.4, 0, k(), k(), k()));
    return boxUV(s, 0.42);
  }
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
/* A standing face of bedded rock: a block whose sides step in and out along its layers, with a broken crown. Its foot goes
   well below the ground, so on a slope there is never an underside to see. w wide, h high, d deep. */
export function cliff(w, h, d, seed, o = {}) {
  const s = stone(seed & 1 ? 'crag1' : 'crag2', o.fine ? 0 : 1);
  if (s) {
    /* narrower towards the top, its foot in the ground */
    const p = s.attributes.position,
      taper = o.taper === undefined ? 0.3 : o.taper,
      foot = h * 0.18 + 1.2;
    s.applyMatrix4(M4(0, 0, 0, 0, (seed % 4) * 1.57));
    for (let i = 0; i < p.count; i++) {
      const t = clamp(p.getY(i) * 0.5 + 0.5, 0, 1),
        k = 1.08 - taper * 1.3 * t * t;
      p.setXYZ(i, p.getX(i) * k * w * 0.5, t * (h + foot) - foot, p.getZ(i) * k * d * 0.5);
    }
    const n = s.attributes.normal;
    for (let i = 0; i < n.count; i++) {
      const x = n.getX(i) / w,
        y = n.getY(i) / (h + foot),
        z = n.getZ(i) / d,
        l = Math.hypot(x, y, z) || 1;
      n.setXYZ(i, x / l, y / l, z / l);
    }
    return boxUV(s, 0.24);
  }
  const sx = o.sx || 7,
    sy = o.sy || 9,
    sz = o.sz || 4,
    foot = h * 0.18 + 1.2;
  let g = new THREE.BoxGeometry(1, 1, 1, sx, sy, sz);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 0.001);
  const p = g.attributes.position,
    f = 3.2 / Math.min(w, h, d * 2);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * 2,
      z = p.getZ(i) * 2;
    const t = p.getY(i) + 0.5;
    /* round the corners off, unevenly */
    const c = Math.max(Math.abs(x), Math.abs(z)),
      e = c > 0 ? Math.pow(Math.pow(Math.abs(x), 5) + Math.pow(Math.abs(z), 5), -0.2) * c : 1;
    x *= e;
    z *= e;
    const crown = 0.72 + 0.56 * vn3(x * 1.7 + seed, 3.1, z * 1.7),
      y = -foot + t * (h * (t > 0.6 ? lerp(1, crown, (t - 0.6) / 0.4) : 1) + foot),
      bed = Math.floor(y * f * 0.8 + vn3(x + seed, 0, z) * 1.4),
      ledge = 0.13 * (h3(bed & 63, seed & 63, 5) - 0.35),
      k = (1 - (o.taper === undefined ? 0.3 : o.taper) * t * t) * (1 + ledge + (vn3(x * 2.2 + seed, y * f * 0.6, z * 2.2) - 0.5) * 0.34);
    p.setXYZ(i, (x * k * w) / 2 + (vn3(seed, t * 3, 1) - 0.5) * w * 0.2, y, (z * k * d) / 2);
  }
  return boxUV(toCreasedNormals(g, 0.75), 0.3);
}
export const cyl = (a, b, h, s = 8, hs = 1) => new THREE.CylinderGeometry(a, b, h, s, hs);
export const cone = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s);
export const lathe = (pts, s = 14) =>
  new THREE.LatheGeometry(
    pts.map((p) => new THREE.Vector2(p[0], p[1])),
    s
  );
