import * as THREE from 'three';
import { LAKE } from '../data/biomes.js';
import { mirror } from '../render/mirror.js';
import { post } from '../render/post.js';
import { stage } from '../render/stage.js';
import { groundMats, groundMesh, scenery, silMeshes } from '../world/terrain.js';
import { course } from './course.js';
import { ghosts } from './ghosts.js';

/* What only a race needs is built with the rest of the game, which takes a blink, but its shaders are not: whoever never races
   should not wait for them. They are made when he opens "Race with friends", beside the game, and are ready long before a
   room is full. */
const ofLake = (m) => m.userData.b === LAKE;
/* everything that is left out when the game starts */
export const forLater = () => [
  course.root,
  course.tokens,
  ...ghosts.list.map((g) => g.root),
  ...scenery.filter(ofLake).flatMap((m) => [m, m.userData.lod].filter(Boolean)),
  ...silMeshes.filter(ofLake)
];

export const ready = {
  state: '', // '', busy, done
  /* shown for a moment, then as it was */
  bare(f) {
    const was = [],
      ground = groundMesh.material,
      on = mirror.on;
    for (const top of forLater())
      top.traverse((o) => {
        const d = o.userData;
        was.push([o, o.visible, o.frustumCulled, o.count, d.near]);
        o.visible = true;
        o.frustumCulled = false;
        if (o.isInstancedMesh) o.count = Math.max(1, o.count);
        if (d.near === 0) d.near = d.all = 1; // a plant's shadow is drawn from this many (world/scenery.js)
      });
    groundMesh.material = groundMats[4];
    mirror.on = true;
    try {
      return f();
    } finally {
      groundMesh.material = ground;
      mirror.on = on;
      for (const [o, v, c, n, near] of was) {
        o.visible = v;
        o.frustumCulled = c;
        if (o.isInstancedMesh) o.count = n;
        if (near === 0) o.userData.near = o.userData.all = 0;
      }
    }
  },
  /* in the background, while the door is open */
  async prepare() {
    if (this.state) return;
    this.state = 'busy';
    const R = stage.renderer;
    /* figures to try the light of the others on */
    ghosts.sample();
    const built = this.bare(() => {
      R.setRenderTarget(post.rt);
      const all = [...forLater(), groundMesh].map((o) => R.compileAsync(o, stage.camera, stage.scene));
      R.setRenderTarget(null);
      return Promise.all(all);
    });
    await built.catch(() => {});
    this.finish();
  },
  /* one small picture of everything: what is left to do is done now, and not in the first seconds of a race */
  finish() {
    if (this.state === 'done') return;
    this.state = 'done';
    ghosts.sample();
    this.bare(() => post.small(() => post.render()));
    ghosts.hide();
    post.render();
  }
};
