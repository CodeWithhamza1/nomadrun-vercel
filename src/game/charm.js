import { audio } from '../audio/audio.js';
import { SAVE } from '../core/save.js';
import { CHARMS, CHARM_COINS } from '../data/souk.js';
import { satchel } from './satchel.js';
import { quests } from './quests.js';
import { p, state } from './state.js';
import { train } from './train.js';
import { profile } from '../player/profile.js';
import { ui } from '../ui/ui.js';

/* The talisman: coins picked up on the road charge it, and a double tap lets it go. */
export const charm = {
  have: 0,
  get kind() {
    const c = CHARMS.find((q) => q.k === SAVE.charm);
    return c && quests.total >= c.need ? c.k : 'shield';
  },
  get need() {
    return Math.round(CHARM_COINS * (1 - 0.08 * train('charge')));
  },
  get ready() {
    return this.have >= this.need;
  },
  reset() {
    this.have = 0;
  },
  add(n) {
    const was = this.ready;
    this.have = Math.min(this.need, this.have + n);
    if (!was && this.ready) audio.play('ready');
  },
  use() {
    if (state !== 'playing' || !this.ready || p.ride) return false;
    this.have = 0;
    satchel.fire(this.kind);
    quests.mark('power');
    profile.add('charm');
    ui.flash();
    return true;
  }
};
