import * as THREE from 'three';
import { REDUCED } from '../core/device.js';
import { clamp, damp, lerp, rand, smooth } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { perf } from '../render/performance.js';
import { U, stage } from '../render/stage.js';
import { G, p } from '../game/state.js';
import { BIOMES, LAKE, PEAKS } from '../data/biomes.js';
import { mirror } from '../render/mirror.js';
import { updateLife } from './life.js';
import { trail, updatePath } from './path.js';
import { river, updateRivers } from './rivers.js';
import { updateSealife } from './sealife.js';
import { look, syncZone } from './look.js';
import { SNAP, _v, updateScenery } from './scenery.js';
import { bits } from './bits.js';
import { herds } from './herds.js';
import { landmarks } from './landmarks.js';
import { updateMood } from './mood.js';
import { groundMats, groundMesh, silMeshes, zone } from './terrain.js';
import { BOX, updateCards } from './weather.js';

const NONE = [0, 0];
export function buildLights() {
  stage.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  stage.scene.add(stage.hemi);
  stage.sun = new THREE.DirectionalLight(0xffffff, 2);
  stage.sun.castShadow = true;
  stage.sun.shadow.mapSize.set(1024, 1024);
  const c = stage.sun.shadow.camera;
  c.left = -34;
  c.right = 34;
  c.top = 38;
  c.bottom = -10;
  c.near = 1;
  c.far = 170;
  stage.sun.shadow.bias = -0.0006;
  stage.sun.shadow.normalBias = 0.05;
  stage.sun.shadow.radius = 3;
  stage.scene.add(stage.sun, stage.sun.target);
  stage.fill = new THREE.DirectionalLight(0xfff4ea, 0.55);
  stage.fill.position.set(2, 5, 9);
  stage.scene.add(stage.fill);
}
export let heading = 0,
  gust = 0,
  gustT = 18;
export function updateWorld(dt, dist, dz, fogMul, stormK) {
  U.uCalm.value = SAVE.focus ? 0.36 : 1;
  syncZone(dist);
  const wt = (b) => (b === zone.a ? 1 - zone.t : 0) + (b === zone.b ? zone.t : 0);
  /* weather gusts: a surge that thickens the fog every ~25-40 s */
  gustT -= dt;
  if (gustT < -7) gustT = rand(22, 38);
  gust = damp(gust, gustT < 0 ? 1 : 0, 1.1, dt);
  stage.scene.fog.color.copy(look.haze);
  stage.scene.fog.density = U.uFogD.value = (look.fog * (1 + gust * 0.75) * fogMul) / perf.soft.view;
  U.uSunW.value.copy(look.dir);
  U.uSunC.value.copy(look.sun).multiplyScalar(look.glare);
  U.uTopC.value.copy(look.sky);
  U.uHazeC.value.copy(look.haze);
  U.uRim.value.copy(look.rim);
  U.uWet.value = look.wet * U.uRefK.value;
  U.uWind.value = 1 + gust * 2;
  updateCards(dt, dist);
  const s = stage.sky.material.uniforms;
  s.uTop.value.copy(look.sky);
  s.uHaze.value.copy(look.haze);
  s.uSun.value.copy(U.uSunC.value);
  s.uDir.value.copy(look.dir);
  s.uCloud.value.copy(look.cloud);
  s.uK.value.copy(look.air);
  s.uMoon.value = smooth(clamp((look.stars - 0.35) * 4, 0, 1));
  s.uP.value.set(
    look.clouds,
    look.stars,
    look.aurora,
    lerp(U.uLavaA.value * (1 - Math.min(1, 2 * U.uWatA.value)), U.uLavaB.value * (1 - Math.min(1, 2 * U.uWatB.value)), zone.t)
  );
  stage.hemi.color.copy(look.hemiS);
  stage.hemi.groundColor.copy(look.hemiG);
  stage.hemi.intensity = look.hemiI * (1 + (REDUCED ? 0 : stage.flash * stage.flash * 1.6 * (wt(6) + wt(PEAKS))));
  stage.sun.color.copy(look.sun);
  stage.sun.intensity = look.sunI;
  stage.sun.position
    .copy(look.dir)
    .multiplyScalar(90)
    .add(_v.set(0, 0, -20));
  stage.sun.target.position.set(0, 0, -20);
  U.uRefl.value.copy(look.refl);
  U.uIce.value = look.ice;
  const lake = zone.a === LAKE;
  groundMesh.material = groundMats[lake ? 4 : (zone.on ? 1 : 0) + (stage.pits ? 2 : 0)];
  mirror.on = lake;
  U.uLake.value = lake ? BIOMES[LAKE].level : -1.35;
  /* mist that lies in low places: on the lake, over the clouds below the peaks, between the canes */
  const ha = BIOMES[zone.a].haste || NONE,
    hb = BIOMES[zone.b].haste || NONE;
  U.uHaste.value.set(lerp(ha[0], hb[0], zone.t), ha[0] && hb[0] ? lerp(ha[1], hb[1], zone.t) : ha[1] || hb[1]);
  /* the trail: where it bends and climbs, and how the sky answers */
  updatePath(dt, dist, G.speed, look.wild);
  heading = trail.heading;
  s.uHead.value = heading;
  s.uPitch.value = trail.grade;
  const base = Math.floor(dist / SNAP) * SNAP;
  U.uBase.value = base;
  U.uUvS.value = (base / 8) % 64;
  groundMesh.position.z = dist - base;
  updateRivers(dist);
  U.uFoot.value.set(p.x, dist, clamp(G.speed / 24, 0.3, 1.6), damp(U.uFoot.value.w, river.wade(dist) && p.y < 0.2 ? 1 : 0, 9, dt));
  updateScenery(dist);
  landmarks.update(dist);
  herds.update(dt, dist);
  U.uSplash.value.z += dt;
  bits.update(dt, dist, gust);
  stage.weather.forEach((m, b) => {
    const a = wt(b),
      w = m.userData,
      o = m.material.uniforms.uOff.value;
    m.visible = a > 0.01;
    m.material.uniforms.uA.value = w.a * a * (0.7 + gust * 0.5) * (SAVE.focus ? 0.6 : 1);
    const g = 1 + gust * 1.6;
    o.x = (o.x + w.vel[0] * g * dt) % BOX.x;
    o.y = (((o.y + w.vel[1] * g * dt) % BOX.y) + BOX.y) % BOX.y;
    o.z = (o.z + w.vel[2] * g * dt + dz) % BOX.z;
  });
  updateMood(dt, dz);
  for (const m of silMeshes) {
    const d = m.userData,
      a = wt(d.b);
    m.visible = a > 0.002;
    m.material.uniforms.uA.value = a;
    m.material.uniforms.uO.value = heading * 0.4775;
    m.position.y = d.y - trail.grade * d.r;
    m.material.uniforms.uHaze.value.copy(stage.sky.material.uniforms.uHaze.value);
  }
  const wo = stage.wisps.material.uniforms;
  wo.uA.value = stormK * 0.55;
  stage.wisps.visible = stormK > 0.02;
  wo.uC.value.copy(look.haze).multiplyScalar(0.35);
  wo.uOff.value.z = (((wo.uOff.value.z - 20 * dt) % BOX.z) + BOX.z) % BOX.z;
  wo.uOff.value.x = (wo.uOff.value.x + 5 * dt) % BOX.x;
  stage.stormWall.material.uniforms.uC.value.copy(look.haze).multiplyScalar(0.55);
  updateLife(wt, dt);
  updateSealife(wt, dt);
  /* the storm closes in from both sides as it gains */
  for (const m of stage.stormSides) {
    m.visible = stormK > 0.03;
    m.material.uniforms.uK.value = Math.min(1, stormK * 1.25);
    m.position.set(m.userData.k * lerp(34, 7.2, Math.pow(stormK, 0.8)), 13, -42);
  }
}
