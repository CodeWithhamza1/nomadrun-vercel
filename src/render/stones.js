import * as THREE from 'three';
import file from '../assets/gfx/stones.bin?url';

/* Real boulders and cliffs, scanned in the field (src/assets/gfx/SOURCES.md) and simplified to a few hundred triangles each.
   Every corner still carries the slope of the scan around it and how much sky it sees. */
let kit = null;
export async function loadStones() {
  try {
    const r = await fetch(file, { priority: 'high' });
    if (!r.ok) return;
    const b = await r.arrayBuffer(),
      n = new DataView(b).getUint32(0, true),
      head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))),
      o = 4 + n;
    kit = {};
    for (const k in head)
      kit[k] = head[k].map(([v, f, size, p, q, t]) => ({
        size: size / 32767,
        p: new Int16Array(b, o + p, v * 3),
        q: new Int8Array(b, o + q, v * 4),
        t: new Uint16Array(b, o + t, f * 3)
      }));
  } catch (e) {
    kit = null; // render/geometry.js cuts its own stones, then
  }
}
/* one stone about r in radius, corners not shared, with room for the caller to stretch it */
export function stone(name, lod, r = 1) {
  if (!kit) return null;
  const s = kit[name][Math.min(lod, kit[name].length - 1)],
    n = s.t.length,
    P = new Float32Array(n * 3),
    N = new Float32Array(n * 3),
    C = new Float32Array(n),
    k = s.size * r;
  for (let i = 0; i < n; i++) {
    const j = s.t[i];
    for (let a = 0; a < 3; a++) {
      P[i * 3 + a] = s.p[j * 3 + a] * k;
      N[i * 3 + a] = s.q[j * 4 + a] / 127;
    }
    C[i] = s.q[j * 4 + 3] / 127;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.userData = { smooth: true, shade: C };
  return g;
}
