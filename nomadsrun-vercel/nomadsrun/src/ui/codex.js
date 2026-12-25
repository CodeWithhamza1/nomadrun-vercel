import * as THREE from 'three';
import { $ } from '../core/helpers.js';
import { ARTEFACTS, COLLECTION } from '../data/artefacts.js';
import { BIOMES } from '../data/biomes.js';
import { COMBOS, FEARS } from '../data/combos.js';
import { JINN } from '../data/jinn.js';
import { ICON, POWERS, powerOf } from '../data/powers.js';
import { hoard } from '../game/hoard.js';
import { profile } from '../player/profile.js';

const NOTE = {
  powers: 'A power waits in your satchel until you tap it. Two of a kind share a pocket.',
  combos: 'Use two powers within a few seconds of each other, in either order.',
  artefacts: 'One in every land, behind iron doors and at the end of riddles.',
  jinn: "Names and traits come from the sources listed. The texts say jinn are made of smokeless fire and stay unseen, and do not describe their faces, so how they look here is the artist's imagination."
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
    $('nrsw-codexnote').textContent = NOTE[this.page];
    if (this.page === 'powers')
      for (const q of POWERS) {
        const own = q.only ? 'Only one hero finds this' : q.home ? 'Mostly in ' + q.home.map((b) => BIOMES[b].name).join(', ') : '';
        box.append(entry([q.k], q.name, q.tip + (q.sec ? `, ${q.sec} s` : ''), own));
      }
    if (this.page === 'combos')
      for (const c of COMBOS) {
        const n = used[c.k];
        box.append(entry(c.of, n ? c.name : 'Not found yet', n ? c.tip : c.of.map((k) => powerOf(k).name).join(' with '), '', !n));
      }
    if (this.page === 'artefacts') {
      const n = hoard.count;
      for (const [need, what] of COLLECTION)
        box.append(entry([], `${need} artefacts`, what, n >= need ? 'Opened' : `${n} of ${need}`, n < need));
      for (const a of ARTEFACTS) {
        const has = hoard.has(a.land);
        box.append(entry([], has ? a.name : 'Still lost', has ? a.about : `Somewhere in ${BIOMES[a.land].name}`, '', !has));
      }
    }
    if (this.page === 'jinn')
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
};
