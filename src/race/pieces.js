import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, seeded } from '../core/helpers.js';
import { M4, boxUV, cyl, merge, part, vn3 } from '../render/geometry.js';
import { BEND_GLSL } from '../render/shaders.js';
import { U } from '../render/stage.js';
import { GRANITE } from '../world/lake.js';
import { block } from '../world/models.js';
import { bend } from '../world/path.js';

/* What the roads of the second kind (roads.js) are made of, beside the arches, hammers and hurdles of course.js. */
const PALE = 0xd2cbc0,
  GLOW = 0xff6a24,
  WOOD = [0xc39a6c, 0xad845a, 0xd0a87a, 0x9a7350];

/* a slab on a rail: two metres thirty wide, and the rail shows how far it goes */
export const slabStone = () =>
  merge([
    block(2.3, 2.3, 0.62, GRANITE, M4(0, 1.22, 0), 101),
    block(2.5, 0.2, 0.8, PALE, M4(0, 2.44, 0), 102),
    ...[-0.72, 0, 0.72].map((x) => part(new THREE.BoxGeometry(0.1, 1.5, 0.05), GLOW, M4(x, 1.2, 0.33), 1)),
    ...[-0.8, 0.8].map((x) => part(cyl(0.2, 0.2, 0.3, 14).rotateX(Math.PI / 2), 0x4a4038, M4(x, 0.2, 0)))
  ]);
export const rail = () =>
  merge([
    ...[-0.16, 0.16].map((z) => part(new THREE.BoxGeometry(9.4, 0.07, 0.08), 0x6a6058, M4(0, 0.03, z))),
    ...[-1, 1].map((k) => block(0.5, 0.7, 0.9, GRANITE, M4(k * 4.85, 0.3, 0), 110 + k))
  ]);
/* a block that fills a lane */
export const pillar = () =>
  merge([
    block(1.9, 0.34, 1.1, PALE, M4(0, 0.16, 0), 121),
    block(1.55, 1.5, 0.86, GRANITE, M4(0, 1.05, 0), 122),
    block(1.8, 0.24, 1, PALE, M4(0, 1.9, 0), 123),
    ...[-1, 1].map((k) => part(new THREE.BoxGeometry(0.08, 1.1, 0.05), GLOW, M4(k * 0.48, 1.05, 0.45), 1)),
    part(new THREE.BoxGeometry(0.9, 0.08, 0.05), GLOW, M4(0, 1.62, 0.45), 1)
  ]);
export const boulder = () => {
  /* round enough to roll, with dents */
  const ball = new THREE.IcosahedronGeometry(0.96, 4);
  ball.deleteAttribute('uv');
  ball.deleteAttribute('normal');
  const g = mergeVertices(ball, 0.001),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      k = 0.9 + 0.1 * vn3(x * 2.1 + 7, y * 2.1, z * 2.1) + 0.05 * vn3(x * 6.3, y * 6.3 + 3, z * 6.3);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  const a = [part(boxUV(g), 0xb4aca0)];
  for (let i = 0; i < 3; i++) a.push(part(new THREE.TorusGeometry(0.97, 0.03, 5, 26, 2.2), GLOW, M4(0, 0, 0, i * 1.1, i * 2.1, i), 0.8));
  return merge(a);
};
/* planks across the whole road, three metres of them */
export const deck = () => {
  const q = seeded(141),
    a = [];
  for (let z = -1.4; z < 1.5; z += 0.4)
    a.push(
      part(
        new THREE.BoxGeometry(8.7 + q() * 0.5, 0.05, 0.37),
        WOOD[Math.floor(q() * 4)],
        M4((q() - 0.5) * 0.2, 0.035 + q() * 0.012, z, 0, (q() - 0.5) * 0.02),
        0,
        1.4
      )
    );
  for (const k of [-1, 1]) a.push(part(cyl(0.11, 0.13, 1.5, 8), 0x5b3f29, M4(k * 4.55, 0.5, 0), 0, 2));
  for (const k of [-1, 1]) a.push(part(cyl(0.05, 0.05, 3.02, 6).rotateX(Math.PI / 2), 0xc9a873, M4(k * 4.55, 1.02, 0)));
  return merge(a);
};
/* one broken plank, to fall */
export const splinter = () => part(new THREE.BoxGeometry(2.05, 0.07, 0.42), 0x6b4a30, null, 0, 1);
/* a stone slab that stands out of the water */
export const stepping = () => {
  const a = [];
  for (let i = 0; i < 5; i++) {
    a.push(block(2.15, 0.34, 2.6, i % 2 ? GRANITE : PALE, M4(0, -0.06, -5.6 + i * 2.8, 0, (i % 3) * 0.02 - 0.02), 151 + i));
    for (const k of [-1, 1]) a.push(part(new THREE.BoxGeometry(0.05, 0.03, 1.6), 0x46d8ff, M4(k * 0.98, 0.125, -5.6 + i * 2.8), 0.9));
  }
  return merge(a);
};
/* six metres of vault: ribs, a shell seen from inside, a lamp on either side */
export const vault = () => {
  const a = [],
    arc = (r, d, z, c, s) => {
      for (let i = 0; i < 9; i++) {
        const t = ((i + 0.5) / 9) * Math.PI;
        a.push(block((Math.PI * r) / 9 + 0.08, 0.62, d, c, M4(Math.cos(t) * r, Math.sin(t) * r * 0.86, z, 0, 0, t - Math.PI / 2), s + i));
      }
    };
  arc(5.5, 0.9, 2.5, PALE, 161);
  const shell = new THREE.CylinderGeometry(5.72, 5.72, 6.1, 18, 1, true, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, 0.87, 1);
  a.push(part(shell, 0x8b857c, null, 0, 3));
  for (const k of [-1, 1]) {
    a.push(part(cyl(0.03, 0.03, 0.5, 5), 0x4a3820, M4(k * 4.55, 3.1, 2.5)));
    a.push(part(new THREE.CylinderGeometry(0.13, 0.16, 0.36, 8), GLOW, M4(k * 4.55, 2.7, 2.5), 1));
  }
  return merge(a);
};

const flat = (w, l, rows = 1) => new THREE.PlaneGeometry(w, l, 1, Math.max(1, Math.round(l / rows))).rotateX(-Math.PI / 2);
const BASE = () => ({ ...bend, uTime: U.uTime, uFogD: U.uFogD, uHazeC: U.uHazeC });
const VERT = `${BEND_GLSL} varying vec2 vC; varying float vD; varying vec3 vQ,vE; void main(){ vC=uv; vQ=position; vE=(inverse(modelMatrix)*vec4(cameraPosition,1.0)).xyz; vec4 mv=bendView(modelViewMatrix*vec4(position,1.0)); vD=-mv.z; gl_Position=projectionMatrix*mv; }`;
const END = `float f=1.0-exp(-uFogD*uFogD*vD*vD); gl_FragColor=vec4(mix(c,uHazeC,f),a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
const decal = (g, uniforms, frag) => {
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      uniforms: { ...BASE(), ...uniforms },
      vertexShader: VERT,
      fragmentShader: `uniform vec3 uHazeC; uniform float uTime,uFogD; varying vec2 vC; varying float vD; varying vec3 vQ,vE; ${frag}`
    })
  );
  m.frustumCulled = false;
  m.renderOrder = 4;
  return m;
};
/* A hole in the planks. The ground is not really cut: for every point of the lid the line of sight is followed down into a box
   two metres deep, and what it meets there is drawn. uOpen 0 = still shut, and marked, 1 = broken. */
export const hole = (l) =>
  decal(
    flat(2.2, l),
    { uOpen: { value: 0 }, uL: { value: l } },
    `uniform float uOpen,uL; float h1(float n){ return fract(sin(n*91.7)*4375.5); }
    void main(){
      vec2 p=vec2(vQ.x,vQ.z); vec3 d=normalize(vQ-vE);
      /* jagged ends, where the planks have gone */
      float e=uL*0.5-0.12-0.3*h1(floor((p.x+1.1)*5.0))*step(0.0,p.y)-0.3*h1(floor((p.x+1.1)*5.0)+7.0)*step(p.y,0.0), side=1.06-abs(p.x), end=e-abs(p.y);
      float in0=step(0.0,min(side,end));
      float tx=((d.x>0.0?1.06:-1.06)-p.x)/(abs(d.x)<1e-4?1e-4:d.x), tz=((d.z>0.0?uL*0.5:-uL*0.5)-p.y)/(abs(d.z)<1e-4?1e-4:d.z), ty=-2.0/min(d.y,-1e-3), t=min(min(tx,tz),ty);
      vec3 q=vec3(p.x,0.0,p.y)+d*t; float deep=clamp(-q.y/2.0,0.0,1.0);
      vec3 wall=mix(vec3(0.16,0.10,0.055),vec3(0.012,0.014,0.018),pow(deep,0.6))*(0.7+0.3*step(0.5,fract(q.y*3.2)));
      float rip=sin(q.x*7.0+uTime*2.0)*sin(q.z*6.0-uTime*1.6);
      vec3 water=vec3(0.012,0.05,0.06)+vec3(0.06,0.14,0.15)*smoothstep(0.7,1.0,rip);
      vec3 open=t>=ty-1e-3?water:wall; float rim=smoothstep(0.16,0.0,min(side,end))*in0;
      open+=vec3(1.9,0.55,0.12)*rim*0.5;
      /* shut: dark planks with cracks that glow, so that it is known from far away which ones will break */
      float y=vC.y*uL*2.6, s=fract(y), crack=smoothstep(0.1,0.02,abs(vC.x-0.5-0.16*sin(floor(y)*2.3)-0.1*sin(vC.y*31.0)))+smoothstep(0.07,0.01,s);
      vec3 shut=vec3(0.07,0.042,0.026)*(0.8+0.5*h1(floor(y)))+vec3(2.1,0.62,0.12)*crack*(0.35+0.25*sin(uTime*7.0));
      float k=smoothstep(0.0,0.5,uOpen); vec3 c=mix(shut,open,k); float a=mix(smoothstep(0.0,0.05,vC.x)*smoothstep(1.0,0.95,vC.x)*0.96,in0,k); ${END} }`
  );
/* water over the road */
export const flood = (l) =>
  decal(
    flat(10.4, l, 6),
    { uNoise: U.uNoise, uSunC: U.uSunC, uTopC: U.uTopC, uSunW: U.uSunW, uL: { value: l } },
    `uniform sampler2D uNoise; uniform vec3 uSunC,uTopC,uSunW; uniform float uL;
    void main(){ vec2 g=vec2(vQ.x,vQ.z)*0.11;
      vec2 n=texture2D(uNoise,g+vec2(uTime*0.035,uTime*0.02)).rg+texture2D(uNoise,g.yx*2.3-vec2(uTime*0.05,uTime*0.03)).gb-1.0;
      vec3 v=normalize(vE-vQ), N=normalize(vec3(n.x*0.16,1.0,n.y*0.16)), r=reflect(-v,N); float fr=0.06+0.94*pow(1.0-max(dot(N,v),0.0),4.0);
      vec3 sky=mix(uHazeC,uTopC,smoothstep(0.0,0.6,r.y))+uSunC*pow(max(dot(r,uSunW),0.0),60.0)*1.4;
      vec3 c=mix(vec3(0.02,0.10,0.11),sky,clamp(fr+0.12,0.0,1.0));
      float foam=smoothstep(0.7,0.86,texture2D(uNoise,g*3.1+vec2(0.0,uTime*0.06)).r)*0.12; c+=foam*vec3(0.8,0.95,0.95);
      float y=(0.5-abs(vC.y-0.5))*uL, a=smoothstep(0.0,3.0,y+n.x)*smoothstep(0.0,0.05,0.5-abs(vC.x-0.5))*0.86; ${END} }`
  );
export const open = (h, k) => (h.material.uniforms.uOpen.value = clamp(k, 0, 1));
