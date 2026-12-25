import * as THREE from 'three';
import { bend } from './path.js';
import { SAVE } from '../core/save.js';
import { events } from '../game/events.js';
import { OBMAT } from '../game/obstacles.js';
import { G, p, state } from '../game/state.js';
import { BEND_GLSL } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';
import { BIOMES } from '../data/biomes.js';
import { biome, look } from './look.js';
import { BOX, particleMesh } from './weather.js';

/* Night and rain, laid over whatever the biome looks like. Only colours and a few sprites change, so neither costs a frame. */
const MOON = new THREE.Color(0x2b3f78);
const dust = new THREE.Color();
let lamp = null;
let glow = null;

export function buildMood() {
  stage.rain = particleMesh({ n: 700, size: 0.34, asp: 0.035, col: 0xbcd6ea, a: 0.55, vel: [2, -26, 5], sway: 0.1, add: 0 });
  stage.sand = particleMesh({ n: 420, size: 0.42, asp: 2.2, col: 0xffffff, a: 0.34, vel: [-15, -0.6, 9], sway: 0.6, add: 0 });
  /* lantern light on the road, long and soft, so that hazards show in time */
  lamp = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 46, 1, 23).rotateX(-Math.PI / 2).translate(0, 0.05, -17),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { ...bend, uPits: U.uPits, uDist: { value: 0 }, uA: { value: 0 } },
      vertexShader: `${BEND_GLSL} varying vec2 vC; varying vec3 vP; void main(){ vC=uv*2.0-1.0; vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; gl_Position=projectionMatrix*bendView(viewMatrix*w); }`,
      /* no light on what is not there: holes stay black */
      fragmentShader: `uniform vec4 uPits[4]; uniform float uDist,uA; varying vec2 vC; varying vec3 vP; void main(){
      for(int i=0;i<4;i++){ vec4 q=uPits[i]; float ds=abs(mod(uDist-vP.z-q.x+256.0,512.0)-256.0); if(ds<q.y&&abs(vP.x-q.z)<q.w) discard; }
      float a=smoothstep(1.0,0.0,length(vC)); gl_FragColor=vec4(vec3(1.0,0.62,0.28)*a*a*uA,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
    })
  );
  glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), OBMAT.soft(0xffc47a, 0.5, true));
  stage.lamps = [lamp, glow];
  for (const m of stage.lamps) {
    m.frustumCulled = false;
    m.renderOrder = 2;
    m.visible = false;
    stage.scene.add(m);
  }
}
const night = (c, k) => c.multiplyScalar(1 - 0.84 * k).lerp(MOON, 0.16 * k);

export function updateMood(dt, dz) {
  const n = events.night,
    r = events.rain,
    s = stage.sky.material.uniforms;
  U.uDim.value = 1 - 0.8 * n;
  if (n > 0.004) {
    for (const c of [stage.scene.fog.color, U.uHazeC.value, U.uTopC.value, s.uTop.value, s.uHaze.value, s.uCloud.value, U.uRefl.value])
      night(c, n);
    U.uSunC.value.multiplyScalar(1 - 0.9 * n);
    s.uSun.value.multiplyScalar(1 - 0.9 * n);
    s.uP.value.y = Math.max(s.uP.value.y, n);
    s.uP.value.x *= 1 - 0.6 * n;
    stage.hemi.intensity *= 1 - 0.6 * n;
    stage.sun.intensity *= 1 - 0.82 * n;
    stage.sun.color.lerp(MOON, 0.6 * n);
  }
  /* a dust storm takes the colour of the ground it was torn from */
  const d = events.dust;
  stage.sand.visible = d > 0.02;
  if (d > 0.004) {
    dust.setHex(BIOMES[biome].dust).multiplyScalar(0.62 * (1 - 0.6 * n));
    for (const c of [stage.scene.fog.color, U.uHazeC.value, s.uHaze.value]) c.lerp(dust, 0.62 * d);
    for (const c of [U.uTopC.value, s.uTop.value, s.uCloud.value]) c.lerp(dust, 0.42 * d);
    U.uSunC.value.multiplyScalar(1 - 0.55 * d);
    s.uSun.value.multiplyScalar(1 - 0.7 * d);
    stage.sun.intensity *= 1 - 0.4 * d;
    const q = stage.sand.material.uniforms,
      v = stage.sand.userData,
      o = q.uOff.value;
    q.uA.value = v.a * d;
    if (q.uC) q.uC.value.copy(dust).multiplyScalar(1.5);
    o.x = (((o.x + v.vel[0] * dt) % BOX.x) + BOX.x) % BOX.x;
    o.y = (((o.y + v.vel[1] * dt) % BOX.y) + BOX.y) % BOX.y;
    o.z = (o.z + v.vel[2] * dt + dz) % BOX.z;
  }
  for (const m of stage.weather) m.material.uniforms.uA.value *= m.userData.add ? 1 : 1 - 0.7 * n;
  const on = n > 0.02 && state !== 'menu';
  lamp.visible = glow.visible = on;
  if (on) {
    const f = 0.92 + 0.08 * Math.sin(U.uTime.value * 9) * Math.sin(U.uTime.value * 5.3);
    lamp.position.set(p.x * 0.7, 0, 0);
    lamp.material.uniforms.uA.value = 0.34 * n * f;
    lamp.material.uniforms.uDist.value = ((G.dist % 512) + 512) % 512;
    glow.position.set(p.x, p.y + 1, 0.3);
    glow.material.opacity = 0.2 * n * f;
  }
  const w = stage.rain.userData,
    u = stage.rain.material.uniforms,
    o = u.uOff.value;
  stage.rain.visible = r > 0.02;
  if (!stage.rain.visible) return;
  u.uA.value = w.a * r * (SAVE.focus ? 0.75 : 1);
  o.x = (o.x + w.vel[0] * dt) % BOX.x;
  o.y = (((o.y + w.vel[1] * dt) % BOX.y) + BOX.y) % BOX.y;
  o.z = (o.z + w.vel[2] * dt + dz) % BOX.z;
  U.uWet.value = Math.max(U.uWet.value, r * 0.95 * U.uRefK.value);
  stage.hemi.intensity *= 1 - 0.18 * r;
  stage.sun.intensity *= 1 - 0.45 * r;
  U.uSunC.value.multiplyScalar(1 - 0.6 * r);
  s.uSun.value.multiplyScalar(1 - 0.6 * r);
}
