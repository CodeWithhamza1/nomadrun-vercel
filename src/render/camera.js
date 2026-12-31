import * as THREE from 'three';
import { REDUCED } from '../core/device.js';
import { clamp, damp, lerp, rand, smooth } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { G, p, state } from '../game/state.js';
import { motion } from '../input/motion.js';
import { perf } from './performance.js';
import { U, stage } from './stage.js';
import { bendAt } from '../world/path.js';
import { silMeshes } from '../world/terrain.js';

export let viewB = 0,
  camFly = 0,
  camX = 0,
  fov = 60,
  wasInstant = 0;
export const camAt = new THREE.Vector3();
const ahead = { x: 0, y: 0 },
  UP = new THREE.Vector3(0, 1, 0);
let turn = 0,
  climb = 0,
  wide = 0;
export function resize() {
  perf.reset();
  stage.W = Math.max(1, innerWidth);
  stage.H = Math.max(1, innerHeight);
  stage.camera.aspect = stage.W / stage.H;
  perf.apply();
}
/* The picture must always be exactly as large as the window. Phones resize late, or without telling the page at all (the
   address bar, the keyboard, a turn while a sheet is open), so every change of state and every second checks it. */
export function fit() {
  if (!stage.camera) return;
  if (scrollX || scrollY) scrollTo(0, 0);
  const c = stage.renderer.domElement,
    r = stage.renderer.getPixelRatio();
  if (
    stage.W !== Math.max(1, innerWidth) ||
    stage.H !== Math.max(1, innerHeight) ||
    c.width !== Math.floor(stage.W * r) ||
    c.height !== Math.floor(stage.H * r) ||
    Math.abs(stage.camera.aspect - stage.W / stage.H) > 1e-6
  )
    resize();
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
  wide = damp(wide, stage.wide, stage.wide ? 5 : 1.7, dt);
  const prev = stage.viewBack >= 0 && state === 'menu';
  const az = lerp(Math.PI + 0.5 + idle - viewB * 2.7, sw * 0.34 + orbit, t),
    rad = sw * 1.1 + lerp(tall ? 5.5 : 4.4, dead ? 6.3 : tall ? 6.6 : 6.4, t) + wide * (tall ? 5.6 : 1.6) * t,
    y =
      lerp(1.35, dead ? 2.7 : (tall ? 3.55 : 3.2) + F * 0.55 - (p.slide > 0 && !F ? 0.25 : 0) - sw * 1.5, t) +
      wide * (tall ? 1.1 : 0.2) * t;
  stage.camera.position.set(
    camX * t + Math.sin(az) * rad,
    y + p.y * (F ? 0.1 : 0.22) * t + camFly * t + (stage.nomad ? stage.nomad.sq * (F ? 0.35 : 0.7) * t : 0),
    Math.cos(az) * rad
  );
  const mx = tall ? 0 : 1.55;
  camAt.set(
    lerp(mx, camX * 1.12, t),
    lerp(prev ? (tall ? -0.72 : 1) : tall ? 0.52 : 1.02, dead ? 0.8 : tall ? 1.58 : 1.38, t) + p.y * (F ? 0.08 : 0.2) * t,
    lerp(0, dead ? -1.5 : (tall ? -8.5 : -6) - F * 1.2, t)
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
  /* he looks where the trail goes: into the bend, up the hill, and leans a little with it */
  bendAt(34, ahead);
  const comfort = REDUCED ? 0.4 : 1;
  turn = damp(turn, clamp(ahead.x / 34, -0.2, 0.2), 2.6, dt);
  climb = damp(climb, clamp(ahead.y / 34, -0.1, 0.1), 2.6, dt);
  stage.camera.rotateOnWorldAxis(UP, -turn * 0.62 * t * comfort);
  stage.camera.rotateX(climb * 0.5 * t * comfort);
  stage.camera.rotateZ(-turn * 0.24 * t * comfort);
  stage.fill.position.set(stage.camera.position.x, 5, stage.camera.position.z);
  stage.fill.intensity = lerp(1.5, 0.7, t);
  stage.camera.rotateZ(-p.vx * (F ? 0.0012 : 0.0035) * t - (SAVE.tilt && motion.live ? motion.steer() * 0.035 * t : 0));
  fov = damp(
    fov,
    /* A longer lens: what lies ahead is drawn larger and grows evenly, so a danger can be read from far off */
    lerp(tall ? 61 : 51, tall ? 58 : 48, t) +
      SAVE.fov +
      ((p.dash > 0 ? (F ? 8 : 14) : G.sprinting ? (F ? 2 : 4) : 0) + clamp(G.speed - 12, 0, 26) * 0.22 + G.kick * (F ? 0 : 3)) * t,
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
