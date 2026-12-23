import { LEVEL_LEN } from '../core/constants.js';
import { diff } from '../core/quality.js';
import { SAVE } from '../core/save.js';

/* what each 250 m level adds; the new hazard is favoured in the level that introduces it */
export const LEVELS = [
  null,
  { t: '' },
  { t: 'Full-width barriers', k: 'lowAll' },
  { t: 'Narrow gates', k: 'gate' },
  { t: 'Toppling pillars', k: 'topple' },
  { t: 'Sliding blockers', k: 'slider' },
  { t: 'Swinging hammers', k: 'swing' },
  { t: 'Rolling boulders', k: 'boulder' },
  { t: 'Jump and slide combos', k: 'combo' },
  { t: 'Twin hazards', k: 'twin' },
  { t: 'Gauntlets', k: 'gauntlet' },
  { t: 'Crossing sliders', k: 'cross' },
  { t: 'Pillar chains', k: 'chain' },
  { t: 'Skyfall', k: 'rain' },
  { t: 'Twin hammers', k: 'hammers' },
  { t: 'Weaving gates', k: 'weave' },
  { t: 'Boulder stampede', k: 'stampede' }
];
/* every level carries a small goal; finishing it pays score and pushes the storm back */
export const GOALS = [
  ['motes', 8, 'Collect motes'],
  ['near', 1, 'Near misses'],
  ['clean', 1, 'Take no hits'],
  ['sprint', 160, 'Sprint metres'],
  ['jump', 4, 'Jumps'],
  ['coins', 30, 'Collect coins'],
  ['smash', 1, 'Smash with Dash'],
  ['near', 3, 'Near misses']
];
export const levelOf = (run) => 1 + Math.floor(Math.max(0, run) / LEVEL_LEN);
/* an easy 14 m/s to start, then a gentle climb that flattens out at a hard ceiling.
   Gaps are laid out in seconds, not metres, so reaction time stays human however fast the ground moves. */
export const START_V = 14,
  TOP_V = 34,
  MAX_V = 40;
export const levelSpeed = (n) => Math.min(MAX_V, (START_V + (TOP_V - START_V) * (1 - Math.exp(-(n - 1) / 12))) * diff().v * SAVE.paceMul);
export const NATIVE = [
  ['tumble', 'drop', 'twister'],
  ['spore', 'snap'],
  ['shard', 'drop', 'geyser'],
  ['geyser', 'drop', 'geyser'],
  ['snap', 'geyser', 'drop'],
  ['beam', 'beam', 'drop', 'shard'],
  ['twister', 'geyser', 'drop']
];
export const baseSpeed = (run) => levelSpeed(levelOf(run));
