import { BANK, Synth } from './synth.js';
import { BIOME_FADE } from '../core/constants.js';
import { clamp, lerp, pick, rand } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { p } from '../game/state.js';
import { score } from './score.js';
import { biome } from '../world/look.js';

export const audio = {
  ctx: null,
  amb: [],
  cur: -1,
  step: 0,
  next: 0,
  buf: {},
  turn: {},
  recent: {},
  duel: false,
  init() {
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC({ latencyHint: 'interactive' }));
    const node = (g, to) => {
        const n = c.createGain();
        n.gain.value = g;
        if (to) n.connect(to);
        return n;
      },
      filt = (t, f, g, to) => {
        const n = c.createBiquadFilter();
        n.type = t;
        n.frequency.value = f;
        if (g) n.gain.value = g;
        n.connect(to);
        return n;
      };
    this.lim = c.createDynamicsCompressor();
    Object.entries({ threshold: -5, knee: 3, ratio: 16, attack: 0.002, release: 0.14 }).forEach(([k, v]) => (this.lim[k].value = v));
    this.lim.connect(c.destination);
    this.master = node(1, this.lim);
    /* small speakers cannot play deep bass: remove it so it stops eating the headroom, and lift the presence band */
    this.sfx = node(1, filt('highpass', 70, 0, filt('peaking', 2400, 3, this.master)));
    this.duckBus = node(1, this.master);
    /* one filter over the whole score: it closes when he is dead, dazed or slowed, and opens as the run heats up */
    this.veil = filt('lowpass', 9000, 0, this.duckBus);
    this.music = node(0.7, filt('highpass', 95, 0, filt('peaking', 260, -3, this.veil)));
    const n = c.sampleRate * 2;
    this.noise = c.createBuffer(1, n, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, (c.sampleRate * 2) | 0, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const a = ir.getChannelData(k);
      let lp = 0;
      for (let i = 0; i < a.length; i++) {
        const u = i / a.length;
        lp += (Math.random() * 2 - 1 - lp) * (0.75 - u * 0.6);
        a[i] = lp * Math.pow(1 - u, 3.4);
      }
    }
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    this.room = node(0.55, this.master);
    this.verb.connect(this.room);
    this.storm = this.noiseLoop('bandpass', 240, 0.6, 0, this.sfx);
    this.wind = this.noiseLoop('bandpass', 520, 0.8, 0, this.sfx);
    score.build(this, filt);
    this.setVolume();
    this.ambient(biome);
    this.bake();
  },
  /* render the bank a few milliseconds at a time so the first tap does not stall */
  bake() {
    const jobs = [];
    for (const k in BANK) for (let i = 0; i < BANK[k][0]; i++) jobs.push(k);
    const order = ['tap', 'step0', 'jump', 'swish', 'slide', 'land', 'chime', 'crash'];
    jobs.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
    const sr = this.ctx.sampleRate,
      run = () => {
        const t = performance.now();
        while (jobs.length && performance.now() - t < 5) {
          const k = jobs.shift(),
            a = Synth.make(sr, BANK[k][1], BANK[k][4]),
            b = this.ctx.createBuffer(1, a.length, sr);
          b.getChannelData(0).set(a);
          (this.buf[k] || (this.buf[k] = [])).push(b);
        }
        if (jobs.length) setTimeout(run, 12);
      };
    run();
  },
  setVolume() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(1.15 * SAVE.sfxVol, t, 0.03);
    this.duck(this.ducked);
    this.master.gain.setTargetAtTime(SAVE.mute ? 0 : SAVE.volume * SAVE.volume * 1.25, t, 0.03);
  },
  noiseLoop(type, f, q, gain, out) {
    const c = this.ctx,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    s.loop = true;
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    g.gain.value = gain;
    s.connect(b).connect(g).connect(out);
    s.start();
    return { s, b, g };
  },
  tone(type, f0, f1, t, dur, gain, out, attack = 0.005) {
    const c = this.ctx,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out || this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
    return g;
  },
  hiss(type, f0, f1, q, t, dur, gain, out, attack = 0.005) {
    const c = this.ctx,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f0, t);
    b.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b)
      .connect(g)
      .connect(out || this.sfx);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
    return g;
  },
  /* o: pan -1..1, vol, rate, at:[x, z] for distance and position */
  sample(k, o = {}) {
    const B = this.buf[k];
    if (!B) return;
    const c = this.ctx,
      t = c.currentTime + (o.delay || 0),
      D = BANK[k];
    if (t - (this.recent[k] || 0) < 0.035) return;
    this.recent[k] = t;
    let i = Math.floor(rand(B.length));
    if (B.length > 1 && i === this.turn[k]) i = (i + 1) % B.length;
    this.turn[k] = i;
    let vol = (o.vol === undefined ? 1 : o.vol) * D[2] * rand(0.9, 1.08),
      pan = o.pan || 0,
      cut = 0;
    if (o.at) {
      const dz = Math.abs(o.at[1]),
        f = 1 / (1 + dz * dz * 0.0035);
      vol *= f;
      pan = clamp((o.at[0] - p.x) / (3 + dz * 0.12), -0.9, 0.9);
      cut = lerp(1200, 15000, f);
    }
    const s = c.createBufferSource(),
      g = c.createGain();
    s.buffer = B[i];
    s.playbackRate.value = o.rate || rand(0.94, 1.06);
    g.gain.value = vol;
    let q = s.connect(g);
    if (cut) {
      const l = c.createBiquadFilter();
      l.type = 'lowpass';
      l.frequency.value = cut;
      q = q.connect(l);
    }
    if (pan && c.createStereoPanner) {
      const n = c.createStereoPanner();
      n.pan.value = pan;
      q = q.connect(n);
    }
    q.connect(this.sfx);
    if (D[3]) {
      const v = c.createGain();
      v.gain.value = D[3];
      q.connect(v).connect(this.verb);
    }
    s.start(t);
  },
  /* pull the music down for a moment so big hits read clearly */
  punch(depth, hold) {
    const g = this.duckBus.gain,
      t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(depth, t, 0.012);
    g.setTargetAtTime(1, t + hold, 0.22);
  },
  play(name, k = 0, o) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (['crash', 'smash', 'zap', 'foeWound', 'foeHit', 'foeEnter', 'foeDie', 'stumble'].includes(name))
      this.punch(0.25, name === 'foeEnter' || name === 'foeDie' ? 1.4 : 0.32);
    switch (name) {
      case 'step':
        /* water always answers; every other surface only if steps are turned up in Settings */
        if (o && o.on === 'water') this.sample('wade', { pan: o.pan, vol: 0.34, rate: rand(0.88, 1.12) });
        else if (SAVE.stepVol > 0 && o && o.on === 'wood')
          this.sample('plank', { pan: o.pan, vol: SAVE.stepVol * 0.7, rate: rand(0.9, 1.08) });
        else if (SAVE.stepVol > 0)
          this.sample('step' + [0, 1, 2, 3, 1, 2, 3, 3, 4, 4, 3, 5][biome], {
            pan: o && o.pan,
            vol: SAVE.stepVol * 0.6,
            rate: rand(0.8, 0.92)
          });
        break; // off unless turned up in Settings
      /* a landing is the ground it happens on and how hard it was */
      case 'land': {
        const hit = (o && o.hit) || 1;
        this.sample('land', { vol: 0.35 + hit * 0.6, rate: 1.18 - hit * 0.22 });
        this.sample('step' + [0, 1, 2, 3, 1, 2, 3, 3, 4, 4, 3, 5][biome], { vol: 0.5 * hit, rate: 0.72 });
        break;
      }
      case 'slide':
        this.sample('slide', { rate: [1, 0.92, 1.3, 0.84, 0.95, 1.36, 0.88, 1.05, 0.95, 1, 0.9, 1.2][biome], vol: 0.95 });
        break;
      case 'combo':
        /* each step of the combo is the next note of the scale */
        this.recent.chime = 0;
        this.sample('chime', { rate: Math.pow(2, [0, 0, 2, 4, 7, 9, 12, 14, 16][k] / 12), vol: 0.9 });
        this.sample('chime', { rate: Math.pow(2, ([0, 0, 2, 4, 7, 9, 12, 14, 16][k] + 7) / 12), vol: 0.45, delay: 0.07 });
        break;
      case 'near':
        this.sample('near', { rate: 0.9 + Math.min(0.5, score.now.speed / 120), vol: 1 });
        break;
      case 'dust':
        this.hiss('bandpass', 300, 1900, 0.7, t, 2.2, 0.55, null, 1.2);
        break;
      case 'quake':
        this.sample('quake', { vol: 1.2 });
        this.sample('crack', { delay: 0.5, vol: 0.8 });
        break;
      case 'chime': {
        const s = [0, 2, 4, 7, 9][k % 5] + 12 * Math.floor(k / 5);
        this.sample('chime', { rate: Math.pow(2, s / 12) });
        break;
      }
      case 'relic':
        [0, 4, 7, 11, 14].forEach((s, i) => {
          this.recent.chime = 0;
          this.sample('chime', { rate: Math.pow(2, (s - 3) / 12), delay: i * 0.075, vol: 1.3, pan: (i - 2) * 0.25 });
        });
        break;
      case 'dash':
        this.hiss('bandpass', 220, 3200, 0.9, t, 0.5, 0.8, null, 0.28);
        this.hiss('bandpass', 1800, 420, 0.7, t + 0.4, 1.4, 0.5);
        this.tone('sawtooth', 110, 330, t, 0.5, 0.16, null, 0.2);
        this.sample('whoosh', { rate: 0.7, vol: 1.5 });
        this.sample('zap', { rate: 0.75, vol: 0.35, delay: 0.3 });
        break;
      case 'thunder':
        this.sample('zap', { rate: rand(0.45, 0.6), vol: 0.55, pan: rand(-0.7, 0.7) });
        this.hiss('bandpass', 420, 110, 0.5, t + 0.1, 2.4, 0.5, null, 0.1);
        break;
      case 'shift':
        this.hiss('bandpass', 260, 2400, 0.8, t, 1.6, 0.5, null, 0.9);
        [146.8, 220, 293.7].forEach((f, i) => this.tone('triangle', f, f * 1.5, t + i * 0.08, 1.6, 0.1, null, 0.8));
        break;
      case 'level': {
        /* the call climbs with the level; every fifth is answered, every tenth is a fanfare */
        const root = 293.66 * Math.pow(2, [0, 2, 4, 5, 7][k % 5] / 12),
          big = k % 10 === 0 ? 2 : k % 5 === 0 ? 1 : 0;
        [0, 7, 12, 16, ...(big ? [19, 24] : [])].forEach((q, i) => {
          const f = root * Math.pow(2, q / 12);
          this.tone('triangle', f, f, t + i * 0.085, 0.55 + big * 0.2, 0.17);
          this.tone('sawtooth', f, f, t + i * 0.085, 0.22 + big * 0.15, 0.035);
        });
        if (big)
          [0, 4, 7].forEach((q) =>
            this.tone('sawtooth', (root / 2) * Math.pow(2, q / 12), (root / 2) * Math.pow(2, q / 12), t + 0.5, 1.3, 0.05, null, 0.15)
          );
        this.sample('thud', { vol: 0.6 + big * 0.25, rate: 1.3 - big * 0.15 });
        if (big > 1) this.sample('horn', { vol: 0.5, delay: 0.35 });
        break;
      }
      case 'ready':
        this.tone('triangle', 440, 440, t, 0.16, 0.2);
        this.tone('sine', 880, 880, t, 0.09, 0.06);
        break;
      case 'go':
        this.tone('triangle', 880, 880, t, 0.45, 0.22);
        this.tone('sine', 1318, 1318, t, 0.4, 0.1);
        break;
      case 'foeCue':
        this.tone('square', 660, 1320, t, 0.18, 0.05);
        this.tone('sine', 1320, 1980, t, 0.22, 0.1);
        this.hiss('bandpass', 1200, 4200, 4, t, 0.5, 0.2, null, 0.4);
        break;
      case 'foeMiss':
        this.sample('near', { rate: 1.2 });
        break;
      case 'foeOpen':
        [0, 5, 9, 14].forEach((s, i) =>
          this.tone('triangle', 440 * Math.pow(2, s / 12), 440 * Math.pow(2, s / 12), t + i * 0.06, 0.4, 0.15)
        );
        this.sample('foeWound', { vol: 0.5, rate: 0.8 });
        break;
      default:
        this.sample(name, o);
    }
  },
  duck(on) {
    this.ducked = !!on;
    if (this.ctx) this.music.gain.setTargetAtTime((on ? 0.18 : 0.7) * SAVE.musicVol, this.ctx.currentTime, on ? 0.06 : 0.5);
  },
  setStorm(k) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.storm.g.gain.setTargetAtTime(k * k * 0.75, t, 0.2);
    this.storm.b.frequency.setTargetAtTime(200 + k * 260, t, 0.3);
  },
  setWind(k, air) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wind.g.gain.setTargetAtTime(k * k * (air ? 0.2 : 0.1), t, 0.15);
    this.wind.b.frequency.setTargetAtTime(420 + k * 900 + (air ? 350 : 0), t, 0.2);
  },
  /* layered bed for each biome; only the audible ones are kept alive */
  bed(bi) {
    const b = [0, 1, 2, 3, 1, 2, 3, 4, 1, 0, 2, 2][bi],
      KEY = [1, 1, 1, 1, 1.189, 0.841, 0.891, 1, 1.122, 1.122, 0.891, 0.944][bi];
    const c = this.ctx,
      out = c.createGain(),
      nodes = [],
      lfo = (f, depth, param) => {
        const o = c.createOscillator(),
          g = c.createGain();
        o.frequency.value = f;
        g.gain.value = depth;
        o.connect(g).connect(param);
        o.start();
        nodes.push(o);
      };
    const osc = (type, f, det, gain, dest) => {
      const o = c.createOscillator(),
        g = c.createGain();
      o.type = type;
      o.frequency.value = f * KEY;
      o.detune.value = det;
      g.gain.value = gain;
      o.connect(g).connect(dest);
      o.start();
      nodes.push(o);
      return g;
    };
    const nz = (t, f, q, g) => {
      const n = this.noiseLoop(t, f, q, g, out);
      nodes.push(n.s);
      return n;
    };
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.connect(out);
    out.gain.value = 0.0001;
    out.connect(this.music);
    const vs = c.createGain();
    vs.gain.value = 0.22;
    out.connect(vs).connect(this.verb);
    if (b === 0) {
      lp.frequency.value = 620;
      lp.Q.value = 2;
      lfo(0.07, 260, lp.frequency);
      osc('sawtooth', 146.8, -6, 0.05, lp);
      osc('sawtooth', 146.8, 7, 0.05, lp);
      osc('triangle', 220, 3, 0.06, lp);
      osc('sine', 110, 0, 0.07, out);
      const w = nz('bandpass', 700, 1.5, 0.11);
      lfo(0.11, 360, w.b.frequency);
      lfo(0.17, 0.06, w.g.gain);
    }
    if (b === 1) {
      lp.frequency.value = 1300;
      lfo(0.09, 600, lp.frequency);
      [164.8, 220, 246.9, 329.6, 493.9].forEach((f, i) => {
        const g = osc('triangle', f, i % 2 ? 9 : -9, 0.045, lp);
        lfo(0.12 + i * 0.07, 0.026, g.gain);
      });
      nz('highpass', 5200, 0.5, 0.012);
    }
    if (b === 2) {
      lp.frequency.value = 1900;
      [220, 293.7, 440, 587.3].forEach((f, i) => {
        const g = osc('sine', f, i * 4 - 6, 0.05, lp);
        lfo(0.08 + i * 0.05, 0.03, g.gain);
      });
      const w = nz('bandpass', 1500, 2.6, 0.1);
      lfo(0.13, 640, w.b.frequency);
      lfo(0.09, 0.06, w.g.gain);
      nz('highpass', 4200, 0.5, 0.014);
    }
    if (b === 3) {
      lp.frequency.value = 420;
      lp.Q.value = 3;
      lfo(0.13, 170, lp.frequency);
      osc('sawtooth', 123.5, -8, 0.1, lp);
      osc('sawtooth', 123.5, 8, 0.1, lp);
      osc('square', 185, 0, 0.035, lp);
      const r = nz('lowpass', 260, 0.8, 0.26);
      lfo(0.21, 0.12, r.g.gain);
    }
    if (b === 4) {
      /* the sea: two swells that never quite meet, a warm drone, wind in the rigging */
      lp.frequency.value = 900;
      lfo(0.06, 300, lp.frequency);
      osc('triangle', 146.8, -5, 0.07, lp);
      osc('sawtooth', 146.8, 6, 0.03, lp);
      osc('triangle', 220, 4, 0.05, lp);
      const s1 = nz('lowpass', 620, 0.6, 0.15),
        s2 = nz('bandpass', 1500, 0.7, 0.07),
        w = nz('bandpass', 2300, 5, 0.012);
      lfo(0.105, 0.11, s1.g.gain);
      lfo(0.105, 260, s1.b.frequency);
      lfo(0.074, 0.055, s2.g.gain);
      lfo(0.13, 500, w.b.frequency);
    }
    return { out, nodes };
  },
  ambient(b) {
    if (!this.ctx || b === this.cur) return;
    const t = this.ctx.currentTime,
      old = this.amb[this.cur];
    if (old) {
      old.out.gain.cancelScheduledValues(t);
      old.out.gain.setTargetAtTime(0.0001, t, BIOME_FADE / 3.5);
      const k = this.cur;
      this.amb[k] = null;
      setTimeout(() => {
        old.nodes.forEach((n) => n.stop());
        old.out.disconnect();
      }, 16000);
    }
    const n = (this.amb[b] = this.bed(b));
    n.out.gain.setTargetAtTime(1, t, BIOME_FADE / 3.5);
    this.cur = b;
  },
  drum(o, t, f0, f1, d, g) {
    this.tone('sine', f0 * 1.9, f1 * 1.6, t, d, g, o);
    this.tone('triangle', f0 * 3.1, f1 * 2, t, d * 0.4, g * 0.4, o);
    this.hiss('bandpass', 1700, 700, 1, t, 0.03, g * 0.5, o);
  },
  /* generative score, scheduled just ahead of the clock; hand-drum pulse, biome melody, and a hunt layer for Azhrak */
  tick(intensity, running) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx,
      bed = this.amb[this.cur];
    if (!bed) return;
    if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.12) {
      const t = this.next,
        s = this.step++,
        o = bed.out,
        b = [0, 1, 2, 3, 1, 2, 3, 4, 1, 0, 2, 2][this.cur],
        st = (n) => Math.pow(2, (n + [0, 0, 0, 0, 3, -3, -2, 0, 2, 2, -2, -1][this.cur]) / 12),
        hit = Math.random(),
        e = s % 16,
        duel = this.duel && running;
      if (duel) {
        if (e % 2 === 0) this.drum(o, t, e % 8 ? 136 : 112, 80, 0.16, e % 8 ? 0.16 : 0.32);
        if ([3, 7, 11, 14].includes(e)) this.hiss('bandpass', 4200, 2600, 1.4, t, 0.05, 0.12, o);
        const f = 146.8 * st([0, 0, 1, 0, 6, 0, 1, -1][e >> 1]);
        if (e % 2 === 0) {
          this.tone('sawtooth', f, f, t, 0.17, 0.06, o);
          this.tone('square', f * 2, f * 2, t, 0.1, 0.02, o);
        }
        if (e === 0) [0, 6, 13].forEach((n) => this.tone('sawtooth', 293.7 * st(n), 293.7 * st(n) * 0.99, t, 1.1, 0.022, o, 0.2));
      }
      if (b === 0) {
        if (hit < 0.3 && !duel) {
          const f = 293.66 * st(pick([0, 1, 4, 5, 7, 8, 12]));
          this.tone('sawtooth', f, f * 0.996, t, 0.5, 0.045, o);
          this.tone('triangle', f * 2, f * 2, t, 0.3, 0.05, o);
        }
        if (running && !duel) {
          if ([0, 6, 10].includes(e)) this.drum(o, t, 86, 56, 0.2, 0.26);
          if ([4, 7, 12, 15].includes(e)) this.drum(o, t, 190, 130, 0.09, 0.1);
          if (e === 14) this.hiss('bandpass', 2600, 1800, 1.5, t, 0.06, 0.03, o);
        }
      }
      if (b === 1) {
        if (s % 2 === 0 && hit < 0.42) {
          const f = 440 * st(pick([0, 2, 3, 7, 10, 12, 14]));
          this.tone('sine', f, f, t, 1.1, 0.075, o, 0.08);
          this.tone('triangle', f * 2, f * 2, t, 0.4, 0.02, o, 0.05);
        }
        if (hit > 0.84) {
          const f = rand(1900, 3400);
          for (let i = 0; i < 3; i++) this.tone('sine', f * (1 + i * 0.06), f * 1.35, t + i * 0.065, 0.05, 0.03, o);
        }
        if (running && !duel) {
          if ([0, 8].includes(e)) this.drum(o, t, 78, 52, 0.26, 0.26);
          if ([5, 11, 14].includes(e)) this.drum(o, t, 240, 170, 0.08, 0.1);
        }
      }
      if (b === 2) {
        if (hit < 0.4) {
          const f = 587.33 * st(pick([0, 2, 5, 7, 9, 12, 14, 17]));
          this.tone('sine', f, f, t, 1.6, 0.07, o);
          this.tone('sine', f * 2.76, f * 2.76, t, 0.7, 0.028, o);
        }
        if (running && !duel) {
          if ([0, 10].includes(e)) this.drum(o, t, 84, 54, 0.28, 0.25);
          if (s % 4 === 2) this.hiss('highpass', 6000, 7500, 0.7, t, 0.07, 0.06, o);
          if (e === 7 || e === 13) this.drum(o, t, 210, 150, 0.07, 0.09);
        }
      }
      if (b === 3) {
        for (let i = 0; i < 3; i++)
          if (Math.random() < 0.4) this.hiss('bandpass', rand(1400, 5200), 1100, 5, t + rand(0.18), 0.025, rand(0.05, 0.18), o);
        if (running && !duel) {
          if ([0, 3, 8, 11].includes(e)) this.drum(o, t, e % 8 ? 96 : 76, 48, 0.22, 0.3);
          if ([6, 14].includes(e)) this.drum(o, t, 170, 110, 0.1, 0.14);
        }
        if (hit < 0.14) {
          const f = 164.8 * st(pick([0, 1, 3, 6, 7]));
          this.tone('sawtooth', f, f, t, 0.9, 0.05, o, 0.1);
        }
      }
      if (b === 4) {
        /* an oud in Hijaz over a maqsum: dum tek . tek dum . tek . */
        if ((running ? hit < 0.5 : hit < 0.3) && !duel) {
          const f =
            293.66 * st([0, 1, 4, 5, 7, 8, 10, 12][(this.oud = ((((this.oud || 0) + pick([-2, -1, -1, 1, 1, 2, 3])) % 8) + 8) % 8)]);
          this.tone('triangle', f, f * 0.997, t, 0.42, 0.1, o, 0.003);
          this.tone('sawtooth', f, f * 0.996, t, 0.16, 0.03, o, 0.002);
          if (e % 8 === 0) this.tone('triangle', f / 2, f / 2, t, 0.6, 0.06, o, 0.003);
        }
        if (hit > 0.985) {
          /* a gull */
          for (let i = 0; i < 3; i++) this.tone('sine', 1500, 980, t + i * 0.22, 0.18, 0.025, o, 0.03);
        }
        if (running && !duel) {
          if ([0, 8].includes(e)) this.drum(o, t, 88, 56, 0.2, 0.27);
          if ([2, 6, 12].includes(e)) this.drum(o, t, 260, 190, 0.07, 0.12);
          if ([3, 7, 10, 14, 15].includes(e)) this.hiss('bandpass', 3800, 2900, 1.4, t, 0.04, 0.035, o);
        }
      }
      const beat = running ? (duel ? 0.165 : 0.2 - intensity * 0.045) : 0.36;
      if (running) score.beat(this, o, t, e, s, st, duel, beat);
      this.next += beat;
    }
  }
};
