import { audio } from '../audio/audio.js';
import { BIOME_LEN } from '../core/constants.js';
import { biomeAt, realm } from '../data/biomes.js';
import { PAY } from '../data/economy.js';
import { coins } from './powerups.js';
import { quests } from './quests.js';
import { G } from './self.js';
import { ui } from '../ui/ui.js';

/* Each outer realm asks one thing of the runner while he is there, and has five tokens lying behind its dangers. Both start
   over with every visit: nothing here is kept but the coins (data/realms.js: errand, token). */
const ALL = 5;
export const errands = {
  n: -1, // which land of the run this belongs to
  land: null,
  have: 0,
  done: false,
  found: 0,
  laid: 0,
  reset() {
    this.n = -1;
    this.land = null;
    this.laidIn = -1;
    this.laid = this.found = this.have = 0;
  },
  /* the spawner asks: shall one of them lie here? They are spread over the whole land */
  wants(run) {
    if (!realm(biomeAt(run))) return false;
    const n = Math.floor(run / BIOME_LEN),
      into = run - n * BIOME_LEN;
    if (this.laidIn !== n) {
      this.laidIn = n;
      this.laid = 0;
    }
    if (this.laid >= ALL || into < 70 + this.laid * 112) return false;
    this.laid++;
    return true;
  },
  update() {
    const n = Math.floor(G.run / BIOME_LEN);
    if (n === this.n || G.run < 0 || G.run - n * BIOME_LEN < 40) return;
    this.n = n;
    this.land = realm(biomeAt(G.run)) || null;
    this.have = this.found = 0;
    this.done = false;
    if (this.land) ui.toast(`${this.land.look.name}\n${this.land.errand.text}`, 'relic');
  },
  /* a danger of this kind is behind him and has not touched him */
  past(type) {
    const L = this.land;
    if (type !== 'block' && type !== 'low' && type !== 'over') quests.count('tr_' + type);
    if (!L || this.done || L.errand.key !== type || biomeAt(G.run) !== biomeAt(this.n * BIOME_LEN + 1)) return;
    this.have++;
    if (this.have < L.errand.need) return void ui.toast(`${L.errand.text}\n${this.have} of ${L.errand.need}`, 'near');
    this.done = true;
    quests.count('errand');
    G.score += 600;
    coins.add(PAY.errand);
    audio.play('relic');
    ui.toast(`${L.errand.text}\ndone  +${PAY.errand} coins`, 'relic');
  },
  token() {
    const T = (this.land || realm(biomeAt(G.run)) || {}).token;
    if (!T) return;
    this.found++;
    quests.count('token');
    G.score += 150;
    coins.add(2);
    audio.play('relic', 0, { rate: 0.94 + this.found * 0.05, vol: 0.7 });
    if (this.found < ALL) return void ui.toast(`${T.one}\n${this.found} of ${ALL}`, 'relic');
    quests.count('tokens');
    G.score += 1000;
    coins.add(PAY.tokens);
    audio.play('treasure', 0, { delay: 0.3 });
    ui.toast(`All five ${T.many}\n+${PAY.tokens} coins`, 'relic');
  }
};
