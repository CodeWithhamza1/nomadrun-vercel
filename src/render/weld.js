import * as THREE from 'three';

/* Models are put together from loose triangles, so the corner that six triangles share is there six times, and the GPU works
   out where it goes six times. Where corners agree in everything they become one. Nothing looks any different. */
const FINE = { position: 8192, normal: 256, uv: 4096, color: 512 };

export function weld(g) {
  if (g.index || !g.attributes.position || Object.keys(g.morphAttributes).length) return g;
  const names = Object.keys(g.attributes),
    A = names.map((k) => g.attributes[k]),
    n = g.attributes.position.count;
  if (n < 90 || A.some((a) => a.isInstancedBufferAttribute || a.isInterleavedBufferAttribute || a.usage !== THREE.StaticDrawUsage))
    return g;
  let wide = 0;
  for (const a of A) wide += a.itemSize;
  const Q = new Int32Array(n * wide);
  let at = 0;
  A.forEach((a, j) => {
    const k = a.array instanceof Float32Array ? FINE[names[j]] || 1024 : 1,
      s = a.itemSize;
    for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) Q[i * wide + at + c] = Math.round(a.array[i * s + c] * k);
    at += s;
  });
  let size = 256;
  while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1),
    index = new Uint32Array(n),
    first = new Uint32Array(n);
  let m = 0;
  for (let i = 0; i < n; i++) {
    let h = 2166136261;
    const o = i * wide;
    for (let c = 0; c < wide; c++) h = Math.imul(h ^ Q[o + c], 16777619);
    h = (h ^ (h >>> 15)) & (size - 1);
    for (;;) {
      const t = table[h];
      if (t < 0) {
        table[h] = m;
        first[m] = i;
        index[i] = m++;
        break;
      }
      const p = first[t] * wide;
      let c = 0;
      while (c < wide && Q[p + c] === Q[o + c]) c++;
      if (c === wide) {
        index[i] = t;
        break;
      }
      h = (h + 1) & (size - 1);
    }
  }
  if (m > n * 0.92) return g;
  const w = new THREE.BufferGeometry();
  A.forEach((a, j) => {
    const s = a.itemSize,
      to = new a.array.constructor(m * s);
    for (let i = 0; i < m; i++) for (let c = 0; c < s; c++) to[i * s + c] = a.array[first[i] * s + c];
    w.setAttribute(names[j], new THREE.BufferAttribute(to, s, a.normalized));
  });
  w.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(index) : index, 1));
  w.userData = g.userData;
  w.boundingSphere = g.boundingSphere;
  w.boundingBox = g.boundingBox;
  return w;
}
/* everything below a node, models that share a shape go on sharing it */
export function weldAll(root) {
  const done = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || o.geometry.index) return;
    let w = done.get(o.geometry);
    if (!w) done.set(o.geometry, (w = weld(o.geometry)));
    if (w !== o.geometry) {
      if (o.geometry.drawRange.count !== Infinity) return;
      o.geometry = w;
    }
  });
}
