import { BAMBOO, CITADEL, HIGHLANDS, KINGDOM, PEAKS } from '../../data/biomes.js';
import { bareTree } from '../../render/flora.js';
import { bamboo } from './bamboo.js';
import * as bambooLand from './bamboo.js';
import * as citadel from './citadel.js';
import * as highlands from './highlands.js';
import * as kingdom from './kingdom.js';
import * as peaks from './peaks.js';

/* How the five outer realms are built. Every file gives the same five things:
   layers    what stands beside the trail, in the form world/nature.js describes
   obstacle  what stands on it: 'low' (jump, 0.72 m), 'block' (go round), 'over' (slide, clear up to 1.72 m)
   pillar    what topples, 3.9 m      drop  what falls from above      arch  the gate at the border */
export const REALM = { [HIGHLANDS]: highlands, [KINGDOM]: kingdom, [PEAKS]: peaks, [CITADEL]: citadel, [BAMBOO]: bambooLand };
/* trees that are photographed for the distance (world/nature.js) */
export const realmTrees = (tree) => ({
  bamboo: tree(bamboo(61, 15, 6), 17.5, 12),
  cane: tree(bamboo(62, 8.5, 7, { thin: 0.7, spread: 1.1 }), 10, 8),
  rime: tree(bareTree(63, 9, 0x6e7c90, 1), 9.4, 10)
});
