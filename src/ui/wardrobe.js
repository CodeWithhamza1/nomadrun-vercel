import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { RELIC_COST } from '../core/constants.js';
import { $ } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { BIOMES } from '../data/biomes.js';
import { SKINS } from '../data/cloaks.js';
import { HEROES, OUTFITS } from '../data/heroes.js';
import { streak } from '../game/streak.js';
import { cloud } from '../player/cloud.js';
import { profile } from '../player/profile.js';
import { stage } from '../render/stage.js';
import { cloakPicture } from '../render/textures.js';
import { purchase } from './purchase.js';

const KIND = {
  heroes: { list: HEROES, own: 'heroes', cur: 'hero' },
  cloaks: { list: SKINS, own: 'unlocked', cur: 'skin' },
  outfits: { list: OUTFITS, own: 'outfits', cur: 'outfit' }
};
const N = (n) => n.toLocaleString('en');
const hex = (n) => '#' + new THREE.Color(n).getHexString();
/* small pictures of the cloaks: painted once, two for every picture on the screen, so that opening the list never stops the game */
const pictures = [];
let painting = 0;
function paint() {
  painting = 0;
  let n = 0;
  for (const e of document.querySelectorAll('.nrsw-swatch[data-cloak]:empty')) {
    const i = +e.dataset.cloak;
    if (!pictures[i]) {
      if (n++ > 1) break;
      pictures[i] = cloakPicture(SKINS[i], 0.2);
      pictures[i].className = 'nrsw-cloakpic';
    }
    e.append(pictures[i]);
  }
  if (n > 1) painting = requestAnimationFrame(paint);
}

export const wardrobeUi = {
  /* wardrobe: heroes, cloaks, outfits; the menu runner is the live preview */
  wear: 'heroes',
  wardrobe() {
    const W = KIND[this.wear],
      box = $('nrsw-cloaklist');
    for (const b of document.querySelectorAll('[data-wear]')) b.setAttribute('aria-pressed', b.dataset.wear === this.wear);
    stage.viewBack = this.wear === 'cloaks' ? 1 : 0;
    /* the rows are made once for each tab; after a purchase only their words change */
    if (box.dataset.tab !== this.wear) {
      box.dataset.tab = this.wear;
      box.replaceChildren(...W.list.map((k, i) => this.wardRow(k, i)));
      box.parentElement.scrollTop = 0;
      if (this.wear === 'cloaks' && !painting) painting = requestAnimationFrame(paint);
    }
    this.wardLines();
  },
  wardRow(k, i) {
    const b = document.createElement('button'),
      put = (cls, text) => {
        const e = document.createElement('span');
        e.className = cls;
        if (text) e.textContent = text;
        b.append(e);
        return e;
      };
    b.className = 'nrsw-cloak';
    const sw = put('nrsw-swatch');
    if (this.wear === 'cloaks') {
      sw.dataset.cloak = i;
      sw.style.background = k.base;
    }
    put('nrsw-cloakname', k.role ? `${k.name}, ${k.role}` : k.name);
    if (k.power) {
      put('nrsw-power', k.power);
      b.classList.add('nrsw-herorow');
    }
    put('nrsw-cloakcost');
    b.addEventListener('click', () => this.choose(this.wear, i));
    return b;
  },
  /* what a thing costs, and in what */
  tag(wear, i) {
    const k = KIND[wear].list[i];
    if (wear === 'cloaks' && k.shard >= 0)
      return {
        price: RELIC_COST,
        have: SAVE.shards[k.shard] || 0,
        unit: BIOMES[k.shard].shard.toLowerCase() + 's',
        from: BIOMES[k.shard].name
      };
    return { price: k.cost || 0, have: SAVE.coins, unit: 'coins' };
  },
  wardLines() {
    const W = KIND[this.wear];
    $('nrsw-purse').textContent = N(SAVE.coins);
    [...$('nrsw-cloaklist').children].forEach((b, i) => {
      const k = W.list[i],
        own = SAVE[W.own].includes(i),
        worn = SAVE[W.cur] === i,
        q = this.tag(this.wear, i),
        hero = this.wear === 'heroes';
      b.dataset.worn = worn;
      b.dataset.short = !own && (k.streak ? true : q.have < q.price);
      if (this.wear !== 'cloaks') {
        const f = k.fit || HEROES[SAVE.hero].fit;
        b.firstChild.style.background = `linear-gradient(${hex(f[1])} 24%, ${hex(f[0])} 24% 58%, ${hex(f[3])} 58% 68%, ${hex(f[2])} 68%)`;
      }
      b.lastChild.textContent = worn
        ? hero
          ? 'Running now'
          : 'Wearing'
        : own
          ? hero
            ? 'Choose'
            : 'Wear'
          : k.streak
            ? `Gift for a ${k.streak}-day streak, your best is ${streak.best}`
            : q.have >= q.price
              ? `Buy for ${N(q.price)} ${q.unit}`
              : `${N(q.price)} ${q.unit}, you have ${N(q.have)}`;
    });
  },
  choose(wear, i) {
    const W = KIND[wear],
      k = W.list[i];
    if (SAVE[W.own].includes(i)) {
      audio.play('tap');
      if (SAVE[W.cur] !== i) this.putOn(W, i);
      return;
    }
    if (k.streak) {
      const n = streak.days;
      purchase.tell({
        title: k.name,
        text: `This cloak is not for sale. Finish the streak challenge ${k.streak} days in a row and it is yours. You are at ${n} ${n === 1 ? 'day' : 'days'}.`,
        yes: ['See the streak', () => this.openSheet('quests')]
      });
      return;
    }
    /* he tries it on while the question is open. In a paused run or on the results there is no preview to look at */
    const q = this.tag(wear, i),
      menu = this.sheet && this.sheet.dataset.preview === 'true';
    if (menu) stage.nomad.wearing({ skin: SAVE.skin, hero: SAVE.hero, outfit: SAVE.outfit, [W.cur]: i });
    purchase.ask({
      ...q,
      what: k.name,
      ware: wear !== 'heroes',
      about: k.power || (k.role ? k.role : ''),
      undo: () => stage.nomad.wearing(SAVE),
      pay: () => {
        if (SAVE[W.own].includes(i)) return;
        if (q.unit === 'coins') {
          SAVE.coins -= q.price;
          profile.data.stats.spent += q.price;
        } else SAVE.shards[k.shard] -= q.price;
        SAVE[W.own].push(i);
        profile.award();
        this.putOn(W, i);
        profile.save();
      }
    });
  },
  putOn(W, i) {
    SAVE[W.cur] = i;
    persist();
    cloud.soon(2000);
    stage.nomad.wearing(SAVE);
    this.wardLines();
  }
};
