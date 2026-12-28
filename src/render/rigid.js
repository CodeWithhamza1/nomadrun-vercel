import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stage } from './stage.js';
import { weld } from './weld.js';

/* A figure of many stiff parts, drawn with one call for each material instead of one for each part.

   The parts stay where they are: joints turn them, heroes show and hide them, nothing about that changes. They are only not
   drawn themselves any more. All parts of one material are joined into one skinned mesh in which every part hangs on a bone
   of its own, and that bone simply is the part. A hidden part gets an empty matrix, so it collapses to nothing.

   A part with userData.soft hangs on several joints at once and bends with them: sleeves, trousers, boots. */
const HIDDEN = 31; // a layer no camera looks at
const zero = new Float32Array(16),
  _t = new THREE.Matrix4();

/* the shadow of things that move with bones; with one shared by everything, its shader would be changed back and forth all the time */
const shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
export function fuseRigid(root) {
  const parts = [],
    byMat = new Map();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.live || !o.material.isMeshStandardMaterial || o.material.transparent) return;
    const soft = o.userData.soft,
      base = parts.length;
    if (soft) for (const b of soft) parts.push({ j: b.o, vis: o, m: b.m });
    else parts.push({ j: o, vis: o, m: null });
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(),
      n = g.attributes.position.count,
      at = new Uint16Array(n * 4),
      w = new Float32Array(n * 4);
    for (const k of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv'].includes(k) && !(soft && /^skin/.test(k))) g.deleteAttribute(k);
    /* a mirrored part would show its inside */
    if (!soft && o.matrixWorld.determinant() < 0)
      for (const k in g.attributes) {
        const a = g.attributes[k],
          s = a.itemSize;
        for (let i = 0; i < n; i += 3)
          for (let j = 0; j < s; j++) {
            const t = a.array[(i + 1) * s + j];
            a.array[(i + 1) * s + j] = a.array[(i + 2) * s + j];
            a.array[(i + 2) * s + j] = t;
          }
      }
    if (soft) {
      w.set(g.attributes.skinWeight.array);
      for (let i = 0; i < n * 4; i++) at[i] = base + g.attributes.skinIndex.array[i];
    } else
      for (let i = 0; i < n; i++) {
        at[i * 4] = base;
        w[i * 4] = 1;
      }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(at, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    /* corners that agree are worked out once; the order they are drawn in is kept beside the shape */
    const w1 = weld(g),
      order = w1.index ? w1.index.array : Uint32Array.from({ length: n }, (_, i) => i);
    w1.setIndex(null);
    byMat.get(o.material).push([w1, o, order]);
    o.layers.set(HIDDEN);
  });
  const id = new THREE.Matrix4(),
    sk = new THREE.Skeleton(
      parts.map(() => new THREE.Bone()),
      parts.map(() => id)
    );
  sk.computeBoneTexture();
  const shown = (o) => {
    for (let q = o; q; q = q.parent) if (!q.visible) return false;
    return true;
  };
  /* three calls this once for each mesh; the matrices are the same for all of them */
  let frame = -1;
  sk.update = () => {
    if (frame === stage.renderer.info.render.frame) return;
    frame = stage.renderer.info.render.frame;
    const M = sk.boneMatrices;
    parts.forEach((q, i) =>
      M.set(shown(q.vis) ? (q.m ? _t.multiplyMatrices(q.j.matrixWorld, q.m) : q.j.matrixWorld).elements : zero, i * 16)
    );
    sk.boneTexture.needsUpdate = true;
  };
  const group = new THREE.Group(),
    sets = [],
    add = (list, mat, shadow) => {
      const g = mergeGeometries(list.map((q) => q[0])),
        m = new THREE.SkinnedMesh(g, mat);
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(list.reduce((q, l) => q + l[2].length, 0)), 1));
      sets.push({ m, list });
      m.bindMode = 'detached';
      m.frustumCulled = false;
      m.castShadow = shadow;
      m.customDepthMaterial = shade;
      m.bind(sk, id);
      group.add(m);
      return m;
    };
  for (const [mat, geos] of byMat) add(geos, mat, true);
  stage.scene.add(group);
  return {
    /* after a change of clothes: only what is worn is sent to the GPU at all */
    refresh() {
      for (const { m, list } of sets) {
        const I = m.geometry.index;
        let from = 0,
          n = 0;
        for (const [g, o, order] of list) {
          if (shown(o)) for (let i = 0; i < order.length; i++) I.array[n++] = from + order[i];
          from += g.attributes.position.count;
        }
        I.needsUpdate = true;
        m.geometry.setDrawRange(0, n);
        m.visible = n > 0;
      }
    }
  };
}
