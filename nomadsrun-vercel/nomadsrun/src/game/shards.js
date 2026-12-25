import { SAVE } from '../core/save.js';
import { BIOMES } from '../data/biomes.js';
import { coins } from './powerups.js';
import { G } from './state.js';
import { profile } from '../player/profile.js';
import { PAY } from '../data/economy.js';

/* Seven lands keep a purse of shards, which buys their cloak. The sea gives pearls instead, and a pearl is money. */
export const PEARL = PAY.pearl;
export function found(b) {
  if (b < SAVE.shards.length) SAVE.shards[b]++;
  else coins.add(PEARL);
  G.relics++;
  profile.add('relics');
  return b < SAVE.shards.length ? BIOMES[b].shard + '  +1' : BIOMES[b].shard + '  +' + PEARL + ' coins';
}
