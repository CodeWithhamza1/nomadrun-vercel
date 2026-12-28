import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { $ } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { ICON, powerOf } from '../data/powers.js';
import { CHARMS, TICKETS, TRAINING, TRAIN_MAX } from '../data/souk.js';
import { charm } from '../game/charm.js';
import { quests } from '../game/quests.js';
import { tickets } from '../game/tickets.js';
import { train, trainCost } from '../game/train.js';
import { cloud } from '../player/cloud.js';
import { profile } from '../player/profile.js';
import { purchase } from './purchase.js';

const NOTE = {
  tickets: 'For your next run only.',
  training: 'Yours for good, for every hero.',
  charms: 'Collect coins to fill it, then double tap to use it.'
};

export const soukUi = {
  stall: 'tickets',
  souk() {
    const box = $('nrsw-souklist'),
      top = box.parentElement.scrollTop;
    box.textContent = '';
    $('nrsw-soukpurse').textContent = SAVE.coins.toLocaleString('en');
    $('nrsw-souknote').textContent = this.stall === 'charms' ? `${NOTE.charms} ${charm.need} coins fill it now.` : NOTE[this.stall];
    for (const b of document.querySelectorAll('[data-stall]')) b.setAttribute('aria-pressed', b.dataset.stall === this.stall);
    /* name, what it does, the line that says what tapping will do, whether it can be tapped, and the act itself */
    const item = ({ name, tip, line, can, on, act, pips, icon, col, cost }) => {
      const b = document.createElement('button'),
        put = (cls, text) => {
          const e = document.createElement('span');
          e.className = cls;
          e.textContent = text;
          b.append(e);
          return e;
        };
      b.className = 'nrsw-ware';
      b.dataset.on = !!on;
      b.disabled = !can;
      b.dataset.short = !!cost && SAVE.coins < cost;
      if (icon) {
        const i = put('nrsw-wareicon', '');
        i.innerHTML = `<svg viewBox="0 0 60 60" aria-hidden="true"><path d="${ICON[icon]}"/></svg>`;
        i.style.background = '#' + new THREE.Color(col).multiplyScalar(0.45).getHexString();
        b.classList.add('nrsw-wareiconed');
      }
      put('nrsw-warename', name);
      put('nrsw-waretip', tip);
      if (pips !== undefined) {
        const e = put('nrsw-warepips', '');
        e.setAttribute('aria-label', `Level ${pips} of ${TRAIN_MAX}`);
        for (let i = 0; i < TRAIN_MAX; i++) e.append(Object.assign(document.createElement('i'), { className: i < pips ? 'nrsw-pip' : '' }));
      }
      put('nrsw-wareline', line);
      const done = () => {
        if (act() === false) return;
        cloud.soon(2000);
        this.souk();
        this.menuLine();
      };
      b.addEventListener('click', () => {
        if (cost) return purchase.ask({ what: name, ware: true, about: tip, price: cost, have: SAVE.coins, unit: 'coins', pay: done });
        audio.play('tap');
        done();
      });
      box.append(b);
    };
    const N = (n) => n.toLocaleString('en'),
      price = (n) => (SAVE.coins >= n ? `Buy for ${N(n)} coins` : `${N(n)} coins, you have ${N(SAVE.coins)}`);
    if (this.stall === 'tickets')
      for (const t of TICKETS) {
        const has = tickets.has(t.k);
        item({
          ...t,
          on: has,
          can: !has,
          line: has ? 'Ready for your next run' : price(t.cost),
          act: () => tickets.buy(t.k)
        });
      }
    if (this.stall === 'training')
      for (const t of TRAINING) {
        const n = train(t.k),
          full = n >= TRAIN_MAX,
          cost = trainCost(t.k);
        item({
          ...t,
          pips: n,
          cost,
          on: full,
          can: !full,
          line: full ? 'Highest level' : price(cost),
          act: () => {
            if (SAVE.coins < cost) return false;
            SAVE.coins -= cost;
            profile.data.stats.spent += cost;
            profile.data.stats['up_' + t.k] = n + 1;
            persist();
            profile.save();
          }
        });
      }
    if (this.stall === 'charms')
      for (const c of CHARMS) {
        const q = powerOf(c.k),
          open = quests.total >= c.need,
          worn = charm.kind === c.k;
        item({
          name: q.name,
          tip: q.tip,
          icon: c.k,
          col: q.col,
          on: worn,
          can: open && !worn,
          line: worn ? 'Using this one' : open ? 'Use this one' : `Opens after ${c.need} missions, you have ${quests.total}`,
          act: () => {
            SAVE.charm = c.k;
            persist();
          }
        });
      }
    box.parentElement.scrollTop = top;
  }
};
