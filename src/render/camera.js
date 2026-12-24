import * as THREE from 'three';
import { REDUCED } from '../core/device.js';
import { clamp, damp, lerp, rand, smooth } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { G, p, state } from '../game/state.js';
import { motion } from '../input/motion.js';
import { perf } from './performance.js';
import { U, stage } from './stage.js';
import { silMeshes } from '../world/terrain.js';

export let viewB = 0,
  camFly = 0,
  camX = 0,
  fov = 60,
  wasInstant = 0;
export const camAt = new THREE.Vector3();
export function resize() {
  perf.reset();
  stage.W = Math.max(1, innerWidth);
  stage.H = Math.max(1, innerHeight);
  stage.camera.aspect = stage.W / stage.H;
  perf.apply();
}
export function updateCamera(dt) {
  if (state === 'menu') stage.camT = damp(stage.camT, 0, 4, dt);
  else if (state !== 'paused') stage.camT = Math.min(1, stage.camT + dt / 1.7);
  const F = SAVE.focus ? 1 : 0,
    t = smooth(stage.camT),
    tall = stage.H > stage.W,
    time = U.uTime.value,
    dead = state === 'gameover',
    idle = REDUCED ? 0 : Math.sin(time * 0.35) * 0.1,
    hh = REDUCED ? 0 : SAVE.shakeAmt * (F ? 0.35 : 1);
  G.sweep = Math.max(0, (G.sweep || 0) - dt / 2.4);
  G.kick = Math.max(0, (G.kick || 0) - dt / 0.9);
  const sw = REDUCED ? 0 : Math.sin(Math.PI * G.sweep),
    orbit = dead ? Math.min(1, G.dead * 0.5) * (REDUCED ? 0 : 0.75) : 0;
  /* looks a little ahead to the lane he is heading for */
  camX = damp(camX, (p.x * 0.75 + (p.to || 0) * 0.25) * 0.62, 9, dt);
  viewB = damp(viewB, stage.viewBack === 1 ? 1 : 0, 5, dt);
  camFly = damp(camFly, p.fly > 0 ? 1.9 : p.ride ? 1 : 0, 3, dt);
  const prev = stage.viewBack >= 0 && state === 'menu';
  const az = lerp(Math.PI + 0.5 + idle - viewB * 2.7, sw * 0.34 + orbit, t),
    rad = sw * 1.1 + lerp(tall ? 4.7 : 3.9, dead ? 5.6 : tall ? 7.6 : 7.1, t),
    y = lerp(1.35, dead ? 2.6 : (tall ? 4.4 : 3.6) + F * 1.15 - (p.slide > 0 && !F ? 0.25 : 0) - sw * 1.5, t);
  stage.camera.position.set(
    camX * t + Math.sin(az) * rad,
    y + p.y * (F ? 0.1 : 0.22) * t + camFly * t + (stage.nomad ? stage.nomad.sq * (F ? 0.35 : 0.7) * t : 0),
    Math.cos(az) * rad
  );
  const mx = tall ? 0 : 1.55;
  camAt.set(
    lerp(mx, camX * 1.12, t),
    lerp(prev ? (tall ? -0.35 : 1) : tall ? -0.25 : 1.05, dead ? 0.8 : 1.15, t) + p.y * (F ? 0.08 : 0.2) * t,
    lerp(0, dead ? -1.5 : (tall ? -7 : -4.6) - F * 1.2, t)
  );
  /* handheld drift that tightens with speed */
  const hv = hh * (0.014 + G.speed * 0.0004);
  stage.camera.position.x += (Math.sin(time * 1.3) + Math.sin(time * 2.9) * 0.5) * hv;
  stage.camera.position.y += Math.sin(time * 1.7 + 1) * hv;
  if (stage.shake > 0) {
    stage.shake = Math.max(0, stage.shake - dt * 1.9);
    const s = REDUCED ? 0 : stage.shake * stage.shake * 0.32 * SAVE.shakeAmt * (F ? 0.35 : 1);
    stage.camera.position.x += rand(-s, s);
    stage.camera.position.y += rand(-s, s);
  }
  stage.camera.lookAt(camAt);
  stage.fill.position.set(stage.camera.position.x, 5, stage.camera.position.z);
  stage.fill.intensity = lerp(2.1, 1.15, t);
  stage.camera.rotateZ(-p.vx * (F ? 0.0012 : 0.0035) * t - (SAVE.tilt && motion.live ? motion.steer() * 0.035 * t : 0));
  fov = damp(
    fov,
    (tall ? 66 : 54) +
      SAVE.fov +
      ((p.dash > 0 ? (F ? 9 : 17) : G.sprinting ? (F ? 3 : 6) : 0) + clamp(G.speed - 12, 0, 46) * 0.24 + G.kick * (F ? 0 : 7)) * t,
    6,
    dt
  );
  stage.camera.fov = fov;
  stage.camera.updateProjectionMatrix();
  stage.sky.position.copy(stage.camera.position);
  silMeshes.forEach((m) => {
    m.position.x = stage.camera.position.x;
    m.position.z = stage.camera.position.z;
  });
}
