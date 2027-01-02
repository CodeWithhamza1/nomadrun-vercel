import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { BIOME_LEN, LANE } from '../core/constants.js';
import { buzz, clamp, damp, lerp, pick, rand, smooth } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { biomeAt } from '../data/biomes.js';
import { hero } from '../data/heroes.js';
import { tune } from '../data/levels.js';
import { BLOWS, HEARTS, SPOILS, titanOf } from '../data/titans.js';
import { cobra } from './cobra.js';
import { debris } from './debris.js';
import { forks } from './forks.js';
import { mind } from './jinn-mind.js';
import { warden } from './jinn.js';
import { crossMark, laneMark, pulse } from './marks.js';
import { give } from './obstacles.js';
import { coins, powers } from './powerups.js';
import { quests } from './quests.js';
import { boltShape } from './realm-traps.js';
import { riddle } from './riddle.js';
import { comboUp, secondWind, slip } from './rules.js';
import { G, go, p, state } from './state.js';
import { WAYS } from './titan-ways.js';
import { track } from './track.js';
import { profile } from '../player/profile.js';
import { U, stage } from '../render/stage.js';
import { ui } from '../ui/ui.js';
import { blows, flash } from '../world/titans/blows.js';

/* The five monsters of the outer realms: one fight, five ways of moving (titan-ways.js). Whether and where one is met has been
   settled before the run (omens.js); it stays in its own land, and a run that has been through it once is done with it.

   st   away                    nothing of it to see
        omen                    a sign that it is near: nothing attacks yet, and no trap is set any more
        enter, stalk, strike,   the fight. `shots` holds what is on its way to the runner, each with `eta`, the seconds until
        past, open, reel        it arrives. past: it has gone by him and comes round again
        die, leave              the end of it

   Every attack shows where it will fall at least a second before, and leaves one clean answer. What is dodged tires it: after
   `need` dodges it is dazed, and whoever dashes into it then wounds it badly. */
const _v = new THREE.Vector3();
const PAD = { claw: 0.55, low: 0.7, high: 0.7, two: 0.55 };
const DURATION = 70; // seconds after which it has had enough

export const titan = {
  on: false,
  st: 'away',
  t: 0,
  kind: titanOf('frost'),
  way: null,
  pos: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  goal: new THREE.Vector3(),
  shots: [],
  plan: [],
  side: 1,
  hp: 1,
  hpMax: 1,
  bites: 0,
  limit: 3,

  /* ---- before and between ---- */
  reset() {
    this.stop();
    this.st = 'away';
    this.plan = (G.omens || []).map((o) => ({ ...o }));
    if (this.way) this.way.hide();
    stage.dusk = 0;
  },
  /* the shapes of whatever this run will meet are made while nobody is running */
  ready() {
    for (const o of G.omens || []) WAYS[o.id].make();
  },
  stop() {
    this.on = false;
    this.clearShots();
    if (track.duel && !warden.on && !cobra.on) track.duel = false;
    if (audio.duel && audio.foe === this.kind.id) {
      audio.duel = false;
      audio.part();
    }
    if (this.st !== 'away') ui.foe(null);
  },
  /* nothing else may have the road where it is about to appear, or is fighting */
  holds(run) {
    if (this.on || this.st === 'omen') return true;
    return SAVE.jinn > 0 && this.plan.some((o) => !o.done && run > o.at - 130 && run < (o.n + 1) * BIOME_LEN - 30);
  },
  set(st) {
    this.st = st;
    this.t = 0;
  },
  say(n, o) {
    audio.play('tt_' + this.kind.id + '_' + n, 0, { at: [this.pos.x, this.pos.z], still: 1, close: 1, ...o });
  },

  /* ---- meeting it ---- */
  watch() {
    const o = this.on ? this.now : this.plan.find((q) => !q.done);
    if (!o || (!SAVE.jinn && !this.on)) return;
    const end = (o.n + 1) * BIOME_LEN;
    if (this.st === 'away') {
      if (!o.heard && G.run > o.at - 420) {
        /* its voice is fetched while it is still a long way off */
        o.heard = true;
        WAYS[o.id].make();
        audio.meet(o.id);
      }
      if (G.run < o.at - 105) return;
      /* too late for a fight worth having: it stays hidden this time */
      if (G.run > end - 330 || G.run < 0) return void (o.done = true);
      if (warden.on && warden.st !== 'leave' && !warden.shots.length && warden.st !== 'enter') warden.end(false);
      if (warden.st !== 'away' || track.ride || track.zone || forks.cur || riddle.now || cobra.st !== 'away') return;
      this.kind = titanOf(o.id);
      this.way = WAYS[o.id].make();
      this.now = o;
      this.pos.set(0, 0, -60);
      this.set('omen');
      ui.toast(this.kind.omen, 'warn');
      this.say('omen', { vol: 0.8 });
      audio.meet(o.id);
      buzz(40);
      return;
    }
    if (this.st === 'omen') {
      if (this.t > 3.4 && !(p.dash > 0 || p.fly > 0 || p.ride)) this.begin();
      return;
    }
    if (this.on && !['leave', 'die'].includes(this.st) && (G.run > end - 120 || this.dur > DURATION) && !this.shots.length) this.leave();
  },
  begin() {
    const J = SAVE.jinn,
      id = this.kind.id;
    this.on = true;
    this.now.done = true;
    G.metTitan = id;
    profile.tally('met', id);
    this.hpMax = this.hp = Math.round(HEARTS[J] * (1 + 0.1 * Math.min(4, profile.data.maps.beaten[id] || 0)));
    this.need = this.kind.need + (J > 2 ? 1 : 0);
    this.limit = BLOWS[J];
    Object.assign(this, {
      bites: 0,
      guard: 0,
      hits: 0,
      heat: 0,
      dur: 0,
      wait: 1.1,
      cast: 0,
      flinch: 0,
      last: '',
      told: false,
      tired: false,
      breath: 2,
      side: Math.random() < 0.5 ? -1 : 1
    });
    this.clearShots();
    this.vel.set(0, 0, 0);
    track.duel = true;
    audio.duel = true;
    this.set('enter');
    this.way.show();
    this.way.enter(this);
    ui.cine(2.4);
    ui.foe(this);
    ui.levelCard2(this.kind.name, this.kind.line);
    stage.shake = Math.max(stage.shake, 0.5);
    stage.flash = Math.max(stage.flash, 0.35);
    buzz(120);
  },

  /* ---- what it does ---- */
  clearShots() {
    for (const a of this.shots) this.drop(a);
    this.shots.length = 0;
  },
  drop(a) {
    if (a.m) a.m.visible = false;
    if (a.cross) a.cross.visible = false;
    if (a.o) give(a.o);
    a.m = a.cross = a.o = null;
  },
  mark() {
    this.marks ||= [laneMark(), laneMark()];
    const m = this.marks.find((q) => !q.visible);
    if (m) m.visible = true;
    return m;
  },
  get warn() {
    return lerp(1.72, 1.22, clamp(this.heat * 0.6 + (G.level + tune.lift) * 0.012, 0, 1)) * [1, 1.14, 0.97, 0.84][SAVE.jinn];
  },
  choose() {
    const c = this.kind.moves.map(([k, w]) => [k, w * (k === this.last ? 0.25 : 1)]),
      all = c.reduce((a, q) => a + q[1], 0);
    let r = rand(all);
    for (const q of c) if ((r -= q[1]) <= 0) return q[0];
    return 'claw';
  },
  attack(k) {
    const T = warden.window.call(this, this.warn + (k === 'claw' ? 0 : 0.25), PAD[k]);
    if (!T) return false;
    const s = G.dist + G.speed * T,
      base = { k, s, T, eta: T };
    if (k === 'claw') {
      const m = this.mark();
      if (!m) return false;
      const lane = Math.random() < 0.64 + this.heat * 0.2 ? p.lane : mind.likely(mind.predict(T));
      this.shots.push({ ...base, m, lane, x: (lane - 1) * LANE });
      this.set('strike');
    } else if (k === 'two') {
      const q = mind.likely(mind.predict(T)),
        open = pick([0, 1, 2].filter((l) => l !== p.lane && l !== q).concat(q === p.lane ? [] : [q]));
      [0, 1, 2]
        .filter((l) => l !== open)
        .forEach((lane, i) => {
          const m = this.mark();
          if (m) this.shots.push({ ...base, m, lane, first: !i, x: (lane - 1) * LANE });
        });
      this.cast = T;
      if (this.way.twice) this.set('strike');
    } else {
      this.cross ||= crossMark();
      if (this.cross.visible) return false;
      this.cross.visible = true;
      this.shots.push({ ...base, cross: this.cross, x: 0, side: this.side });
      this.cast = T;
      if (this.way.sweeps) this.set('strike');
    }
    this.say(k === 'claw' ? 'growl' : 'cast', { vol: 0.9 });
    ui.teach(this.kind.id + k, this.kind.teach[k]);
    this.last = k;
    return true;
  },
  /* it has got him */
  hurt() {
    if (p.dash > 0 || p.safe > 0 || p.fly > 0 || p.ride || powers.on('veil')) return false;
    if (powers.absorb()) return false;
    this.bites++;
    this.hits++;
    slip();
    stage.shake = 1;
    audio.play('foeHit');
    this.say('strike', { vol: 1 });
    buzz(90);
    stage.fx.burst(p.x, 1, 0, 22, this.kind.spark, 4.5, 0.16, 0.9, -2);
    if (this.bites >= this.limit && !secondWind()) {
      go('gameover', this.kind.id);
      return true;
    }
    p.stumble = 0.5;
    p.safe = 1.4;
    if (this.kind.id === 'frost') p.chill = 1.6;
    G.gap = Math.max(8, G.gap - [0, 5, 9, 13][SAVE.jinn]);
    G.chain *= 0.5;
    G.combo = 1 + Math.floor(G.chain);
    this.heat = Math.max(0, this.heat - 0.3);
    this.wait += 0.8;
    const left = this.limit - this.bites;
    ui.toast(left === 1 ? 'One more blow\nends the run' : `That hurt\n${left} more blows end the run`, 'warn');
    return true;
  },
  resolve(hit) {
    if (!this.on || this.st === 'open') return;
    if (hit) {
      this.guard = 0;
      /* whoever keeps getting hit still gets an opening */
      if (this.hits >= 2) {
        this.hits = 0;
        this.tired = true;
      }
      return;
    }
    this.guard++;
    this.heat = Math.min([0, 0.4, 0.75, 1][SAVE.jinn], this.heat + 0.06);
    G.score += 50 * G.combo;
    comboUp(0.3);
    audio.play('foeMiss');
    if (this.guard >= this.need) this.tired = true;
  },
  /* it has spent itself: staggering, close, within reach */
  open() {
    this.clearShots();
    this.set('open');
    this.guard = 0;
    this.tired = false;
    this.lane = p.lane;
    p.cool = 0;
    ui.toast('It is dazed  DASH', 'relic');
    audio.play('foeOpen');
  },
  /* a blade reaches it */
  struck(at, extra) {
    if (!this.on || ['die', 'leave'].includes(this.st)) return;
    const wide = this.st === 'open' || this.cast > 0,
      n = (extra ? extra * 1.5 : wide ? 1.8 : 0.9) * (hero().dmg || 1) * (powers.on('fire') ? 1.6 : 1);
    this.hp = Math.max(0, this.hp - n);
    this.flinch = Math.max(this.flinch, wide || extra ? 1 : 0.45);
    G.score += 40 * n * G.combo;
    comboUp(0.2);
    buzz(25);
    audio.play('blade', 0, { rate: wide ? 1 : 0.88, vol: wide ? 0.9 : 0.7 });
    stage.fx.burst(at.x, at.y, at.z, wide ? 18 : 9, this.kind.spark, 5, 0.08, 0.6, -6);
    if (extra) stage.shake = Math.max(stage.shake, 0.3);
    if (this.hp <= 0) this.die();
  },
  wound() {
    this.hp = Math.max(0, this.hp - 8 * (hero().dmg > 1 ? 1.2 : 1));
    this.flinch = 1.5;
    stage.shake = 1;
    stage.flash = 0.7;
    G.score += 400 * G.combo;
    comboUp(1);
    this.say('hurt');
    audio.play('smash');
    buzz(70);
    this.aim(_v);
    stage.fx.burst(_v.x, _v.y, _v.z, 34, this.kind.spark, 7, 0.14, 1, -5);
    debris.spray(_v.x, _v.y, _v.z, 9, this.kind.core, 0, 4, -5, 0.13);
    if (this.hp <= 0) return this.die();
    this.set('reel');
  },
  /* an amulet or a weapon the jinn fear: it is only startled */
  dread() {
    this.flinch = 1;
  },
  aim(v) {
    this.way.heart(v, this);
  },
  die() {
    if (this.st === 'die') return;
    this.clearShots();
    track.duel = false;
    audio.duel = false;
    audio.part();
    this.set('die');
    this.say('die');
    ui.foe(null);
    const id = this.kind.id,
      first = !((profile.data.maps.beaten[id] || 0) + ((profile.run && profile.run.m.beaten[id]) || 0)),
      n = first ? SPOILS.first : SPOILS.again;
    profile.tally('beaten', id);
    quests.count('titan');
    G.score += 2000;
    G.gap = 100;
    G.stamina = 100;
    p.cool = 0;
    comboUp(2);
    coins.add(n);
    if (first) profile.add('gem_got');
    else profile.add('key_got');
    persist();
    stage.flash = 0.9;
    stage.shake = 1;
    this.aim(_v);
    stage.fx.burst(_v.x, _v.y, _v.z, 60, this.kind.hot, 9, 0.16, 1.4, -5);
    ui.toast(`${this.kind.name} defeated\n+${n} coins, +1 ${first ? 'diamond' : 'key'}`, 'relic');
    audio.play('relic');
  },
  leave() {
    this.clearShots();
    track.duel = false;
    this.set('leave');
    audio.duel = false;
    audio.part();
    this.say('growl');
    ui.foe(null);
    ui.toast(`The ${this.kind.name} turns away`, 'warn');
  },
  end() {
    this.on = false;
    this.set('away');
    this.way.hide();
    this.clearShots();
  },

  /* ---- each frame ---- */
  update(dt) {
    const playing = state === 'playing';
    /* the light goes a little when it is near */
    stage.dusk = damp(stage.dusk || 0, this.st === 'omen' ? 0.5 : this.on && !['die', 'leave'].includes(this.st) ? 0.3 : 0, 1, dt);
    if (!playing && state !== 'gameover') {
      if (this.st !== 'away' && (state === 'menu' || state === 'calibrating')) this.reset();
      return;
    }
    if (playing) this.watch();
    if (this.st === 'away') return;
    this.t += dt;
    if (this.st === 'omen') return;
    this.cast = Math.max(0, this.cast - dt);
    this.flinch = Math.max(0, this.flinch - dt * 2.4);
    if (playing) this.think(dt);
    if (this.on) this.way.frame(this, dt, playing);
    this.runShots(dt, playing);
    if (!this.on) return;
    ui.foe(['die', 'leave'].includes(this.st) ? null : this);
    /* now and then it is heard breathing */
    if ((this.breath -= dt) < 0 && ['stalk', 'open'].includes(this.st)) {
      this.breath = rand(2.6, 4.2);
      this.say('growl', { vol: 0.5, rate: rand(0.92, 1.06) });
    }
  },
  think(dt) {
    const T = this.t;
    this.dur += dt;
    switch (this.st) {
      case 'enter':
        if (T > this.way.entry) this.set('stalk');
        break;
      case 'stalk':
        if (this.tired && !this.shots.length) return this.open();
        this.wait -= dt;
        if (this.wait <= 0 && !this.shots.some((a) => !a.done)) {
          if (this.attack(this.choose()))
            this.wait = lerp(1.5, 0.75, clamp(this.heat + (G.level + tune.lift) * 0.01, 0, 1)) * [1, 1.2, 1, 0.8][SAVE.jinn];
          else this.wait = 0.18;
        }
        break;
      case 'strike':
        if (!this.shots.some((a) => !a.done)) this.set('past');
        break;
      case 'past':
        if (T > this.way.round) {
          this.set('stalk');
          if (this.tired) this.open();
        }
        break;
      case 'open': {
        if (p.dash <= 0) this.lane = T > 0.4 ? p.lane : this.lane;
        if (p.dash > 0 && this.pos.z > -2.6 && Math.abs(this.pos.x - p.x) < 2.8) return this.wound();
        if (T > 5.4) {
          this.set('stalk');
          this.wait = 0.8;
          this.say('growl');
        }
        break;
      }
      case 'reel':
        if (T > 0.9) {
          this.set('stalk');
          this.wait = 1;
        }
        break;
      case 'die':
      case 'leave':
        if (T > (this.st === 'die' ? 2.4 : 2)) this.end();
    }
  },
  runShots(dt, playing) {
    if (!this.shots.length) return;
    const t = U.uTime.value,
      B = blows;
    this.shots = this.shots.filter((a) => {
      a.eta -= dt;
      const z = G.dist - a.s,
        q = clamp(1 - Math.max(0, a.eta) / a.T, 0, 1),
        id = this.kind.id;
      if (!playing) {
        this.drop(a);
        return false;
      }
      if (a.m) {
        if (a.eta > 0) pulse(a.m, a.x, z, q, t);
        else {
          a.m.visible = false;
          a.m = null;
        }
      }
      if (a.cross) {
        a.cross.position.set(0, 0, z);
        a.cross.material.opacity = (0.25 + 0.3 * Math.abs(Math.sin(t * 8))) * clamp(-z / 6, 0, 1);
        a.cross.material.color.setHex(a.k === 'low' ? 0xff5a24 : 0xffc04a);
      }
      /* what stands in the road: it is up, and stays as it is, well before he gets there */
      const make = a.k === 'two' ? B.wall[id] : a.k === 'low' ? B.ridge[id] : null;
      if (make || (a.k === 'two' && id === 'roc')) {
        const k = clamp((a.T - 0.25 - Math.max(a.eta, 0.95)) / Math.max(0.3, a.T - 1.2), 0, 1);
        if (!a.o && k > 0) {
          a.o = make ? make() : flash(boltShape);
          if (a.first || a.k === 'low') audio.play('tt_' + id + '_land', 0, { at: [a.x, z], still: 1, close: 1 });
          stage.shake = Math.max(stage.shake, 0.3);
          stage.fx.burst(a.x, 0.3, z, 18, this.kind.spark, 5, 0.18, 0.7, -8);
        }
        if (a.o) {
          a.o.position.set(a.x, 0, z);
          if (!make) {
            const D = a.o.userData;
            D.a.visible = Math.sin(t * 46 + a.x) > -0.4;
            D.a.rotation.y = Math.floor(t * 18) * 1.3;
            D.b.scale.setScalar(1 + 0.08 * Math.sin(t * 30));
            if (k > 0 && !a.lit) {
              a.lit = true;
              stage.flash = Math.max(stage.flash, 0.6);
            }
          } else if (id === 'guardian') a.o.position.y = (1 - smooth(k) ** 2) * 9;
          else {
            const up = smooth(k) + 0.12 * Math.sin(k * Math.PI);
            a.o.scale.set(1, Math.max(0.02, up) * (id === 'leviathan' ? 1 + 0.05 * Math.sin(t * 17 + a.x) : 1), 1);
            if (id === 'leviathan') {
              a.o.rotation.y = a.k === 'two' ? t * 5 : 0;
              if (Math.random() < dt * 40)
                stage.fx.add(
                  a.x + rand(-1, 1) * (a.k === 'two' ? 0.7 : 3.6),
                  rand(0.4, a.k === 'two' ? 4 : 0.8),
                  z,
                  0,
                  2,
                  2,
                  0.16,
                  0.6,
                  this.kind.spark,
                  -9,
                  0.7,
                  1.2
                );
            }
          }
        }
      }
      if (!a.done && z > (a.k === 'claw' ? -0.2 : -0.45)) {
        a.done = true;
        const head = p.y + (p.slide > 0 ? 0.72 : 1.62),
          hit = a.k === 'low' ? p.y < 0.56 : a.k === 'high' ? head > 1.3 : Math.abs(p.x - a.x) < (a.k === 'claw' ? 1.15 : 1.12),
          got = hit && this.hurt();
        if (a.k === 'claw') {
          stage.shake = Math.max(stage.shake, 0.45);
          stage.fx.burst(a.x, 0.2, -1.2, 16, 0xcfc8b0, 5, 0.2, 0.7, -8);
          if (!got) this.say('strike', { vol: 0.9 });
        }
        if (a.k !== 'two' || a.first || got) this.resolve(got);
      }
      if (z > 9 || (a.done && !a.o && z > 1)) {
        this.drop(a);
        return false;
      }
      return true;
    });
  },
  /* is he still in its land? (for the guide and the results card) */
  get here() {
    return biomeAt(G.run) === this.kind.land;
  }
};
