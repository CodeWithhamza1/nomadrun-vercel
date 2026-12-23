import { audio } from '../audio/audio.js';
import { LANE } from '../core/constants.js';
import { buzz, clamp, pick, rand } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { BIOMES, biomeAt } from '../data/biomes.js';
import { hero } from '../data/heroes.js';
import { baseSpeed } from '../data/levels.js';
import { POWERS, powerOf } from '../data/powers.js';
import { gearFx } from './gear-effects.js';
import { warden } from './jinn.js';
import { blade } from './khanjar.js';
import { give, shatter } from './obstacles.js';
import { quests } from './quests.js';
import { charm } from './charm.js';
import { G, go, p, state } from './state.js';
import { track } from './track.js';
import { train } from './train.js';
import { profile } from '../player/profile.js';
import { stage } from '../render/stage.js';
import { ui } from '../ui/ui.js';

/* --- coins --- */
export const coins = {
  add(n, why) {
    const m = n * (powers.on('double') ? 2 : 1);
    profile.add('coins', m);
    SAVE.coins += m;
    G.coins += m;
    if (why) ui.toast(why + '  +' + m + ' coins', 'relic');
  },
  spend(n) {
    if (SAVE.coins < n) return false;
    SAVE.coins -= n;
    profile.add('spent', n);
    persist();
    return true;
  }
};
/* --- continue from the game-over point --- */
export const revive = {
  get cost() {
    return Math.round((50 * Math.pow(2, Math.min(8, G.revives || 0)) * (1 - 0.1 * train('grit'))) / 5) * 5;
  },
  use() {
    if (state !== 'gameover' || G.dead < 0.6 || !coins.spend(this.cost)) return false;
    G.revives++;
    profile.add('continues');
    quests.mark('continue');
    /* a clean stretch to land on, a head start on the storm, and a few safe seconds */
    for (let i = track.obs.length - 1; i >= 0; i--) {
      const o = track.obs[i],
        d = o.s - G.dist;
      if (o.type === 'pit' ? !o.ravine && Math.abs(d) < o.hd + 12 + baseSpeed(G.run) : d > -14 && d < 26 + baseSpeed(G.run) * 1.4) {
        give(o.mesh);
        track.obs.splice(i, 1);
      }
    }
    const lane = clamp(Math.round(p.x / LANE) + 1, 0, 2);
    Object.assign(p, {
      lane,
      prevLane: lane,
      x: (lane - 1) * LANE,
      from: 0,
      to: (lane - 1) * LANE,
      lt: 1,
      laneAge: 9,
      y: 0,
      vy: 0,
      vx: 0,
      slide: 0,
      stumble: 0,
      chill: 0,
      haze: 0,
      safe: 3.2,
      fly: 0,
      held: false,
      buffer: 0
    });
    stage.nomad.tumble = 0;
    stage.nomad.pose.fall = 0;
    G.gap = Math.max(G.gap, 58);
    G.stamina = Math.max(G.stamina, 60);
    G.winded = 0;
    G.speed = baseSpeed(G.run) * 0.7;
    G.dead = 0;
    G.cause = '';
    if (warden.on) {
      warden.clearShots();
      warden.set('stalk');
      warden.wait = 3.2;
      warden.rammed = false;
    }
    ui.closeSheet();
    go('playing');
    G.slow = 0.2;
    audio.play('relic');
    ui.flash();
    ui.toast('Back on your feet', 'relic');
    stage.fx.burst(p.x, 1, 0, 26, 0xffd27a, 4, 0.1, 1, 0);
    return true;
  }
};
/* --- power-ups: they start the moment they are picked up; a second one of the same kind adds its time --- */
export const powers = {
  live: {},
  full: {},
  guardT: 0,
  last: '',
  reset() {
    this.live = {};
    this.full = {};
    this.guardT = 0;
    p.shield = hero().guard ? 1 : 0;
    p.fly = 0;
    p.air = 0;
    p.twins = 0;
  },
  on(k) {
    return (this.live[k] || 0) > 0;
  },
  roll() {
    const c = POWERS.filter((q) => q.k !== this.last && (!q.only || hero().own === q.k) && !(q.k === 'fire' && !SAVE.jinn));
    let r = rand(c.reduce((a, q) => a + q.w, 0));
    for (const q of c) if ((r -= q.w) <= 0) return (this.last = q.k);
    return (this.last = 'magnet');
  },
  pick(k) {
    const q = powerOf(k);
    audio.play('power');
    stage.fx.burst(p.x, p.y + 1.2, 0, SAVE.focus ? 6 : 16, q.col, 3, 0.08, 0.5, 0);
    ui.toast(SAVE.focus ? q.name : q.name + '\n' + q.tip, 'power');
    profile.add('power');
    profile.tally('powers', k);
    quests.mark('power');
    this.fire(k);
  },
  fire(k) {
    const q = powerOf(k),
      sec = q.sec * (hero().last || 1) * (1 + 0.1 * train('long'));
    audio.play('powerUse');
    buzz(30);
    if (sec) {
      this.live[k] = Math.min(sec * 2, (this.live[k] || 0) + sec);
      this.full[k] = this.live[k];
    }
    gearFx.cast(k, q.col);
    if (k === 'shield') p.shield = 2;
    if (k === 'carpet') {
      p.fly = this.live.carpet;
      p.slide = 0;
      p.vy = 0;
      for (let i = 0; i < 26; i++)
        track.motes.push({
          s: G.dist + 14 + i * Math.max(2.6, (G.speed * sec) / 34),
          x: Math.round(Math.sin(i * 0.32) * 1.3) * LANE,
          y: 4.3,
          c: 1
        });
      audio.play('whoosh', 0, { rate: 0.7, vol: 1.4 });
    }
    if (k === 'rush') {
      p.fly = this.live.rush;
      p.slide = 0;
      p.vy = 0;
      p.safe = Math.max(p.safe, 0.5);
      audio.play('dash');
    }
    if (k === 'mirage') p.twins = 2;
    if (k === 'chest') this.open();
    if (k === 'gust') {
      G.gap = Math.min(100, G.gap + 40);
      G.stamina = 100;
      G.winded = 0;
      audio.play('dash');
    }
    if (k === 'horn') {
      stage.shake = 0.9;
      stage.flash = 0.7;
      audio.play('horn');
      audio.play('smash');
      for (const o of track.obs)
        if (o.type !== 'pit' && !o.gone && !o.passed && o.s - G.dist > 1 && o.s - G.dist < Math.max(48, G.speed * 1.9)) {
          if (['beam', 'twister', 'geyser', 'spore'].includes(o.type)) o.passed = o.gone = true;
          else shatter(o);
        }
      if (blade.fighting()) {
        warden.clearShots();
        warden.struck({ x: warden.pos.x, y: 1.8, z: warden.pos.z }, 3);
      }
    }
  },
  /* a hit was about to land: does a shield take it? */
  absorb() {
    if (!p.shield) return this.twin();
    p.shield = 0;
    this.live.shield = 0;
    this.guardT = 0;
    p.safe = Math.max(p.safe, 1.5);
    stage.shake = Math.max(stage.shake, 0.6);
    audio.play('shieldBreak');
    buzz(60);
    ui.toast('Shield broken', 'warn');
    stage.fx.burst(p.x, 1.2, 0, 26, 0xffc93f, 5, 0.12, 0.8, -3);
    return true;
  },
  /* a twin steps in front */
  twin() {
    if (!p.twins || !this.on('mirage')) return false;
    if (!--p.twins) this.live.mirage = 0;
    p.safe = Math.max(p.safe, 1.3);
    stage.shake = Math.max(stage.shake, 0.4);
    audio.play('shieldBreak');
    buzz(40);
    ui.toast(p.twins ? 'A twin took it, one left' : 'The last twin took it', 'warn');
    stage.fx.burst(p.x, 1.1, 0, 22, 0x8fd8ff, 4, 0.1, 0.8, 0);
    return true;
  },
  /* caravan chest: one of five surprises */
  open() {
    const r = Math.random(),
      say = (t) => ui.toast(t, 'relic');
    audio.play('relic');
    if (r < 0.4) {
      const n = Math.min(60, 20 + G.level * 2);
      coins.add(n, 'Chest');
    } else if (r < 0.6) {
      G.score += 200 * G.level;
      say('Chest  +' + 200 * G.level + ' score');
    } else if (r < 0.78) {
      charm.add(charm.need);
      say('Chest  talisman charged');
    } else if (r < 0.9) {
      G.gap = 100;
      G.stamina = 100;
      say('Chest  the storm falls back');
    } else {
      const b = biomeAt(G.run);
      SAVE.shards[b]++;
      G.relics++;
      profile.add('relics');
      say('Chest  ' + BIOMES[b].shard);
    }
  },
  tick(dt) {
    for (const k in this.live)
      if (this.live[k] > 0 && (this.live[k] -= dt) <= 0) {
        this.live[k] = 0;
        if (k === 'shield' && p.shield === 2) p.shield = 0;
        if (k === 'mirage') p.twins = 0;
        if (k === 'veil') p.safe = Math.max(p.safe, 0.8);
        audio.play('powerEnd');
      }
    if (this.on('veil')) {
      p.safe = Math.max(p.safe, 0.06);
      if (Math.random() < dt * 16)
        stage.fx.add(
          p.x + rand(-0.6, 0.6),
          p.y + rand(0.2, 1.9),
          rand(-0.3, 0.4),
          rand(-0.6, 0.6),
          rand(-0.3, 0.7),
          4,
          0.07,
          0.7,
          pick([0xff7fa6, 0xffc2d4, 0xd9456f]),
          -1,
          1,
          0.2
        );
    }
    /* golden touch: whatever stands in the way becomes a handful of coins just before it matters */
    if (this.on('gold'))
      for (const o of track.obs) {
        const d = o.s - G.dist;
        if (o.type === 'pit' || o.gone || o.passed || d < 0 || d > G.speed * 0.6 + 4 || Math.abs(o.x - p.x) > o.hw + 0.4) continue;
        if (['geyser', 'beam', 'spore', 'twister'].includes(o.type)) o.passed = o.gone = true;
        else shatter(o);
        stage.fx.burst(p.x, 1.1, -d, 16, 0xffd21f, 4, 0.1, 0.7, -2);
        for (let i = 0; i < 4; i++) track.motes.push({ s: o.s + (i - 1) * 1.6, x: p.x, y: p.y + 0.85, c: 1 });
      }
    /* war drum: one beat every .8 s breaks the nearest thing standing in the runner's way */
    if (this.on('drum') && (this.beat = (this.beat || 0) - dt) <= 0) {
      this.beat = 0.8;
      audio.play('thud', 0, { vol: 0.7, rate: 1.4 });
      let best = null;
      for (const o of track.obs) {
        const d = o.s - G.dist;
        if (
          o.type !== 'pit' &&
          !o.gone &&
          !o.passed &&
          d > 1.5 &&
          d < Math.max(20, G.speed * 1.5) &&
          Math.abs(o.x - p.x) < o.hw + 0.5 &&
          (!best || o.s < best.s)
        )
          best = o;
      }
      if (best) {
        if (['geyser', 'beam', 'spore', 'twister'].includes(best.type)) best.passed = best.gone = true;
        else shatter(best);
        coins.add(1);
        gearFx.ring({ col: 0xe8973a, y: 1, z: -1, vz: -60, r: 0.6, vr: 2, life: 0.4 });
      }
    }
    const h = hero();
    if (h.guard && !p.shield && (this.guardT += dt) > h.guard) {
      this.guardT = 0;
      p.shield = 1;
      audio.play('power');
      ui.toast('Shield ready', 'near');
    }
    /* coins and motes drift to the runner */
    const mag = this.on('magnet') || this.on('rush'),
      R = mag ? 9 : h.pull || 0;
    if (R)
      for (const m of track.motes) {
        const dz = m.s - G.dist;
        if (m.dead || dz > (mag ? 36 : 20) || dz < -1 || Math.abs(m.x - p.x) > R || (!mag && m.y > 3)) continue;
        const k = 1 - Math.exp(-(mag ? 9 : 7) * dt);
        m.x += (p.x - m.x) * k;
        m.y += (p.y + 0.9 - m.y) * k;
        m.s -= Math.max(0, dz) * k * 0.5;
      }
  }
};
