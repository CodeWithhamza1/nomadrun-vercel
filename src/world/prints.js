import * as THREE from 'three';
import { U, stage } from '../render/stage.js';
import { BEND_GLSL, bend } from './path.js';
import { LAKE, biomeAt } from '../data/biomes.js';
import { of } from '../data/realms.js';
import { G } from '../game/state.js';
import { look } from './look.js';
import { river } from './rivers.js';

/* Footprints: pressed into the trail where he steps, deep in snow and sand, faint on stone, gone after a while.
   Someone has walked here before him too: an older track wanders along the soft lands ahead. */
const OWN = 24,
  OLD = 46,
  N = OWN + OLD,
  STRIDE = 0.86;
const SOFT = [0.85, 0.5, 0.45, 0.55, 0.65, 0.12, 0.35, 0.4, 0.6, 0.55, 0.35, 1, 0.1, ...of('soft'), 0];
let mesh = null,
  next = 0;
const old = Array.from({ length: OLD }, (_, i) => ({ s: -1e9, i }));
export function buildPrints() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aP', a);
  g.instanceCount = N;
  mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: { ...bend, uPits: U.uPits, uTime: U.uTime, uSunW: U.uSunW, uD: { value: 0 }, uC: { value: new THREE.Color() } },
      /* aP = x, track distance, time it was made, left/right and softness */
      vertexShader: `${BEND_GLSL} uniform float uD,uTime; attribute vec4 aP; uniform vec4 uPits[4]; varying vec2 vC; varying float vA;
      void main(){ vC=position.xz; float side=sign(aP.w); vC.x*=side; vec3 q=vec3(aP.x+position.x*0.28+position.z*0.03*side,0.025,uD-aP.y+position.z*0.3);
        vA=abs(aP.w)*(1.0-smoothstep(3.0,9.0,uTime-aP.z))*step(0.001,abs(aP.w)); for(int i=0;i<4;i++){ vec4 h=uPits[i]; float ds=abs(mod(aP.y-h.x+256.0,512.0)-256.0); if(ds<h.y+0.4&&abs(aP.x-h.z)<h.w+0.2) vA=0.0; }
        gl_Position=projectionMatrix*bendView(viewMatrix*vec4(q,1.0)); }`,
      fragmentShader: `uniform vec3 uC,uSunW; varying vec2 vC; varying float vA;
      float shape(vec2 p){ float toe=length((p-vec2(0.05,-0.36))*vec2(1.25,1.0))-0.5, heel=length((p-vec2(-0.06,0.52))*vec2(1.5,1.0))-0.36, arch=max(abs(p.x)-0.3,abs(p.y-0.1)-0.4); return min(min(toe,heel),arch); }
      void main(){ float d=shape(vC); vec2 l=normalize(uSunW.xz+1e-4); float e=shape(vC+l*0.16)-shape(vC-l*0.16);
        float in_=smoothstep(0.05,-0.1,d), rim=smoothstep(0.3,0.04,d)*(1.0-in_);
        /* the wall nearest the sun is in shade, the far one catches light, and a lip of loose earth is pushed up around it */
        float lit=in_*clamp(e*2.2,-1.0,1.0)+rim*clamp(-e*2.0,-1.0,1.0)*0.7;
        vec3 c=lit>0.0?uC*1.05:uC*0.06; float a=(in_*0.78+abs(lit)*0.4*(1.0-in_))*vA; gl_FragColor=vec4(mix(uC*0.17,c,clamp(abs(lit)*0.7,0.0,0.8)),clamp(a,0.0,0.85));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  stage.scene.add(mesh);
}
export const prints = {
  step(x, s, right, b) {
    const a = mesh.geometry.attributes.aP;
    a.setXYZW(next, x + (right ? 0.13 : -0.13), s, U.uTime.value, (right ? 1 : -1) * SOFT[b]);
    next = (next + 1) % OWN;
    a.needsUpdate = true;
  },
  update(dist) {
    const a = mesh.geometry.attributes.aP,
      stone = biomeAt(dist - G.start) === LAKE;
    /* into the land of the races and out of it: nothing of the other land stays on the ground */
    if (stone !== this.stone) {
      this.stone = stone;
      old.forEach((o) => (o.s = -1e9));
    }
    for (const o of old) {
      if (o.s > dist - 6 && o.s < dist + 60) continue;
      o.s = o.s < dist - 60 || o.s > dist + 60 ? Math.floor(dist / STRIDE) * STRIDE + o.i * STRIDE : o.s + OLD * STRIDE;
      const n = Math.round(o.s / STRIDE),
        b = biomeAt(o.s - G.start),
        deep = SOFT[b] < 0.5 || river.blocks(o.s) ? 0 : SOFT[b] * 0.8;
      a.setXYZW(
        OWN + o.i,
        Math.sin(o.s * 0.043) * 1.5 + Math.sin(o.s * 0.13) * 0.4 + (n & 1 ? 0.12 : -0.12),
        o.s,
        1e6,
        (n & 1 ? 1 : -1) * deep
      );
      a.needsUpdate = true;
    }
    mesh.material.uniforms.uD.value = dist;
    mesh.material.uniforms.uC.value.copy(look.dust).multiplyScalar(U.uDim.value * 0.75);
  }
};
