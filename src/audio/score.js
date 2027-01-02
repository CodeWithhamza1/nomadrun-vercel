import { LOOP, SOUND } from './bank.js';
import { decode, file, forget } from './files.js';
import { Stream } from './stream.js';
import { BIOME_FADE } from '../core/constants.js';
import { clamp, damp, pick, rand } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { LAKE } from '../data/biomes.js';
import { hero } from '../data/heroes.js';
import { of } from '../data/realms.js';
import { p } from '../game/state.js';

/* The sound follows the run. Everything here reads one picture of the moment (score.now, filled in by main.js):
   beds    recorded loops of the land, the weather, the wind of his own speed and his cloak
   spots   now and then something calls, drips or cracks, somewhere out there
   music   one tune per kind of country, a second layer when the run heats up, and the duel */

/* how much of the echo each land gives back */
const ROOM = [0.3, 0.45, 0.6, 0.4, 0.45, 1.1, 0.45, 0.35, 0.3, 0.12, 0.85, 0.3, 0.6, ...of('room'), 0.35];
/* the tune of each land */
const TUNE = [
  'warm',
  'wood',
  'cold',
  'warm',
  'warm',
  'wood',
  'cold',
  'warm',
  'wood',
  'warm',
  'cold',
  'cold',
  'wood',
  ...of('tune'),
  'warm'
];
/* layers; beat in seconds (a change of tune waits for it); root in semitones above C and the notes that fit */
const TUNES = {
  menu: { files: ['music-menu'], beat: 0, root: 5, scale: [0, 3, 7, 10] },
  warm: { files: ['music-warm0', 'music-warm1'], beat: 0.5, root: 0, scale: [0, 4, 7, 11] },
  wood: { files: ['music-wood'], gain: 1.15, beat: 0.375, root: 2, scale: [0, 2, 7, 9] },
  cold: { files: ['music-cold'], gain: 1.25, beat: 0.5, root: -2, scale: [0, 3, 5, 7, 10] },
  duel: { files: ['music-duel'], beat: 0.5, root: -3, scale: [0, 5, 7, 8] }
};
/* what can be heard out there: by day, by night. The number is how often, against the others */
const SPOTS = [
  [
    ['sp_gust', 3, 'sp_rock', 1],
    ['sp_wolf', 2, 'sp_gust', 2]
  ],
  [
    ['sp_drip', 3, 'sp_frog', 2, 'sp_leaf', 2],
    ['sp_owl', 2, 'sp_frog', 3, 'sp_drip', 2]
  ],
  [
    ['sp_ice', 3, 'sp_gust', 2],
    ['sp_wolf', 2, 'sp_ice', 2]
  ],
  [
    ['sp_lava', 4, 'sp_rock', 2],
    ['sp_lava', 4, 'sp_rock', 1]
  ],
  [
    ['sp_song', 5, 'sp_frog', 1, 'sp_leaf', 1],
    ['sp_frog', 4, 'sp_owl', 1]
  ],
  [
    ['sp_chime', 3, 'sp_drip', 5, 'sp_rock', 1],
    ['sp_chime', 3, 'sp_drip', 4]
  ],
  [
    ['sp_gust', 3, 'sp_rock', 1],
    ['sp_gust', 3, 'sp_wolf', 1]
  ],
  [
    ['sp_gull', 1],
    ['sp_gust', 1]
  ],
  [
    ['sp_song', 5, 'sp_crow', 1, 'sp_leaf', 2],
    ['sp_owl', 3, 'sp_wolf', 1, 'sp_leaf', 1]
  ],
  [
    ['sp_lark', 5, 'sp_crow', 1, 'sp_gust', 1],
    ['sp_owl', 1, 'sp_wolf', 1]
  ],
  [
    ['sp_crow', 2, 'sp_rock', 2, 'sp_gust', 2],
    ['sp_wolf', 2, 'sp_gust', 2]
  ],
  [
    ['sp_gust', 3, 'sp_ice', 1],
    ['sp_wolf', 2, 'sp_gust', 1]
  ],
  [
    ['sp_jungle', 5, 'sp_monkey', 2, 'sp_drip', 2, 'sp_leaf', 1],
    ['sp_frog', 4, 'sp_owl', 1, 'sp_monkey', 1, 'sp_drip', 2]
  ],
  ...of('spots'),
  [
    ['sp_song', 4, 'sp_gull', 1, 'sp_lark', 2],
    ['sp_song', 1]
  ]
];
/* the lake of the races shares the birds and the water of the oasis */
const BED = (b) => (b === LAKE ? 4 : b);
const BIRD = new Set(['sp_song', 'sp_lark', 'sp_gull', 'sp_crow', 'sp_jungle']);

/* a loop that exists only while it can be heard */
class Bed {
  constructor(A, name, out, rise = 0.4) {
    Object.assign(this, { A, name, out, rise, g: null, v: 0, quiet: 0, rate: 1 });
  }
  set(v, rate = 1, rise = this.rise) {
    const c = this.A.ctx,
      t = c.currentTime;
    if (v > 0.004) {
      this.quiet = 0;
      if (!this.g) this.open();
    } else if (this.g && (this.quiet += 0.08) > 7) return this.close();
    if (!this.g) return;
    if (Math.abs(v - this.v) > 0.01 * (this.v + 0.05)) this.g.gain.setTargetAtTime((this.v = v), t, (this.now = rise));
    if (this.s && Math.abs(rate - this.rate) > 0.01) this.s.playbackRate.setTargetAtTime((this.rate = rate), t, 0.3);
  }
  open() {
    const c = this.A.ctx,
      g = (this.g = c.createGain());
    g.gain.value = 0;
    g.connect(this.out);
    this.v = 0;
    const f = file('loop-' + this.name, true);
    f.until()
      .then(() => decode(f.cut(), this.name === 'rumble' ? 24000 : 32000, 'bed', true))
      .then((b) => {
        if (this.g !== g) return;
        const s = (this.s = c.createBufferSource());
        s.buffer = b;
        s.loop = true;
        /* the file repeats past both ends, so the seam falls between two identical moments */
        s.loopStart = 4 * 0.024;
        s.loopEnd = s.loopStart + LOOP[this.name] * 0.024;
        s.playbackRate.value = this.rate;
        s.connect(g);
        s.start(0, s.loopStart + rand(LOOP[this.name] * 0.024));
        /* the level may have been waiting for the file: begin from silence all the same */
        g.gain.cancelScheduledValues(c.currentTime);
        g.gain.setValueAtTime(0, c.currentTime);
        g.gain.setTargetAtTime(this.v, c.currentTime, Math.min(this.now, 0.6));
      })
      .catch(() => this.g === g && this.close());
  }
  close() {
    if (this.s) this.s.stop();
    if (this.g) this.g.disconnect();
    this.s = this.g = null;
    this.v = 0;
    forget('loop-' + this.name);
  }
}

export const score = {
  now: { level: 1, combo: 1, danger: 0, speed: 0, biome: 0, playing: false, night: 0, rain: 0, dust: 0, quake: 0, gold: 0, river: 0 },
  heat: 0,
  heart: 0,
  spot: 3,
  clock: 0,
  land: [],
  tune: null,
  tuneName: '',
  coming: null, // the next tune, until its first seconds are ready
  sulk: {},
  shelf: [],
  places: {},
  key() {
    const T = TUNES[this.tuneName] || TUNES.warm;
    return [T.root, T.scale];
  },
  /* the files a land needs all the time */
  needs(b) {
    return ['loop-land' + BED(b), ...TUNES[TUNE[b]].files];
  },
  build(A) {
    const bed = (n, out, rise) => new Bed(A, n, out, rise);
    this.land = ROOM.map((_, i) => bed('land' + BED(i), A.nature, BIOME_FADE / 3.5));
    this.beds = {
      rain: bed('rain', A.nature, 0.8),
      storm: bed('storm', A.nature, 0.4),
      rumble: bed('rumble', A.sfx, 0.2),
      stream: bed('stream', A.nature, 0.35),
      night: bed('night', A.nature, 1.2),
      air: bed('air', A.sfx, 0.25),
      cloak: bed('cloak', A.sfx, 0.12)
    };
  },
  /* once a frame; the work is done twelve times a second, which is as fine as these things can be heard */
  scene(A, dt, q) {
    const N = Object.assign(this.now, q);
    if (!A.ctx || A.ctx.state !== 'running') return;
    this.clock += dt;
    if (this.clock < 0.08) return;
    const d = Math.min(this.clock, 0.5);
    this.clock = 0;
    const t = A.ctx.currentTime,
      to = (param, v, k = 0.25) => {
        if (Math.abs((param.last || 0) - v) < 0.01 * Math.abs(v) && param.last !== undefined) return;
        param.last = v;
        param.setTargetAtTime(v, t, k);
      };
    /* heat 0..1: how much is going on. Level sets the floor; combo, danger and weather push it up */
    const want = N.playing ? clamp(N.level / 34 + (N.combo - 1) * 0.05 + N.danger * 0.25 + (N.quake + N.dust) * 0.12, 0, 1) : 0;
    this.heat = damp(this.heat, want, 0.8, d);
    to(A.veil.frequency, N.dead ? 420 : N.slow ? 900 : N.dazed ? 1500 : N.paused ? 700 : 6500 + this.heat * 11000, N.dead ? 0.12 : 0.3);
    A.slow = damp(A.slow, N.slow ? 0.82 : 1, 5, d);
    A.echo(ROOM[N.biome] > 0.7 ? 1.7 : 0.8);
    to(A.room.gain, ROOM[N.biome] * (1 + 0.35 * N.night), 0.8);
    const hush = N.dead ? 0.35 : N.paused ? 0.4 : 1,
      B = this.beds;
    /* the land, melting from one into the next over the same distance as the light does */
    const quiet = !this.land.some((b) => b.v > 0.02); // the very first one need not creep in
    this.land.forEach((b, i) =>
      b.set(i === N.biome ? 0.75 * hush * (1 - 0.35 * N.night) * (1 - 0.3 * N.rain) : 0, 1, quiet ? 0.5 : b.rise)
    );
    B.rain.set(N.rain * 0.8 * hush, 1);
    const k = Math.max(N.storm * N.storm * 0.95, N.dust * 0.8);
    B.storm.set(k * hush, 0.85 + k * 0.25);
    B.rumble.set(N.quake * 0.9 * hush, 1);
    B.stream.set(N.river * N.river * 0.85 * hush, 1);
    B.night.set(N.night * (N.rain > 0.3 ? 0.25 : 0.7) * hush, 1);
    /* the air he runs through, and the cloak in it: louder and quicker with speed, fuller in a jump */
    const w = N.wind || 0;
    B.air.set((w * w * 0.62 + (N.air ? 0.06 + w * 0.14 : 0)) * hush, 0.8 + w * 0.45);
    B.cloak.set(N.playing ? clamp((N.cloth || 0) * 0.11 + (N.air ? 0.08 : 0), 0, 0.34) : 0, clamp(0.75 + N.speed * 0.012, 0.75, 1.3));
    this.call(A, N, d);
    this.pulse(A, N, d);
    this.play(A, N);
  },
  /* somewhere in the land, never the same place twice */
  call(A, N, d) {
    this.spot -= d;
    if (this.spot > 0 || N.dead || N.paused) return;
    this.spot = rand(2.6, 7.5);
    if (N.danger > 0.7 || A.duel) return;
    const L = SPOTS[N.biome][N.night > 0.5 ? 1 : 0];
    let sum = 0;
    for (let i = 1; i < L.length; i += 2) sum += L[i];
    let r = rand(sum),
      i = 0;
    while ((r -= L[i + 1]) > 0) i += 2;
    const k = L[i];
    if (!SOUND[k] || (BIRD.has(k) && (N.rain > 0.3 || N.dust > 0.3))) return;
    const side = pick([-1, 1]);
    A.sample(k, { nature: 1, vol: 2.4, at: [p.x + side * rand(5, 16), -rand(4, 34)], rate: rand(0.92, 1.08) });
  },
  /* the storm at his back is a heartbeat: slow and quiet first, then fast */
  pulse(A, N, d) {
    if (!N.playing || N.danger < 0.35) return void (this.heart = 0);
    this.heart -= d;
    if (this.heart > 0) return;
    const k = (N.danger - 0.35) / 0.65;
    this.heart = 0.98 - k * 0.42;
    A.sample('heart', { vol: 0.4 + k * 0.75, rate: 0.95 + k * 0.25 });
  },
  /* ---- music ---- */
  play(A, N) {
    const name = !(SAVE.musicVol > 0) ? '' : N.state === 'menu' ? 'menu' : A.duel && !N.dead ? 'duel' : TUNE[N.biome];
    if (name !== (this.coming ? this.coming.tag : this.tuneName)) this.choose(A, name);
    const q = this.coming;
    if (q) {
      /* the old tune plays on until the new one can really start: a slow line never means silence */
      q.pump();
      if (q.first) this.change(A, q);
      else if (q.lost) {
        this.sulk[q.tag] = performance.now() + 15000;
        q.stop(0);
        this.coming = null;
      }
    }
    const s = this.tune;
    if (!s) return;
    s.pump();
    /* the second layer comes in when the run heats up and leaves again when it calms down */
    if (s.names.length > 1) {
      const up = this.full ? this.heat > 0.2 || N.combo >= 5 : this.heat > 0.3 || N.combo >= 7;
      if (up !== this.full) {
        this.full = up;
        s.layer(0, up ? 0 : 1, 1.4);
        s.layer(1, up ? 1 : 0, 1.4);
      }
    }
    /* he lies on the ground and the music goes on far away; on the menu it is only company */
    const v = Math.round((N.dead ? 0.7 : N.state === 'menu' ? 0.8 : N.gold > 0.4 ? 1.1 : 0.82 + this.heat * 0.2) * 20) / 20;
    if (v !== this.vol) {
      s.fade(v * (TUNES[this.tuneName].gain || 1), this.vol < 0 ? 0.3 : 1.2);
      this.vol = v;
    }
  },
  choose(A, name) {
    if (this.coming) this.coming.stop(0);
    this.coming = null;
    if (name === this.tuneName || (name && this.sulk[name] > performance.now())) return;
    if (!name) {
      this.places[this.tuneName] = this.tune.stop(0.6);
      this.tune = null;
      this.tuneName = '';
      return;
    }
    /* a duel starts from the top, a journey goes on where it was */
    this.coming = new Stream(A.ctx, TUNES[name].files, A.music, name === 'duel' ? 0 : this.places[name] || 0);
    this.coming.tag = name;
  },
  change(A, q) {
    const c = A.ctx,
      old = this.tune,
      duel = q.tag === 'duel' || this.tuneName === 'duel';
    let on = c.currentTime + 0.04;
    if (old) {
      const beat = TUNES[this.tuneName].beat;
      /* the new tune comes in on the old one's beat */
      if (beat && old.start) on = old.start + Math.ceil((c.currentTime + 0.06 - old.start) / beat) * beat;
      this.places[this.tuneName] = old.stop(duel ? 0.7 : 3.5);
    }
    this.tune = q;
    this.tuneName = q.tag;
    this.coming = null;
    this.full = false;
    this.vol = -1;
    q.begin(on);
    /* the last few tunes stay at hand; an older one is a megabyte nobody needs, and the browser has its own copy */
    this.shelf = [...this.shelf.filter((n) => !q.names.includes(n)), ...q.names];
    while (this.shelf.length > 5) forget(this.shelf.shift());
  }
};
