import { TRAINING, TRAIN_COST, TRAIN_MAX } from '../data/souk.js';
import { profile } from '../player/profile.js';

/* training levels live among the profile's counters, so the online save already carries them */
export const train = (k) => Math.min(TRAIN_MAX, Math.floor((profile.data && profile.data.stats['up_' + k]) || 0));
export const trainCost = (k) => TRAIN_COST[train(k)];
export const trainKeys = TRAINING.map((t) => 'up_' + t.k);
