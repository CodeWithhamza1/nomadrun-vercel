import * as THREE from 'three';
import { river } from '../world/rivers.js';
import { audio } from '../audio/audio.js';
import { BIOME_LEN, LANE, LEVEL_LEN, SETTLE } from '../core/constants.js';
import { clamp, damp, lerp, pick, rand, smooth } from '../core/helpers.js';
import { BIOMES, SEA, biomeAt, realm } from '../data/biomes.js';
import { hero } from '../data/heroes.js';
import { BEAT, LEVELS, NATIVE, REST, baseSpeed, levelOf, since, tune } from '../data/levels.js';
import { of } from '../data/realms.js';
import { debris } from './debris.js';
import { GEM_EVERY, GEM_LANDS } from '../data/economy.js';
import { errands } from './errands.js';
import { taken } from './foes.js';
import { finds } from './finds.js';
import { forks } from './forks.js';
import { coinMesh } from './gear-effects.js';
import {
  GEO,
  OBMAT,
  gate,
  gateGlow,
  give,
  hazardMesh,
  moteGlow,
  motesMesh,
  relicBeam,
  relicMesh,
  shatter,
  solid,
  take
} from './obstacles.js';
import { coinValue } from './coin-value.js';
import { pitMesh, shapePit, showPits } from './pits.js';
import { director } from './director.js';
import { riddle } from './riddle.js';
import { satchel } from './satchel.js';
import { G, p, state } from './state.js';
import { train } from './train.js';
import { TRAPS, crumble, trapNames } from './traps.js';
import { U, stage } from '../render/stage.js';
import { look } from '../world/look.js';
import { _e, _m, _q, _s, _v } from '../world/scenery.js';
import { gust } from '../world/world.js';

export const HIT = {
  low: [0.26, 0, 0.58],
  over: [0.3, 1.34, 2.3],
  block: [0.42, 0, 9],
  tumble: [0.45, 0, 1.0],
  spore: [0.7, 0.95, 2.6],
  shard: [0.4, 0, 9],
  geyser: [0.4, 0, 9],
  topple: [0.45, 0, 0.78],
  slider: [0.42, 0, 9],
  boulder: [0.75, 0, 9],
  swing: [0.5, 0.92, 9],
  drop: [0.5, 0, 9],
  beam: [0.2, 0, 9],
  twister: [0.6, 0, 3],
  snap: [0.4, 0, 1],
  spire: [0.42, 0, 9],
  pit: [0, 0, 0], // see fell() in rules.js
  ...Object.fromEntries(trapNames.map((k) => [k, TRAPS[k].hit]))
};
export const STAGGER = { tumble: 1, shard: 1, swing: 1, twister: 1, wave: 1 };
export const HW = {
  tumble: 0.6,
  spore: 0.95,
  shard: 0.8,
  geyser: 0.75,
  topple: 0.5,
  slider: 0.95,
  boulder: 0.95,
  swing: 0.62,
  drop: 0.8,
  beam: 3.9,
  twister: 0.75,
  snap: 0.9,
  spire: 0.95,
  ...Object.fromEntries(trapNames.map((k) => [k, TRAPS[k].hw]))
};
/* bronze, silver and gold differ in colour and in size, so they can be told apart far off and without colour */
const COIN_TINT = [null, new THREE.Color(0.86, 0.4, 0.17), new THREE.Color(0.95, 1.3, 2.4), new THREE.Color(1.5, 1.12, 0.62)],
  COIN_SIZE = [0, 0.98, 1.2, 1.5];
/* hazards whose place in a land's own list stands for a whole pattern (see row()) */
const WHOLE = {
    press: 'press',
    rotor: 'rotor',
    spike: 'spikes',
    topple: 'topple',
    fissure: 'crumble',
    avalanche: 1,
    bolt: 1,
    gale: 1,
    swoop: 1,
    darts: 1,
    timber: 1,
    pounce: 1,
    flood: 1
  },
  ALONE = ['mire', 'wave', 'tentacle', ...Object.keys(WHOLE)];
/* what stands on the road by its own weight rocks when it is struck, and settles again */
const LOOSE = { low: 1, over: 1, block: 1, spire: 1 };
export function knock(o, side, k, ahead = 0) {
  if (!LOOSE[o.type]) return;
  o.wz = (o.wz || 0) - side * k * (o.type === 'block' ? 2.6 : 1.7);
  o.wx = (o.wx || 0) - ahead * k * 2.2;
}
export const track = {
  obs: [],
  motes: [],
  relic: null,
  next: 0,
  relicAt: 0,
  clear(start) {
    this.obs.forEach((o) => give(o.mesh));
    this.obs.length = 0;
    this.motes.length = 0;
    this.ride = null;
    this.zone = null;
    this.rideAt = start + rand(850, 1150);
    this.relic = null;
    this.item = null;
    this.itemAt = start + rand(60, 120);
    this.next = start;
    this.relicAt = start + rand(220, 380);
    this.last = '';
    this.own = '';
    this.seen = {};
    this.counter = '';
    this.chestAt = start + rand(420, 620);
    this.keyAt = start + rand(700, 1100);
    this.gemAt = start + rand(260, 620);
    this.riddleAt = start + rand(1000, 1500);
    finds.clear();
    forks.reset(start);
    riddle.clear();
  },
  add(b, type, lane, s, wide) {
    const hz = type in HW,
      shared = [
        'tumble',
        'spore',
        'shard',
        'beam',
        'twister',
        'snap',
        'log',
        'mire',
        'tentacle',
        'wave',
        'avalanche',
        'bolt',
        'gale',
        'swoop',
        'darts',
        'timber',
        'pounce',
        'flood'
      ].includes(type),
      key = hz ? (shared ? '' : b) + type + '*' : b + type + (wide ? 1 : 0),
      mesh = take(key, type === 'pit' ? () => pitMesh(b, OBMAT.soft) : hz ? () => hazardMesh(type, b) : solid(GEO[key], OBMAT[b]));
    const x = wide || ['beam', 'log', 'rotor', 'wave', 'gale', 'darts', 'timber', 'pounce', 'flood'].includes(type) ? 0 : (lane - 1) * LANE,
      o = {
        b,
        type,
        s,
        x,
        bx: x,
        hw: hz ? HW[type] : wide ? 3.9 : 0.95,
        mesh,
        t: rand(6),
        hit: false,
        passed: false,
        live: type !== 'geyser',
        y: 0,
        vy: 0,
        vx: 0,
        w: 0,
        a: 0,
        near: 0,
        dir: Math.random() < 0.5 ? -1 : 1,
        roll: 0,
        lane
      };
    if (type === 'block') mesh.rotation.y = rand(-0.4, 0.4);
    if (type === 'low' || type === 'over') mesh.rotation.y = 0;
    if (LOOSE[type]) mesh.rotation.x = mesh.rotation.z = 0;
    if (type === 'tumble') {
      o.vx = o.dir * rand(2.6, 3.8);
      o.y = 0.7;
    }
    if (type === 'shard') o.vx = o.dir * rand(1.7, 2.6);
    if (type === 'topple') {
      o.dir = lane === 0 ? 1 : -1;
    }
    if (type === 'boulder') o.y = 1;
    if (type === 'swing') {
      o.a = o.dir * 0.78;
    }
    if (type === 'twister') o.vx = o.dir * rand(1.6, 2.4);
    if (type === 'drop') {
      o.y = 15;
      o.live = false;
      o.vx = b === 3 ? rand(-1, 1) * 4 : 0;
    }
    if (TRAPS[type] && TRAPS[type].reset) TRAPS[type].reset(o);
    this.obs.push(o);
    return o;
  },
  /* soft ground across one lane */
  mire(b, lane, s, hd) {
    const o = this.add(b, 'mire', lane, s);
    o.hd = hd;
    TRAPS.mire.dress(o);
    return o;
  },
  /* a hole in the road, centred on x, half a width w and half a length hd */
  pit(b, x, w, s, hd, late) {
    const o = this.add(b, 'pit', 1, s);
    Object.assign(o, { x, bx: x, w, hw: w, hd, open: late ? 0 : undefined });
    shapePit(o);
    return o;
  },
  /* A ravine too wide to jump: a carpet carries the runner over it, between spires and along a trail of coins */
  crossing(s, v, run) {
    const b = biomeAt(run),
      len = v * 4.6,
      o = this.pit(b, 0, 4.7, s + len / 2, len / 2);
    o.ravine = true;
    this.ride = { s0: s, s1: s + len };
    let free = 1;
    for (let i = 0; i < 4; i++) {
      const at = s + v * (1.15 + i * 0.85),
        next = free === 1 ? pick([0, 2]) : 1,
        shut = [0, 1, 2].filter((l) => l !== next);
      for (const l of levelOf(run) > 9 ? shut : [free]) this.add(b, 'spire', l, at);
      for (let j = -1; j < 1; j++) this.motes.push({ s: at + j * v * 0.12, x: (next - 1) * LANE, y: 1.95, c: coinValue(run, 1) });
      free = next;
    }
    return len;
  },
  /* one pattern; every pattern leaves at least one clean answer. Returns the safe lane and any extra length used. */
  row(s, run, v) {
    const b = biomeAt(run),
      n = levelOf(run) + tune.lift,
      quake = this.zone && this.zone.k === 'quake' && s < this.zone.s1,
      at = (k, w) => (n >= k ? w : 0),
      from = (k, w) => [k, at(since(k), w)],
      L = Math.floor(rand(3)),
      others = [0, 1, 2].filter((l) => l !== L),
      side = Math.random() < 0.5 ? 0 : 2,
      /* metres he covers in k seconds, but never less than one beat: the time a thumb needs between two moves */
      deep = clamp((n - 1) / 30, 0, 1),
      beat = (k) => v * Math.max(k * lerp(1.32, 1.05, deep), lerp(...BEAT, deep)) * (1 + director.soft);
    let free = [L],
      arc = false,
      extra = 0;
    const intro = LEVELS[n] && LEVELS[n].k;
    let kinds = [
      ['one', Math.max(0.6, 3.4 - n * 0.35)],
      ['native', run > 90 ? (b === SEA ? 5 : realm(b) ? 4.4 : 2.2) : 0], // the sea and the outer realms are known for theirs
      ['two', at(2, 1.8)],
      ['lowAll', at(2, 1.1)],
      ['overAll', at(2, 1.1)],
      ['gate', at(3, 1.5)],
      ['mix', at(3, 1.3)],
      from('gap', 1.7),
      from('topple', 1.3),
      from('slider', 1.4),
      from('swing', 1.2),
      from('boulder', 1.3),
      from('combo', 1.5),
      from('broken', 1.4),
      from('twin', 1.4),
      from('gauntlet', 1.3),
      from('cross', 1.2),
      from('chain', 1.2),
      from('rain', 1.3),
      from('hammers', 1.1),
      from('weave', 1.3),
      from('stampede', 1.2),
      from('spikes', 1.4),
      from('logs', 1.3),
      from('crumble', 1.5),
      from('guard', 1.4),
      from('press', 1.3),
      from('rotor', 1.2),
      from('leaps', 1.2),
      from('temple', 1.2),
      from('ambush', 1.2)
    ]
      .map((k) => [k[0], k[0] === intro ? k[1] * 3.2 : k[1]])
      .filter((k) => k[0] !== this.last && (!this.busy || ['one', 'native', 'lowAll', 'overAll', 'two'].includes(k[0])))
      /* while a monster fights, its land keeps still: one thing at a time */
      .filter((k) => !(this.busy && realm(b) && k[0] === 'native'))
      /* an earthquake only opens the ground and shakes things loose; right after a mistake the road stays simple */
      .filter((k) => !quake || ['gap', 'crumble', 'broken', 'rain', 'topple', 'one'].includes(k[0]))
      .filter((k) => director.calm <= 0 || ['one', 'native', 'lowAll', 'overAll', 'two', 'gate', 'gap', 'mix'].includes(k[0]));
    let r = rand(kinds.reduce((a, k) => a + k[1], 0)),
      kind = 'one';
    for (const k of kinds)
      if ((r -= k[1]) <= 0) {
        kind = k[0];
        break;
      }
    if (intro && !this.seen[n] && !this.busy && !quake) {
      this.seen[n] = 1;
      kind = intro;
    }
    this.last = kind; // the headline hazard always opens its level
    let own = '';
    if (kind === 'native' && realm(b)) {
      /* never the same one twice in a row */
      const list = NATIVE[b].filter((k) => k !== this.own && !(quake && k !== 'fissure'));
      own = this.own = pick(list.length ? list : ['drop']);
      if (typeof WHOLE[own] === 'string') kind = WHOLE[own];
      else if (WHOLE[own]) kind = own;
    }
    switch (kind) {
      case 'one':
        this.add(b, pick(['low', 'over', 'block']), L, s);
        free = others;
        break;
      case 'native': {
        const h = own || pick(n < 2 ? NATIVE[b].filter((k) => k !== 'twister') : NATIVE[b]);
        if (h === 'wave') {
          this.add(b, h, 1, s);
          arc = true;
          break;
        }
        if (h === 'tentacle') {
          this.add(b, h, 2 - side, s);
          free = [side];
          break;
        }
        if (h === 'mire') {
          this.mire(b, L, s, v * 0.24);
          if (n > 4) this.mire(b, others[0], s + v * 0.55, v * 0.24);
          free = [others[1]];
          break;
        }
        this.add(b, h, L, s);
        free = others;
        break;
      }
      /* ---- the outer realms (game/realm-traps.js) ---- */
      case 'avalanche':
        this.add(b, 'avalanche', 2 - side, s);
        if (n > 9) this.add(b, pick(['low', 'over']), side, s);
        free = [side];
        break;
      case 'bolt': {
        others.forEach((l) => this.add(b, 'bolt', l, s));
        if (n > 5) {
          const next = L === 1 ? pick([0, 2]) : 1;
          [0, 1, 2].filter((l) => l !== next).forEach((l) => this.add(b, 'bolt', l, s + (extra = beat(1.1))));
          free = [next];
        }
        break;
      }
      case 'swoop':
        this.add(b, 'swoop', L, s);
        if (n > 4) this.add(b, 'swoop', others[0], s + (extra = beat(0.75)));
        free = [others[1]];
        break;
      case 'darts':
        this.add(b, 'darts', 1, s);
        if (n > 7) {
          this.add(b, 'low', 1, s + (extra = beat(1)), true);
          arc = true;
        }
        break;
      case 'timber': {
        const o = this.add(b, 'timber', 1, s);
        if (n > 6) this.add(b, 'timber', 1, s + (extra = beat(1.15))).high = !o.high;
        arc = !o.high;
        break;
      }
      case 'pounce':
        this.add(b, 'pounce', 1, s);
        if (n > 8) {
          this.add(b, 'low', 1, s + (extra = beat(1.05)), true);
          arc = true;
        }
        break;
      case 'gale': {
        /* wind across the whole road for two and a half seconds. At its end the way is open only on the side it blows from */
        const hd = v * 1.25,
          dir = side ? -1 : 1,
          o = this.add(b, 'gale', 1, s + hd);
        o.hd = hd;
        o.dir = dir;
        extra = hd * 2 + v * 1.15;
        [0, 1, 2].filter((l) => l !== 1 - dir).forEach((l) => this.add(b, 'block', l, s + extra));
        for (let i = 0; i < 4; i++) this.motes.push({ s: s + v * (0.5 + i * 0.5), x: 0, y: 0.85, c: coinValue(run) });
        free = [1 - dir];
        break;
      }
      case 'flood': {
        /* the sea comes over the road; a way of slabs stays dry, one lane further at every step */
        const steps = n > 10 ? 5 : 4,
          len = v * Math.max(0.95, lerp(1.25, 0.95, deep)),
          keep = v * 0.34, // for so long both the old slab and the new one are there
          hd = (steps * len) / 2,
          way = [];
        let l = L;
        for (let i = 0; i < steps; i++) {
          way.push([i * len - hd, Math.min(hd, (i + 1) * len + keep - hd), l]);
          this.motes.push({ s: s + (i + 0.55) * len, x: (l - 1) * LANE, y: 0.85, c: coinValue(run) });
          if (i < steps - 1) l = l === 1 ? pick([0, 2]) : 1;
        }
        const o = this.add(b, 'flood', 1, s + hd);
        o.hd = hd;
        o.way = way;
        TRAPS.flood.dress(o);
        free = [l];
        extra = hd * 2;
        break;
      }
      case 'two':
        others.forEach((l) => this.add(b, pick(['block', 'block', 'low', 'over']), l, s));
        break;
      case 'lowAll':
        this.add(b, 'low', 1, s, true);
        arc = true;
        break;
      case 'overAll':
        this.add(b, 'over', 1, s, true);
        break;
      case 'gap':
        this.pit(b, 0, 4.7, s, v * 0.18);
        arc = true;
        break;
      case 'broken': {
        const hd = v * 0.32;
        if (L === 1) for (const k of [-1, 1]) this.pit(b, k * 3.02, 1.68, s + hd, hd);
        else this.pit(b, L ? -1.72 : 1.72, 2.98, s + hd, hd);
        extra = hd * 2;
        break;
      }
      case 'crumble': {
        const hd = v * 0.17;
        if (Math.random() < 0.55) {
          this.pit(b, 0, 4.7, s, hd, true);
          arc = true;
        } else {
          /* one lane holds */
          const far = v * 0.24;
          if (L === 1) for (const k of [-1, 1]) this.pit(b, k * 3.02, 1.68, s + far, far, true);
          else this.pit(b, L ? -1.72 : 1.72, 2.98, s + far, far, true);
          extra = far * 2;
        }
        break;
      }
      case 'spikes': {
        const g = beat(0.7),
          rows = n > 12 ? 3 : 2;
        let l = L;
        for (let i = 0; i < rows; i++) {
          for (const k of [0, 1, 2]) if (k !== l) this.add(b, 'spike', k, s + i * g);
          if (i < rows - 1) l = l === 1 ? pick([0, 2]) : 1;
        }
        free = [l];
        extra = g * (rows - 1);
        break;
      }
      case 'logs':
        this.add(b, 'log', 1, s);
        if (n > 13) {
          this.add(b, 'log', 1, s + (extra = beat(0.95)));
        }
        arc = true;
        break;
      case 'guard':
        this.add(b, 'guard', L, s);
        if (n > 21) {
          this.add(b, 'guard', others[0], s + (extra = beat(1.35)));
        }
        break;
      case 'press':
        this.add(b, 'press', 2 - side, s);
        free = [side];
        if (n > 20) {
          this.add(b, 'press', side, s + (extra = beat(1.1)));
          free = [2 - side];
        }
        break;
      case 'rotor':
        this.add(b, 'rotor', 1, s);
        free = [side];
        arc = true;
        break;
      case 'leaps':
        /* two gaps, with just enough road between them to land and push off again */
        this.pit(b, 0, 4.7, s, v * 0.17);
        this.pit(b, 0, 4.7, s + (extra = beat(1.25)), v * 0.17);
        arc = true;
        break;
      case 'temple': {
        const g = beat(0.95);
        for (const k of [0, 1, 2]) if (k !== side) this.add(b, 'spike', k, s);
        this.add(b, 'press', side, s + g);
        this.add(b, 'over', 1, s + g * 1.9, true);
        free = [2 - side];
        extra = g * 1.9;
        break;
      }
      case 'ambush': {
        const g = beat(0.95);
        this.add(b, 'drop', L, s);
        this.add(b, pick(['low', 'log']), 1, s + g, true);
        this.add(b, 'drop', others[0], s + g * 2);
        free = [others[1]];
        extra = g * 2;
        break;
      }
      case 'gate': {
        others.forEach((l) => this.add(b, 'block', l, s));
        const t = pick(['low', 'over']);
        this.add(b, t, L, s);
        arc = t === 'low';
        break;
      }
      case 'mix':
        this.add(b, 'block', L, s);
        this.add(b, 'low', others[0], s);
        this.add(b, 'over', others[1], s);
        free = [others[0]];
        arc = true;
        break;
      case 'topple':
        this.add(b, 'topple', side, s);
        if (n > 8) this.add(b, pick(['low', 'over']), 2 - side, s);
        free = [2 - side];
        break;
      case 'slider': {
        const o = this.add(b, 'slider', side, s);
        o.bx = side ? LANE / 2 : -LANE / 2;
        free = [2 - side];
        break;
      }
      case 'swing':
        this.add(b, 'swing', 1, s);
        free = [1];
        break;
      case 'boulder':
        this.add(b, 'boulder', L, s + 24);
        if (n > 9) this.add(b, 'boulder', others[0], s + 30);
        free = [others[1]];
        extra = 28;
        break;
      case 'combo': {
        const f = Math.random() < 0.5;
        this.add(b, f ? 'low' : 'over', 1, s, true);
        this.add(b, f ? 'over' : 'low', 1, s + (extra = beat(0.9)), true);
        arc = f;
        break;
      }
      case 'twin': {
        const h = NATIVE[b].filter((k) => !ALONE.includes(k)).concat(realm(b) ? 'drop' : []);
        this.add(b, pick(h), L, s);
        this.add(b, pick(h), others[0], s + (extra = beat(0.6)));
        free = [others[1]];
        break;
      }
      case 'cross': {
        const g = beat(0.85);
        for (let i = 0; i < 2; i++) {
          const sd = i ? 2 - side : side,
            o = this.add(b, 'slider', sd, s + i * g);
          o.bx = sd ? LANE / 2 : -LANE / 2;
        }
        free = [side];
        extra = g;
        break;
      }
      case 'chain': {
        const g = beat(1.2);
        for (let i = 0; i < 3; i++) this.add(b, 'topple', i % 2 ? 2 - side : side, s + i * g);
        free = [side];
        extra = g * 2;
        break;
      }
      case 'rain': {
        const g = beat(0.65),
          o = [L, ...others];
        for (let i = 0; i < 4; i++) this.add(b, 'drop', o[i % 3], s + i * g);
        free = [o[1]];
        extra = g * 3;
        break;
      }
      case 'hammers': {
        const g = beat(1.1);
        const p1 = this.add(b, 'swing', 1, s),
          p2 = this.add(b, 'swing', 1, s + g);
        p2.a = -p1.a;
        free = [1];
        extra = g;
        break;
      }
      case 'weave': {
        const g = beat(0.95);
        let l = L;
        for (let i = 0; i < 3; i++) {
          [0, 1, 2].filter((k) => k !== l).forEach((k) => this.add(b, 'block', k, s + i * g));
          this.add(b, i % 2 ? 'over' : 'low', l, s + i * g);
          l = l === 1 ? pick([0, 2]) : 1;
        }
        extra = g * 2;
        break;
      }
      case 'stampede': {
        this.add(b, 'boulder', L, s + 24);
        this.add(b, 'boulder', others[0], s + 26);
        this.add(b, 'boulder', others[1], s + 26 + (extra = beat(1.3)));
        free = [L];
        extra += 28;
        break;
      }
      case 'gauntlet': {
        const g = beat(0.75);
        let l = L;
        for (let i = 0; i < 3; i++) {
          [0, 1, 2].filter((k) => k !== l).forEach((k) => this.add(b, 'block', k, s + i * g));
          const m = v * 0.33;
          for (let j = 0; j < 2; j++) this.motes.push({ s: s + i * g - m * 0.4 + j * 1.8, x: (l - 1) * LANE, y: 0.85 });
          l = l === 1 ? pick([0, 2]) : 1;
        }
        extra = g * 2;
        break;
      }
    }
    return { lane: pick(free), arc, extra };
  },
  spawn(dist, start) {
    while (this.next < dist + 185) {
      const s = this.next,
        run = s - start,
        /* the King Cobra or a monster is on this stretch of road, or about to be */
        held = (this.busy = this.duel || taken(run)),
        v = baseSpeed(run),
        n = levelOf(run) + tune.lift,
        gap =
          Math.max(
            17,
            v * 1.2,
            v * director.gap * lerp(...REST, clamp((n - 1) / 32, 0, 1)) * lerp(1.06, 0.96, (run % LEVEL_LEN) / LEVEL_LEN)
          ) *
            (this.duel || held ? 2.1 : 1) +
          rand(3);
      const into = run % BIOME_LEN;
      if (run > BIOME_LEN - 20 && (into < 40 || into > BIOME_LEN - 20)) {
        this.next = start + (into > 400 ? Math.ceil(run / BIOME_LEN) : Math.floor(run / BIOME_LEN)) * BIOME_LEN + 41;
        if (this.trail !== this.next) {
          this.trail = this.next;
          for (let i = 0; i < 12; i += 4)
            this.motes.push({ s: this.next - 52 + i * 3.4, x: Math.round(Math.sin(i * 0.55) * 1.2) * LANE, y: 0.85, c: 1 });
        }
        continue;
      }
      /* a caravan has been through here: nothing but coins, in a winding line */
      if (this.zone && this.zone.k === 'gold' && s < this.zone.s1) {
        const step = v * 0.24;
        for (let i = 0; i < 4; i++) {
          const u = s + i * step;
          this.motes.push({
            s: u,
            x: clamp(Math.round(Math.sin((u - this.zone.s0) / (v * 0.62)) * 1.3), -1, 1) * LANE,
            y: 0.85,
            c: coinValue(run, 1)
          });
        }
        this.next = s + 4 * step;
        continue;
      }
      /* a stream takes the road here: the crossing stays clear, with a line of coins over it */
      const past = river.blocks(s, v * 0.5);
      if (past) {
        if (this.ford !== past) {
          this.ford = past;
          const mid = river.of(past - 6) || river.of(s);
          for (let i = 0; i < 3; i++) this.motes.push({ s: mid.s - 6 + i * 6, x: 0, y: 0.85, c: coinValue(run) });
        }
        this.next = Math.max(past, s + 1);
        continue;
      }
      if (!this.zone && !this.ride && !this.duel && !held && s > this.rideAt) {
        const need = v * 5.8;
        if (into > 70 && into + need < BIOME_LEN - 30 && !(river.of(s) && river.of(s).s > s - 30 && river.of(s).s < s + need + 30)) {
          const len = this.crossing(s + v * 0.3, v, run);
          this.next = s + v * 1.35 + len;
          this.rideAt = this.next + rand(1500, 2300);
          continue;
        }
      }
      /* the places where a choice has to be made; never while something else has the road */
      if (!this.zone && !this.ride && !this.duel && !held && !forks.cur && !riddle.now && into > 60) {
        const wet = river.of(s),
          room = Math.min(BIOME_LEN - 30 - into, wet && wet.s > s - 30 ? wet.s - 26 - s : 1e9);
        const used = forks.plan(this, s, v, run, biomeAt(run), room);
        if (used) {
          this.next = s + used;
          continue;
        }
        if (s > this.riddleAt && room > v * 7.4) {
          this.next = s + v + riddle.lay(s + v * 0.7, v);
          this.riddleAt = this.next + v * rand(52, 80);
          continue;
        }
      }
      const { lane, arc, extra } = this.row(s, run, v),
        x = (lane - 1) * LANE;
      if (arc) {
        /* over a danger: fewer, but better */
        const c = Math.random() < 0.26 ? coinValue(run, 1) : 0;
        for (let i = c ? -1 : -2; i <= (c ? 1 : 2); i++)
          this.motes.push({ s: s + i * v * 0.115, x, y: 0.85 + 1.35 * (1 - (i * i) / 4.6), c });
      } else if (this.last !== 'gauntlet' && Math.random() < 0.62) {
        const k = 3 + Math.floor(rand(4));
        const c = Math.random() < 0.23 ? coinValue(run) : 0;
        for (let i = 0; i < k; i++) this.motes.push({ s: s + extra + v * 0.3 + i * v * 0.075, x, y: 0.85, c });
      }
      if (!this.item && s > this.itemAt) {
        /* a jinn is here: the one thing it fears is about to turn up */
        this.item = { s: s + extra + gap * 0.72, x, k: this.counter || satchel.roll() };
        this.counter = '';
        this.itemAt = s + v * rand(11, 17) * (hero().often || 1) * (1 - 0.06 * train('often')) * director.help;
      }
      /* chests and keys stand right behind an obstacle, in its own lane */
      const o = this.obs[this.obs.length - 1];
      if (o && !this.duel && !o.solid && Math.abs(o.x) <= LANE && o.hw < 1.2 && o.type !== 'pit') {
        const at = o.s + v * 0.36,
          l = Math.round(o.x / LANE) + 1;
        if (errands.wants(run)) finds.add('token' + biomeAt(run), at, l);
        else if (s > this.gemAt && GEM_LANDS.includes(biomeAt(run))) {
          finds.add('gem', at, l);
          this.gemAt = s + rand(...GEM_EVERY) * (1 - 0.1 * train('grit'));
        } else if (s > this.keyAt) {
          finds.add('key', at, l);
          this.keyAt = s + v * rand(60, 95);
        } else if (s > this.chestAt) {
          finds.add(Math.random() < 0.3 ? 'iron' : 'wood', at, l);
          this.chestAt = s + v * rand(30, 48);
        }
      }
      if (!this.relic && s > this.relicAt) {
        const l = pick([0, 1, 2]);
        this.relic = { s: s + extra + gap * 0.5, x: (l - 1) * LANE, b: biomeAt(run) };
        this.relicAt = s + v * rand(20, 32);
      }
      this.next += gap + extra;
    }
  },
  /* obstacle physics */
  /* every moving hazard makes up its mind SETTLE seconds before the runner arrives and then holds still */
  update(dt, dist) {
    const t = U.uTime.value,
      G0 = 9.81;
    G.eye = null;
    for (let i = this.obs.length - 1; i >= 0; i--) {
      const o = this.obs[i],
        m = o.mesh,
        z = dist - o.s,
        k = 1,
        eta = -z / Math.max(8, G.speed),
        D = m.userData;
      o.t += dt;
      if (z < -1.5 && z > -42 && (!G.eye || z > G.eye.z) && !o.passed) G.eye = { x: o.x, z };
      let y = o.y;
      if (TRAPS[o.type]) y = TRAPS[o.type].move(o, dt, z, eta, D);
      else if (o.open !== undefined) crumble(o, dt, z, eta);
      switch (o.type) {
        case 'tumble': {
          // bouncing ball under gravity, pushed by gusts, rebounding off the path edges
          if (z > -60) o.s -= 3.4 * dt;
          o.vx += Math.sin(o.t * 1.7) * 2.4 * dt * (1 + gust);
          o.vy -= G0 * 1.25 * dt;
          o.y += o.vy * dt;
          o.x += o.vx * dt;
          if (Math.abs(o.x) > 3.3) {
            o.x = Math.sign(o.x) * 3.3;
            o.vx *= -0.92;
          }
          if (o.y < 0.68) {
            o.y = 0.68;
            o.vy = rand(2.1, 3.6);
            if (z > -45) stage.fx.add(o.x, 0.12, z, 0, 0.7, 0, 0.4, 0.7, BIOMES[0].haze, 0, 0.4, 2);
          }
          o.roll += (dt * 3.4) / 0.68;
          m.rotation.set(-o.roll, 0, -o.x / 0.68);
          m.scale.setScalar(k + 0.001);
          y = o.y;
          break;
        }
        case 'spore':
          if (!(eta < SETTLE && eta > 0))
            o.x += (Math.sin(o.t * 0.8) * LANE * 0.95 + Math.sin(o.t * 0.37) * 0.5 - o.x) * Math.min(1, dt * 1.4);
          y = 1.95 + Math.sin(o.t * 1.3) * 0.18;
          m.rotation.z = Math.sin(o.t * 0.5) * 0.3;
          m.scale.setScalar((1 + Math.sin(o.t * 2.1) * 0.06) * k + 0.001);
          break;
        case 'shard': // frictionless glide, elastic rebound that spins it
          if (eta < SETTLE && eta > 0) {
            o.vx *= Math.exp(-6 * dt);
            o.x = damp(o.x, Math.round(o.x / LANE) * LANE, 6, dt);
          }
          o.x += o.vx * dt;
          if (Math.abs(o.x) > 2.7) {
            o.x = Math.sign(o.x) * 2.7;
            o.vx *= -1;
            o.w = -o.w * 0.6 + rand(-3, 3);
            if (z > -50) stage.fx.burst(o.x, 0.3, z, 5, 0xe8f7ff, 2, 0.1, 0.5);
          }
          o.w *= 1 - 0.3 * dt;
          m.rotation.y += (o.w + 0.5) * dt;
          m.rotation.z = -o.vx * 0.07;
          y = 0.1 + Math.sin(o.t * 2) * 0.08;
          break;
        case 'geyser': {
          let c = (o.t % 2.4) / 2.4;
          if (eta < SETTLE + 0.25 && eta > -1) {
            if (o.fix === undefined) o.fix = c > 0.38 && c < 0.9 ? 0.7 : 0.1;
            c = o.fix;
          }
          const was = o.live,
            j = D.jet;
          o.live = c > 0.52 && c < 0.9;
          const e = o.live ? smooth((c - 0.52) / 0.07) * smooth((0.9 - c) / 0.08) : 0;
          if (o.b === 6) {
            j.scale.set(1, 1, 1);
            j.rotation.y = Math.floor(o.t * 14) * 1.7;
            j.visible = o.live && Math.random() < 0.8;
            if (o.live && !was && z > -45 && z < 4) {
              stage.flash = Math.max(stage.flash, 0.5);
              audio.play('zap', 0, { at: [o.x, z] });
            }
          } else j.scale.set(0.4 + e * 0.75, e + 0.001, 1);
          if (o.b !== 6) j.visible = e > 0.01;
          m.scale.setScalar(k + 0.001);
          if (o.live && !was && z > -45 && z < 4) {
            if (o.b !== 6) audio.play('geyser', 0, { at: [o.x, z] });
            stage.shake = Math.max(stage.shake, 0.22);
            if (z > -30) debris.spray(o.x, 0.6, z, 4, 0x4a3a38, 0, 6, 0, 0.6);
          }
          if (z > -70 && Math.random() < dt * (o.live ? 45 : c > 0.25 ? 16 : 2))
            stage.fx.add(
              o.x + rand(-0.25, 0.25),
              o.live ? rand(0.5, 3) : 0.4,
              z,
              rand(-0.6, 0.6),
              o.live ? rand(3, 7) : 1.4,
              0,
              o.live ? 0.3 : 0.16,
              0.8,
              o.b === 3 ? (o.live ? pick([0xff7a2a, 0x5a4540, 0x8a6a60]) : 0xff8a3a) : o.b === 6 ? 0x9fdcff : 0xe4f8f4,
              o.live ? -4 : 0,
              0.7
            );
          y = 0;
          break;
        }
        case 'beam': {
          // a cutting ray that rises and falls: jump it low, slide it high
          if (o.bt !== undefined && eta < SETTLE + 0.3 && Math.abs(Math.sin(o.bt)) > 0.8) o.lock = 1;
          o.bt = (o.bt === undefined ? rand(6.28) : o.bt) + (o.lock ? 0 : dt * (eta < SETTLE + 0.3 ? 5 : 2.1));
          const c = Math.sin(o.bt);
          o.yb = 1.02 + Math.sign(c) * Math.pow(Math.abs(c), 0.55) * 0.62;
          for (const n of [D.node, D.ray, D.core]) n.position.y = o.yb;
          D.ray.material.opacity = 0.65 + Math.random() * 0.3;
          if (z > -34 && z < 0 && (o.snd = (o.snd || 0) - dt) <= 0) {
            o.snd = 0.8;
            audio.play('beam', 0, { at: [0, z] });
          }
          if (z > -50 && Math.random() < dt * 40) stage.fx.add(rand(-4, 4), o.yb, z, 0, rand(-1, 1), 0, 0.05, 0.4, 0xffb0ff, 0, 0.9, 0.2);
          y = 0;
          break;
        }
        case 'twister': {
          // wandering vortex: steered noise, faster spin at the core
          o.vx += (Math.sin(o.t * 0.9 + o.dir) * 2.6 - o.x * 0.5) * dt;
          o.vx = clamp(o.vx, -3, 3);
          if (eta < SETTLE && eta > 0) {
            o.vx *= Math.exp(-8 * dt);
            o.x = damp(o.x, Math.round(o.x / LANE) * LANE, 6, dt);
          }
          o.x = clamp(o.x + o.vx * dt, -2.9, 2.9);
          if (z > -55) o.s -= 2.2 * dt;
          D.f1.rotation.y = -o.t * 7;
          D.f2.rotation.y = -o.t * 11;
          m.rotation.z = -o.vx * 0.06;
          if (z > -60 && Math.random() < dt * 40) {
            const a = rand(6.28);
            stage.fx.add(
              o.x + Math.cos(a) * 0.9,
              0.2,
              z + Math.sin(a) * 0.9,
              -Math.sin(a) * 4,
              rand(1, 4),
              Math.cos(a) * 4,
              0.24,
              0.7,
              BIOMES[o.b].dust,
              0,
              0.5,
              1.6
            );
          }
          if (z > -36 && z < 0 && (o.snd = (o.snd || 0) - dt) <= 0) {
            o.snd = 1.3;
            audio.play('twister', 0, { at: [o.x, z] });
          }
          y = 0;
          break;
        }
        case 'snap': {
          // lies open and low, then bites: cross while it is open
          let c = (o.t % 1.9) / 1.9;
          if (eta < SETTLE + 0.1 && eta > -0.2) c = 0.2;
          const q = c < 0.55 ? 1 : c < 0.62 ? 1 - (c - 0.55) / 0.07 : c < 0.86 ? 0 : (c - 0.86) / 0.14;
          if (c >= 0.6 && !o.bit) {
            o.bit = 1;
            if (z > -30 && z < 2) audio.play('snap', 0, { at: [o.x, z] });
          }
          if (c < 0.5) o.bit = 0;
          o.yt = q > 0.6 ? 0.5 : 1.75;
          const a = 0.08 + q * 1.22;
          D.j[0].rotation.x = a;
          D.j[1].rotation.x = a;
          m.scale.setScalar(1.3);
          y = 0;
          break;
        }
        case 'topple': {
          // rigid rod on a hinge: angular acceleration = 3g sin(a) / 2L
          if (!o.go && eta < 2.4 && eta > 0) {
            o.go = 1;
            o.w = 0.55;
            audio.play('crack', 0, { at: [o.bx, z] });
          }
          if (o.go && !o.down) {
            o.w += ((1.5 * G0 * 1.7 * Math.sin(o.a + 0.05)) / 3.9) * dt;
            o.a += o.w * dt;
            if (Math.random() < dt * 30) stage.fx.add(o.bx, 0.2, z, rand(-1, 1), 1, 0, 0.3, 0.6, BIOMES[o.b].dust, -1, 0.5, 2);
            if (o.a >= 1.5) {
              o.a = 1.5;
              if (o.w > 0.9) {
                audio.play('thud', 0, { at: [o.bx, z] });
                stage.shake = Math.max(stage.shake, 0.4);
                for (let q = 0; q < 5; q++) stage.fx.burst(o.bx + o.dir * q * 0.8, 0.2, z, 3, BIOMES[o.b].dust, 2.4, 0.32, 0.8, -2);
                debris.spray(o.bx + o.dir * 3, 0.4, z, 5, BIOMES[o.b].strata, o.dir * 2, 2, 0, 0.6);
              }
              o.w *= -0.2;
              if (Math.abs(o.w) < 0.25) o.down = true;
            }
          }
          m.rotation.z = -o.dir * o.a;
          if (o.a > 0.95) {
            o.x = o.bx + o.dir * 1.95;
            o.hw = 2.05;
          }
          y = o.a * 0.22;
          break;
        }
        case 'slider': {
          if (o.ph === undefined) o.ph = o.t;
          if (eta < SETTLE + 0.35 && Math.abs(Math.sin(o.ph)) > 0.93) o.lock = 1;
          const sp = o.lock ? 0 : eta < SETTLE + 0.35 ? 5 : 1.75;
          o.ph += sp * dt;
          const c = Math.sin(o.ph);
          o.vx = sp ? Math.cos(o.ph) : 0;
          D.rail.material.opacity = o.lock ? 0.1 : 0.3;
          D.rail.position.x = o.bx - o.x;
          o.x = o.bx + (LANE / 2) * Math.sign(c) * Math.pow(Math.abs(c), 0.6);
          m.rotation.z = -o.vx * 0.05;
          if (z > -40 && Math.random() < dt * 14 * Math.abs(o.vx))
            stage.fx.add(o.x, 0.1, z + 0.4, -o.vx * 2, 0.6, 0, 0.22, 0.5, BIOMES[o.b].dust, -1, 0.5, 2);
          y = 0;
          break;
        }
        case 'boulder':
          if (z > -78 && !o.dead) {
            // rolls without slipping; hops when it hits a bump; crushes what it meets
            const vb = 5 + (o.b % 4) * 0.4;
            o.s -= vb * dt;
            o.roll += (vb / 1.05) * dt;
            o.vy -= G0 * 1.6 * dt;
            o.y += o.vy * dt;
            if (o.y < 1) {
              o.y = 1;
              const hop = o.vy < -1.5;
              o.vy = Math.random() < dt * 2.2 ? rand(1.8, 3.2) : -o.vy * 0.28;
              if (hop && z > -40) {
                audio.play('thud', 0, { at: [o.x, z], vol: 0.6 });
                stage.shake = Math.max(stage.shake, 0.15);
              }
            }
            D.rock.rotation.set(o.roll, 0, 0);
            D.arrows.position.y = 0;
            D.arrows.position.z = (o.t * 5) % 2.1;
            D.rock.position.y = o.y;
            D.arrows.visible = z > -75 && z < -5;
            if (Math.random() < dt * 26)
              stage.fx.add(o.x + rand(-0.6, 0.6), 0.15, z - 0.6, 0, 0.8, -2, 0.34, 0.7, BIOMES[o.b].dust, 0, 0.5, 2);
            for (const e of this.obs)
              if (
                e !== o &&
                !e.passed &&
                ['low', 'over', 'block'].includes(e.type) &&
                e.hw < 2 &&
                Math.abs(e.s - o.s) < 1.2 &&
                Math.abs(e.x - o.x) < 1.2
              ) {
                shatter(e);
              }
          }
          y = 0;
          D.rock.position.y = o.y;
          break;
        case 'swing': {
          const L = 5.55;
          o.w += -((G0 * 1.5) / L) * Math.sin(o.a) * dt;
          o.a += o.w * dt;
          const E = 0.78 - Math.abs(o.a);
          if (Math.sign(o.w) !== o.sg) {
            o.sg = Math.sign(o.w);
            if (z > -32 && z < 2) audio.play('creak');
            if (E > 0.02) o.a += Math.sign(o.a) * Math.min(E, 0.03);
          }
          D.arm.rotation.z = o.a;
          o.x = Math.sin(o.a) * L;
          o.yb = 7.3 - Math.cos(o.a) * L - 0.72;
          y = 0;
          break;
        } // free pendulum
        case 'drop': {
          // falls under gravity onto a marked spot, then stays as a blocker
          const R = D.rock,
            C = D.ring;
          if (!o.go && eta < 2.6) {
            o.go = 1;
            if (z > -90) audio.play('creak');
          }
          if (o.go && !o.down) {
            o.vy -= 22 * dt;
            o.y += o.vy * dt;
            if (o.b === 3 && Math.random() < dt * 60)
              stage.fx.add(o.x + o.vx * o.y * 0.1, o.y + 1, z, 0, 1, 0, 0.4, 0.5, 0xff7a2a, 0, 0.8, 0.5);
            if (o.y < 1.9) o.live = true;
            if (o.y <= 0) {
              o.y = 0;
              o.down = true;
              audio.play('thud', 0, { at: [o.x, z] });
              stage.shake = Math.max(stage.shake, 0.42);
              stage.fx.burst(o.x, 0.3, z, 16, o.b === 3 ? 0xff8a3a : BIOMES[o.b].dust, 4.5, 0.24, 0.9);
              debris.spray(
                o.x,
                0.3,
                z,
                6,
                [
                  0xd9925f,
                  0xb5487f,
                  0x4f9bea,
                  0x4a3a38,
                  0xdfd5b4,
                  0xc48aff,
                  0x8896a4,
                  0x3a3f4e,
                  0x8a8478,
                  0xc4ae84,
                  0xa09a90,
                  0xf0f6fc,
                  0x8f8a74,
                  ...of('bit')
                ][o.b],
                0,
                3,
                0,
                0.6
              );
            }
          }
          R.visible = !!o.go;
          R.position.set(o.vx * o.y * 0.1, o.y, 0);
          if (o.b === 3 && !o.down) R.rotation.x += dt * 5;
          C.visible = z > -95;
          C.scale.setScalar(o.down ? 1.15 : (0.75 + 0.25 * Math.sin(o.t * 14)) * (o.go ? 1 : 0.8));
          m.scale.setScalar(k + 0.001);
          y = 0;
          break;
        }
      }
      if (o.rise !== undefined && o.rise < 1) {
        o.rise = Math.min(1, o.rise + dt * 2.6);
        y = -3.4 * (1 - smooth(o.rise));
        if (Math.random() < dt * 40) stage.fx.add(o.x + rand(-0.9, 0.9), 0.2, z, rand(-1, 1), 1.5, 0, 0.3, 0.6, 0x3a1746, 0, 0.7, 1.5);
      }
      if (o.wz || o.wx) {
        o.wz += (-120 * (o.rz || 0) - 7 * o.wz) * dt;
        o.wx += (-120 * (o.rx || 0) - 7 * o.wx) * dt;
        m.rotation.z = o.rz = (o.rz || 0) + o.wz * dt;
        m.rotation.x = o.rx = (o.rx || 0) + o.wx * dt;
        /* it stands on an edge while it rocks */
        y += Math.abs(o.rz) * Math.min(o.hw, 1) * 0.8 + Math.abs(o.rx) * 0.3;
        if (Math.abs(o.wz) + Math.abs(o.wx) + Math.abs(o.rz) + Math.abs(o.rx) < 0.02) o.wz = o.wx = 0;
      }
      m.position.set(o.type === 'topple' ? o.bx : o.type === 'swing' ? 0 : o.x, y, z + (o.shift || 0));
      m.visible = k > 0.02 && !o.gone;
      if (z > 12 + (o.hd || 0)) {
        give(m);
        this.obs.splice(i, 1);
      }
    }
    showPits(this.obs, dist);
    if (this.ride && dist > this.ride.s1 + 12) this.ride = null;
    {
      const show = state !== 'menu',
        z = G.dist - (G.start + Math.ceil((G.run - 8) / LEVEL_LEN || 1) * LEVEL_LEN);
      gate.visible = gateGlow.visible = show && z > -190 && G.run > 1;
      gate.position.z = gateGlow.position.z = z;
      gateGlow.material.opacity = 0.14 * clamp((-z - 2) / 14, 0, 1);
    }
    let n = 0,
      nc = 0;
    motesMesh.material.color.copy(look.mote);
    moteGlow.value.copy(look.mote);
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const o = this.motes[i],
        z = dist - o.s;
      if (z > 9 || o.dead) {
        this.motes.splice(i, 1);
        continue;
      }
      if (z < -125) continue;
      if (o.c) {
        if (nc < 110) {
          _e.set(0, t * 3.4 + o.s * 0.35, 0);
          _m.compose(_v.set(o.x, o.y, z), _q.setFromEuler(_e), _s.setScalar(COIN_SIZE[o.c]));
          coinMesh.setColorAt(nc, COIN_TINT[o.c] || COIN_TINT[1]);
          coinMesh.setMatrixAt(nc++, _m);
        }
        continue;
      }
      if (n >= 90) continue;
      _e.set(0, t * 3.2 + o.s, 0.25);
      _m.compose(_v.set(o.x, o.y + Math.sin(t * 3 + o.s) * 0.07, z), _q.setFromEuler(_e), _s.setScalar(1));
      motesMesh.setMatrixAt(n++, _m);
    }
    coinMesh.count = nc;
    coinMesh.instanceMatrix.needsUpdate = coinMesh.instanceColor.needsUpdate = true;
    motesMesh.count = n;
    motesMesh.instanceMatrix.needsUpdate = true;
    finds.update(dist);
    forks.update(dt, dist);
    riddle.update(dist);
    const r = this.relic,
      had = this.had, // the relic he has just taken: it shrinks into his hand while its light closes
      k = had ? (t - had.at) / 0.24 : 0;
    if (had && (r || k >= 1 || k < 0)) this.had = null;
    relicMesh.visible = relicBeam.visible = !!(r || this.had);
    relicMesh.scale.setScalar(this.had ? Math.max(0.001, 1 - k * k) : 1);
    relicBeam.scale.x = this.had ? Math.max(0.001, 1 - k) : 1;
    if (this.had) {
      relicMesh.position.set(lerp(had.x, p.x, k), 1.15 + p.y * k, 0);
      relicBeam.position.set(had.x, 0, dist - had.s);
    }
    if (r) {
      const z = dist - r.s;
      relicMesh.position.set(r.x, 1.15 + Math.sin(t * 2.5) * 0.12, z);
      relicMesh.rotation.y = t * 2;
      relicBeam.position.set(r.x, 0, z - 0.1);
      if (z > 9) this.relic = null;
    }
  }
};
