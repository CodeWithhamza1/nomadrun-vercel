import * as THREE from 'three';
import { REDUCED } from '../core/device.js';
import { clamp, damp } from '../core/helpers.js';
import { SAVE } from '../core/save.js';

/* The trail winds and climbs. Everything in the game still lives on a straight road along z; just before a vertex is
   drawn it is moved to where the real trail runs. The trail is a sum of three waves fixed to track distance, so a
   bend or a hill stays where it is while the runner passes through it.

   For a point d metres ahead, each wave adds a (sin(P + w d) - sin P - w d cos P): the shape of the trail
   as seen from the tangent at the runner's feet. */
const W = [6.28318 / 610, 6.28318 / 236, 6.28318 / 97],
  X = [24, 12, 1.15],
  Y = [8.5, 1.7, 0.2],
  PX = [0.4, 2.1, 4.4],
  PY = [1.2, 0.3, 5.1];
/* the land falls away a little with distance, as it would on a small planet. A mirror turns that round (render/mirror.js) */
export const DROOP = 0.00007;

export const bend = {
  uBendW: { value: new THREE.Vector3(...W) },
  uBendXS: { value: new THREE.Vector3() },
  uBendXC: { value: new THREE.Vector3() },
  uBendYS: { value: new THREE.Vector3() },
  uBendYC: { value: new THREE.Vector3() },
  uBendD: { value: DROOP }
};
export const BEND_GLSL = `
uniform vec3 uBendW,uBendXS,uBendXC,uBendYS,uBendYC; uniform float uBendD;
vec4 bendView(vec4 mv){
  float d=-dot(viewMatrix[2].xyz,mv.xyz-viewMatrix[3].xyz);
  vec3 t=uBendW*d, c=cos(t)-1.0, s=sin(t)-t;
  mv.xyz+=viewMatrix[0].xyz*(dot(uBendXS,c)+dot(uBendXC,s))+viewMatrix[1].xyz*(dot(uBendYS,c)+dot(uBendYC,s)-uBendD*d*d);
  return mv;
}`;

/* heading and grade: the slope of the trail under the runner, for the sky, the far hills and the camera */
export const trail = { heading: 0, grade: 0, curve: 0, kx: 1, ky: 1 };

export function updatePath(dt, dist, speed, wild) {
  const calm = REDUCED ? 0.3 : 0.55 + 0.45 * clamp(SAVE.shakeAmt, 0, 1);
  /* fast runners get wider bends, and no crest may hide the road closer than 2.4 seconds ahead */
  const crest = 8.8 / Math.pow(2.4 * Math.max(12, speed), 2);
  trail.kx = damp(trail.kx, calm * wild * clamp(1.1 - (speed - 14) / 54, 0.4, 1), 0.5, dt);
  trail.ky = damp(trail.ky, calm * wild * Math.min(1, crest / 0.0031), 0.5, dt);
  trail.heading = trail.grade = trail.curve = 0;
  for (let i = 0; i < 3; i++) {
    const a = (dist * W[i] + PX[i]) % 6.28318,
      b = (dist * W[i] + PY[i]) % 6.28318,
      ax = X[i] * trail.kx,
      ay = Y[i] * trail.ky;
    bend.uBendXS.value.setComponent(i, ax * Math.sin(a));
    bend.uBendXC.value.setComponent(i, ax * Math.cos(a));
    bend.uBendYS.value.setComponent(i, ay * Math.sin(b));
    bend.uBendYC.value.setComponent(i, ay * Math.cos(b));
    trail.heading += ax * W[i] * Math.cos(a);
    trail.grade += ay * W[i] * Math.cos(b);
    trail.curve -= ax * W[i] * W[i] * Math.sin(a);
  }
}
/* the same shift on the CPU, for the camera and for things that are not drawn through the shader above */
export function bendAt(d, out) {
  out.x = out.y = 0;
  for (let i = 0; i < 3; i++) {
    const c = Math.cos(W[i] * d) - 1,
      s = Math.sin(W[i] * d) - W[i] * d;
    out.x += bend.uBendXS.value.getComponent(i) * c + bend.uBendXC.value.getComponent(i) * s;
    out.y += bend.uBendYS.value.getComponent(i) * c + bend.uBendYC.value.getComponent(i) * s;
  }
  out.y -= DROOP * d * d;
  return out;
}
