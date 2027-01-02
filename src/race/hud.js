import * as THREE from 'three';
import { $, clamp } from '../core/helpers.js';
import { p } from '../game/state.js';
import { stage } from '../render/stage.js';
import { back } from '../ui/back.js';
import { bendAt } from '../world/path.js';
import { LENGTH } from './layouts.js';
import { mode } from './mode.js';

/* What is on the screen in a race, and nothing else: his place, a line with everyone on it, the time and his energy. The name of
   a part shows for a moment when it begins. */
export const ORDINAL = ['', '1st', '2nd', '3rd', '4th'];
export const stamp = (ms) => {
  const s = ms / 1000,
    m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, '0')}`;
};
const _v = new THREE.Vector3(),
  _b = { x: 0, y: 0 };
let cache = {};
const put = (id, prop, v) => {
  const k = id + prop;
  if (cache[k] === v) return;
  cache[k] = v;
  const e = $(id);
  if (prop === 'text') e.textContent = v;
  else if (prop[0] === '-') e.dataset[prop.slice(1)] = v;
  else e.style[prop] = v;
};
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const again = (e, cls) => {
  e.classList.remove(cls);
  void e.offsetWidth;
  e.classList.add(cls);
};

export const hud = {
  init() {
    $('nrrc-out').addEventListener('click', () => mode.on && this.ask());
    $('nrrc-row').append(...Array.from({ length: 10 }, () => el('i', '')));
  },
  ask() {
    if (!back.open) back.ask('race');
  },
  open(race) {
    cache = {};
    document.body.dataset.race = 'on';
    $('nrrc-hud').hidden = false;
    $('nrrc-end').dataset.on = false;
    $('nrrc-end').inert = true;
    $('nrrc-part').classList.remove('nrrc-show');
    this.row(0);
    /* one dot for each runner on the line, his own last so that it lies on top */
    const dot = (col, me) => {
      const d = el('i', me ? 'nrrc-dot nrrc-mine' : 'nrrc-dot');
      if (!me) d.style.background = col;
      return d;
    };
    this.dots = race.rivals.map((r) => dot(r.col));
    this.dot = dot('', true);
    this.done = el('b', 'nrrc-done');
    $('nrrc-line').replaceChildren(this.done, ...this.dots, this.dot);
    this.names = race.rivals.map((r) => {
      const n = el('span', 'nrrc-name', r.name);
      n.style.color = r.col;
      return n;
    });
    $('nrrc-names').replaceChildren(...this.names);
    if (this.title) this.part(this.title);
  },
  close() {
    delete document.body.dataset.race;
    $('nrrc-hud').hidden = true;
    $('nrrc-end').dataset.on = false;
    $('nrrc-end').inert = true;
    if (back.open === 'race') back.shut();
  },
  count(n) {
    const e = $('nrrc-count');
    e.textContent = n || 'Go';
    again(e, 'nrrc-pop');
  },
  part(q) {
    const e = $('nrrc-part'),
      [a, b] = e.children;
    a.textContent = q.name;
    b.textContent = q.tip;
    again(e, 'nrrc-show');
  },
  /* ten tokens in a row */
  row(n, full) {
    const e = $('nrrc-row');
    [...e.children].forEach((c, i) => (c.dataset.on = i < n));
    if (full) again(e, 'nrrc-full');
  },
  finish(ms) {
    put('nrrc-time', 'text', stamp(ms));
    this.count('Finish');
  },
  draw(race) {
    const m = race.me,
      R = race.rivals;
    if (race.phase === 'off') return;
    const run = Math.max(0, m.d),
      place = race.place();
    put('nrrc-place', 'text', race.phase === 'grid' ? '' : R.length ? ORDINAL[place] : '');
    put('nrrc-place', '-first', place === 1);
    if (race.phase === 'run') put('nrrc-time', 'text', stamp(Math.floor(m.t * 10) * 100).slice(0, -1));
    if (race.phase === 'grid') put('nrrc-time', 'text', '0:00.0');
    put('nrrc-fill', 'transform', `scaleX(${(m.energy / 100).toFixed(2)})`);
    put('nrrc-energy', '-use', m.sprinting);
    put('nrrc-energy', '-low', m.energy < 8);
    put('nrrc-energy', '-last', m.d > LENGTH - 260 && race.phase === 'run');
    /* the ten little lamps are there while tokens are */
    const next = race.road.tokens[m.n.token];
    put('nrrc-row', '-on', race.phase === 'run' && m.d < race.road.sprint && (m.row > 0 || (!!next && next.s - m.d < 24)));
    /* his own dot is where he is; the others keep their order, with the few metres between them drawn large enough to be seen */
    const mine = clamp((run / LENGTH) * 100, 0, 100),
      at = (d) => {
        const gap = d - run,
          room = Math.min(24, gap > 0 ? 100 - mine : mine);
        return (mine + room * Math.tanh(gap / 40)).toFixed(1) + '%';
      };
    this.dot.style.left = this.done.style.width = mine.toFixed(1) + '%';
    R.forEach((r, i) => {
      const d = this.dots[i],
        left = r.ms ? '100%' : at(r.d);
      if (d.was !== left) d.style.left = d.was = left;
      if (d.off !== r.left) d.dataset.off = d.off = r.left;
      /* his name over his head, while he is close enough to be known by it */
      const n = this.names[i],
        z = r.z,
        on = z < 1 && z > -70 && !r.left && race.phase !== 'off';
      r.mine = p.x;
      if (n.on !== on) n.dataset.on = n.on = on;
      if (!on) return;
      bendAt(-z, _b);
      _v.set(r.x + _b.x, r.y + 2.25 + _b.y, z).project(stage.camera);
      n.px = clamp((_v.x * 0.5 + 0.5) * stage.W, 46, stage.W - 46);
      n.py = (0.5 - _v.y * 0.5) * stage.H;
      /* two names in one place: one above the other */
      for (let k = 0; k < i; k++) {
        const o = this.names[k];
        if (o.on && Math.abs(o.px - n.px) < 84 && Math.abs(o.py - n.py) < 26) n.py = o.py - 26;
      }
      n.style.transform = `translate(${n.px.toFixed(1)}px, ${n.py.toFixed(1)}px) translate(-50%, -100%)`;
    });
  },
  /* the card at the end; the room fills it in as the others arrive */
  results() {
    if (this.onResults) this.onResults();
  },
  LENGTH
};
