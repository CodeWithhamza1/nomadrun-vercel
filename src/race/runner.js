import { LANE } from '../core/constants.js';
import { LENGTH } from './layouts.js';

/* One runner in a race, as numbers only: where he is, how fast, what he has hit. No picture, no sound, nothing random, and
   always the same small step, so the same moves give the same time on every phone.

   Everybody runs at the same speed. Who chose which hero makes no difference. */
export const STEP = 1 / 120;
const PACE = 15.6, // metres a second on a clear road
  LIFT = 5, // what a boost adds
  STRIP = 0.95, // seconds a whole strip is worth
  TRAIL = 3, // seconds for ten tokens in a row
  SHORT = 1.12, // the short way is this much quicker
  SPRINT = [1.1, 1.33], // holding: on the way, and on the last stretch
  DRAIN = 17; // energy a second
export const REACH = 3.4, // how far a hammer swings to either side
  SWING = 2.05, // its pace, radians a second
  SLAB = 1.15, // half as wide as a moving wall is
  GLIDE = 1.3, // its pace
  WADE = 0.78; // how fast he is in water
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/* where the hammers of a gate are at this moment of the race */
export const hammer = (g, t, i = 0) => (i ? -1 : 1) * REACH * Math.sin(g.ph + t * SWING);
/* and the middle of a moving wall */
export const slab = (w, t) => LANE * Math.sin(w.ph + t * GLIDE);

export class Runner {
  constructor(road) {
    this.road = road;
    Object.assign(this, {
      t: 0,
      d: 0,
      v: 0,
      x: 0,
      lv: 0,
      lane: 1,
      to: 0,
      from: 0,
      laneAge: 9,
      y: 0,
      vy: 0,
      held: false,
      drop: false, // on his way down fast, into a slide
      buffer: 0,
      slide: 0,
      hold: false, // the finger is down: sprint
      sprinting: false,
      energy: 30,
      boost: 0,
      quick: false, // on the short way, and not a hurdle touched yet
      stumble: 0,
      weak: 0.42,
      safe: 0,
      hits: 0,
      tokens: 0,
      row: 0,
      ms: 0, // the finish, in hundredths of a second times ten; 0 while he runs
      on: false, // on a strip right now
      wet: false, // his feet are in the water of a ford
      n: { strip: 0, token: 0, gate: 0, wall: 0, row: 0, stone: 0, hurdle: 0, crumb: 0, part: 0 }
    });
    this.out = [];
  }
  /* ---- what the thumb says ---- */
  swerve(k) {
    if (this.ms) return false;
    const n = clamp(this.lane + k, 0, 2);
    if (n === this.lane || this.walled(n)) return false;
    this.from = this.x;
    this.lane = n;
    this.to = (n - 1) * LANE;
    this.laneAge = 0;
    this.lv += k * (this.y > 0.05 ? 5 : 9);
    return true;
  }
  /* a wall stands between the two ways */
  walled(n) {
    const { from, to, hard: h } = this.road.ways;
    return this.d > from - 3 && this.d < to + 1 && (n === h) !== (this.lane === h);
  }
  jump() {
    if (this.ms) return false;
    this.held = true;
    if (this.y > 0.02) {
      this.buffer = 0.16;
      return false;
    }
    this.slide = 0;
    this.vy = 10.4;
    this.y = 0.03;
    return true;
  }
  duck() {
    if (this.ms) return false;
    if (this.y > 0.02) {
      this.vy = -24;
      this.drop = true;
      return false;
    }
    this.slide = 0.66;
    return true;
  }
  /* ---- time goes by ---- */
  say(k, a) {
    this.out.push([k, a]);
  }
  step() {
    const h = STEP;
    this.t += h;
    this.energy = clamp(this.energy, 0, 100);
    const last = this.d >= this.road.sprint,
      on = this.hold && this.energy > 0 && this.stumble <= 0 && !this.ms;
    this.sprinting = on;
    if (on) this.energy = Math.max(0, this.energy - DRAIN * h);
    let want = PACE * (this.quick ? SHORT : 1) * (on ? SPRINT[+last] : 1) + (this.boost > 0 ? LIFT : 0);
    if (this.wet) want *= WADE;
    if (this.stumble > 0) want *= this.weak;
    if (this.ms) want = 7.5;
    this.v += clamp((want - this.v) * (want > this.v ? 4.2 : this.stumble > 0 ? 8 : 2.6), -40, 16) * h;
    const was = this.d;
    /* a step to the side is a step not taken forwards */
    this.d += (this.v - (0.5 * this.lv * this.lv) / Math.max(this.v, 8)) * h;
    for (const k of ['boost', 'stumble', 'safe', 'buffer', 'slide']) this[k] = Math.max(0, this[k] - h);
    this.laneAge += h;
    /* sideways: a spring to the middle of his lane that keeps the speed he already has */
    const w = (17.5 + this.v * 0.14) * (this.y > 0.05 ? 0.84 : this.slide > 0 ? 0.9 : 1);
    this.lv += (-w * w * (this.x - this.to) - 1.8 * w * this.lv) * h;
    this.x += this.lv * h;
    if (this.y > 0 || this.vy > 0) {
      this.vy -= (this.vy > 0 && this.held ? 24 : this.vy < 0 ? 33 : 31) * (Math.abs(this.vy) < 1.8 ? 0.8 : 1) * h;
      this.y += this.vy * h;
      if (this.y <= 0) {
        this.say('land', -this.vy);
        this.y = this.vy = 0;
        if (this.drop) {
          this.drop = false;
          this.slide = 0.66;
          this.say('slide');
        } else if (this.buffer > 0) {
          const held = this.held;
          this.jump();
          this.held = held;
          this.say('jump');
        }
      }
    }
    this.meet(this.d - was);
    if (!this.ms && this.d >= LENGTH) {
      /* to the hundredth: the line was crossed somewhere inside this step */
      this.ms = Math.round((this.t - (this.d - LENGTH) / this.v) * 100) * 10;
      this.hold = false;
      this.say('finish', this.ms);
    }
  }
  meet(dz) {
    const { road: R, n, d } = this,
      near = (s) => Math.abs(this.x - (s.lane - 1) * LANE);
    if (n.part < R.parts.length && d >= R.parts[n.part].from - 34) this.say('part', n.part++);
    for (let o; (o = R.strips[n.strip]) && d > o.s - 3.4;) {
      /* a strip is seven metres long, and every metre run on it counts */
      if (near(o) < 1.05 && this.y < 0.6 && d <= o.s + 3.4) {
        if (!this.on) this.say('strip', n.strip);
        this.on = true;
        this.boost = Math.min(TRAIL, Math.max(this.boost, 0.05) + (STRIP * dz) / 6.8);
        this.energy += (4 * dz) / 6.8;
      }
      if (d <= o.s + 3.4) break;
      if (!this.on) this.say('missed', n.strip);
      this.on = false;
      n.strip++;
    }
    for (let o; (o = R.tokens[n.token]) && d > o.s;) {
      if (near(o) < 1.15 && this.y < 1.4) {
        this.tokens++;
        this.row++;
        this.energy += 0.6;
        this.say('token', n.token);
        if (this.row === 10) {
          this.row = 0;
          this.boost = Math.max(this.boost, TRAIL);
          this.say('ten');
        }
      } else {
        if (this.row) this.say('broken', this.row);
        this.row = 0;
      }
      n.token++;
    }
    for (let o; (o = R.gates[n.gate]) && d > o.s - 0.45;) {
      const close = Math.min(...Array.from({ length: o.n }, (_, i) => Math.abs(this.x - hammer(o, this.t, i))));
      if (close < 0.92 && this.safe <= 0) {
        this.trip(1.5, 0.42, 'gate');
        n.gate++;
      } else if (d > o.s + 0.45) {
        this.energy += 6;
        this.say('clean', n.gate++);
      } else break;
    }
    for (let o; (o = R.walls[n.wall]) && d > o.s - 0.5;) {
      if (Math.abs(this.x - slab(o, this.t)) < SLAB + 0.22 && this.safe <= 0) {
        this.trip(1.5, 0.42, 'wall');
        n.wall++;
      } else if (d > o.s + 0.5) {
        this.energy += 6;
        this.say('clear', n.wall++);
      } else break;
    }
    this.rows(d);
    if (R.ford) this.wade(d);
    for (let o; (o = R.crumbs[n.crumb]) && d > o.s;) {
      if (near(o) < 1.15 && this.y < 1.4) {
        this.tokens++;
        this.energy += 1.5;
        this.say('crumb', n.crumb);
      }
      n.crumb++;
    }
    if (d >= R.ways.from && d < R.ways.to) {
      if (this.way === undefined) {
        this.way = this.lane === R.ways.hard ? 1 : 0;
        this.quick = !!this.way;
        this.say('way', this.way);
      }
    } else if (d >= R.ways.to) this.quick = false;
    for (let o; (o = R.hurdles[n.hurdle]) && d > o.s - (o.kind === 'hole' ? 1.8 : 0.5);) {
      const mine = this.way === 1,
        feet = this.y + (this.y > 0.12 ? 0.22 : 0),
        /* a jump that has just begun or is nearly over counts, and so does a slide */
        bad =
          mine &&
          (o.kind === 'hole'
            ? this.y <= 0.02 && Math.abs(d - o.s) < 1.3
            : o.kind === 'low'
              ? feet < 0.5 && !(this.y > 0.02 && this.vy > 0)
              : this.slide <= 0);
      if (bad && d > o.s - (o.kind === 'hole' ? 1.3 : 0.26)) {
        /* a touch costs more than the short way can save */
        this.quick = false;
        this.trip(2.3, 0.34, 'hurdle');
        n.hurdle++;
      } else if (d > o.s + (o.kind === 'hole' ? 1.4 : 0.3)) {
        if (mine) this.say('over', n.hurdle);
        n.hurdle++;
      } else break;
    }
  }
  /* what stands in single lanes. Several of them may share one place, so none waits for the one before it */
  rows(d) {
    const { road: R, n } = this;
    while (R.rows[n.row] && d > R.rows[n.row].s + R.rows[n.row].l / 2 + 0.5) n.row++;
    for (let i = n.row, o; (o = R.rows[i]) && d > o.s - o.l / 2 - 0.5; i++) {
      if (o.s === this.hurt) continue;
      const off = Math.abs(this.x - (o.lane - 1) * LANE),
        feet = this.y + (this.y > 0.12 ? 0.22 : 0),
        rising = this.y > 0.02 && this.vy > 0;
      let bad = false;
      if (o.k === 'hole') bad = this.y <= 0.02 && off < 1.05 && Math.abs(d - o.s) < o.l / 2 - 0.35;
      else if (d < o.s - 0.26) continue;
      else if (o.k === 'block') bad = off < 1.1;
      else if (o.k === 'rock') bad = off < 1.15 && feet < 0.85 && !rising;
      else if (o.k === 'low') bad = off < 1.15 && feet < 0.5 && !rising;
      else bad = off < 1.15 && this.slide <= 0;
      if (o.k !== 'hole' && d > o.s + 0.3) {
        if (o.s !== this.past && off < 1.3) {
          this.past = o.s;
          this.say('over', i);
        }
        continue;
      }
      if (!bad || this.safe > 0) continue;
      this.hurt = o.s;
      this.trip(...({ hole: [1.9, 0.3], block: [1.7, 0.36], rock: [1.7, 0.36] }[o.k] || [1.5, 0.42]), o.k);
      if (o.k === 'hole') this.say('fell', i);
    }
  }
  /* water holds his feet, unless he is on a stone or in the air */
  wade(d) {
    const { ford: F } = this.road,
      n = this.n,
      was = this.wet;
    this.wet = false;
    if (d < F.from || d > F.to) return;
    while (F.stones[n.stone] && d > F.stones[n.stone].s + F.stones[n.stone].l / 2 + 1) n.stone++;
    const dry = [0, 1].some((i) => {
      const o = F.stones[n.stone + i];
      return o && Math.abs(d - o.s) < o.l / 2 + 0.6 && Math.abs(this.x - (o.lane - 1) * LANE) < 1.3;
    });
    this.wet = !dry && this.y < 0.06;
    if (this.wet && !was) this.say('wet');
  }
  trip(time, weak, what) {
    this.stumble = time;
    this.weak = weak;
    this.safe = 1.2;
    this.boost = 0;
    this.energy -= 10;
    this.hits++;
    this.say('hit', what);
  }
}
