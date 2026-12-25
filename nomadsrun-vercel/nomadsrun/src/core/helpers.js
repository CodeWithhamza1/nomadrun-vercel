import { SAVE } from './save.js';
import { lerp } from './math.js';

export { clamp, lerp, seeded, smooth } from './math.js';
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const $ = (id) => document.getElementById(id);
export const buzz = (ms) => {
  if (SAVE.vibrate && navigator.vibrate) navigator.vibrate(ms);
};
