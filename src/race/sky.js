import * as THREE from 'three';
import { BIOMES, LAKE } from '../data/biomes.js';
import { events } from '../game/events.js';
import { dress } from '../world/look.js';

/* The hour and the weather of a race. Rain and night are those of the game (world/mood.js); the others are the colours of the
   land itself, moved a little: what it looks like shortly before sunset, or when a cloud lies on it. */
const C = (h) => new THREE.Color(h),
  GOLD = C(0xffa050),
  ROSE = C(0xf0a884),
  DUSK = C(0x4a4a8c),
  MILK = C(0xcfd8dc),
  LEAD = C(0x56646e),
  SLATE = C(0x7c8a92);
const LOOK = {
  gold(l) {
    l.sun.lerp(GOLD, 0.6);
    l.haze.lerp(ROSE, 0.42);
    l.sky.lerp(DUSK, 0.4);
    l.cloud.lerp(ROSE, 0.5);
    l.shaftA *= 1.5;
    l.dir.y *= 0.72;
    l.dir.normalize();
  },
  mist(l) {
    l.fog *= 1.9;
    l.haze.lerp(MILK, 0.4);
    l.sky.lerp(MILK, 0.3);
    l.sunI *= 0.72;
    l.hemiI *= 1.15;
    l.mistA = Math.min(0.3, l.mistA * 2 + 0.03);
  },
  rain(l) {
    l.fog *= 1.35;
    l.sky.lerp(LEAD, 0.6);
    l.haze.lerp(SLATE, 0.5);
    l.sunI *= 0.8;
    l.hemiI *= 1.3;
    l.clouds = Math.min(1, l.clouds + 0.4);
    l.shaftA *= 0.4;
  },
  night(l) {
    l.shaftA *= 0.3;
    l.hemiI *= 1.2;
  }
};
const WORDS = { clear: '', gold: 'Evening light', mist: 'Morning mist', rain: 'Rain', night: 'Night' };
export const sky = {
  k: '',
  set(k) {
    this.k = k;
    dress(LOOK[k] || null);
  },
  /* rain and night come and go slowly */
  update(dt) {
    const to = (v, k) => v + ((this.k === k ? 1 : 0) - v) * (1 - Math.exp(-dt * 2.4));
    events.rain = to(events.rain, 'rain');
    events.night = to(events.night, 'night');
  },
  off() {
    this.set('');
    events.rain = events.night = 0;
  },
  /* what is said about it when the race is announced */
  title: (R) => ({ name: BIOMES[R.land].name, tip: WORDS[R.sky] || (R.land === LAKE ? 'Sunrise' : '') })
};
