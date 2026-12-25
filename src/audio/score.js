import { clamp, damp, pick, rand } from '../core/helpers.js';

/* The sound follows the run. Two parts:
   scene()  once a frame: weather beds, heartbeat, room size and how open the music is
   beat()   once a step of the music: players join the band as level, combo and danger rise
   Everything reads one picture of the moment, filled in by main.js. */
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17];
const ROOM = [0.42, 0.5, 0.62, 0.45, 0.6, 1.05, 0.55, 0.5, 0.35, 0.18, 0.8, 0.4];
const WIND = [0, 0.012, 0, 0, 0.012, 0, 0, 0, 0.032, 0.026, 0.03, 0.02],
  BIRDS = [0, 0, 0, 0, 1, 0, 0, 0, 1, 2, 3, 0];
const KEY = [146.8, 164.8, 146.8, 123.5, 164.8, 146.8, 123.5, 146.8, 164.8, 164.8, 130.8, 138.6];

export const score = {
  now: { level: 1, combo: 1, danger: 0, speed: 0, biome: 0, playing: false, night: 0, rain: 0, dust: 0, quake: 0, gold: 0, river: 0 },
  heat: 0,
  heart: 0,
  cricket: 0,
  bird: 2,
  /* 1 songbirds, 2 larks high over grassland, 3 a lone chough on the pass */
  sing(A, t, kind) {
    const pan = A.ctx.createStereoPanner ? A.ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = rand(-0.9, 0.9);
      pan.connect(A.sfx);
    }
    const g = rand(0.006, 0.017);
    let u = t;
    if (kind === 3) {
      for (let i = 0; i < 2; i++) A.tone('triangle', rand(1500, 1700), 900, t + i * 0.26, 0.2, g * 1.1, pan, 0.02);
      return;
    }
    const f = kind === 2 ? rand(3000, 3900) : rand(2300, 3700),
      n = kind === 2 ? 9 : pick([2, 3, 4, 5]);
    for (let i = 0; i < n; i++) {
      const a = f * rand(0.86, 1.2),
        d = kind === 2 ? rand(0.035, 0.07) : rand(0.06, 0.13);
      A.tone('sine', a, a * rand(0.8, 1.3), u, d, g, pan, 0.012);
      u += d + rand(0.015, 0.06);
    }
  },
  build(A, filt) {
    this.rain = A.noiseLoop('highpass', 2600, 0.4, 0, A.sfx);
    this.drops = A.noiseLoop('bandpass', 900, 0.7, 0, A.sfx);
    this.dust = A.noiseLoop('bandpass', 700, 1.6, 0, A.sfx);
    this.stream = A.noiseLoop('bandpass', 760, 0.6, 0, A.sfx);
    this.babble = A.noiseLoop('bandpass', 2600, 1.1, 0, A.sfx);
    this.leaves = A.noiseLoop('bandpass', 1500, 0.5, 0, A.sfx);
    this.ground = A.noiseLoop('lowpass', 150, 0.9, 0, filt('peaking', 110, 5, A.sfx));
  },
  scene(A, dt, q) {
    const N = Object.assign(this.now, q);
    if (!A.ctx || A.ctx.state !== 'running') return;
    const t = A.ctx.currentTime,
      to = (param, v, k = 0.25) => param.setTargetAtTime(v, t, k);
    /* heat 0..1: how much is going on. Level sets the floor, combo, danger and weather push it up */
    const want = N.playing ? clamp(N.level / 34 + (N.combo - 1) * 0.05 + N.danger * 0.25 + (N.quake + N.dust) * 0.12, 0, 1) : 0;
    this.heat = damp(this.heat, want, 0.8, dt);
    to(A.veil.frequency, N.dead ? 420 : N.slow ? 900 : N.dazed ? 1500 : N.paused ? 700 : 5200 + this.heat * 11000, N.dead ? 0.12 : 0.3);
    to(A.room.gain, ROOM[N.biome] * (1 + 0.35 * N.night), 0.8);
    to(this.rain.g.gain, N.rain * 0.075);
    to(this.drops.g.gain, N.rain * 0.05);
    to(this.dust.g.gain, N.dust * (0.16 + 0.07 * Math.sin(t * 1.7)));
    to(this.dust.b.frequency, 620 + 260 * Math.sin(t * 0.9) + N.speed * 6, 0.2);
    to(this.ground.g.gain, N.quake * (0.5 + 0.2 * Math.sin(t * 11)));
    /* the land itself: running water near a crossing, wind in the trees, birds by day */
    const w = N.river * N.river;
    to(this.stream.g.gain, w * (0.11 + 0.02 * Math.sin(t * 2.3)));
    to(this.babble.g.gain, w * (0.045 + 0.025 * Math.sin(t * 5.1) * Math.sin(t * 3.3)));
    to(this.leaves.g.gain, WIND[N.biome] * (0.55 + 0.45 * Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1)), 0.6);
    this.bird -= dt;
    if (this.bird <= 0) {
      this.bird = rand(1.4, 4.6);
      if (BIRDS[N.biome] && !N.dead && !N.paused && N.night < 0.3 && N.rain < 0.3 && N.danger < 0.6) this.sing(A, t, BIRDS[N.biome]);
    }
    /* the storm at his back is a heartbeat: slow and quiet first, then fast */
    if (N.playing && N.danger > 0.35) {
      this.heart -= dt;
      if (this.heart <= 0) {
        const k = (N.danger - 0.35) / 0.65;
        this.heart = 0.95 - k * 0.45;
        A.drum(A.sfx, t + 0.01, 62, 44, 0.16, 0.16 + k * 0.26);
        A.drum(A.sfx, t + 0.17, 56, 40, 0.14, 0.1 + k * 0.18);
      }
    } else this.heart = 0;
    if (N.playing && N.night > 0.4) {
      this.cricket -= dt;
      if (this.cricket <= 0) {
        this.cricket = rand(0.5, 1.6);
        const f = rand(3900, 4700),
          pan = A.ctx.createStereoPanner ? A.ctx.createStereoPanner() : null;
        if (pan) {
          pan.pan.value = rand(-0.9, 0.9);
          pan.connect(A.sfx);
        }
        for (let i = 0; i < 4; i++) A.tone('sine', f, f * 1.02, t + i * 0.055, 0.035, 0.022 * N.night, pan);
      }
    }
  },
  /* o: where to play, t: when, e: step 0-15, s: step count, st: semitones in this biome's key */
  beat(A, o, t, e, s, st, duel, len) {
    const N = this.now,
      h = this.heat,
      root = KEY[N.biome];
    /* a coin trail is a holiday: bells only */
    if (N.gold > 0.4) {
      if (e % 2 === 0) {
        const f = 587.33 * st(PENTA[(s >> 1) % 6]);
        A.tone('triangle', f, f, t, 0.4, 0.06, o);
        A.tone('sine', f * 2, f * 2, t, 0.25, 0.03, o);
      }
      return;
    }
    if (duel) return;
    /* from level 4: a soft shaker */
    if (h > 0.1 && e % 2 === 1) A.hiss('bandpass', 3600, 2800, 1.2, t, 0.035, 0.018 + h * 0.03, o);
    /* from level 8: a plucked bass that walks with the drum */
    if (h > 0.22 && [0, 3, 6, 8, 11, 14].includes(e)) {
      const f = (root / 2) * st([0, 0, 3, 0, 0, 5, 0, 0][(s >> 3) % 8] + (e === 14 ? 7 : e === 6 ? 12 : 0));
      A.tone('triangle', f, f * 0.995, t, len * 1.7, 0.1 + h * 0.08, o);
      A.tone('sawtooth', f * 2, f * 2, t, len, 0.012 + h * 0.018, o);
    }
    /* from level 14: a second drum between the beats */
    if (h > 0.4 && [2, 5, 7, 10, 13, 15].includes(e)) A.drum(o, t, e % 5 ? 220 : 165, 120, 0.08, 0.05 + h * 0.07);
    /* from level 20: a lead that answers itself every two bars */
    if (h > 0.58 && s % 32 >= 16 && e % 2 === 0 && e < 14) {
      const f = 293.66 * st(PENTA[(e / 2 + ((s >> 5) % 4) * 2) % PENTA.length]);
      A.tone('sawtooth', f, f * 1.003, t, len * 1.5, 0.026, o, 0.02);
      A.tone('triangle', f, f, t, len * 1.8, 0.04, o, 0.01);
    }
    /* high levels: the off-beats double */
    if (h > 0.8 && e % 4 === 2) A.hiss('highpass', 5200, 6800, 0.8, t, 0.05, 0.05, o);
    /* a long combo sparkles */
    if (N.combo >= 5 && e % 4 === 0) {
      const f = 1174.7 * st(PENTA[(e / 4 + N.combo) % 5]);
      A.tone('sine', f, f, t, 0.3, 0.012 + (N.combo - 4) * 0.006, o);
    }
    /* the storm is close: a low note that should not be there */
    if (N.danger > 0.5 && e === 0) A.tone('sawtooth', root * 1.0595, root * 1.05, t, len * 14, 0.03 * N.danger, o, 0.3);
    if (N.quake > 0.3 && [0, 1, 8, 9].includes(e)) A.drum(o, t, 74, 46, 0.2, 0.3 * N.quake);
    if (N.night > 0.4 && e % 8 === 4) {
      const f = 880 * st(pick([0, 3, 7, 10]));
      A.tone('sine', f, f, t, 1.3, 0.03 * N.night, o);
    }
  }
};
