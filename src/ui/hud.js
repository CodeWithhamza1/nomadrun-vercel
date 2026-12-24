import * as THREE from 'three';
import { DASH_COOLDOWN, LEVEL_LEN } from '../core/constants.js';
import { $, clamp } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { hero } from '../data/heroes.js';
import { ICON, POWERS } from '../data/powers.js';
import { blade } from '../game/khanjar.js';
import { charm } from '../game/charm.js';
import { powers } from '../game/powerups.js';
import { scoreMul } from '../game/rules.js';
import { G, p, state } from '../game/state.js';
import { motion } from '../input/motion.js';

export const hudUi = {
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
    void e.offsetWidth;
    e.classList.add('nrsw-pop');
  },
  biomeCard(t) {
    const e = $('nrsw-card');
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
      on = w && w.kind && !!w && w.on && w.st !== 'leave';
    if (this.cache.foe !== on) {
      this.cache.foe = on;
      e.dataset.on = on;
    }
    if (!on) return;
    const k = w.kind.name + w.hp + '/' + w.hpMax + '/' + w.guard + '/' + (w.st === 'expose');
    if (this.cache.foek === k) return;
    this.cache.foek = k;
    $('nrsw-foename').textContent = w.kind.name;
    $('nrsw-foehp').style.transform = `scaleX(${(w.hp / w.hpMax).toFixed(3)})`;
    $('nrsw-foetip').textContent = w.st === 'expose' ? 'Open: double damage' : `Dodge ${w.guard}/${w.need}`;
    e.dataset.open = w.st === 'expose';
  },
  cine(sec) {
    if (!SAVE.bars || (SAVE.focus && state !== 'gameover')) {
      document.body.classList.remove('nrsw-cine');
      return;
    }
    document.body.classList.add('nrsw-cine');
    clearTimeout(this.ct);
    this.ct = setTimeout(() => document.body.classList.remove('nrsw-cine'), sec * 1000);
  },
  hint(t) {
    const e = $('nrsw-hint');
    if (t) e.textContent = t;
    e.classList.toggle('nrsw-on', !!t);
  },
  teach(type) {
    if (!SAVE.tips || SAVE.taught[type] >= 2 || performance.now() < (this.hintEnd || 0)) return;
    this.hintEnd = performance.now() + 1300;
    const touch = matchMedia('(pointer: coarse)').matches;
    SAVE.taught[type] = (SAVE.taught[type] || 0) + 1;
    this.hint(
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
        hawk: 'Hawk: it follows you. Slide under, or dodge late',
        press: 'Closing wall: run to the open lane',
        rotor: 'Blades: leave the middle and jump',
        serpent: 'Serpent: take the middle and slide',
        tentacle: 'Kraken: run to the clear lane, or jump the arm',
        crab: 'Crab: jump it or dodge',
        wave: touch ? 'Wave: swipe up to jump it' : 'Wave: jump it',
        mire: 'Soft ground: go round, or jump it',
        spire: 'Spires: change lane between them',
        charm: touch ? 'Double tap: talisman' : 'Q: talisman',
        foeBolt: 'Lightning: leave the marked lane',
        foeLow: 'Low wave: jump it',
        foeHigh: 'High wave: slide under',
        foeOrb: 'It follows you: dodge late',
        foeCharge: 'Charge: leave that lane, or Dash into it'
      }[type]
    );
    clearTimeout(this.ht);
    this.ht = setTimeout(() => this.hint(''), 1900);
    persist();
  },
  hud() {
    this.set('nrsw-coinhud', SAVE.coins.toLocaleString('en'));
    {
      let h = '';
      for (const q of POWERS) if (powers.on(q.k)) h += q.k + Math.ceil(powers.live[q.k]) + ';';
      if (this.cache.acts !== h) {
        this.cache.acts = h;
        const box = $('nrsw-acts');
        box.textContent = '';
        for (const q of POWERS)
          if (powers.on(q.k)) {
            const d = document.createElement('div');
            d.innerHTML = `<svg viewBox="0 0 60 60" aria-hidden="true"><path d="${ICON[q.k]}"/></svg><span>${Math.ceil(powers.live[q.k])}</span><i style="transform:scaleX(${clamp(powers.live[q.k] / (powers.full[q.k] || 1), 0, 1).toFixed(2)})"></i>`;
            d.style.background = '#' + new THREE.Color(q.col).multiplyScalar(0.45).getHexString();
            box.append(d);
          }
      }
    }
    this.set('nrsw-dist', Math.max(0, Math.floor(G.run)) + ' m');
    this.set('nrsw-score', Math.floor(G.score).toLocaleString('en'));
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
    this.set('nrsw-lvmini', 'Level ' + G.level + (mul > 1 ? '  score ×' + mul : ''));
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
    this.set('nrsw-lvtxt', 'Level ' + G.level);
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
    this.set('nrsw-dashtxt', rd ? 'Dash' : Math.ceil(p.cool));
  }
};
