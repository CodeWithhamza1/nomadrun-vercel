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
  { t: 'Spike plates', k: 'spikes' },
  { t: 'Sliding blockers', k: 'slider' },
  { t: 'Swinging hammers', k: 'swing' },
  { t: 'Rolling logs', k: 'logs' },
  { t: 'Rolling boulders', k: 'boulder' },
  { t: 'Jump and slide combos', k: 'combo' },
  { t: 'Crumbling road', k: 'crumble' },
  { t: 'Broken road', k: 'broken' },
  { t: 'Hunting hawks', k: 'hawk' },
  { t: 'Twin hazards', k: 'twin' },
  { t: 'Closing walls', k: 'press' },
  { t: 'Gauntlets', k: 'gauntlet' },
  { t: 'Crossing sliders', k: 'cross' },
  { t: 'Spinning blades', k: 'rotor' },
  { t: 'Pillar chains', k: 'chain' },
  { t: 'Sand serpents', k: 'serpent' },
  { t: 'Skyfall', k: 'rain' },
  { t: 'Twin hammers', k: 'hammers' },
  { t: 'Temple traps', k: 'temple' },
  { t: 'Weaving gates', k: 'weave' },
  { t: 'Hawk ambush', k: 'ambush' },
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
  ['coins', 8, 'Collect coins'],
  ['smash', 1, 'Smash with Dash'],
  ['near', 3, 'Near misses'],
  ['roll', 1, 'Perfect rolls']
];
export const levelOf = (run) => 1 + Math.floor(Math.max(0, run) / LEVEL_LEN);
/* An easy 14 m/s to start and a climb that never stops: about 29 at level 10, 41 at 20, 54 at 40, 60 from level 57.
   It rises with every metre, not in steps. Gaps are laid out in seconds, not metres, so reaction time stays human
   however fast the ground moves. The database refuses runs above 66 m/s, so sprint and dash stay under that. */
export const START_V = 14,
  TOP_V = 66,
  MAX_V = 60,
  CLIMB = 26;
/* what one run adds on top, set when it starts (game/director.js and game/tickets.js)
   pact  the Storm pact ticket
   pace  a skilled player's extra speed
   warm  levels of speed gained over the first 300 m, so the start is always gentle but never drags
   lift  levels by which new hazards arrive early */
export const tune = { pact: 1, pace: 1, warm: 0, lift: 0 };
export const levelSpeed = (n) =>
  Math.min(MAX_V, (START_V + (TOP_V - START_V) * (1 - Math.exp(-(n - 1) / CLIMB))) * diff().v * SAVE.paceMul * tune.pact * tune.pace);
export const NATIVE = [
  ['tumble', 'drop', 'twister', 'mire'],
  ['spore', 'snap', 'mire'],
  ['shard', 'drop', 'geyser'],
  ['geyser', 'drop', 'geyser'],
  ['snap', 'geyser', 'drop', 'mire'],
  ['beam', 'beam', 'drop', 'shard'],
  ['twister', 'geyser', 'drop'],
  ['crab', 'wave', 'tentacle', 'twister', 'geyser'],
  ['mire', 'snap', 'swing', 'topple'],
  ['tumble', 'twister', 'mire', 'snap'],
  ['drop', 'boulder', 'topple', 'swing'],
  ['drop', 'tumble', 'twister', 'topple']
];
export const baseSpeed = (run) => {
  const r = Math.max(0, run);
  return levelSpeed(1 + r / LEVEL_LEN + tune.warm * Math.min(1, r / 300));
};
