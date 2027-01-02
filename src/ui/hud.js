import * as THREE from 'three';
import { DASH_COOLDOWN, LEVEL_LEN } from '../core/constants.js';
import { $, clamp } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { beforeJungle } from '../data/biomes.js';
import { hero } from '../data/heroes.js';
import { FEARS } from '../data/combos.js';
import { GLYPHS } from '../data/glyphs.js';
import { ICON, POWERS, powerOf } from '../data/powers.js';
import { cobra, jungleStart } from '../game/cobra.js';
import { SIDES } from '../game/forks.js';
import { hoard } from '../game/hoard.js';
import { HAND_TIME, satchel } from '../game/satchel.js';
import { blade } from '../game/khanjar.js';
import { charm } from '../game/charm.js';
import { powers } from '../game/powerups.js';
import { scoreMul } from '../game/rules.js';
import { G, p, points, state } from '../game/state.js';
import { motion } from '../input/motion.js';
import { guide } from './guide.js';

const KEY = 'M22 9a13 13 0 1 0 8 23l4 4v6h6v6h6v6h8v-8L34 26A13 13 0 0 0 22 9zM19 16a4 4 0 1 1 0 8 4 4 0 1 1 0-8z';
const icon = (k) => (k === 'key' ? KEY : ICON[k]);

export const hudUi = {
  /* the pockets: an icon each, a dot for a second one of the same kind, a ring while the hand decides */
  satchel() {
    const box = $('nrsw-satchel'),
      hand = satchel.hand,
      open = satchel.size;
    if (this.cache.satV !== satchel.v || this.cache.satO !== open) {
      this.cache.satV = satchel.v;
      this.cache.satO = open;
      box.dataset.swap = !!hand;
      for (const b of box.children) {
        const i = b.dataset.slot,
          s = i === 'hand' ? hand && { k: hand.k, n: 1 } : satchel.slots[i],
          q = s && powerOf(s.k);
        b.hidden = i === 'hand' ? !hand : +i >= open;
        b.dataset.full = !!s;
        b.dataset.two = !!s && s.n > 1;
        b.style.backgroundColor = q ? '#' + new THREE.Color(q.col).multiplyScalar(0.42).getHexString() : '';
        b.setAttribute('aria-label', q ? (i === 'hand' ? 'Use now: ' : hand ? 'Swap for: ' : 'Use: ') + q.name : 'Empty power slot');
        b.innerHTML = q
          ? `<svg viewBox="0 0 60 60" aria-hidden="true"><path d="${ICON[s.k]}"/></svg>${i === 'hand' ? '<svg class="nrsw-actring" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18"/></svg><b>Use now</b>' : ''}`
          : '';
        b.classList.remove('nrsw-pop');
        if (q) {
          void b.offsetWidth;
          b.classList.add('nrsw-pop');
        }
      }
    }
    if (hand) box.querySelector('.nrsw-hand circle').style.strokeDashoffset = (113.1 * (1 - hand.left / HAND_TIME)).toFixed(1);
    const rest = satchel.rest > 0;
    if (this.cache.satR !== rest) box.dataset.rest = this.cache.satR = rest;
    const keys = hoard.keys;
    if (this.cache.keys !== keys) {
      this.cache.keys = keys;
      const e = $('nrsw-keyhud');
      e.hidden = !keys;
      e.lastElementChild.textContent = keys;
      e.setAttribute('aria-label', keys + ' keys');
    }
  },
  /* what waits on either side of a fork */
  fork(q, keys) {
    const e = $('nrsw-fork'),
      on = q ? q.kind + q.risk + keys : '';
    if (this.cache.fork === on) return;
    this.cache.fork = on;
    e.dataset.on = !!q;
    if (!q) return;
    [...e.children].forEach((c, i) => {
      const risk = (q.risk === 2) === (i === 1),
        [text, k] = SIDES[q.kind][risk ? 1 : 0];
      c.dataset.risk = risk;
      c.querySelector('path').setAttribute('d', icon(k));
      c.querySelector('b').textContent = q.kind === 'vault' && risk ? (keys ? `Costs a key, you have ${keys}` : 'Locked, no key') : text;
    });
  },
  riddle(order, at, hidden, failed) {
    const e = $('nrsw-riddle'),
      on = order ? order.join('') + at + !!hidden + !!failed : '';
    if (this.cache.riddle === on) return;
    this.cache.riddle = on;
    e.dataset.on = !!order && !failed;
    if (!order) return;
    e.innerHTML =
      '<b>Run over these, in this order</b>' +
      order
        .map((n, i) => {
          const g = GLYPHS[n],
            shut = hidden && i >= at;
          return `<svg viewBox="0 0 60 60" data-now="${i === at}" data-done="${i < at}" style="color:#${g.col.toString(16).padStart(6, '0')}">${shut ? '<path d="M20 22a10 10 0 1 1 14 9c-3 2-4 4-4 7M30 46v3" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>' : `<path fill="currentColor" fill-rule="evenodd" d="${g.d}"/>`}</svg>`;
        })
        .join('');
  },
  discs: {},
  meter() {
    if (!motion.live) return;
    const k = motion.steer(),
      d = Math.round((motion.angle - SAVE.neutral) * (SAVE.tiltInvert ? -1 : 1));
    for (const e of document.querySelectorAll('.nrsw-metdot')) e.style.left = (50 + k * 50).toFixed(1) + '%';
    if (this.sheet) this.set('nrsw-mettxt', `${motion.src}: ${d}° ${d < 0 ? 'left' : 'right'}`);
  },
  toast(t, k) {
    if (SAVE.focus && k === 'near') return;
    const e = $('nrsw-toast');
    e.textContent = t;
    e.className = 'nrsw-toast nrsw-t-' + k;
    /* below the name of a new land while that is up */
    e.style.marginTop = performance.now() < (this.cardEnd || 0) ? '62px' : '';
    void e.offsetWidth;
    e.classList.add('nrsw-pop');
  },
  biomeCard(t) {
    const e = $('nrsw-card');
    this.cardEnd = performance.now() + 3300;
    $('nrsw-toast').style.marginTop = '62px';
    e.textContent = t;
    e.classList.remove('nrsw-pop');
    void e.offsetWidth;
    e.classList.add('nrsw-pop');
  },
  levelCard(n, t) {
    if (SAVE.focus) return;
    const e = $('nrsw-level');
    e.firstElementChild.textContent = 'Level ' + n;
    e.lastElementChild.textContent = t;
    e.classList.remove('nrsw-pop');
    void e.offsetWidth;
    e.classList.add('nrsw-pop');
  },
  levelCard2(a, b) {
    if (SAVE.focus) return;
    const e = $('nrsw-level');
    e.firstElementChild.textContent = a;
    e.lastElementChild.textContent = b;
    e.classList.remove('nrsw-pop');
    void e.offsetWidth;
    e.classList.add('nrsw-pop');
  },
  foe(w) {
    const e = $('nrsw-foe'),
      king = !!w && !!w.kind.king, // the King Cobra and the monsters of the outer realms
      /* asleep: only while there is something to know */
      asleep = king && w.st === 'far',
      on = w && w.kind && !!w && (asleep ? w.noise > 4 || w.seen < 6 : (w.on || w.st === 'wake') && w.st !== 'leave');
    if (this.cache.foe !== on) {
      this.cache.foe = on;
      e.dataset.on = on;
    }
    if (!on) return;
    if (king) return this.kingBar(w, asleep);
    const k = w.kind.name + w.hp + '/' + w.hpMax + '/' + w.guard + '/' + (w.st === 'expose');
    if (this.cache.foek === k) return;
    this.cache.foek = k;
    e.dataset.king = e.dataset.asleep = false;
    $('nrsw-foename').textContent = w.kind.name;
    $('nrsw-foefear').setAttribute('d', ICON[FEARS[w.kind.id]]);
    $('nrsw-foefearname').textContent = powerOf(FEARS[w.kind.id]).name;
    $('nrsw-foehp').style.transform = `scaleX(${(w.hp / w.hpMax).toFixed(3)})`;
    $('nrsw-foetip').textContent = w.st === 'expose' ? 'Open: double damage' : `Dodge ${w.guard}/${w.need}`;
    e.dataset.open = w.st === 'expose';
  },
  /* the King Cobra has no fear to name. Awake: strength, and how often it has bitten. Asleep: how much it has heard */
  kingBar(w, asleep) {
    const e = $('nrsw-foe'),
      open = w.st === 'open' || w.st === 'down',
      v = asleep ? Math.round(w.noise / 4) / 25 : w.on ? Math.round((w.hp / w.hpMax) * 100) / 100 : 1,
      k = w.kind.id + asleep + v + open + w.bites + w.guard + w.st;
    if (this.cache.foek === k) return;
    this.cache.foek = k;
    e.dataset.king = true;
    e.dataset.asleep = asleep;
    e.dataset.loud = asleep && v > 0.55;
    e.dataset.open = open;
    $('nrsw-foename').textContent = asleep ? 'King Cobra, asleep' : w.kind.name;
    $('nrsw-foehp').style.transform = `scaleX(${v.toFixed(3)})`;
    $('nrsw-foetip').textContent = asleep
      ? v > 0.55
        ? 'It hears you'
        : 'Noise'
      : w.st === 'open'
        ? 'Dazed: strike or Dash'
        : w.bites
          ? `${w.kind.id === 'cobra' ? 'Bitten' : 'Struck'} ${w.bites} of ${w.limit}`
          : SAVE.focus || !w.guard
            ? ''
            : `Dodge ${Math.min(w.guard, w.need)}/${w.need}`;
  },
  cine(sec) {
    clearTimeout(this.ct);
    if (!sec || !SAVE.bars || (SAVE.focus && state !== 'gameover')) {
      document.body.classList.remove('nrsw-cine');
      return;
    }
    document.body.classList.add('nrsw-cine');
    this.ct = setTimeout(() => document.body.classList.remove('nrsw-cine'), sec * 1000);
  },
  hint(t) {
    const e = $('nrsw-hint');
    if (t) e.textContent = t;
    e.classList.toggle('nrsw-on', !!t);
  },
  teach(type, text) {
    if (!SAVE.tips || SAVE.taught[type] >= 2 || performance.now() < (this.hintEnd || 0)) return false;
    this.hintEnd = performance.now() + 1900;
    const touch = matchMedia('(pointer: coarse)').matches;
    SAVE.taught[type] = (SAVE.taught[type] || 0) + 1;
    this.hint(
      text ||
        {
          low: touch ? 'Swipe up to jump' : 'Up to jump',
          over: touch ? 'Swipe down to slide' : 'Down to slide',
          block: SAVE.tilt && motion.live ? 'Tilt to dodge' : touch ? 'Swipe sideways to dodge' : 'Left or right to dodge',
          tumble: 'Tumbleweed: jump it or dodge',
          spore: 'Spore cloud: slide under or dodge',
          shard: 'Drifting ice: dodge',
          geyser: 'Geyser: dodge, or cross while it sleeps',
          topple: 'Falling pillar: jump it or get clear',
          slider: 'Slider: take the open lane',
          boulder: 'Boulder: get out of its lane',
          swing: 'Hammer: slide under it',
          drop: 'Falling: stay off the marked spot',
          beam: 'Beam: jump when low, slide when high',
          twister: 'Whirlwind: stay clear or be thrown',
          snap: 'Snapper: jump while it lies open',
          gap: touch ? 'Gap: swipe up to jump it' : 'Gap: jump it',
          broken: 'Broken road: take the solid lane',
          spike: 'Spikes: take the clear lane, or jump',
          log: touch ? 'Log: swipe up to jump it' : 'Log: jump it',
          press: 'Closing wall: run to the open lane',
          rotor: 'Blades: leave the middle and jump',
          tentacle: 'Kraken: run to the clear lane, or jump the arm',
          wave: touch ? 'Wave: swipe up to jump it' : 'Wave: jump it',
          mire: 'Soft ground: go round, or jump it',
          avalanche: 'Avalanche: run to the open lane',
          bolt: 'Lightning: leave the marked lanes',
          gale: 'Strong wind: keep to the side it blows from, or slide',
          swoop: 'Young roc: slide under it or change lane',
          darts: touch ? 'Darts: swipe down to slide' : 'Darts: slide under them',
          timber: 'Bamboo falls: low, jump it. High, slide',
          pounce: touch ? 'Panther: swipe down to slide' : 'Panther: slide under it',
          flood: 'Rising water: stay on the slabs',
          spire: 'Spires: change lane between them',
          guard: 'Stone guard: it follows you. Change lane late',
          satchel: touch ? 'Tap the power to use it' : 'Press 1 or 2 to use a power',
          swap: touch ? 'Slots full: tap one to swap, or use it now' : 'Slots full: 1 or 2 swaps, G uses it now',
          charm: touch ? 'Double tap: lucky charm' : 'Q: lucky charm',
          foeBolt: 'Lightning: leave the marked lane',
          foeLow: 'Low wave: jump it',
          foeHigh: 'High wave: slide under',
          foeOrb: 'It follows you: dodge late',
          foeCharge: 'Charge: leave that lane, or Dash into it',
          cobraBite: 'Bite: leave the marked lane',
          cobraLow: touch ? 'Tail: swipe up to jump it' : 'Tail: jump it',
          cobraHigh: touch ? 'Body above: swipe down to slide' : 'Body above: slide under it',
          cobraSpit: 'Venom: take the clean lane, or jump it'
        }[type]
    );
    clearTimeout(this.ht);
    this.ht = setTimeout(() => this.hint(''), 1900);
    persist();
    return true;
  },
  hud() {
    guide.tray(
      !!cobra.hunt && cobra.st !== 'die' && (beforeJungle(G.run) || (jungleStart(G.run) >= 0 && jungleStart(G.run) !== cobra.done))
    );
    this.satchel();
    if (this.cache.purse !== SAVE.coins) {
      const more = SAVE.coins > this.cache.purse,
        e = $('nrsw-coinhud');
      this.cache.purse = SAVE.coins;
      e.textContent = SAVE.coins.toLocaleString('en');
      if (more && performance.now() > (this.coinAt || 0)) {
        this.coinAt = performance.now() + 460;
        e.classList.remove('nrsw-pop');
        requestAnimationFrame(() => e.classList.add('nrsw-pop'));
      }
    }
    /* one disc per running power; its ring counts down */
    for (const q of POWERS) {
      const on = powers.on(q.k);
      let d = this.discs[q.k];
      if (on && !d) {
        d = this.discs[q.k] = document.createElement('div');
        d.innerHTML = `<svg class="nrsw-actring" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18"/></svg><svg class="nrsw-acticon" viewBox="0 0 60 60" aria-hidden="true"><path d="${ICON[q.k]}"/></svg>`;
        d.style.background = '#' + new THREE.Color(q.col).multiplyScalar(0.45).getHexString();
        d.setAttribute('aria-label', q.n || q.k);
        $('nrsw-acts').append(d);
      } else if (!on && d) {
        d.remove();
        delete this.discs[q.k];
      }
      if (on) {
        const k = Math.max(0, Math.ceil(powers.live[q.k]) - 1) / (powers.full[q.k] || 1);
        if (d.k !== k) {
          d.k = k;
          d.querySelector('circle').style.strokeDashoffset = (113.1 * (1 - clamp(k, 0, 1))).toFixed(1);
        }
      }
    }
    this.set('nrsw-dist', Math.max(0, Math.floor(G.run)).toLocaleString('en'));
    this.set('nrsw-score', points().toLocaleString('en'));
    this.set('nrsw-combo', '×' + G.combo);
    this.css('nrsw-combo', 'opacity', G.combo > 1 ? '1' : '0');
    this.css('nrsw-stamfill', 'transform', `scaleX(${(G.stamina / 100).toFixed(3)})`);
    const full = G.stamina > 98 && !G.sprinting && G.winded <= 0;
    if (this.cache.full !== full) {
      this.cache.full = full;
      $('nrsw-stam').dataset.full = full;
    }
    const near = G.gap < 40;
    if (this.cache.near !== near) {
      this.cache.near = near;
      $('nrsw-gap').dataset.near = near;
    }
    const mul = scoreMul();
    this.set('nrsw-lvmini', 'Level ' + G.level + (mul > 1 ? '   ×' + mul : ''));
    const low = G.winded > 0 || G.stamina < 18;
    if (this.cache.low !== low) {
      this.cache.low = low;
      $('nrsw-stam').dataset.low = low;
    }
    if (this.cache.spr !== G.sprinting) {
      this.cache.spr = G.sprinting;
      $('nrsw-stam').dataset.sprint = !!G.sprinting;
    }
    this.css('nrsw-gapdot', 'left', G.gap.toFixed(1) + '%');
    this.css('nrsw-gapfill', 'width', G.gap.toFixed(1) + '%');
    const dg = G.gap < 25;
    if (this.cache.dg !== dg) {
      this.cache.dg = dg;
      $('nrsw-gap').dataset.danger = dg;
    }
    this.set('nrsw-gaptxt', 'Storm ' + Math.round(G.gap) + ' m');
    {
      const q = G.goal;
      this.set('nrsw-goal', q.done ? 'Goal done' : q.k === 'clean' ? q.t : `${q.t} ${Math.floor(q.have)}/${q.n}`);
      if (this.cache.gd !== q.done) {
        this.cache.gd = q.done;
        $('nrsw-goal').dataset.done = q.done;
      }
    }
    if (this.cache.charm !== charm.ready) {
      this.cache.charm = charm.ready;
      const b = $('nrsw-charm');
      b.dataset.ready = charm.ready;
      if (charm.ready) {
        $('nrsw-charmicon').setAttribute('d', ICON[charm.kind]);
        this.teach('charm');
      }
    }
    this.css('nrsw-lvfill', 'transform', `scaleX(${((Math.max(0, G.run) % LEVEL_LEN) / LEVEL_LEN).toFixed(2)})`);
    {
      const c = blade.cool > 0 ? 1 - blade.cool / blade.max : 1,
        on = blade.cool <= 0;
      this.css('nrsw-throwring', 'strokeDashoffset', (163.4 * (1 - c)).toFixed(1));
      if (this.cache.thr !== on) {
        this.cache.thr = on;
        $('nrsw-throw').dataset.ready = on;
      }
    }
    const c = p.cool > 0 ? 1 - p.cool / (DASH_COOLDOWN * (hero().coolMul || 1)) : 1;
    this.css('nrsw-dashring', 'strokeDashoffset', (163.4 * (1 - c)).toFixed(1));
    const rd = p.cool <= 0;
    if (this.cache.rd !== rd) {
      this.cache.rd = rd;
      $('nrsw-dash').dataset.ready = rd;
    }
    this.set('nrsw-dashtxt', rd ? '' : Math.ceil(p.cool));
  }
};
