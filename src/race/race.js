import { audio } from '../audio/audio.js';
import { buzz, clamp, damp, rand } from '../core/helpers.js';
import { REDUCED } from '../core/device.js';
import { LAKE } from '../data/biomes.js';
import { gate, gateGlow } from '../game/obstacles.js';
import { G, lend, p, resetPlayer } from '../game/state.js';
import { track } from '../game/track.js';
import { input } from '../input/controls.js';
import { stage } from '../render/stage.js';
import { look, setBiome } from '../world/look.js';
import { trail } from '../world/path.js';
import { course } from './course.js';
import { ghosts } from './ghosts.js';
import { LENGTH } from './layouts.js';
import { mode } from './mode.js';
import { hud } from './hud.js';
import { ready } from './ready.js';
import { makeRoad, oldRoad } from './roads.js';
import { Runner, STEP } from './runner.js';
import { sky } from './sky.js';

/* One race, from the start line to the finish. The rules are in runner.js and know nothing of this file; here they get their
   picture, their sound and the others. The clock is the real one: a phone that stumbles over a picture catches up with the next. */
const RUNUP = 13, // metres to the line while the count goes down
  GAP = 0.9; // seconds between two short reports to the others, at most
/* a test may put a clock of its own here */
export const clock = { now: () => performance.now() / 1000 };
const seconds = () => clock.now();

export const race = {
  phase: 'off', // off, grid, run, done
  me: null,
  rivals: [],
  talk: null, // what reaches the others: set by the room
  build() {
    course.build();
    ghosts.build();
  },
  /* the land of the race lies behind the room already, so that its pictures are there when the race starts */
  visit(land = LAKE) {
    ready.finish();
    G.order = [land];
    setBiome(land, true);
    audio.ambient(land);
    trail.kx = trail.ky = 0;
  },
  /* seed: what the road is made from, or nothing for one of the old ones, and then layout says which; land: where; go: when it starts, in seconds of this phone's clock; others: [{id, name, hero, outfit, col}] */
  begin({ layout, seed, land, go, others, done }) {
    if (mode.on) this.stop();
    const road = (this.road = seed ? makeRoad(seed, land) : oldRoad(layout));
    if (G.order[0] !== road.land) this.visit(road.land);
    Object.assign(this, {
      go,
      onDone: done,
      phase: 'grid',
      from: seconds(),
      beep: 4,
      late: 0,
      said: 0,
      foot: 0,
      heard: 0,
      shown: 0,
      hush: 0,
      over: 0,
      me: new Runner(road)
    });
    this.was = { d: 0, x: 0, y: 0 };
    this.rivals = others.map((o, i) => ({
      ...o,
      slot: i,
      d: -RUNUP,
      v: 0,
      x: [-1.6, 1.6, -3.15][i],
      lane: [0, 2, 0][i],
      y: 0,
      vy: 0,
      slide: 0,
      aim: null,
      seen: seconds(),
      ms: 0,
      left: false
    }));
    mode.on = true;
    mode.act = this.act;
    mode.go = (next) => {
      if (next === 'paused') hud.ask();
      return false;
    };
    mode.quit = () => this.quit && this.quit();
    lend('calibrating');
    resetPlayer();
    track.clear(1e12);
    track.update(0, G.dist);
    gate.visible = gateGlow.visible = false;
    Object.assign(G, {
      start: G.dist + RUNUP,
      run: -RUNUP,
      gap: 100,
      stormK: 0,
      combo: 1,
      level: 6,
      stamina: 30,
      winded: 0,
      slow: 1,
      sprinting: false,
      eye: null,
      kick: 0,
      cause: ''
    });
    trail.kx = trail.ky = 0;
    stage.wide = 1;
    course.lay(road);
    course.onCrack = (x, z) => audio.play('crack', 0, { at: [x, z], vol: 0.7 });
    sky.set(road.sky);
    hud.title = road.v > 1 ? sky.title(road) : null;
    ghosts.show(this.rivals);
    input.hold = false;
    hud.open(this);
  },
  stop() {
    if (!mode.on) return;
    this.phase = 'off';
    mode.on = false;
    stage.wide = 0;
    course.hide();
    sky.off();
    stage.gloom = 0;
    ghosts.hide();
    hud.close();
    audio.duck(false);
  },
  /* ---- what the thumb says ---- */
  act: {
    lane(k, flick = 1) {
      const m = race.me;
      if (race.phase !== 'run' || !m.swerve(k)) return;
      audio.play('swish', 0, { pan: k * 0.6, vol: 0.75 + 0.35 * Math.min(2, flick), rate: 1 });
      race.tell(true);
    },
    jump() {
      if (race.phase !== 'run' || !race.me.jump()) return;
      race.leapt();
    },
    release() {
      if (race.me) race.me.held = false;
    },
    slide() {
      if (race.phase !== 'run' || !race.me.duck()) return;
      audio.play('slide');
      race.tell(true, 's');
    },
    sprint(on) {
      if (race.me) race.me.hold = on;
    }
  },
  leapt() {
    stage.nomad.leap();
    audio.play('jump');
    this.tell(true, 'j');
  },
  /* ---- the others ---- */
  /* a report: when, how far, how fast, which lane, and what he has just done. About one a second, and one at every move */
  tell(now, what = '') {
    if (!this.talk || this.phase !== 'run') return;
    const t = this.me.t;
    if (what) this.owed = what;
    if (t - this.said < (now ? 0.22 : GAP)) return void (this.later = now || this.later);
    this.said = t;
    this.later = false;
    this.talk([+t.toFixed(2), +this.me.d.toFixed(1), +this.me.v.toFixed(1), this.me.lane, this.owed || '']);
    this.owed = '';
  },
  hear(id, [t, d, v, lane, what]) {
    const r = this.rivals.find((q) => q.id === id);
    if (!r || ![t, d, v, lane].every(Number.isFinite)) return;
    r.seen = seconds();
    r.left = false;
    if (r.aim && t < r.aim.t) return;
    r.aim = { t, d: clamp(d, 0, LENGTH + 5), v: clamp(v, 0, 40) };
    r.lane = clamp(Math.round(lane), 0, 2);
    if (what === 'j' && r.y <= 0) r.vy = 10.4;
    if (what === 's') r.slide = 0.66;
  },
  finished(id, ms) {
    const r = this.rivals.find((q) => q.id === id);
    if (!r || r.ms) return;
    r.ms = ms;
    r.seen = seconds();
  },
  gone(id) {
    const r = this.rivals.find((q) => q.id === id);
    if (r && !r.ms) r.left = true;
  },
  others(dt, t) {
    for (const r of this.rivals) {
      const a = r.aim;
      if (this.phase === 'grid') {
        r.d = G.run + 0.3;
        r.v = G.speed;
        continue;
      }
      if (a) {
        /* where he must be by now, if he went on as he was; a report that has not come for a while is not trusted for ever */
        const due = a.d + a.v * Math.min(4, Math.max(0, t - a.t));
        r.v = damp(r.v, a.v, 5, dt);
        r.d += r.v * dt + (due - r.d) * Math.min(1, dt * 2.6);
      } else if (t < 6) {
        /* nothing heard yet: he will be leaving the line like everybody else */
        r.v = damp(r.v, 15, 2.5, dt);
        r.d += r.v * dt;
      }
      r.x = damp(r.x, (r.lane - 1) * 2.5, 11, dt);
      if (r.y > 0 || r.vy > 0) {
        r.vy -= (r.vy > 0 ? 28 : 33) * dt;
        r.y = Math.max(0, r.y + r.vy * dt);
        if (!r.y) r.vy = 0;
      }
      r.slide = Math.max(0, r.slide - dt);
    }
  },
  /* 1 = in front */
  place() {
    const ahead = (r) => (this.me.ms ? r.ms && r.ms < this.me.ms : r.ms || (!r.left && r.d > this.me.d));
    return 1 + this.rivals.filter(ahead).length;
  },
  /* ---- once a picture ---- */
  update(dt) {
    const now = seconds(),
      m = this.me,
      d0 = G.dist;
    let x = p.x;
    if (this.phase === 'grid') {
      const k = clamp((now - this.from) / Math.max(1, Math.min(2.4, this.go - this.from - 0.6)), 0, 1),
        d = -RUNUP * (1 - (k < 1 ? 1 - (1 - k) * (1 - k) : 1));
      G.dist = Math.max(G.dist, G.start + d);
      G.speed = dt > 0 ? (G.dist - d0) / dt : 0;
      G.run = G.dist - G.start;
      const left = Math.ceil(this.go - now);
      if (left < this.beep && left > 0 && left < 4) {
        this.beep = left;
        hud.count(left);
        audio.play('ready');
        buzz(15);
      }
      if (now >= this.go) {
        G.dist = G.start;
        stage.wide = 0;
        this.phase = 'run';
        this.late = now - this.go;
        lend('playing');
        hud.count(0);
        audio.play('go');
        buzz(40);
      }
    }
    if (this.phase === 'run' || this.phase === 'done') {
      if (this.phase === 'run') input.poll();
      /* the real clock decides; the picture may run a hair ahead or behind so that it stays smooth */
      const due = now - this.go - (m.t + this.late);
      let h = dt + clamp(due - dt, -0.002, 0.002);
      if (Math.abs(due - dt) > 0.12) h = Math.min(due, 0.5);
      this.late += Math.max(0, h);
      while (this.late >= STEP) {
        this.late -= STEP;
        this.was.d = m.d;
        this.was.x = m.x;
        this.was.y = m.y;
        m.step();
        if (m.out.length) this.answer(m.out.splice(0));
      }
      const k = this.late / STEP;
      G.run = this.was.d + (m.d - this.was.d) * k;
      G.dist = G.start + G.run;
      G.speed = m.v;
      x = this.was.x + (m.x - this.was.x) * k;
      p.y = this.was.y + (m.y - this.was.y) * k;
      Object.assign(p, { vy: m.vy, lane: m.lane, to: m.to, from: m.from, slide: m.slide, stumble: m.stumble, sprint: m.hold });
      G.sprinting = m.sprinting || m.boost > 0;
      G.stamina = m.energy;
      G.combo = m.d > this.road.sprint ? 6 : 1;
      if (this.later) this.tell(true);
      this.tell(false);
      this.steps();
      this.wind(dt);
    }
    p.vx = damp(p.vx, dt > 0 ? (x - p.x) / dt : 0, 24, dt);
    p.x = x;
    trail.kx = trail.ky = 0;
    this.others(dt, m.t);
    sky.update(dt);
    /* under the vault it is dark */
    stage.gloom = damp(stage.gloom || 0, course.shade(G.run), 5, dt);
    course.update(dt, G.run, this.phase === 'grid' ? now - this.go : m.t);
    ghosts.update(dt, this.rivals, G.run);
    if (this.phase === 'done' && (this.over += dt) > 1.3 && !this.told) {
      this.told = true;
      hud.results();
    }
    return G.dist - d0;
  },
  /* what the rules have to say, seen and heard */
  answer(list) {
    const m = this.me,
      fx = stage.fx;
    for (const [k, a] of list)
      switch (k) {
        case 'part':
          hud.part(this.road.parts[a]);
          G.level = 8 + a * 4;
          break;
        case 'strip':
          course.strip(a);
          G.kick = 1;
          audio.play('dash', 0, { vol: 0.5 });
          buzz(18);
          break;
        case 'token':
          course.taken.add(a);
          audio.play('coin', 0, { rate: 1 + m.row * 0.045 });
          fx.burst(p.x, 0.95, -0.2, 4, 0xffcf4a, 2.6, 0.05, 0.32, 0);
          hud.row(m.row);
          break;
        case 'crumb':
          course.eaten.add(a);
          audio.play('coin', 0, { rate: 1 });
          fx.burst(p.x, 0.95, -0.2, 4, 0xffcf4a, 2.6, 0.05, 0.32, 0);
          break;
        case 'ten':
          hud.row(0, true);
          G.kick = 1;
          audio.play('relic');
          buzz(30);
          fx.burst(p.x, 1, -0.3, 18, 0xffcf4a, 5, 0.09, 0.6, 0);
          break;
        case 'broken':
          hud.row(0);
          break;
        case 'clean':
        case 'clear':
          audio.play('near');
          break;
        case 'wet':
          audio.play('splash', 0, { vol: 0.7 });
          break;
        case 'fell':
          audio.play('splash', 0, { vol: 0.9 });
          fx.burst(p.x, 0.2, 0, 16, 0xdfeef2, 5, 0.16, 0.7, -9);
          break;
        case 'over':
          audio.play('near');
          break;
        case 'jump':
          this.leapt();
          break;
        case 'slide':
          audio.play('slide');
          this.tell(true, 's');
          break;
        case 'land':
          stage.nomad.land(a);
          audio.play('land', 0, { hit: clamp(a / 16, 0.45, 1.2) });
          fx.burst(p.x, 0.1, 0, 5, look.dust, 1.6, 0.14, 0.4, -2);
          break;
        case 'hit':
          stage.nomad.jolt(1.5, Math.random() < 0.5 ? -1 : 1);
          stage.shake = Math.max(stage.shake, 0.6);
          audio.play('stumble');
          audio.play({ gate: 'thud', wall: 'thud', block: 'thud', rock: 'thud', hole: 'crack' }[a] || 'crack');
          fx.burst(p.x, 0.9, -0.3, 14, look.dust, 4, 0.16, 0.7);
          buzz(70);
          this.tell(true);
          break;
        case 'finish':
          this.phase = 'done';
          this.over = 0;
          this.told = false;
          hud.finish(a);
          audio.play('level', 10);
          buzz(80);
          for (let i = 0; i < 34; i++)
            fx.add(
              rand(-4, 4),
              rand(2, 5),
              rand(-6, 1),
              rand(-2, 2),
              rand(0, 3),
              rand(2, 9),
              0.09,
              1.6,
              [0xffcf4a, 0x25c8ff, 0xffffff][i % 3],
              -5,
              0.95,
              0.6
            );
          if (this.onDone) this.onDone({ ms: a, hits: m.hits, tokens: m.tokens });
      }
  },
  steps() {
    const N = stage.nomad,
      R = this.road,
      d = this.me.d,
      on = (q) => q && d > q.from && d < q.to;
    if (p.y > 0 || p.slide > 0) return;
    const ahead = (N.phase + N.gait * audio.footLead()) / Math.PI - 0.04,
      m = Math.floor(ahead);
    if (m === this.heard) return;
    this.heard = m;
    audio.play('step', m & 1, {
      pan: m & 1 ? 0.12 : -0.12,
      on: this.me.wet ? 'water' : on(R.bridge) || (R.ways.style === 'planks' && this.me.way === 1 && on(R.ways)) ? 'wood' : '',
      skip: Math.min(0.03, ((ahead - m) * Math.PI) / N.gait)
    });
  },
  /* speed that can be seen: thin lines of light at the edges of the road while a boost lasts */
  wind(dt) {
    const m = this.me;
    if (REDUCED || (m.boost <= 0 && !(m.sprinting && m.d > this.road.sprint))) return;
    if (Math.random() < dt * 30)
      stage.fx.add(
        (Math.random() < 0.5 ? -1 : 1) * rand(2.6, 4.8),
        rand(0.3, 2.8),
        rand(-20, -7),
        0,
        0,
        18,
        0.045,
        0.6,
        0xbfeaff,
        0,
        0.7,
        1
      );
  },
  hud() {
    hud.draw(this);
  }
};
