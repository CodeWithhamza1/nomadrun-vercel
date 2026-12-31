import { audio } from '../audio/audio.js';
import { LANE } from '../core/constants.js';
import { buzz, clamp, pick, rand } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { biomeAt } from '../data/biomes.js';
import { hero } from '../data/heroes.js';
import { baseSpeed } from '../data/levels.js';
import { powerOf } from '../data/powers.js';
import { PAY, REVIVE } from '../data/economy.js';
import { events } from './events.js';
import { forks } from './forks.js';
import { gearFx } from './gear-effects.js';
import { hoard } from './hoard.js';
import { satchel } from './satchel.js';
import { cobra } from './cobra.js';
import { fighting, foe } from './foes.js';
import { give, shatter } from './obstacles.js';
import { quests } from './quests.js';
import { charm } from './charm.js';
import { director } from './director.js';
import { G, go, p, state } from './state.js';
import { found } from './shards.js';
import { track } from './track.js';
import { train } from './train.js';
import { profile } from '../player/profile.js';
import { stage } from '../render/stage.js';
import { ui } from '../ui/ui.js';

/* --- coins --- */
export const coins = {
  /* road: picked up while running. Only that is doubled; a reward is what it says it is */
  add(n, why, road) {
    const m = n * (road && powers.on('double') ? 2 : 1);
    profile.add('coins', m);
    SAVE.coins += m;
    G.coins += m;
    if (!why) return m;
    audio.play('coins');
    ui.toast(why + '  +' + m + ' coins', 'relic');
    return m;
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
  price(n) {
    if (!n && hoard.opened(3)) return 0;
    return REVIVE[Math.min(n, REVIVE.length - 1)];
  },
  get cost() {
    return this.price(G.revives || 0);
  },
  get next() {
    return this.price((G.revives || 0) + 1);
  },
  use() {
    if (state !== 'gameover' || G.dead < 0.6 || !hoard.pay(this.cost)) return false;
    G.revives++;
    director.breath(0.2);
    profile.add('continues');
    quests.mark('continue');
    /* the crash was a hit like any other */
    quests.mark('hit');
    G.hitThisLevel = true;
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
      lv: 0,
      slide: 0,
      roll: 0,
      stumble: 0,
      chill: 0,
      haze: 0,
      mire: 0,
      safe: 3.2,
      fly: 0,
      air: 0,
      held: false,
      clean: false,
      qslide: false,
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
    /* one that was beaten in the last moment stays beaten */
    const w = foe();
    if (w.on && !['leave', 'die'].includes(w.st)) {
      w.clearShots();
      w.set('stalk');
      w.wait = 3.2;
      w.rammed = false;
      w.bites = 0;
    }
    ui.closeSheet();
    go('playing');
    G.slow = 0.2;
    audio.play('revive');
    ui.flash();
    ui.toast('Back on your feet', 'relic');
    stage.fx.burst(p.x, 1, 0, 26, 0xffd27a, 4, 0.1, 1, 0);
    return true;
  }
};
/* --- what each power does. game/satchel.js decides when --- */
export const powers = {
  live: {},
  full: {},
  guardT: 0,
  last: '',
  calm: 1, // how fast time runs while the eagle eye is open
  reset() {
    this.live = {};
    this.full = {};
    this.guardT = 0;
    p.shield = hero().guard ? 1 : 0;
    p.fly = 0;
    p.air = 0;
    p.twins = 0;
    p.plate = 0;
    this.still = 0;
    this.calm = 1;
    this.laid = this.grow = this.burnT = this.beat = 0;
    this.way = undefined;
    this.midas = false;
    this.leaf = false;
  },
  on(k) {
    return (this.live[k] || 0) > 0;
  },
  fire(k) {
    const q = powerOf(k),
      sec = q.sec * (hero().last || 1) * (1 + 0.1 * train('long'));
    audio.play('powerUse', 0, { k });
    buzz(30);
    if (sec) {
      this.live[k] = Math.min(sec * 2, (this.live[k] || 0) + sec);
      this.full[k] = this.live[k];
    }
    gearFx.cast(k, q.col);
    if (k === 'shield') p.shield = 2;
    if (k === 'carpet') {
      p.fly = Math.max(p.fly, this.live.carpet);
      p.slide = 0;
      p.vy = 0;
      for (let i = 0; i < 10; i++)
        track.motes.push({
          s: G.dist + 14 + i * Math.max(2.6, (G.speed * sec) / 13),
          x: Math.round(Math.sin(i * 0.8) * 1.3) * LANE,
          y: 4.3,
          c: 1
        });
    }
    if (k === 'rush') {
      p.fly = Math.max(p.fly, this.live.rush);
      p.slide = 0;
      p.vy = 0;
      p.safe = Math.max(p.safe, 0.5);
    }
    if (k === 'mirage') p.twins = 2;
    if (k === 'cedar') p.shield = 2;
    if (k === 'dawn') {
      p.haze = p.chill = 0;
      this.dawnGap = G.gap;
      if (['night', 'rain', 'dust'].includes(events.k)) events.end();
    }
    if (k === 'royal') this.laid = Math.max(this.laid, G.dist + 16);
    if (k === 'tide') p.mire = 0;
    if (k === 'feather') this.leaf = false;
    if (k === 'chest') this.open();
    if (k === 'gust') {
      G.gap = Math.min(100, G.gap + 40);
      G.stamina = 100;
      G.winded = 0;
    }
    if (k === 'horn' || k === 'c_storm') cobra.hear(100);
    else if (k !== 'slow' && k !== 'feather') cobra.hear(6);
    if (k === 'horn') {
      stage.shake = 0.9;
      stage.flash = 0.7;
      audio.play('horn');
      audio.play('smash');
      this.burn(Math.max(48, G.speed * 1.9));
      if (fighting()) {
        foe().clearShots();
        foe().struck({ x: foe().pos.x, y: 1.8, z: foe().pos.z }, 3);
      }
    }
  },
  /* what two powers do together (data/combos.js) */
  combo(k) {
    if (k === 'c_storm') {
      this.burn(Math.max(60, G.speed * 2));
      if (fighting()) {
        foe().clearShots();
        foe().struck({ x: foe().pos.x, y: 1.8, z: foe().pos.z }, 4);
      }
    }
    if (k === 'c_still') this.still = 8;
    if (k === 'c_bronze') p.plate = 1;
    if (k === 'c_leaf') this.leaf = true;
    if (k === 'c_wind' && this.on('carpet')) p.fly = this.live.carpet = this.full.carpet = this.live.carpet + 3;
    if (k === 'c_midas') this.midas = true;
    if (k === 'c_monsoon') G.gap = 100;
    if (k === 'c_hearth') {
      G.stamina = 100;
      charm.add(charm.need);
    }
    if (k === 'c_ghosts') {
      /* also when both have just been spent */
      if (!this.on('mirage')) this.live.mirage = this.full.mirage = 15;
      p.twins = 3;
    }
  },
  /* everything on the road up to `reach` metres ahead that can break, does */
  burn(reach) {
    for (const o of track.obs)
      if (o.type !== 'pit' && o.type !== 'mire' && !o.solid && !o.gone && !o.passed && o.s - G.dist > 1 && o.s - G.dist < reach) {
        if (['beam', 'twister', 'geyser', 'spore'].includes(o.type)) o.passed = o.gone = true;
        else shatter(o);
      }
  },
  /* mirror dance: a flash of light clears the lane she steps into */
  flash(lane) {
    const x = (lane - 1) * LANE,
      reach = Math.max(20, G.speed * 1.2);
    let n = 0;
    for (const o of track.obs) {
      const d = o.s - G.dist;
      if (o.type === 'pit' || o.solid || o.gone || o.passed || d < 0.5 || d > reach || Math.abs(o.x - x) > o.hw + 0.5) continue;
      if (['geyser', 'beam', 'spore', 'twister', 'mire'].includes(o.type)) o.passed = o.gone = true;
      else shatter(o);
      stage.fx.burst(x, 1.1, -d, 18, pick([0xf2c6ff, 0xffffff, 0xffe08a]), 4, 0.11, 0.7, -1);
      n++;
    }
    for (let i = 0; i < 3; i++) gearFx.ring({ col: 0xf2c6ff, y: 1, z: -2 - i * 5, vz: -40, r: 0.7, vr: 2.4, life: 0.4 });
    if (n) audio.play('mirrorBreak');
  },
  /* royal road: coins where the road is free. Every few metres the lane nearest to the last one that nothing stands in */
  lay() {
    while (this.laid < G.dist + Math.max(60, G.speed * 2.6)) {
      const s = (this.laid += 6),
        free = [0, 1, 2].filter(
          (l) =>
            forks.open(l) &&
            !track.obs.some((o) => !o.gone && Math.abs(o.s - s) < 7 + (o.hd || 0) && Math.abs(o.x - (l - 1) * LANE) < o.hw + 0.5)
        );
      if (!free.length) continue;
      const was = this.way === undefined ? p.lane : this.way;
      this.way = free.sort((a, b) => Math.abs(a - was) - Math.abs(b - was))[0];
      track.motes.push({ s, x: (this.way - 1) * LANE, y: 0.85, c: 1 });
    }
  },
  /* eagle eye: is something about to hit him that he has not dodged yet? */
  danger() {
    if (p.safe > 0 || p.fly > 0 || p.dash > 0) return false;
    for (const o of track.obs) {
      const d = o.s - (o.hd || 0) - G.dist;
      if (o.gone || o.passed || d < 0 || d > G.speed * 0.62 + 2 || Math.abs(o.x - p.x) > o.hw + 0.4) continue;
      if (o.type === 'pit' ? p.y > 0.3 : p.y > 0.9 || p.slide > 0.1) continue;
      return true;
    }
    return false;
  },
  /* a hit was about to land: does a shield take it? */
  absorb() {
    if (!p.shield) return this.twin();
    if (p.plate) {
      p.plate = 0;
      p.safe = Math.max(p.safe, 1.2);
      audio.play('shieldBreak', 0, { rate: 0.7 });
      ui.toast('Bronze holds', 'power');
      return true;
    }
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
    if (r < 0.4) return hoard.open(false);
    audio.play('relic');
    if (r < 0.6) {
      G.score += 200 * G.level;
      say('Chest  +' + 200 * G.level + ' score');
    } else if (r < 0.78) {
      charm.add(charm.need);
      say('Chest  lucky charm charged');
    } else if (r < 0.9) {
      G.gap = 100;
      G.stamina = 100;
      say('Chest  the storm falls back');
    } else say('Chest  ' + found(biomeAt(G.run)));
  },
  tick(dt) {
    for (const k in this.live)
      if (this.live[k] > 0 && (this.live[k] -= dt) <= 0) {
        this.live[k] = 0;
        if ((k === 'shield' || k === 'cedar') && p.shield === 2 && !this.on('shield') && !this.on('cedar')) p.shield = p.plate = 0;
        if (k === 'gold') this.midas = false;
        if (k === 'feather') this.leaf = false;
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
    /* the dawn lamp: the storm keeps its distance, and no jinn can bear the light */
    if (this.on('dawn')) {
      G.gap = this.dawnGap = Math.min(100, Math.max(G.gap, this.dawnGap + dt * 2.5));
      p.haze = 0;
      if (fighting() && (this.burnT = (this.burnT || 0) - dt) <= 0) {
        this.burnT = 1.1;
        foe().struck({ x: foe().pos.x, y: 1.8, z: foe().pos.z }, 1);
        stage.fx.burst(foe().pos.x, 2, foe().pos.z, 14, 0xffd27a, 4, 0.14, 0.7, 1);
      }
      if (Math.random() < dt * 14)
        stage.fx.add(
          p.x + rand(-1.4, 1.4),
          p.y + rand(0.6, 2.6),
          rand(-2, 0.4),
          rand(-0.3, 0.3),
          rand(0.2, 0.9),
          5,
          0.05,
          0.8,
          0xffd68a,
          0,
          0.9,
          0.4
        );
    }
    /* golden touch: whatever stands in the way becomes a handful of coins just before it matters */
    if (this.on('gold'))
      for (const o of track.obs) {
        const d = o.s - G.dist;
        if (o.type === 'pit' || o.solid || o.gone || o.passed || d < 0 || d > G.speed * 0.6 + 4 || Math.abs(o.x - p.x) > o.hw + 0.4)
          continue;
        if (['geyser', 'beam', 'spore', 'twister'].includes(o.type)) o.passed = o.gone = true;
        else shatter(o);
        stage.fx.burst(p.x, 1.1, -d, 16, 0xffd21f, 4, 0.1, 0.7, -2);
        for (let i = 0; i < 2; i++) track.motes.push({ s: o.s + (i - 0.5) * 2.4, x: p.x, y: p.y + 0.85, c: this.midas ? 2 : 1 });
      }
    /* ember heart: what blocks the lane melts while there is still time to see it go */
    if (this.on('ember'))
      for (const o of track.obs) {
        const d = o.s - G.dist;
        if (o.type === 'pit' || o.solid || o.gone || o.passed || d < 0 || d > G.speed * 0.75 + 4 || Math.abs(o.x - p.x) > o.hw + 0.4)
          continue;
        if (['geyser', 'beam', 'spore', 'twister', 'mire'].includes(o.type)) o.passed = o.gone = true;
        else shatter(o);
        stage.fx.burst(o.x, 1, -d, 20, 0xff7a3c, 4, 0.16, 0.8, 1);
      }
    /* cedar ward: a broken shield grows back */
    if (this.on('cedar') && !p.shield && (this.grow = (this.grow || 0) + dt) > 5) {
      this.grow = 0;
      p.shield = 2;
      audio.play('power');
    }
    this.still = Math.max(0, this.still - dt);
    if (this.on('royal')) this.lay();
    else this.way = undefined;
    /* quick to slow, gentle to let go. `dt` is slowed already, so the way back is measured in the same slow time */
    const eye = this.on('eagle') && this.danger() ? 0.45 : 1;
    if (this.calm !== eye)
      this.calm = Math.abs(this.calm - eye) < 0.01 ? eye : this.calm + (eye - this.calm) * (1 - Math.exp(-(eye < 1 ? 16 : 7) * dt));
    /* war drum: one beat every .8 s breaks the nearest thing standing in the runner's way */
    if (this.on('drum') && (this.beat = (this.beat || 0) - dt) <= 0) {
      this.beat = 0.8;
      audio.play('drumBeat');
      cobra.hear(16);
      let best = null;
      for (const o of track.obs) {
        const d = o.s - G.dist;
        if (
          o.type !== 'pit' &&
          !o.solid &&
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
