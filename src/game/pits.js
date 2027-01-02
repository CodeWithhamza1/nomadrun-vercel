import { of } from '../data/realms.js';
import * as THREE from 'three';
import { bend } from '../world/path.js';
import { M4 } from '../render/geometry.js';
import { BEND_GLSL } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';
import { crackMesh } from './traps.js';

/* Holes in the road. The ground shader leaves out everything inside U.uPits (see world/terrain.js) and this mesh is the
   shaft underneath, with a lit edge front and back so the jump reads from far away. */
const DEPTH = 9;
const EDGE = [
  0xff5a24,
  0xffc23a,
  0xff8a3a,
  0x58dcff,
  0xff5f92,
  0xffd83a,
  0xffa62a,
  0xff5a24,
  0xffb12e,
  0xff4a2a,
  0xff6a24,
  0xff5a2a,
  0xff7a24,
  ...of('edge')
];
let shaft = null;
let wall = null;
const edges = [];

function material() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      ...bend,
      uTA5: U.uTA5,
      uStrC: U.uStrC,
      uHazeC: U.uHazeC,
      uFogD: U.uFogD,
      uGlowA: U.uGlowA,
      uLavaA: U.uLavaA,
      uWatA: U.uWatA,
      uTime: U.uTime
    },
    vertexShader: `${BEND_GLSL} varying vec3 vP; varying float vD,vN; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=vec3(w.x,position.y,position.z*length(modelMatrix[2].xyz)); vN=abs(normal.x); vec4 mv=bendView(viewMatrix*w); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D uTA5; uniform vec3 uStrC,uHazeC,uGlowA; uniform float uFogD,uLavaA,uWatA,uTime; varying vec3 vP; varying float vD,vN;
      void main(){ float d=clamp(-vP.y/${DEPTH}.0,0.0,1.0); vec3 t=texture2D(uTA5,vec2((vP.x+vP.z)*0.16,vP.y*0.2)).rgb;
      vec3 c=dot(t,vec3(0.4,0.4,0.2))*0.72*uStrC*mix(0.62,0.9,vN)*pow(1.0-d,5.0); c+=mix(uHazeC*0.02,vec3(1.6,0.42,0.06),uLavaA*0.8*(1.0-min(uWatA,1.0)))*smoothstep(0.35,1.0,d); if(uWatA>0.0){ float s=sin(vP.x*3.1+uTime*2.0)*0.06+sin((vP.x+vP.z)*5.0-uTime*2.7)*0.04; float w=smoothstep(1.25+s,1.4+s,-vP.y); c=mix(c,mix(vec3(0.03,0.30,0.33),vec3(0.0,0.03,0.06),clamp((-vP.y-1.3)*0.35,0.0,1.0))+uHazeC*0.12*(1.0-smoothstep(1.4,1.75,-vP.y)),w); }
      float f=(1.0-exp(-uFogD*uFogD*vD*vD))*(1.0-d*0.85); gl_FragColor=vec4(mix(c,uHazeC,f),1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
  });
}
export function pitMesh(b, soft) {
  if (!shaft) {
    shaft = new THREE.BoxGeometry(2, DEPTH, 2, 1, 1, 24).translate(0, -DEPTH / 2 - 0.02, 0);
    /* no lid */
    const lid = shaft.groups[2],
      keep = [...shaft.index.array].filter((_, i) => i < lid.start || i >= lid.start + lid.count);
    shaft.setIndex(keep);
    wall = material();
  }
  const g = new THREE.Group();
  const add = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    g.add(m);
    return m;
  };
  g.userData.shaft = add(shaft, wall);
  const strip = new THREE.PlaneGeometry(2, 0.3).applyMatrix4(M4(0, 0.05, 0, -Math.PI / 2));
  const mat = (edges[b] ||= soft(EDGE[b], 0.95, true, null));
  g.userData.near = add(strip, mat);
  g.userData.far = add(strip, mat);
  g.add((g.userData.crack = crackMesh()));
  g.userData.near.renderOrder = g.userData.far.renderOrder = 3;
  stage.scene.add(g);
  return g;
}
/* half length and half width in metres */
export function shapePit(o) {
  const D = o.mesh.userData;
  D.shaft.scale.set(o.w, 1, o.hd);
  D.shaft.visible = o.open === undefined;
  D.crack.visible = !D.shaft.visible;
  D.crack.scale.set(o.w, 1, o.hd);
  D.crack.position.y = 0;
  D.near.scale.x = D.far.scale.x = o.w;
  D.near.position.z = o.hd + 0.05;
  D.far.position.z = -o.hd - 0.05;
}
/* the four nearest holes go to the ground shader */
export function showPits(obs, dist) {
  let n = 0;
  for (const o of obs) {
    if (o.type !== 'pit' || o.gone || n > 3 || o.open === 0) continue;
    if (dist - (o.s + o.hd) > 14 || o.s - o.hd - dist > 190) continue;
    U.uPits.value[n++].set(((o.s % 512) + 512) % 512, o.hd * (o.open === undefined ? 1 : o.open), o.x, o.w);
  }
  stage.pits = n;
  for (; n < 4; n++) U.uPits.value[n].set(0, -1, 0, 0);
}
