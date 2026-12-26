import { SAVE_KEY } from './constants.js';

export const DEFAULTS = {
  focus: true,
  best: 0,
  bestDist: 0,
  bestLevel: 1,
  shards: [0, 0, 0, 0, 0, 0, 0],
  unlocked: [0],
  skin: 0,
  coins: 100,
  hero: 0,
  heroes: [0],
  outfit: 0,
  outfits: [0],
  taught: {},
  volume: 0.8,
  musicVol: 0.8,
  sfxVol: 1,
  feetVol: 0.55,
  natureVol: 0.8,
  paceMul: 1,
  flow: 1, // the pace that suits this player (game/director.js)
  mute: false,
  vibrate: true,
  tilt: false,
  motion: false,
  tiltSens: 1,
  tiltDead: 2,
  tiltInvert: false,
  neutral: 0,
  shakeSens: 1,
  swipePx: 30,
  lefty: false,
  preset: 'auto',
  autoLevel: 0,
  res: 0.8,
  aa: true,
  shadows: 2,
  bloom: true,
  rays: true,
  grade: true,
  blur: true,
  reflect: true,
  shafts: true,
  detail: true,
  particles: 1,
  scenery: 1,
  view: 1,
  autoScale: 1,
  autoDiv: 0,
  fpsCap: 0,
  showFps: false,
  fov: 0,
  shakeAmt: 1,
  bars: true,
  difficulty: 1,
  smart: true,
  tips: true,
  jinn: 1,
  autoThrow: false,
  autoPower: false,
  mind: {},
  charm: 'shield',
  tickets: {},
  quest: {},
  daily: {},
  week: {},
  trove: {}
};
/* old, damaged or hand-edited saves must never break the game: keep a stored value only if it is sane */
export const LIMITS = {
  best: [0, 1e12],
  bestDist: [0, 1e9],
  bestLevel: [1, 1e6],
  skin: [0, 15],
  coins: [0, 1e9],
  hero: [0, 8],
  outfit: [0, 8],
  volume: [0, 1],
  musicVol: [0, 1],
  sfxVol: [0, 1],
  feetVol: [0, 1],
  natureVol: [0, 1],
  paceMul: [0.5, 1.25],
  flow: [0.78, 1.1],
  tiltSens: [0.5, 2.2],
  tiltDead: [0, 8],
  neutral: [-90, 90],
  shakeSens: [0.5, 2],
  swipePx: [15, 70],
  autoLevel: [0, 2],
  autoScale: [0.5, 1],
  autoDiv: [0, 3],
  res: [0.4, 1],
  shadows: [0, 3],
  particles: [0, 1.5],
  scenery: [0.2, 1],
  view: [0.7, 1.3],
  fpsCap: [0, 120],
  fov: [-10, 20],
  shakeAmt: [0, 1.5],
  difficulty: [0, 2],
  jinn: [0, 3]
};
export function sane(raw) {
  const out = JSON.parse(JSON.stringify(DEFAULTS));
  if (!raw || typeof raw !== 'object') return out;
  for (const k in out) {
    const v = raw[k],
      d = DEFAULTS[k];
    if (typeof v !== typeof d || v === null || Array.isArray(v) !== Array.isArray(d)) continue;
    if (typeof d === 'number' && !(Number.isFinite(v) && v >= LIMITS[k][0] && v <= LIMITS[k][1])) continue;
    out[k] = v;
  }
  out.shards = [0, 1, 2, 3, 4, 5, 6].map((i) => Math.max(0, Math.floor(+out.shards[i]) || 0));
  out.unlocked = [...new Set([0, ...out.unlocked.filter((i) => Number.isInteger(i) && i > 0 && i < 16)])];
  for (const [k, one, n] of [
    ['heroes', 'hero', 8],
    ['outfits', 'outfit', 9]
  ]) {
    out[k] = [...new Set([0, ...out[k].filter((i) => Number.isInteger(i) && i > 0 && i < n)])];
    out[one] = Math.round(out[one]);
    if (!out[k].includes(out[one])) out[one] = 0;
  }
  out.coins = Math.floor(out.coins);
  if (!out.unlocked.includes(out.skin)) out.skin = 0;
  if (!['auto', 'low', 'medium', 'high', 'ultra', 'custom'].includes(out.preset)) out.preset = 'auto';
  for (const k of ['autoLevel', 'autoDiv', 'shadows', 'difficulty', 'skin', 'jinn']) out[k] = Math.round(out[k]);
  return out;
}
export const SAVE = (() => {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(SAVE_KEY));
  } catch (e) {
    /* unreadable */
  }
  const out = sane(raw);
  /* first start after Focus view arrived: drop the old 120 limit, which phones could not hold, and calm the camera */
  if (raw && raw.focus === undefined) {
    out.fpsCap = 0;
    out.autoDiv = 0;
    out.shakeAmt = Math.min(out.shakeAmt, 0.5);
  }
  return out;
})();
/* set by the online save when another tab has newer progress */
export const guard = { locked: () => false };
export function persist() {
  if (guard.locked()) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE));
  } catch (e) {
    /* private mode */
  }
}
