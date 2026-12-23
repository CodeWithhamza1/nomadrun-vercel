import { audio } from '../audio/audio.js';
import { damp, rand } from '../core/helpers.js';
import { warden } from './jinn.js';
import { G, p, state } from './state.js';
import { track } from './track.js';
import { profile } from '../player/profile.js';
import { ui } from '../ui/ui.js';

const LENGTH = 15; // seconds

/* Stretches of the road with other rules: harder to see, or harder to steer, for half as much score again.
   night and rain run from 0 to 1 and are read by world/world.js, render/camera.js and game/rules.js. */
export const events = {
  k: '',
  left: 0,
  at: 0,
  last: '',
  night: 0,
  rain: 0,
  reset() {
    this.k = '';
    this.left = 0;
    this.at = 650 + rand(200);
  },
  start(k) {
    this.k = this.last = k;
    this.left = LENGTH;
    ui.toast(k === 'night' ? 'Night falls\nscore x1.5' : 'Rain, slippery road\nscore x1.5', 'power');
    audio.play(k === 'night' ? 'shift' : 'thunder');
  },
  update(dt) {
    if (state === 'playing') {
      if (this.k) {
        if ((this.left -= dt) <= 0) {
          profile.add(this.k);
          this.k = '';
          this.at = G.run + rand(520, 860) * Math.max(1, G.speed / 26);
        }
      } else if (G.run > this.at && !warden.on && !p.ride && !track.ride) this.start(this.last === 'night' ? 'rain' : 'night');
    } else if (state === 'menu' || state === 'calibrating') this.k = '';
    this.night = damp(this.night, this.k === 'night' ? 1 : 0, 1.1, dt);
    this.rain = damp(this.rain, this.k === 'rain' ? 1 : 0, 1.3, dt);
  }
};
