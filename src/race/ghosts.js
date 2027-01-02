import * as THREE from 'three';
import { clamp, damp } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { reflects } from '../render/mirror.js';
import { U, stage } from '../render/stage.js';
import { thin } from '../render/thin.js';

/* The others in a race: figures of light in the clothes they really wear.

   One figure costs far too much work to have four of. So each hero in the room is put on once, runs a full stride, jumps and
   slides, and the places of all his limbs are written down. From then on he is played back: one draw call and a few hundred
   numbers for each of the others, and each keeps his own step. */
const RUN = 20, // poses in one stride of two steps
  AIR = 8,
  LOW = 1,
  ALL = RUN + AIR + LOW;
const shade = { value: 1 };

const VERT = `#include <common>
#include <skinning_pars_vertex>
attribute vec3 color; varying vec3 vN,vV,vC; varying float vY;
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 w=modelMatrix*vec4(transformed,1.0); vY=w.y; vec4 mv=viewMatrix*w; vN=normalize(mat3(viewMatrix)*objectNormal); vV=-mv.xyz; vC=color; gl_Position=projectionMatrix*mv; }`;

class Ghost {
  constructor() {
    this.bones = 0;
    this.phase = 0;
    this.k = { air: 0, low: 0, a: 0 };
    this.uniforms = { uC: { value: new THREE.Color() }, uA: { value: 0 }, uTime: U.uTime, uSunW: U.uSunW, uSunC: U.uSunC, uDim: shade };
    /* first only his depth, so that nothing inside him shines through, then the light */
    this.solid = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: 'void main(){ gl_FragColor=vec4(0.0); }',
      colorWrite: false
    });
    this.light = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: `uniform vec3 uC,uSunW,uSunC; uniform float uA,uTime; varying vec3 vN,vV,vC; varying float vY;
      void main(){ vec3 n=normalize(vN), v=normalize(vV); if(!gl_FrontFacing) n=-n; float f=pow(1.0-abs(dot(n,v)),2.2), d=0.5+0.5*dot(n,(viewMatrix*vec4(uSunW,0.0)).xyz), s=0.92+0.08*sin(vY*34.0-uTime*5.0);
        vec3 c=(mix(vC,uC,0.42)*(0.34+0.5*d)+uSunC*0.10*d)*s+uC*f*1.5;
        gl_FragColor=vec4(c,clamp((0.46+f*0.5)*uA,0.0,1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
      transparent: true,
      depthWrite: false
    });
    this.root = new THREE.Group();
    this.root.visible = false;
    this.root.frustumCulled = false;
    stage.scene.add(this.root);
  }
  /* wears what is on the runner at this moment */
  dress(geometry, poses, bones) {
    this.strip();
    this.poses = poses;
    this.bones = bones;
    const id = new THREE.Matrix4(),
      sk = (this.sk = new THREE.Skeleton(
        Array.from({ length: bones }, () => new THREE.Bone()),
        Array.from({ length: bones }, () => id)
      ));
    sk.computeBoneTexture();
    sk.update = () => {};
    this.geometry = geometry;
    [this.solid, this.light].forEach((mat, i) => {
      const m = new THREE.SkinnedMesh(geometry, mat);
      m.bindMode = 'detached';
      m.frustumCulled = false;
      m.renderOrder = 4 + i;
      m.bind(sk, id);
      this.root.add(m);
      /* in the water his light alone will do */
      if (i) reflects(m);
    });
  }
  strip() {
    this.root.clear();
    if (this.sk) this.sk.dispose();
    if (this.geometry) this.geometry.dispose();
    this.sk = this.geometry = null;
  }
  /* limbs between two written-down poses, then moved to where he is */
  set(x, y, z) {
    const n = this.bones * 16,
      P = this.poses,
      M = this.sk.boneMatrices,
      { air, low, a } = this.k,
      f = (this.phase - Math.floor(this.phase)) * RUN,
      i = Math.floor(f) % RUN,
      A = i * n,
      B = ((i + 1) % RUN) * n,
      u = f - Math.floor(f),
      g = clamp(a, 0, 1) * (AIR - 1),
      j = Math.min(AIR - 2, Math.floor(g)),
      C = (RUN + j) * n,
      D = C + n,
      w = g - j,
      E = (RUN + AIR) * n,
      run = (1 - air) * (1 - low),
      fly = air * (1 - low);
    for (let q = 0; q < n; q++) {
      let v = run ? (P[A + q] * (1 - u) + P[B + q] * u) * run : 0;
      if (fly) v += (P[C + q] * (1 - w) + P[D + q] * w) * fly;
      if (low) v += P[E + q] * low;
      M[q] = v;
    }
    for (let q = 0; q < n; q += 16) {
      if (!M[q + 15]) continue;
      M[q + 12] += x;
      M[q + 13] += y;
      M[q + 14] += z;
    }
    this.sk.boneTexture.needsUpdate = true;
  }
}

/* what a runner in the middle of nothing looks like to nomad.js */
const calm = () => ({
  lane: 1,
  x: 0,
  from: 0,
  to: 0,
  y: 0,
  vy: 0,
  vx: 0,
  lv: 0,
  roll: 0,
  slide: 0,
  stumble: 0,
  dash: 0,
  fly: 0,
  ride: false
});

export const ghosts = {
  list: [],
  kits: new Map(), // hero/outfit -> {geometry, poses}
  build() {
    this.list = [0, 1, 2].map(() => new Ghost());
  },
  /* a single triangle in place of a figure, to have the shaders made with (race/ready.js) */
  sample() {
    for (const g of this.list) {
      if (g.sk) continue;
      const o = new THREE.BufferGeometry(),
        f = (n, v) => new THREE.BufferAttribute(new Float32Array(n * 3).fill(v), n);
      o.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0]), 3));
      o.setAttribute('normal', f(3, 0.57));
      o.setAttribute('color', f(3, 1));
      o.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(12), 4));
      o.setAttribute('skinWeight', f(4, 0.25));
      o.setIndex([0, 1, 2]);
      g.dress(o, new Float32Array(ALL * 16), 1);
    }
  },
  /* A hero runs, jumps and slides once for the record. It takes a moment, so it is done while everyone is still in the room */
  learn(hero, outfit) {
    const key = hero + '/' + outfit;
    if (this.kits.has(key)) return this.kits.get(key);
    const N = stage.nomad,
      n = N.fused.bones * 16,
      poses = new Float32Array(ALL * n),
      q = calm(),
      look = N.look,
      was = N.phase,
      save = (i) => {
        N.root.updateMatrixWorld(true);
        const at = poses.subarray(i * n, (i + 1) * n);
        N.fused.pose(at);
        for (let k = 0; k < n; k += 16) if (at[k + 15]) at[k + 13] -= q.y;
      };
    N.cloth = () => {}; // cloaks take no part in this
    N.become(hero, outfit);
    const tick = (h) => N.update(h, q, 16, 'run');
    N.phase = 0;
    tick(1 / 60);
    /* one stride to get going, and the next one is written down, two small steps for a pose */
    const h = 6.28318 / (RUN * 2 * N.gait);
    N.phase = 0;
    for (let i = 0; i < RUN * 2; i++) {
      if (i >= RUN) save(i - RUN);
      tick(h);
      tick(h);
    }
    /* a jump, from the ground to the ground */
    q.y = 0.03;
    q.vy = 10.4;
    for (let i = 0, t = 0; i < AIR; i++) {
      for (; t < 0.08 + (i / (AIR - 1)) * 0.56; t += 1 / 120) {
        q.vy -= (q.vy > 0 ? 31 : 33) / 120;
        q.y = Math.max(0.04, q.y + q.vy / 120);
        tick(1 / 120);
      }
      save(RUN + i);
    }
    Object.assign(q, calm(), { slide: 1 });
    for (let i = 0; i < 40; i++) tick(1 / 60);
    save(RUN + AIR);
    const kit = { geometry: thin(N.fused.copy(), poses, 0.045), poses, bones: N.fused.bones };
    Object.assign(q, calm());
    for (let i = 0; i < 40; i++) tick(1 / 60);
    delete N.cloth;
    N.phase = was;
    N.look = look;
    N.become(SAVE.hero, SAVE.outfit);
    this.kits.set(key, kit);
    return kit;
  },
  show(rivals) {
    this.list.forEach((g, i) => {
      const r = rivals[i];
      g.root.visible = !!r;
      if (!r) return g.strip();
      const k = this.learn(r.hero, r.outfit);
      g.dress(k.geometry.clone(), k.poses, k.bones);
      g.uniforms.uC.value.set(r.col);
      g.uniforms.uA.value = 0;
      g.phase = i * 0.31;
      Object.assign(g.k, { air: 0, low: 0, a: 0 });
    });
  },
  hide() {
    this.list.forEach((g) => (g.root.visible = false));
  },
  /* run: how far my runner is */
  update(dt, rivals, run) {
    rivals.forEach((r, i) => {
      const g = this.list[i],
        z = run - r.d,
        /* whoever is behind him stands between him and the camera: hardly there at all, and gone where he would cover him */
        cover = Math.abs(r.x - r.mine) < 1.9 ? 1 : 0.86,
        near = z > 6 ? 0 : 1 - cover * clamp((z - 0.4) / 1.6, 0, 1),
        a = (r.left ? 0 : 1) * near * clamp((150 + z) / 40, 0, 1) * (Math.abs(z) < 1.4 && Math.abs(r.x - r.mine) < 0.9 ? 0.4 : 1);
      r.z = z;
      g.uniforms.uA.value = damp(g.uniforms.uA.value, a, 6, dt);
      g.root.visible = g.uniforms.uA.value > 0.02 && !!g.sk;
      g.phase += (dt * (7.3 + Math.min(r.v, 40) * 0.115)) / 6.28318;
      const up = r.y > 0.02 ? 1 : 0;
      g.k.air = damp(g.k.air, up, 16, dt);
      if (up) g.k.a = clamp(0.5 - r.vy / 21, 0, 1);
      g.k.low = damp(g.k.low, r.slide > 0 ? 1 : 0, 16, dt);
      if (g.root.visible) g.set(r.x, r.y, z);
    });
  }
};
