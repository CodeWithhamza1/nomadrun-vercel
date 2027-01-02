import { audio } from '../audio/audio.js';
import { clamp, damp, pick, rand } from '../core/helpers.js';
import { baseSpeed, levelOf, tune } from '../data/levels.js';
import { cobra } from './cobra.js';
import { taken } from './foes.js';
import { forks } from './forks.js';
import { warden } from './jinn.js';
import { G, p, state } from './state.js';
import { riddle } from './riddle.js';
import { track } from './track.js';
import { profile } from '../player/profile.js';
import { stage } from '../render/stage.js';
import { ui } from '../ui/ui.js';

const LENGTH = 15; // seconds

/* Stretches of the road with other rules, for half as much score again:
   night  hard to see     rain   hard to steer     dust   the view closes in
   quake  the ground opens and rocks fall          gold   a rest: a trail of coins and nothing else
   The first three start at once. Quake and gold change what is built, so they wait at a place further down the road.
   Each has a number from 0 to 1 that world/mood.js, main.js, audio and game/rules.js read. */
const SAY = {
  night: ['Night falls\nscore x1.5', 'shift'],
  rain: ['Rain, slippery road\nscore x1.5', 'thunder'],
  dust: ['Dust storm\nscore x1.5', 'dust'],
  quake: ['Earthquake\nscore x1.5', 'quake'],
  gold: ['Lost caravan\ncoins ahead', 'relic']
};
export const events = {
  k: '',
  left: 0,
  at: 0,
  last: '',
  night: 0,
  rain: 0,
  dust: 0,
  quake: 0,
  gold: 0,
  /* rain that makes the road slippery. The storm the cobra calls up is only seen and heard */
  get wet() {
    return cobra.storm ? 0 : this.rain;
  },
  reset() {
    this.k = '';
    this.left = 0;
    this.at = 550 + rand(200);
    this.last = '';
    track.zone = null;
  },
  start(k) {
    this.k = this.last = k;
    this.left = LENGTH;
    ui.toast(SAY[k][0], 'power');
    audio.play(SAY[k][1]);
  },
  end() {
    profile.add(this.k);
    this.k = '';
    track.zone = null;
    this.at = G.run + rand(420, 700) * Math.max(1, G.speed / 26);
  },
  choose() {
    const n = levelOf(G.run) + tune.lift;
    return pick(['night', 'rain', 'dust', 'gold', ...(n > 9 ? ['quake', 'quake'] : [])].filter((k) => k !== this.last));
  },
  update(dt) {
    if (state === 'playing') {
      const Z = track.zone;
      if (this.k) {
        if (Z ? G.dist > Z.s1 : (this.left -= dt) <= 0) this.end();
      } else if (Z) {
        if (G.dist > Z.s0) this.start(Z.k);
      } else if (G.run > this.at && !warden.on && !taken(G.run) && !p.ride && !track.ride && !forks.cur && !riddle.now) {
        const k = this.choose();
        if (k === 'quake' || k === 'gold') {
          const v = baseSpeed(G.run + 200);
          track.zone = { k, s0: track.next, s1: track.next + v * (k === 'gold' ? 7 : 14) };
          this.last = k;
        } else this.start(k);
      }
      if (this.quake > 0.1 && p.y < 0.1) stage.shake = Math.max(stage.shake, 0.2 * this.quake * clamp(Math.random() * 1.6, 0.4, 1));
    } else if (state === 'menu' || state === 'calibrating') this.k = '';
    for (const [k, r] of [
      ['night', 1.1],
      ['rain', 1.3],
      ['dust', 0.9],
      ['quake', 2],
      ['gold', 2]
    ])
      this[k] = damp(this[k], this.k === k || (k === 'dust' && forks.storming) || (k === 'rain' && cobra.storm > 0) ? 1 : 0, r, dt);
  }
};
