import { BIOME_LEN } from '../core/constants.js';
import { rand } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { JUNGLE } from '../data/biomes.js';
import { TITANS, titanIn } from '../data/titans.js';
import { profile } from '../player/profile.js';
import { G } from './self.js';

/* Who is met on a run, settled before it starts.

   The King Cobra lives in the Deep Jungle, the jungle is only ever entered from the Deodar Forest, and most runs pass it by.
   Each of the five monsters lives in one land of its own. At most two of them turn up in a run, never in lands close to one
   another, never near the jungle, and after the first journey through all the lands the road stays free of them.

   Runs that got far without meeting anything make the next meeting a little likelier, so that nobody waits for ever. */
const CHANCE = { snake: [0.5, 0.3], titan: [0.75, 0.42] }, // never met before, met before
  PITY = 0.12,
  MOST = 2,
  APART = 4; // lands between two meetings
export const omens = {
  /* does the way of the next run lead into the jungle? */
  snake() {
    const met = profile.data.maps.met.cobra || 0;
    return Math.random() < Math.min(0.85, CHANCE.snake[met ? 1 : 0] + PITY * (SAVE.omen.s || 0));
  },
  /* the monsters along this way: [{ id, at }], at = metres into the run */
  titans(order) {
    const met = profile.data.maps.met,
      never = !TITANS.some((t) => met[t.id]),
      p = Math.min(0.9, CHANCE.titan[never ? 0 : 1] + PITY * (SAVE.omen.t || 0)),
      list = [],
      taken = order.flatMap((b, i) => (b === JUNGLE ? [i] : []));
    order.forEach((b, i) => {
      const t = titanIn(b);
      if (!t || !i || list.length >= MOST || taken.some((k) => Math.abs(k - i) < APART)) return;
      if (Math.random() > p * (met[t.id] ? 0.85 : 1)) return;
      taken.push(i);
      list.push({ id: t.id, n: i, at: i * BIOME_LEN + rand(110, 230) });
    });
    return list;
  },
  /* a run is over: was there anything? */
  close() {
    if (G.run < 1400 || !SAVE.jinn) return;
    const o = SAVE.omen,
      far = Math.floor(G.run / BIOME_LEN);
    o.s = G.metSnake ? 0 : Math.min(5, (o.s || 0) + 1);
    o.t = G.metTitan ? 0 : far >= 2 ? Math.min(5, (o.t || 0) + 1) : o.t || 0;
    persist();
  }
};
