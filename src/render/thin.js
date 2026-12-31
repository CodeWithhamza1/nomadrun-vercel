import * as THREE from 'three';

/* A figure in a tenth of its triangles, for those who are only ever seen from a few metres away.

   Space is cut into small cubes. All corners of one part that lie in the same cube become one corner in their middle, and a
   triangle whose corners have run together is dropped. `pose` holds one matrix for each part, so that a cube has the same size
   everywhere, however large the part was drawn. */
export function thin(g, pose, cell) {
  const P = g.attributes.position.array,
    N = g.attributes.normal.array,
    C = g.attributes.color.array,
    S = g.attributes.skinIndex.array,
    W = g.attributes.skinWeight.array,
    I = g.index.array,
    count = P.length / 3,
    to = new Uint32Array(count),
    cubes = new Map(),
    first = [];
  for (let i = 0; i < count; i++) {
    /* the part this corner hangs on most */
    let b = i * 4;
    for (let j = 1; j < 4; j++) if (W[i * 4 + j] > W[b]) b = i * 4 + j;
    const m = S[b] * 16,
      x = P[i * 3],
      y = P[i * 3 + 1],
      z = P[i * 3 + 2],
      at = (r) => Math.floor((pose[m + r] * x + pose[m + 4 + r] * y + pose[m + 8 + r] * z) / cell) + 256,
      key = ((S[b] * 512 + at(0)) * 512 + at(1)) * 512 + at(2);
    let q = cubes.get(key);
    if (q === undefined) {
      cubes.set(key, (q = first.length));
      first.push(i);
    }
    to[i] = q;
  }
  const n = first.length,
    p = new Float32Array(n * 3),
    v = new Float32Array(n * 3),
    c = new Float32Array(n * 3),
    s = new Uint16Array(n * 4),
    w = new Float32Array(n * 4),
    many = new Uint16Array(n);
  for (let i = 0; i < count; i++) {
    const q = to[i];
    many[q]++;
    for (let j = 0; j < 3; j++) {
      p[q * 3 + j] += P[i * 3 + j];
      v[q * 3 + j] += N[i * 3 + j];
    }
  }
  first.forEach((i, q) => {
    const l = Math.hypot(v[q * 3], v[q * 3 + 1], v[q * 3 + 2]);
    for (let j = 0; j < 3; j++) {
      p[q * 3 + j] /= many[q];
      v[q * 3 + j] = l > 0.05 * many[q] ? v[q * 3 + j] / l : N[i * 3 + j];
      c[q * 3 + j] = C[i * 3 + j];
    }
    for (let j = 0; j < 4; j++) {
      s[q * 4 + j] = S[i * 4 + j];
      w[q * 4 + j] = W[i * 4 + j];
    }
  });
  const idx = [],
    seen = new Set();
  for (let i = 0; i < I.length; i += 3) {
    const a = to[I[i]],
      b = to[I[i + 1]],
      d = to[I[i + 2]];
    if (a === b || b === d || a === d) continue;
    const lo = Math.min(a, b, d),
      hi = Math.max(a, b, d),
      key = (lo * 65536 + (a + b + d - lo - hi)) * 65536 + hi;
    if (seen.has(key)) continue;
    seen.add(key);
    idx.push(a, b, d);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.BufferAttribute(p, 3));
  o.setAttribute('normal', new THREE.BufferAttribute(v, 3));
  o.setAttribute('color', new THREE.BufferAttribute(c, 3));
  o.setAttribute('skinIndex', new THREE.BufferAttribute(s, 4));
  o.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
  o.setIndex(idx);
  g.dispose();
  return o;
}
