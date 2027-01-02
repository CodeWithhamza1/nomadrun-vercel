import * as THREE from 'three';
import { $ } from '../core/helpers.js';
import { ARTEFACTS, COLLECTION } from '../data/artefacts.js';
import { BIOMES } from '../data/biomes.js';
import { ARMS, COBRA } from '../data/cobra.js';
import { COMBOS, FEARS } from '../data/combos.js';
import { GEM_LANDS } from '../data/economy.js';
import { JINN } from '../data/jinn.js';
import { ICON, POWERS, powerOf } from '../data/powers.js';
import { TITANS } from '../data/titans.js';
import { hoard } from '../game/hoard.js';
import { profile } from '../player/profile.js';

const NOTE = {
  powers: 'Pick up a power, then tap it to use it. Two of the same kind share one slot.',
  combos: 'Use these two powers within a few seconds of each other, in any order.',
  artefacts: 'One in every land. Look in iron chests and solve riddles to find them. Collect more to unlock rewards.',
  jinn: "The names and traits of the jinn come from the sources listed. The texts say they are made of smokeless fire and stay unseen, and do not describe their faces, so how they look here is the artist's imagination."
};
const dark = (c) => '#' + new THREE.Color(c).multiplyScalar(0.45).getHexString();
const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text === undefined ? '' : text });
const badge = (k) => {
  const i = el('span', 'nrsw-wareicon');
  i.innerHTML = `<svg viewBox="0 0 60 60" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
  i.style.background = dark(powerOf(k).col);
  return i;
};
/* one entry: icons, a name, what it does, a last line */
function entry(icons, name, tip, line, dim) {
  const d = el('article', 'nrsw-lore'),
    set = el('span', 'nrsw-loreicons');
  d.dataset.dim = !!dim;
  set.append(...icons.map(badge));
  const t = el('div', '');
  t.append(el('h3', '', name), el('p', '', tip));
  if (line) t.append(el('small', '', line));
  if (icons.length) d.append(set);
  d.append(t);
  return d;
}

export const codexUi = {
  page: 'powers',
  codex() {
    const box = $('nrsw-jinnlist'),
      used = profile.data.maps.powers;
    box.textContent = '';
    for (const b of document.querySelectorAll('[data-page]')) b.setAttribute('aria-pressed', b.dataset.page === this.page);
    if (this.shown !== this.page) $('nrsw-codexscroll').scrollTop = 0;
    this.shown = this.page;
    $('nrsw-codexnote').textContent = NOTE[this.page];
    if (this.page === 'powers')
      for (const q of POWERS) {
        const own = q.only ? 'Only one hero finds this' : q.home ? 'Mostly in ' + q.home.map((b) => BIOMES[b].name).join(', ') : '';
        box.append(entry([q.k], q.name, q.tip + (q.sec ? `, ${q.sec} s` : ''), own));
      }
    /* the three that only count against the King Cobra */
    if (this.page === 'powers')
      for (const q of ARMS) {
        const e = entry(['magnet'], q.name, q.tip, 'On the road just before the Deep Jungle. Works by itself.');
        e.querySelector('path').setAttribute('d', q.icon);
        e.querySelector('.nrsw-wareicon').style.background = dark(q.col);
        box.append(e);
      }
    if (this.page === 'combos')
      for (const c of COMBOS) {
        const n = used[c.k];
        box.append(entry(c.of, n ? c.name : 'Not found yet', n ? c.tip : c.of.map((k) => powerOf(k).name).join(' with '), '', !n));
      }
    if (this.page === 'artefacts') {
      box.append(
        entry(
          [],
          'Diamonds',
          'They let you continue after a fall. Rare, and only in these lands.',
          GEM_LANDS.map((b) => BIOMES[b].name).join(', ')
        )
      );
      const n = hoard.count;
      for (const [need, what] of COLLECTION)
        box.append(entry([], `Collect ${need} treasures`, what, n >= need ? 'Unlocked' : `${n} of ${need}`, n < need));
      for (const a of ARTEFACTS) {
        const has = hoard.has(a.land);
        box.append(entry([], has ? a.name : 'Not found yet', has ? a.about : `Somewhere in ${BIOMES[a.land].name}`, '', !has));
      }
    }
    if (this.page === 'jinn') {
      const n = profile.data.maps.beaten.cobra,
        d = el('article', 'nrsw-jinn');
      d.style.borderColor = '#' + new THREE.Color(COBRA.hot).getHexString();
      d.append(
        el('h3', '', COBRA.name),
        el('p', '', COBRA.about),
        el('p', '', COBRA.loud),
        el('p', 'nrsw-jinnref', n ? `Defeated ${n} ${n === 1 ? 'time' : 'times'}. It sleeps now.` : 'Not defeated yet. It will be waiting.')
      );
      box.append(d);
      /* the monsters of the outer realms: a name and a land, and the rest once they have been met */
      for (const t of TITANS) {
        const met = profile.data.maps.met[t.id],
          won = profile.data.maps.beaten[t.id],
          d = el('article', 'nrsw-jinn'),
          h = el('h3', '', t.name + ' '),
          a = el('span', '', t.ar);
        d.style.borderColor = '#' + new THREE.Color(t.hot).getHexString();
        a.lang = 'ar';
        h.append(a);
        d.append(
          h,
          el('p', '', met ? t.about : `Lives in the ${BIOMES[t.land].name}. Seldom seen, and never twice in one run.`),
          el('p', 'nrsw-jinnref', won ? `Defeated ${won} ${won === 1 ? 'time' : 'times'}` : met ? 'Met, not defeated yet' : 'Not met yet')
        );
        box.append(d);
      }
      for (const j of JINN) {
        const d = el('article', 'nrsw-jinn'),
          h = el('h3', '', j.name + ' '),
          a = el('span', '', j.ar),
          f = el('p', 'nrsw-fear');
        d.style.borderColor = '#' + new THREE.Color(j.hot).getHexString();
        a.lang = 'ar';
        h.append(a);
        f.append(badge(FEARS[j.id]), `Fears: ${powerOf(FEARS[j.id]).name}`);
        d.append(h, f, el('p', '', j.about), el('p', 'nrsw-jinnref', j.ref));
        box.append(d);
      }
    }
  }
};
