import { clamp, lerp } from '../core/helpers.js';

/* How a person runs, worked out from the feet up.

   Each ankle follows a closed path through one stride of two steps. For the first part of it the foot stands on the ground
   and is carried back under the body; then the heel lifts, the foot leaves, the heel kicks up behind, the knee drives
   through and the leg reaches for the ground again. Hip and knee are solved from where the ankle has to be, so a planted
   foot stays planted whatever the body above it does: when he lands heavily the hips sink and the knees give way by themselves. */
export const THIGH = 0.42,
  SHIN = 0.41;

/* [share of the stride, forward of the hip, height of the ankle, pitch of the foot (toe up is positive)], easy pace and full speed */
const EASY = [
    [0, 0.25, 0.078, 0.14],
    [0.06, 0.13, 0.066, 0],
    [0.2, -0.17, 0.066, -0.02],
    [0.29, -0.36, 0.115, -0.45],
    [0.34, -0.45, 0.19, -0.9],
    [0.44, -0.52, 0.37, -1.25],
    [0.58, -0.26, 0.45, -0.85],
    [0.74, 0.16, 0.36, -0.2],
    [0.88, 0.4, 0.21, 0.22]
  ],
  FAST = [
    [0, 0.3, 0.08, 0.1],
    [0.05, 0.15, 0.068, -0.06],
    [0.15, -0.16, 0.07, -0.12],
    [0.22, -0.4, 0.13, -0.55],
    [0.27, -0.52, 0.215, -1],
    [0.38, -0.6, 0.47, -1.4],
    [0.53, -0.27, 0.63, -1],
    [0.7, 0.24, 0.52, -0.25],
    [0.86, 0.5, 0.27, 0.25]
  ];
const N = 96;
/* a smooth closed curve through the points, sampled once */
function table(K) {
  const n = K.length,
    out = new Float32Array(N * 3),
    at = (i) => K[((i % n) + n) % n],
    time = (i) => at(i)[0] + Math.floor(i / n);
  let j = 0;
  for (let i = 0; i < N; i++) {
    const u = i / N;
    while (j < n - 1 && K[j + 1][0] <= u) j++;
    const t0 = time(j),
      t1 = time(j + 1),
      h = t1 - t0,
      x = (u - t0) / h;
    for (let c = 1; c < 4; c++) {
      const a = at(j)[c],
        b = at(j + 1)[c],
        ma = ((b - at(j - 1)[c]) / (t1 - time(j - 1))) * h,
        mb = ((at(j + 2)[c] - a) / (time(j + 2) - t0)) * h,
        x2 = x * x,
        x3 = x2 * x;
      out[i * 3 + c - 1] = (2 * x3 - 3 * x2 + 1) * a + (x3 - 2 * x2 + x) * ma + (3 * x2 - 2 * x3) * b + (x3 - x2) * mb;
    }
  }
  return out;
}
const T0 = table(EASY),
  T1 = table(FAST);
/* where the ankle is at phase u (0..1): forward, height, pitch. k 0 = easy, 1 = flat out */
export function ankle(u, k, out) {
  u -= Math.floor(u);
  const f = u * N,
    i = Math.floor(f) % N,
    j = (i + 1) % N,
    x = f - Math.floor(f);
  for (let c = 0; c < 3; c++) out[c] = lerp(lerp(T0[i * 3 + c], T0[j * 3 + c], x), lerp(T1[i * 3 + c], T1[j * 3 + c], x), k);
  return out;
}
/* two bones to a point: forward f, down d from the hip. Returns the angles of hip and knee */
export function reach(f, d, out) {
  const r = clamp(Math.hypot(f, d), 0.24, THIGH + SHIN - 0.006),
    A = Math.acos(clamp((THIGH * THIGH + r * r - SHIN * SHIN) / (2 * THIGH * r), -1, 1)),
    K = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - r * r) / (2 * THIGH * SHIN), -1, 1));
  out[0] = Math.atan2(f, d) + A;
  out[1] = -K;
  return out;
}
/* height of the hips over the ground: lowest over the standing foot, highest in the air between two steps */
export const hips = (u, k) => 0.862 - 0.012 * k - (0.021 + 0.011 * k) * Math.cos((u - lerp(0.17, 0.13, k)) * 4 * Math.PI);

/* Something that hangs and swings: a bag, a lantern. It is pulled by the way its hook moves and settles by itself */
export class Hang {
  constructor(freq, drag) {
    this.w2 = freq * freq;
    this.c = 2 * drag * freq;
    this.x = this.z = this.vx = this.vz = 0;
  }
  step(dt, px, pz) {
    const h = Math.min(dt, 0.022);
    this.vx += (-this.w2 * this.x - this.c * this.vx + px) * h;
    this.vz += (-this.w2 * this.z - this.c * this.vz + pz) * h;
    this.x = clamp(this.x + this.vx * h, -1.1, 1.1);
    this.z = clamp(this.z + this.vz * h, -0.9, 0.9);
  }
}
