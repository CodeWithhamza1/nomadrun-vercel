import * as THREE from 'three';
import { bend } from './path.js';
import { rand } from '../core/helpers.js';
import { of } from '../data/realms.js';
import { BEND_GLSL } from '../render/shaders.js';
import { perf } from '../render/performance.js';
import { U, stage } from '../render/stage.js';
import { look } from './look.js';
import { gust } from './world.js';

/* Weather: one instanced quad cloud per biome, positions computed entirely on the GPU */
export const WEATHER = [
  { n: 620, size: 0.16, asp: 3.4, col: 0xe8c298, a: 0.3, vel: [9, -0.2, 3], sway: 0.5, add: 0 },
  { n: 420, size: 0.085, asp: 1, col: 0x7dffd8, a: 0.95, vel: [0.5, 0.35, 0.4], sway: 1.3, add: 1 },
  { n: 760, size: 0.075, asp: 1, col: 0xffffff, a: 0.9, vel: [3, -3.2, 2], sway: 0.8, add: 0 },
  { n: 460, size: 0.07, asp: 1.7, col: 0xff7a22, a: 1, vel: [1.6, 1.9, 1.4], sway: 1, add: 1 },
  { n: 260, size: 0.07, asp: 1, col: 0xd8ff7a, a: 0.85, vel: [0.4, 0.15, 0.3], sway: 1.8, add: 1 },
  { n: 380, size: 0.06, asp: 1, col: 0xf0b8ff, a: 0.95, vel: [0.3, -0.35, 0.3], sway: 0.9, add: 1 },
  { n: 720, size: 0.34, asp: 0.035, col: 0xbcd6ea, a: 0.5, vel: [3, -24, 4], sway: 0.1, add: 0 },
  { n: 300, size: 0.05, asp: 1, col: 0xffffff, a: 0.6, vel: [5, 0.8, 3], sway: 1.1, add: 0 },
  /* lit pollen and falling needles, seed heads on the wind, a few flakes at altitude, steady snow */
  { n: 300, size: 0.05, asp: 1.5, col: 0xffe6a0, a: 0.75, vel: [0.7, -0.5, 0.5], sway: 1.6, add: 1 },
  { n: 300, size: 0.055, asp: 1.3, col: 0xfff0c8, a: 0.7, vel: [4.5, 0.25, 2], sway: 1.2, add: 0 },
  { n: 260, size: 0.05, asp: 1, col: 0xffffff, a: 0.6, vel: [5, -1.6, 2.5], sway: 1, add: 0 },
  { n: 900, size: 0.075, asp: 1, col: 0xffffff, a: 0.92, vel: [3.4, -2.8, 2], sway: 0.9, add: 0 },
  /* drops from the leaves and lit gnats */
  { n: 340, size: 0.05, asp: 1.3, col: 0xffeba8, a: 0.8, vel: [0.5, -0.9, 0.4], sway: 1.7, add: 1 },
  ...of('weather'),
  /* the lake: a little gold dust in the first sun */
  { n: 90, size: 0.035, asp: 1, col: 0xffe2b0, a: 0.5, vel: [0.5, 0.12, 0.3], sway: 1.5, add: 1 }
];
export const BOX = new THREE.Vector3(44, 17, 64);
export function particleMesh(w) {
  const g = new THREE.InstancedBufferGeometry(),
    sd = new Float32Array(w.n * 4);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (let i = 0; i < sd.length; i++) sd[i] = Math.random();
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(sd, 4));
  g.instanceCount = w.n;
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: w.add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uTime: U.uTime,
        ...bend,
        uOff: { value: new THREE.Vector3() },
        uBox: { value: BOX },
        uSize: { value: w.size },
        uAsp: { value: w.asp },
        uC: { value: new THREE.Color(w.col) },
        uA: { value: 0 },
        uSway: { value: w.sway }
      },
      vertexShader: `${BEND_GLSL} uniform float uTime,uSize,uAsp,uSway; uniform vec3 uOff,uBox; attribute vec4 aS; varying vec2 vC; varying float vF;
      void main(){ vC=position.xy; vec3 p=mod(aS.xyz*uBox+uOff,uBox); p.x-=uBox.x*0.5; p.y-=0.6; p.z-=uBox.z-9.0;
        p.xy+=vec2(sin(uTime*(0.6+aS.w)+aS.x*40.0),cos(uTime*(0.5+aS.y)+aS.z*40.0))*uSway*0.5;
        vec4 mv=modelViewMatrix*vec4(p,1.0); vF=smoothstep(2.0,7.0,-mv.z)*smoothstep(62.0,40.0,-mv.z)*(0.6+0.4*sin(uTime*3.0+aS.w*50.0)); mv=bendView(mv);
        mv.xy+=position.xy*vec2(uAsp,1.0)*uSize*(0.5+aS.w); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform vec3 uC; uniform float uA; varying vec2 vC; varying float vF; void main(){ float a=smoothstep(1.0,0.15,length(vC)); gl_FragColor=vec4(uC*(1.0+a*0.6),a*uA*vF);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
    })
  );
  m.frustumCulled = false;
  m.renderOrder = 6;
  m.userData = w;
  stage.scene.add(m);
  return m;
}
/* Additive light: slanted sun shafts and low drifting mist, both soft instanced cards */

export function cardMesh(n, kind) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4),
    S = 190 / n;
  for (let i = 0; i < n; i++) A.setXYZW(i, 0, i * S, 0, 0);
  g.setAttribute('aI', A);
  g.instanceCount = n;
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: U.uTime,
        ...bend,
        uNoise: U.uNoise,
        uSunW: U.uSunW,
        uD: { value: 0 },
        uC: { value: new THREE.Color() },
        uA: { value: 0 }
      },
      vertexShader: `${BEND_GLSL} uniform float uD,uTime; uniform vec3 uSunW; attribute vec4 aI; varying vec2 vC; varying float vF,vS; void main(){ vC=vec2(position.x+0.5,position.y); vS=aI.w; vec3 p=vec3(aI.x,0.0,uD-aI.y);
      ${kind ? 'p.x+=position.x*aI.z+sin(uTime*0.13+aI.w*20.0)*2.0; p.y+=position.y*aI.z*0.3-0.4;' : 'float h=position.y*26.0; p.x+=position.x*aI.z+h*uSunW.x*1.6; p.y+=h-1.0; p.z+=h*uSunW.z*0.25;'}
      vec4 mv=modelViewMatrix*vec4(p,1.0); vF=smoothstep(5.0,20.0,-mv.z)*smoothstep(150.0,80.0,-mv.z); gl_Position=projectionMatrix*bendView(mv); }`,
      fragmentShader: `uniform sampler2D uNoise; uniform vec3 uC; uniform float uA,uTime; varying vec2 vC; varying float vF,vS; void main(){
      ${kind ? 'float n=texture2D(uNoise,vec2(vC.x*0.55+vS*3.0+uTime*0.012,vC.y*0.3+vS+uTime*0.006)).r; float e=smoothstep(0.0,0.3,vC.x)*smoothstep(1.0,0.7,vC.x)*smoothstep(0.0,0.25,vC.y)*smoothstep(1.0,0.3,vC.y); float a=e*smoothstep(0.25,0.85,n);' : 'float n=texture2D(uNoise,vec2(vC.x*0.35+vS*5.0+uTime*0.006,vS+uTime*0.01)).g; float e=pow(max(sin(vC.x*3.1416),0.0),1.5)*smoothstep(0.0,0.12,vC.y)*smoothstep(1.0,0.45,vC.y); float a=e*(0.25+n)*(0.7+0.3*sin(uTime*0.5+vS*30.0));'}
      gl_FragColor=vec4(uC,a*uA*vF);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
    })
  );
  m.frustumCulled = false;
  m.renderOrder = 7;
  m.userData = { kind, n, A, span: 190 };
  for (let i = 0; i < n; i++) seedCard(m, i, i * S);
  stage.scene.add(m);
  return m;
}
export function seedCard(m, i, s) {
  const k = m.userData.kind,
    side = i & 1 ? 1 : -1;
  m.userData.A.setXYZW(i, side * (k ? rand(3, 22) : rand(2, 17)), s, k ? rand(14, 26) : rand(1.6, 5), Math.random());
  m.userData.A.needsUpdate = true;
}
export function updateCards(dt, dist) {
  for (const m of [stage.shafts, stage.mist]) {
    const d = m.userData,
      u = m.material.uniforms;
    m.visible = perf.soft.shafts > 0.01;
    if (!m.visible) continue;
    u.uD.value = dist;
    for (let i = 0; i < d.n; i++) {
      let s = d.A.getY(i);
      if (s < dist - 12) seedCard(m, i, s + Math.ceil((dist - 12 - s) / d.span) * d.span);
    }
    u.uC.value.copy(d.kind ? look.mist : look.shaft);
    u.uA.value =
      (d.kind ? look.mistA * (1 + gust * 0.8) : look.shaftA * (1 - gust * 0.5) * (1 - 0.85 * (stage.gloom || 0))) * perf.soft.shafts;
  }
}
/* The pursuing storm: a churning curtain behind the runner */
export function buildStorm() {
  const g = new THREE.CylinderGeometry(60, 60, 58, 40, 1, true, -Math.PI * 0.5, Math.PI);
  stage.stormWall = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      uniforms: { uNoise: U.uNoise, uTime: U.uTime, uC: { value: new THREE.Color() }, uFlash: { value: 0 } },
      vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime,uFlash; uniform vec3 uC; varying vec2 vU;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float fb(vec2 p){ return texture2D(uNoise,p*0.13).r*0.6+texture2D(uNoise,p*0.34+0.2).g*0.4; }
      void main(){ vec2 p=vec2(vU.x*11.0,vU.y*4.0); p.x+=uTime*0.35; p.y-=uTime*0.22; float w=fb(p*0.8); float f=fb(p+vec2(w*2.4,w*1.6-uTime*0.3));
        vec3 c=mix(vec3(0.035,0.025,0.05),uC,smoothstep(0.34,0.78,f)*0.85); c+=vec3(0.7,0.65,1.0)*uFlash*smoothstep(0.35,1.0,f)*0.9;
        float top=smoothstep(1.0,0.45,vU.y+(f-0.5)*0.7); gl_FragColor=vec4(c,top*smoothstep(0.0,0.08,vU.x)*smoothstep(1.0,0.92,vU.x));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    })
  );
  stage.stormSides = [-1, 1].map((k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(120, 40, 1, 1), stage.stormWall.material.clone());
    m.material.uniforms.uTime = U.uTime;
    m.material.uniforms.uNoise = U.uNoise;
    m.material.uniforms.uC = stage.stormWall.material.uniforms.uC;
    m.material.uniforms.uFlash = stage.stormWall.material.uniforms.uFlash;
    m.material.uniforms.uK = { value: 0 };
    m.material.uniforms.uFlow = { value: k };
    m.material.fragmentShader = m.material.fragmentShader
      .replace('uniform float uTime,uFlash;', 'uniform float uTime,uFlash,uK,uFlow;')
      .replace('p.x+=uTime*0.35;', 'p.x+=uTime*1.5*uFlow;')
      .replace('smoothstep(1.0,0.92,vU.x))', 'smoothstep(1.0,0.75,vU.x)*smoothstep(0.0,0.35,vU.x)*uK*smoothstep(0.2,0.55,f+uK*0.25))');
    m.rotation.y = (-k * Math.PI) / 2;
    m.renderOrder = 7;
    m.frustumCulled = false;
    m.userData.k = k;
    stage.scene.add(m);
    return m;
  });
  stage.stormWall.position.y = 20;
  stage.stormWall.renderOrder = 2;
  stage.stormWall.frustumCulled = false;
  stage.scene.add(stage.stormWall);
}
