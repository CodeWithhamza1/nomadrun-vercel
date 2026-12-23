import { LEVEL_LEN } from '../core/constants.js';
import { diff } from '../core/quality.js';
import { SAVE } from '../core/save.js';

/* what each 250 m level adds; the new hazard is favoured in the level that introduces it */
export const LEVELS = [
  null,
  { t: '' },
  { t: 'Full-width barriers', k: 'lowAll' },
  { t: 'Narrow gates', k: 'gate' },
  { t: 'Gaps in the road', k: 'gap' },
  { t: 'Toppling pillars', k: 'topple' },
  { t: 'Sliding blockers', k: 'slider' },
  { t: 'Swinging hammers', k: 'swing' },
  { t: 'Rolling boulders', k: 'boulder' },
  { t: 'Jump and slide combos', k: 'combo' },
  { t: 'Broken road', k: 'broken' },
  { t: 'Twin hazards', k: 'twin' },
  { t: 'Gauntlets', k: 'gauntlet' },
  { t: 'Crossing sliders', k: 'cross' },
  { t: 'Pillar chains', k: 'chain' },
  { t: 'Skyfall', k: 'rain' },
  { t: 'Twin hammers', k: 'hammers' },
  { t: 'Weaving gates', k: 'weave' },
  { t: 'Boulder stampede', k: 'stampede' }
];
/* the level from which a pattern may appear */
export const since = (k) => LEVELS.findIndex((l) => l && l.k === k);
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
/* An easy 14 m/s to start and a climb that never stops: about 25 at level 10, 34 at 20, 45 at 40, 51 at 60.
   It rises with every metre, not in steps. Gaps are laid out in seconds, not metres, so reaction time stays human
   however fast the ground moves. The database refuses runs above 66 m/s, so sprint and dash stay under that. */
export const START_V = 14,
  TOP_V = 58,
  MAX_V = 56,
  CLIMB = 32;
/* the Storm pact ticket makes one run faster */
export const pact = { k: 1 };
export const levelSpeed = (n) =>
  Math.min(MAX_V, (START_V + (TOP_V - START_V) * (1 - Math.exp(-(n - 1) / CLIMB))) * diff().v * SAVE.paceMul * pact.k);
export const NATIVE = [
  ['tumble', 'drop', 'twister'],
  ['spore', 'snap'],
  ['shard', 'drop', 'geyser'],
  ['geyser', 'drop', 'geyser'],
  ['snap', 'geyser', 'drop'],
  ['beam', 'beam', 'drop', 'shard'],
  ['twister', 'geyser', 'drop']
];
export const baseSpeed = (run) => levelSpeed(1 + Math.max(0, run) / LEVEL_LEN);
