import * as THREE from 'three';
import { BIOME_LEN } from '../core/constants.js';
import { clamp, lerp, seeded, smooth } from '../core/helpers.js';
import { BIOMES, biomeAt } from '../data/biomes.js';
import { G } from '../game/state.js';
import { mode } from '../race/mode.js';
import { M4, boxUV, cyl, merge, part, rock } from '../render/geometry.js';
import { BEND_GLSL, CINE_GLSL, TERRAIN_GLSL, WATER_GLSL, stdMat } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';

/* One stream crosses the trail in every land that has water to spare. The runner either wades a ford or takes a
   timber bridge. Both are scenery: his own ground stays level, so nothing about play changes. */
export const FORD = 1,
  BRIDGE = 2;
const LEVEL = { [FORD]: 0.025, [BRIDGE]: -1.05 };
let cache = {},
  key = '';
/* the crossing in the n-th land of this run, or null */
function plan(n) {
  const k = G.start.toFixed(1) + G.order;
  if (k !== key) {
    key = k;
    cache = {};
  }
  if (n in cache) return cache[n];
  const b = biomeAt((n + 0.5) * BIOME_LEN),
    kinds = BIOMES[b].river;
  if (n < 0 || !kinds || mode.on) return (cache[n] = null);
  const q = seeded(Math.floor(G.start * 7) + n * 977 + 13);
  q();
  return (cache[n] = {
    s: G.start + (n + 0.34 + q() * 0.32) * BIOME_LEN,
    hw: 4.6 + q() * 2.2,
    ph: q() * 6.28,
    kind: kinds[Math.floor(q() * kinds.length)]
  });
}
export const river = {
  now: null,
  offset(x, s) {
    const r = this.of(s);
    return s - r.s - (Math.sin(x * 0.05 + r.ph) * 9 + x * 0.22) * smooth((Math.abs(x) - 3) / 21);
  },
  /* the crossing whose land holds track distance s */
  of: (s) => plan(Math.floor((s - G.start) / BIOME_LEN)),
  carve(x, s, h) {
    const r = this.of(s);
    if (!r) return h;
    const ax = Math.abs(x),
      q = Math.abs(s - r.s - (Math.sin(x * 0.05 + r.ph) * 9 + x * 0.22) * smooth((ax - 3) / 21));
    if (q > 90) return h;
    const bed = r.kind === BRIDGE ? -2.2 : lerp(-0.11, -1.8, smooth((ax - 4.3) / 4.7)),
      a = r.hw,
      b = r.hw * 1.7 + 1.5 + Math.max(h, 0) * 0.9;
    return lerp(Math.min(h, bed), h, smooth((q - a) / (b - a)));
  },
  /* is this stretch of road taken up by a crossing? returns where it ends */
  blocks(s, before = 0) {
    const r = this.of(s) || this.of(s + before);
    if (!r) return 0;
    const e = r.hw * 1.7 + 2.5;
    return s > r.s - e - before && s < r.s + e ? r.s + e + 5 : 0;
  },
  /* is the runner's foot in water right now? */
  wade: (dist) => !!river.now && river.now.kind === FORD && Math.abs(dist - river.now.s) < river.now.hw * 1.2,
  onBridge: (dist) => !!river.now && river.now.kind === BRIDGE && Math.abs(dist - river.now.s) < river.now.hw * 1.7 + 2,
  /* 0 far away, 1 at the bank */
  near: (dist) => (river.now ? clamp(1 - Math.abs(dist - river.now.s) / 85, 0, 1) : 0)
};

let water, bridge, ford;
const bridgeGeometry = () => {
  const q = seeded(41),
    a = [],
    L = 12.5,
    WOOD = [0x8a6644, 0x7a5638, 0x94714e, 0x6b4a30];
  for (let z = -L; z < L; z += 0.62)
    a.push(
      part(
        boxUV(new THREE.BoxGeometry(9.3 + q() * 0.5, 0.16, 0.56), 0.5),
        WOOD[Math.floor(q() * 4)],
        M4((q() - 0.5) * 0.2, -0.07 + (q() - 0.5) * 0.02, z, 0, (q() - 0.5) * 0.03),
        0,
        1,
        true
      )
    );
  for (const k of [-1, 1]) {
    for (let z = -L; z < L; z += 2.5)
      a.push(part(cyl(0.2, 0.2, 2.56, 8).rotateX(Math.PI / 2), 0x5b3f29, M4(k * 3.4, -0.32, z + 1.25), 0, 3));
    for (let z = -L; z <= L + 0.1; z += 3.125) {
      a.push(part(cyl(0.13, 0.17, 4.6, 8), 0x5b3f29, M4(k * 4.85, -0.9, z, 0, q(), k * 0.03), 0, 3));
      a.push(part(rock(0.3, 0.2, 60 + z), 0x8d8a84, M4(k * 5.3, -0.2, z)));
    }
    for (const y of [0.72, 1.22])
      for (let z = -L; z < L; z += 3.125)
        for (let i = 0; i < 4; i++) {
          const f = (u) => y - Math.sin(u * Math.PI) * 0.16,
            u = i / 4,
            v = (i + 1) / 4;
          a.push(
            part(
              cyl(0.045, 0.045, 0.79, 5).rotateX(Math.PI / 2 - Math.atan2(f(v) - f(u), 0.78)),
              0xc9a873,
              M4(k * 4.87, (f(u) + f(v)) / 2, z + (u + 0.125) * 3.125),
              0,
              4
            )
          );
        }
  }
  return merge(a);
};
const fordGeometry = () => {
  const q = seeded(83),
    a = [];
  for (let i = 0; i < 46; i++) {
    const side = i & 1 ? 1 : -1,
      far = q(),
      k = 0.35 + q() * q() * 1.5;
    a.push(
      part(
        rock(k, 0.2, 300 + (i % 9), 0),
        [0x8f8c86, 0x77746f, 0xa39c90][i % 3],
        M4(side * (5 + k + far * far * 17), -0.35 + k * 0.1, (q() - 0.5) * 17, 0, q() * 6, 0, 1, 0.62, 1)
      )
    );
  }
  return merge(a);
};
export function buildRivers() {
  const xs = [],
    N = 30,
    pos = [],
    idx = [],
    R = 10;
  for (let i = -N; i <= N; i++) {
    const t = i / N;
    xs.push(Math.sign(t) * (Math.abs(t) * 20 + Math.pow(Math.abs(t), 3) * 170));
  }
  for (let j = 0; j <= R; j++) for (const x of xs) pos.push(x, 0, (j / R) * 2 - 1);
  const n = xs.length;
  for (let j = 0; j < R; j++)
    for (let i = 0; i < n - 1; i++) {
      const c = j * n + i;
      idx.push(c, c + n, c + 1, c + 1, c + n, c + n + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  water = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      uniforms: Object.assign({ uD: { value: 0 }, uLv: { value: 0 }, uTint: { value: new THREE.Color() } }, U),
      vertexShader: `${BEND_GLSL}${TERRAIN_GLSL} uniform float uD,uLv; varying vec3 vP,vV; varying float vDp;
      void main(){ float x=position.x, ax=abs(x), w=uRiv.y*1.75+min(ax*0.03,3.0);
        float s=uRiv.x+position.z*w+(sin(x*0.05+uRiv.z)*9.0+x*0.22)*smoothstep(3.0,24.0,ax);
        vec2 p=vec2(x,s); vDp=uLv-terrain(p); vP=vec3(x,s,position.z);
        vec4 mv=bendView(viewMatrix*vec4(x,uLv,uD-s,1.0)); vV=mv.xyz; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `vec3 inverseTransformDirection(vec3 d,mat4 m){ return normalize((vec4(d,0.0)*m).xyz); }
      ${CINE_GLSL}${WATER_GLSL} uniform sampler2D uNoise; uniform vec3 uTint; uniform float uTime,uDim; uniform vec4 uFoot; varying vec3 vP,vV; varying float vDp;
      void main(){ if(vDp<-0.02) discard;
        vec2 q=vec2(vP.x*0.05,vP.y*0.09); float t=uTime;
        vec3 a=texture2D(uNoise,q*vec2(1.0,1.7)+vec2(-t*0.055,t*0.006)).rgb, b=texture2D(uNoise,q*vec2(3.1,7.5)+vec2(-t*0.16,-t*0.012)).rgb;
        vec2 wv=((a.rg-0.5)*0.2+(b.gb-0.5)*0.16);
        /* rings spread from the runner's feet */
        vec2 fd=vec2(vP.x-uFoot.x,vP.y-uFoot.y); float fr0=length(fd); wv+=normalize(fd+1e-4)*sin(fr0*5.5-t*13.0)*exp(-fr0*0.55)*0.35*uFoot.w;
        vec3 vd=normalize(-vV), n=normalize((viewMatrix*vec4(wv.x,1.0,wv.y,0.0)).xyz);
        float dp=max(vDp,0.0), fres=0.03+0.97*pow(1.0-clamp(dot(n,vd),0.0,1.0),5.0);
        vec3 r=reflect(-vd,n), body=mix(uTint*1.7+0.03,uTint*0.42,1.0-exp(-dp*1.5));
        vec3 c=mix(body,mirror(vV,r),clamp(fres*0.92,0.0,0.9));
        float rapid=smoothstep(0.74,0.9,b.r*0.7+a.g*0.36)*0.4, lip=smoothstep(0.16,0.0,dp)*smoothstep(0.35,0.7,b.g+0.15*sin(t*2.0+vP.x));
        float foam=clamp(lip+rapid*smoothstep(1.4,0.2,dp)+exp(-fr0*1.3)*uFoot.w*0.8*smoothstep(0.4,0.7,b.b),0.0,1.0);
        c=mix(c,vec3(0.9,0.97,1.0)*uDim*(0.35+0.65*max(uHazeC.g,0.4)),foam*0.85);
        float al=clamp(0.34+0.62*(1.0-exp(-dp*2.6))+fres*0.6+foam*0.5,0.0,1.0)*smoothstep(-0.02,0.05,vDp);
        gl_FragColor=vec4(airFog(c,vV,-vV.z),al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    })
  );
  water.renderOrder = 1;
  bridge = new THREE.Mesh(bridgeGeometry(), stdMat('bark', { ao: 0, mask: false }));
  ford = new THREE.Mesh(fordGeometry(), stdMat('strata', { tint: 0xd8dce0, top: 0x5d6b46, ao: 0 }));
  for (const m of [water, bridge, ford]) {
    m.frustumCulled = false;
    m.visible = false;
    stage.scene.add(m);
  }
  bridge.castShadow = bridge.receiveShadow = ford.receiveShadow = true;
}
export const riverParts = () => [water, bridge, ford];
export function updateRivers(dist) {
  const n = Math.floor((dist - G.start) / BIOME_LEN);
  let r = plan(n);
  if (!r || dist > r.s + 75) r = plan(n + 1);
  if (r && r.s > dist + 430) r = null;
  river.now = r;
  water.visible = !!r;
  bridge.visible = !!r && r.kind === BRIDGE;
  ford.visible = !!r && r.kind === FORD;
  if (!r) {
    U.uRiv.value.w = 0;
    return;
  }
  U.uRiv.value.set(r.s, r.hw, r.ph, r.kind);
  const u = water.material.uniforms;
  u.uD.value = dist;
  u.uLv.value = LEVEL[r.kind];
  u.uTint.value.set(BIOMES[biomeAt(r.s - G.start)].stream || 0x1d5a58).multiplyScalar(U.uDim.value);
  bridge.position.z = ford.position.z = dist - r.s;
  bridge.scale.z = (r.hw * 1.7 + 3) / 12.5;
}
