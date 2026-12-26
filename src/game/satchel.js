import { audio } from '../audio/audio.js';
import { pick } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { biomeAt } from '../data/biomes.js';
import { COMBOS, COMBO_WINDOW, FEARS, comboOf } from '../data/combos.js';
import { hero } from '../data/heroes.js';
import { POWERS, powerOf } from '../data/powers.js';
import { hoard } from './hoard.js';
import { warden } from './jinn.js';
import { blade } from './khanjar.js';
import { powers } from './powerups.js';
import { quests } from './quests.js';
import { G, p, state } from './state.js';
import { profile } from '../player/profile.js';
import { stage } from '../render/stage.js';
import { ui } from '../ui/ui.js';

/* The satchel. A power that is picked up goes into a pocket and waits there until it is used. There are two pockets (a third
   for a good collection of artefacts), two of the same kind share one, and what does not fit stays in the hand for a few
   seconds: use it now, swap it for something in a pocket, or let it go. */
export const HAND_TIME = 4.5,
  STACK = 2,
  REST = 1.1; // seconds between two uses

export const satchel = {
  slots: [],
  hand: null,
  rest: 0,
  recent: [], // [name, seconds ago]
  v: 0, // goes up with every change, so the buttons know when to redraw
  get size() {
    return (hoard.opened(0) ? 3 : 2) + (hero().pocket || 0);
  },
  reset() {
    this.slots = [];
    this.recent = [];
    this.hand = null;
    this.rest = 0;
    this.v++;
    /* the lampbearer never sets out with an empty satchel */
    if (hero().pocket) this.slots.push({ k: pick(['shield', 'slow', 'horn', 'gust', 'feather']), n: 1 });
  },
  /* a land favours its own powers */
  roll() {
    const land = biomeAt(G.run),
      w = (q) => q.w * (q.home ? (q.home.includes(land) ? 3.4 : 0.35) : 1),
      c = POWERS.filter((q) => q.k !== this.last && (!q.only || hero().own === q.k) && !(q.k === 'fire' && !SAVE.jinn));
    let r = Math.random() * c.reduce((a, q) => a + w(q), 0);
    for (const q of c) if ((r -= w(q)) <= 0) return (this.last = q.k);
    return (this.last = 'magnet');
  },
  take(k, quiet) {
    const q = powerOf(k);
    audio.play('power');
    stage.fx.burst(p.x, p.y + 1.2, 0, SAVE.focus ? 6 : 16, q.col, 3, 0.08, 0.5, 0);
    profile.add('power');
    quests.mark('power');
    /* a chest is opened, not carried; and whoever prefers it can have everything used on the spot */
    if (k === 'chest' || SAVE.autoPower) {
      if (k !== 'chest' && !quiet) ui.toast(q.name + '\n' + q.tip, 'power');
      return this.fire(k);
    }
    const same = this.slots.find((s) => s.k === k && s.n < STACK);
    if (same) same.n++;
    else if (this.slots.length < this.size) this.slots.push({ k, n: 1 });
    else {
      this.hand = { k, left: HAND_TIME };
      ui.teach('swap');
    }
    this.v++;
    if (!quiet) ui.toast(q.name + '\n' + q.tip, 'power');
    if (!this.hand) ui.teach('satchel');
  },
  ready(k) {
    return state === 'playing' && this.rest <= 0 && !p.ride && !(powers.on(k) && powers.live[k] > 1);
  },
  refuse() {
    audio.play('thud', 0, { vol: 0.4, rate: 2 });
  },
  use(i) {
    const s = this.slots[i];
    if (!s) return false;
    /* something is waiting in the hand: a tap on a pocket swaps the two */
    if (this.hand) {
      this.slots[i] = { k: this.hand.k, n: 1 };
      this.hand = null;
      this.v++;
      audio.play('tap');
      return true;
    }
    if (!this.ready(s.k)) return this.refuse();
    if (!--s.n) this.slots.splice(i, 1);
    this.v++;
    this.fire(s.k);
    return true;
  },
  useHand() {
    const h = this.hand;
    if (!h) return false;
    if (!this.ready(h.k)) return this.refuse();
    this.hand = null;
    this.v++;
    this.fire(h.k);
    return true;
  },
  /* every use of a power ends up here, talisman included */
  fire(k) {
    this.rest = REST;
    profile.tally('powers', k);
    powers.fire(k);
    ui.flash();
    if (blade.fighting() && FEARS[warden.kind.id] === k) warden.dread(k);
    const other = [...Object.keys(powers.live).filter((q) => powers.on(q)), ...this.recent.map((r) => r[0])].find((q) => comboOf(q, k));
    if (other) this.combine(comboOf(other, k));
    this.recent.push([k, 0]);
  },
  combine(c) {
    const fresh = !((profile.data.maps.powers[c.k] || 0) + (profile.run.m.powers[c.k] || 0));
    profile.tally('powers', c.k);
    this.recent = [];
    powers.combo(c.k);
    G.score += fresh ? 1500 : 400;
    audio.play('horn', 0, { vol: 0.6, rate: 1.5 });
    audio.play('relic');
    stage.flash = Math.max(stage.flash, 0.5);
    ui.toast((fresh ? 'New combo: ' : '') + c.name + '\n' + c.tip, 'relic');
  },
  tick(dt) {
    this.rest = Math.max(0, this.rest - dt);
    for (const r of this.recent) r[1] += dt;
    if (this.recent.length && this.recent[0][1] > COMBO_WINDOW) this.recent.shift();
    if (this.hand && (this.hand.left -= dt) <= 0) {
      this.hand = null;
      this.v++;
      G.stamina = Math.min(100, G.stamina + 20);
    }
  }
};
export { COMBOS };
