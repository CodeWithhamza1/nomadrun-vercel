import { audio } from '../audio/audio.js';
import { ARTEFACTS, COLLECTION } from '../data/artefacts.js';
import { KEYS_MAX, PAY } from '../data/economy.js';
import { biomeAt } from '../data/biomes.js';
import { coins } from './powerups.js';
import { quests } from './quests.js';
import { satchel } from './satchel.js';
import { G } from './state.js';
import { profile } from '../player/profile.js';
import { ui } from '../ui/ui.js';

/* Things that are kept between runs: keys and artefacts. Both live among the profile's counters, so they follow the account. */
const total = (k) => (profile.data.stats[k] || 0) + (profile.run ? profile.run.s[k] || 0 : 0);
export const hoard = {
  get keys() {
    return Math.max(0, Math.min(KEYS_MAX, total('key_got') - total('key_used')));
  },
  has: (land) => (profile.data.maps.powers['art_' + land] || 0) > 0,
  get count() {
    return ARTEFACTS.filter((a) => this.has(a.land)).length;
  },
  /* what the collection has opened so far: opened(0) is the third pocket, and so on */
  opened(i) {
    return this.count >= COLLECTION[i][0];
  },
  key() {
    if (this.keys >= KEYS_MAX) {
      coins.add(PAY.crossing, 'Key ring full');
      return;
    }
    profile.add('key_got');
    audio.play('relic');
    ui.toast(`Key found\n${this.keys} of ${KEYS_MAX}`, 'relic');
  },
  spend() {
    if (!this.keys) return false;
    profile.add('key_used');
    return true;
  },
  /* the artefact of this land, or false when it is already on the shelf */
  artefact(land) {
    const a = ARTEFACTS[land];
    if (!a || this.has(land)) return false;
    profile.data.maps.powers[a.k] = 1;
    profile.write();
    const step = COLLECTION.find((c) => c[0] === this.count);
    ui.toast(`${a.name}\n${step ? step[1] : `Artefact ${this.count} of ${ARTEFACTS.length}`}`, 'relic');
    return true;
  },
  /* wood is left by the road for anyone; iron needs a key and is where the real treasure is */
  open(iron, land = biomeAt(G.run)) {
    profile.add('chest');
    audio.play('relic');
    const r = Math.random();
    if (iron) {
      coins.add(PAY.iron(G.level));
      if (r < 0.3 && this.artefact(land)) return;
      satchel.take(satchel.roll(), true);
      G.score += 500;
      ui.toast(`Iron chest\n+${PAY.iron(G.level)} coins and a power`, 'relic');
      return;
    }
    if (r < 0.62) coins.add(PAY.wood(G.level), 'Chest');
    else if (r < 0.74 && this.keys < KEYS_MAX) this.key();
    else satchel.take(satchel.roll());
  },
  locked() {
    audio.play('thud', 0, { vol: 0.8, rate: 1.5 });
    ui.toast('Locked\nIt needs a key', 'warn');
  },
  riddle() {
    profile.add('riddle');
    quests.wait = 0;
    G.score += 1000;
    coins.add(PAY.riddle);
    const land = biomeAt(G.run);
    if (!(Math.random() < 0.35 && this.artefact(land))) this.key();
  }
};
