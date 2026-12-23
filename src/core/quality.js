import { TOUCH } from './device.js';
import { SAVE } from './save.js';

/* graphics presets: every key can also be changed by hand, which switches the preset to "custom" */
export const PRESETS = {
  ultra: {
    res: 1,
    aa: true,
    shadows: 3,
    bloom: true,
    rays: true,
    grade: true,
    blur: true,
    reflect: true,
    shafts: true,
    detail: true,
    particles: 1.4,
    scenery: 1,
    view: 1.15
  },
  high: {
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
    view: 1
  },
  medium: {
    res: 0.7,
    aa: false,
    shadows: 1,
    bloom: true,
    rays: false,
    grade: true,
    blur: false,
    reflect: true,
    shafts: true,
    detail: true,
    particles: 0.5,
    scenery: 0.65,
    view: 1
  },
  low: {
    res: 0.5,
    aa: false,
    shadows: 0,
    bloom: false,
    rays: false,
    grade: false,
    blur: false,
    reflect: false,
    shafts: false,
    detail: false,
    particles: 0.25,
    scenery: 0.4,
    view: 0.85
  }
};
/* what is actually in force: the preset, the governor's pick in auto, or the hand-set values */
export const AUTO = ['high', 'medium', 'low'];
export const gfx = () =>
  SAVE.preset === 'custom' ? SAVE : PRESETS[SAVE.preset === 'auto' ? AUTO[SAVE.autoLevel] : SAVE.preset] || PRESETS.high;
/* phones get the same picture through cheaper routes: edge smoothing in the final pass instead of 4x multisampling,
   fewer shadow taps, compact colour buffers. Ultra switches the expensive versions back on. */
export const lite = () => TOUCH && SAVE.preset !== 'ultra';
export const DIFFS = [
  { v: 0.86, storm: 0.55, gap: 1.14 },
  { v: 1, storm: 1, gap: 1 },
  { v: 1.13, storm: 1.4, gap: 0.92 }
];
export const diff = () => DIFFS[SAVE.difficulty] || DIFFS[1];
