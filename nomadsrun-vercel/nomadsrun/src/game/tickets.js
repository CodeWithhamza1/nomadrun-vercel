import { SAVE, persist } from '../core/save.js';
import { TICKETS } from '../data/souk.js';
import { tune } from '../data/levels.js';
import { powers } from './powerups.js';
import { G } from './state.js';
import { profile } from '../player/profile.js';
import { ui } from '../ui/ui.js';

/* bought in the Souk, used up by the next run */
export const tickets = {
  has: (k) => SAVE.tickets[k] === true,
  buy(k) {
    const t = TICKETS.find((q) => q.k === k);
    if (!t || this.has(k) || SAVE.coins < t.cost) return false;
    SAVE.coins -= t.cost;
    profile.data.stats.spent += t.cost;
    SAVE.tickets[k] = true;
    persist();
    profile.save();
    return true;
  },
  use() {
    const used = TICKETS.filter((t) => this.has(t.k));
    G.pact = this.has('pact');
    tune.pact = G.pact ? 1.2 : 1;
    if (!used.length) return;
    if (this.has('mirage')) powers.fire('mirage');
    if (this.has('start')) powers.fire('rush');
    SAVE.tickets = {};
    persist();
    ui.toast(used.map((t) => t.name).join('\n'), 'power');
  }
};
