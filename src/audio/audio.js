import { titanOf } from '../data/titans.js';
import { SOUND } from './bank.js';
import { realm } from '../data/biomes.js';
import { decode, file, forget, hurry } from './files.js';
import { score } from './score.js';
import { clamp, rand } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { hero } from '../data/heroes.js';
import { of } from '../data/realms.js';
import { G, p } from '../game/state.js';
import { biome } from '../world/look.js';

/* Every sound in the game is a recording (src/assets/audio, listed in bank.js). This file plays them: it decodes what is
   needed shortly before it is needed, lets go of what is not, and places each sound where its source is.
   score.js looks after everything that sounds all the time: music, the land, the weather. */

/* what lies under his feet, by land */
const GROUND = [
  'Sand',
  'Soil',
  'Snow',
  'Rock',
  'Soil',
  'Rock',
  'Rock',
  'Rock',
  'Grass',
  'Grass',
  'Rock',
  'Snow',
  'Rock',
  ...of('ground'),
  'Rock'
];
/* the jinn share recordings; pitch and element make each one its own */
/* none of them far below the recording: what is only deep is only felt, and a phone speaker plays nothing under 400 Hz */
const VOICE = { ghul: 0.95, silat: 1.18, marid: 0.87, ifrit: 0.91, shiqq: 1.07, khinzab: 1.22, qareen: 1, ghawwas: 0.83 };
/* hits that push the music aside, and for how long */
const PUNCH = {
  crash: 1.1,
  smash: 0.32,
  zap: 0.4,
  foeWound: 0.35,
  foeHit: 0.5,
  foeEnter: 3,
  foeGrowl: 1.3,
  foeLaugh: 1.2,
  foeCharge: 0.8,
  foeDie: 2.4,
  stumble: 0.3,
  horn: 0.8,
  quake: 1.2,
  cb_arch: 1.6,
  cb_rise: 3,
  cb_strike: 0.6,
  cb_slam: 0.3,
  cb_block: 0.7,
  cb_hurt: 0.5,
  cb_die: 2.8
};
/* the same for the monsters of the outer realms: tt_<which>_<what> */
const BEAST = { roar: 3, strike: 0.5, hurt: 0.5, land: 0.3, die: 2.8 };
const beast = (name) => name.startsWith('tt_') && name.slice(name.lastIndexOf('_') + 1);
/* never dropped when the phone is busy with other voices */
const FIRST = new Set([
  'crash',
  'stumble',
  'foeCue',
  'foeHit',
  'jVoice',
  'jGrowl',
  'jHurt',
  'jDie',
  'cb_arch',
  'cb_rise',
  'cb_hiss',
  'cb_strike',
  'cb_slam',
  'cb_block',
  'cb_hurt',
  'cb_die',
  'zap',
  'lightning',
  'avalanche',
  'relic',
  'tap',
  'jump',
  'land',
  'near',
  'go',
  'ready'
]);
/* the same sound twice within this many seconds is one sound */
const GAP = 0.035;
const CLOSE = 7; // metres: from here a sound loses nothing on its way
const LEAD = 0.06; // a footstep recording begins this long before the foot is down
const semi = (n) => Math.pow(2, n / 12);
const small = (navigator.deviceMemory || 4) <= 3;
const ROOM_FOR = (small ? 14 : 34) * 1048576; // bytes of decoded sound to keep
/* how late a sound may still come, in seconds: a step that is late is wrong, a jinn's roar that is late is still his roar */
const STRICT = /^(step|slide[SRG]|gear|coin$|chime|swish|jump|land|whoosh|near|tap|toss|arrow|wings|pebble)/,
  PATIENT =
    /^([jc][A-Z]|cb_|tt_|el_|foe|pw_|sp_|level|relic|coins|crash|horn|quake|dust|zap|power|shift|smash|thunder|blade|lightning|avalanche|gale|tide|go$|gem|key|streak|treasure|vault|revive|fuse|mirror)/;

export const audio = {
  ctx: null,
  buf: {}, // name: { takes, size, used, wait }
  pins: {}, // sounds that must stay ready: for the run, for the land ahead, for the jinn
  held: 0,
  voices: [],
  turn: {},
  recent: {},
  duel: false,
  foe: 'ghul',
  slow: 1,
  lag: 0,
  /* As soon as the page runs: nothing may sound before the first touch, but everything can be fetched and decoded by then.
     An installed game may sound at once. */
  load(installed) {
    file('core', true);
    file('music-menu', true);
    this.want('menu', ['tap', 'open', 'close', 'go', 'ready', 'jump', 'land', 'swish']);
    for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, () => this.init(), { capture: true, passive: true });
    if (installed) this.init();
  },
  /* while the menu is up the rest comes in quietly, one file after the other, so that nothing is missing later */
  async stock() {
    const net = navigator.connection || {};
    if (this.stocked || net.saveData || /2g/.test(net.effectiveType || '')) return;
    this.stocked = true;
    const list = [
      'core',
      'music-menu',
      ...score.needs(score.now.biome),
      'loop-storm',
      'loop-air',
      'loop-cloak',
      'jinn',
      'world',
      'reward',
      'spot',
      'jungle'
    ];
    for (const n of [...list, 'music-duel'])
      await file(n)
        .until()
        .catch(() => {});
  },
  init() {
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.wake();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC({ latencyHint: 'interactive' }));
    /* a phone call or an alarm takes the sound away: ask for it back */
    c.onstatechange = () => c.state !== 'running' && setTimeout(() => this.wake(), 250);
    const node = (g, to) => {
        const n = c.createGain();
        n.gain.value = g;
        if (to) n.connect(to);
        return n;
      },
      filt = (t, f, to) => {
        const n = c.createBiquadFilter();
        n.type = t;
        n.frequency.value = f;
        n.connect(to);
        return n;
      };
    this.lim = c.createDynamicsCompressor();
    Object.entries({ threshold: -6, knee: 4, ratio: 14, attack: 0.003, release: 0.16 }).forEach(([k, v]) => (this.lim[k].value = v));
    this.lim.connect(c.destination);
    this.master = node(0, this.lim);
    /* small speakers cannot play the deepest bass: take it out so it does not eat the headroom */
    this.sfx = node(1, filt('highpass', 60, this.master));
    this.menu = node(1, this.master);
    this.nature = node(1, this.master);
    this.duckBus = node(1, this.master);
    /* one filter over the whole score: it closes when he is dead, dazed or slowed, and opens as the run heats up */
    this.veil = filt('lowpass', 9000, this.duckBus);
    this.music = node(0, this.veil);
    this.room = node(0.5, this.master);
    score.build(this);
    this.setVolume();
    this.ambient(biome);
  },
  /* The echo of the place, `sec` long: a cave answers, a steppe hardly does. It is the dearest part of the whole mix and
     its price grows with its length, so open country gets a short one, and weak phones and the Low setting none */
  echo(sec) {
    const c = this.ctx,
      len = small || SAVE.preset === 'low' ? 0 : sec;
    if (len === this.echoes) return;
    this.echoes = len;
    const old = this.verb;
    if (old) setTimeout(() => old.disconnect(), 1800);
    this.verb = null;
    if (!len) return;
    const n = (c.sampleRate * len) | 0,
      ir = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const a = ir.getChannelData(k);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        lp += (Math.random() * 2 - 1 - lp) * (0.75 - u * 0.6);
        a[i] = lp * Math.pow(1 - u, 3.4);
      }
    }
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    this.verb.connect(this.room);
  },
  /* ---- decoding ---- */
  /* some decoders leave a little silence in front of every MP3, always the same number of samples. The click of a button
     starts at once, so it shows how many */
  gauge(b) {
    const a = b.getChannelData(0),
      top = a.reduce((m, v) => Math.max(m, Math.abs(v)), 0),
      i = a.findIndex((v) => Math.abs(v) > top * 0.06);
    this.lag = clamp(i - 0.004 * b.sampleRate, 0, 2400);
  },
  /* fetch and decode. One take is enough to be heard, the others follow */
  get(name) {
    const d = SOUND[name],
      b = this.buf[name];
    if (!d) return null;
    if (b) {
      b.used = performance.now();
      return b;
    }
    const e = (this.buf[name] = { takes: [], size: 0, used: performance.now() }),
      pack = file(d[0], true),
      from = pack.done ? Math.floor(rand(d[3].length)) : 0,
      list = [...d[3].slice(from), ...d[3].slice(0, from)],
      one = ([i, n]) =>
        pack
          .until(i + n)
          .then(() => decode(pack.cut(i, n), d[4] ? 24000 : 44100, name))
          .then((t) => {
            if (this.buf[name] !== e) return;
            e.takes.push(t);
            e.size += t.length * 4;
            this.held += t.length * 4;
            if (name === 'tap' && e.takes.length === 1) this.gauge(t);
          });
    const lose = () => {
      if (this.buf[name] !== e || e.takes.length) return;
      delete this.buf[name];
    };
    e.wait = one(list[0]).then(() => {
      Promise.all(list.slice(1).map(one)).then(() => this.tidy(), lose);
    }, lose);
    return e;
  },
  pinned(name) {
    return Object.values(this.pins).some((s) => s.has(name));
  },
  /* let go of what has not been heard for longest, but never of what is sure to be needed */
  tidy() {
    if (this.held < ROOM_FOR) return;
    const now = performance.now(),
      old = Object.keys(this.buf)
        .filter((k) => this.buf[k].takes.length && now - this.buf[k].used > 5000 && !this.pinned(k))
        .sort((a, b) => this.buf[a].used - this.buf[b].used);
    for (const k of old) {
      this.held -= this.buf[k].size;
      delete this.buf[k];
      if (this.held < ROOM_FOR * 0.85) break;
    }
  },
  /* have these ready and keep them so, until the same reason asks for others */
  want(why, names) {
    this.pins[why] = new Set(names);
    names.forEach((n) => this.get(n));
  },
  /* everything the next minute is sure to need */
  ready() {
    const g = GROUND[biome];
    this.want('run', [
      ...[
        'jump',
        'land',
        'swish',
        'step' + g,
        'slide' + g,
        this.gear(hero()),
        'coin',
        'chime',
        'whoosh',
        'near',
        'stumble',
        'crash',
        'thud'
      ],
      ...[
        'power',
        'relic',
        'gem',
        'roll',
        'splash',
        'stepWood',
        'stepWater',
        hero().bow ? 'arrow' : 'toss',
        'blade',
        'shieldBreak',
        'level',
        'dash',
        'winded',
        'shift'
      ]
    ]);
  },
  /* the land after this one: its ground, its loop and its tune are here before he is */
  ahead(b) {
    if (this.next === b) return;
    this.next = b;
    this.want('ahead', ['step' + GROUND[b], 'slide' + GROUND[b], ...(realm(b) ? realm(b).sounds : [])]);
    for (const n of score.needs(b)) file(n);
  },
  /* the jinn is on its way. Its voice and its music are kept until it is gone, however long the road makes it wait.
     quiet: the King Cobra, seen from far away and perhaps not to be woken */
  meet(id, quiet) {
    this.foe = id;
    clearTimeout(this.bye);
    if (!quiet) file('music-duel', true);
    if (id === 'cobra')
      return this.want(
        'foe',
        quiet
          ? ['cb_hiss', 'cb_rise']
          : [
              ...['cb_arch', 'cb_rise', 'cb_hiss', 'cb_strike', 'cb_spit', 'cb_body', 'cb_slam', 'cb_block'],
              ...['cb_hurt', 'cb_gem', 'cb_slash', 'cb_die', 'cb_crown', 'foeHit', 'foeOpen', 'blade', 'smash', 'relic', 'coins']
            ]
      );
    if (titanOf(id))
      return this.want('foe', [
        ...['omen', 'roar', 'growl', 'cast', 'land', 'strike', 'hurt', 'die'].map((k) => 'tt_' + id + '_' + k),
        ...['foeHit', 'foeMiss', 'foeOpen', 'blade', 'smash', 'relic', 'coins']
      ]);
    this.want('foe', [
      ...[
        'jBoom',
        'el_' + id,
        'jVoice',
        'jGrowl',
        'jDie',
        'jHurt',
        'foeCue',
        'foeWave',
        'foeOrb',
        'foeHit',
        'foeCharge',
        'foeOpen',
        'jLaugh'
      ],
      ...['blade', 'relic', 'coins', 'smash']
    ]);
  },
  part() {
    clearTimeout(this.bye);
    this.bye = setTimeout(() => {
      delete this.pins.foe;
      if (titanOf(this.foe)) forget('titan-' + this.foe);
    }, 9000);
  },
  gear(h) {
    return h.armour || h.blades ? 'gearMetal' : h.dress ? 'gearCloth' : 'gearLeather';
  },
  /* ---- levels ---- */
  setVolume() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      on = !SAVE.mute && SAVE.volume > 0;
    this.sfx.gain.setTargetAtTime(1.1 * SAVE.sfxVol, t, 0.03);
    this.menu.gain.setTargetAtTime(SAVE.sfxVol, t, 0.03);
    this.nature.gain.setTargetAtTime(SAVE.natureVol * SAVE.natureVol * 1.6, t, 0.1);
    this.duck(this.ducked);
    this.master.gain.setTargetAtTime(on ? SAVE.volume * SAVE.volume * 1.3 * (this.spoken ? 0.34 : 1) : 0, t, 0.03);
    /* silence costs nothing: with the sound off the whole engine sleeps */
    clearTimeout(this.sleep);
    if (on) this.wake();
    else this.sleep = setTimeout(() => this.ctx.suspend(), 400);
  },
  wake() {
    if (!this.ctx || document.hidden || SAVE.mute || !(SAVE.volume > 0)) return null;
    return this.ctx.state === 'running' ? null : this.ctx.resume();
  },
  duck(on) {
    this.ducked = !!on;
    if (this.ctx)
      this.music.gain.setTargetAtTime((on ? 0.3 : 1) * SAVE.musicVol * SAVE.musicVol * 1.25, this.ctx.currentTime, on ? 0.08 : 0.5);
  },
  /* a friend is speaking (src/race/voice.js): everything the game plays steps back until he has finished */
  talk(on) {
    if (!!this.spoken === on) return;
    this.spoken = on;
    if (!this.ctx || SAVE.mute || !(SAVE.volume > 0)) return;
    this.master.gain.setTargetAtTime(SAVE.volume * SAVE.volume * 1.3 * (on ? 0.34 : 1), this.ctx.currentTime, on ? 0.06 : 0.45);
  },
  /* pull the music down for a moment so big hits read clearly */
  punch(hold) {
    const t = this.ctx.currentTime;
    [
      [this.duckBus.gain, 0.3],
      [this.nature.gain, SAVE.natureVol * SAVE.natureVol * 0.8]
    ].forEach(([g, v], i) => {
      g.cancelScheduledValues(t);
      g.setTargetAtTime(v, t, 0.015);
      g.setTargetAtTime(i ? SAVE.natureVol * SAVE.natureVol * 1.6 : 1, t + hold, 0.25);
    });
  },
  /* how long before a sound is due it has to be sent on its way, on this device */
  late() {
    const c = this.ctx;
    return c ? clamp((c.outputLatency || 0) + (c.baseLatency || 0), 0, 0.14) : 0;
  },
  /* ---- one sound ----
     o: vol, rate, pan -1..1, delay, skip (seconds into the recording), at [x, z] for a place in the world,
     close: heard from that side but as if near, for a voice that has to reach him wherever it comes from */
  sample(name, o = {}) {
    const c = this.ctx,
      d = SOUND[name];
    if (!d) return;
    const e = this.get(name);
    if (!e.takes.length) {
      /* not decoded yet: to the front of the line with it, and play it if it is not too late by then */
      const t0 = performance.now(),
        max = PATIENT.test(name) ? 0.8 : STRICT.test(name) ? 0.14 : 0.35;
      hurry(name);
      e.wait.then(() => {
        const late = (performance.now() - t0) / 1000 - (o.delay || 0);
        if (e.takes.length && late < max) this.sample(name, { ...o, delay: Math.max(0, -late) });
      });
      return;
    }
    const t = c.currentTime + (o.delay || 0);
    if (t - (this.recent[name] || -1) < GAP) return;
    this.recent[name] = t;
    /* never the same take twice in a row */
    const B = e.takes;
    let i = Math.floor(rand(B.length));
    if (B.length > 1 && i === this.turn[name]) i = (i + 1) % B.length;
    this.turn[name] = i;
    const rate = (o.rate || 1) * rand(0.96, 1.04) * this.slow,
      vol = (o.vol === undefined ? 1 : o.vol) * d[1] * rand(0.9, 1.08);
    if (vol < 0.004) return;
    /* a phone speaker cannot tell twenty voices apart, and each one costs battery */
    this.voices = this.voices.filter((v) => v.end > c.currentTime);
    const first = FIRST.has(name) || !!beast(name);
    if (this.voices.length >= (small ? 12 : 20)) {
      const k = this.voices.reduce((a, v) => (!v.first && (!a || v.vol < a.vol) ? v : a), null);
      if (!k || (k.vol > vol && !first)) return;
      k.g.gain.setTargetAtTime(0, c.currentTime, 0.01);
      k.end = 0;
    }
    const s = c.createBufferSource(),
      g = c.createGain(),
      from = this.lag / B[i].sampleRate + (o.skip || 0) * rate,
      dur = Math.max(0, B[i].duration - from) / rate;
    s.buffer = B[i];
    s.playbackRate.value = rate;
    if (o.skip) {
      /* cut in the middle of a sound: no click at the cut */
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.008);
    } else g.gain.value = vol;
    let q = s.connect(g),
      send = d[2];
    if (o.at) {
      const v = o.still ? 0 : G.speed || 0;
      let x = o.at[0] - p.x,
        z = o.at[1],
        far = Math.hypot(x, z);
      if (far > 95) return;
      if (o.close) {
        /* the panner takes 3 dB from a sound straight ahead: given back here */
        const k = Math.min(1, CLOSE / far);
        x *= k;
        z *= k;
        far *= k;
        g.gain.value = vol * 1.4;
      }
      /* air swallows the high notes first; they come back as the thing comes closer */
      const l = c.createBiquadFilter(),
        end = Math.hypot(x, z + v * dur);
      l.type = 'lowpass';
      l.frequency.setValueAtTime(clamp(19000 / (1 + far * 0.075), 900, 18000), t);
      l.frequency.linearRampToValueAtTime(clamp(19000 / (1 + end * 0.075), 900, 18000), t + dur);
      q = q.connect(l);
      const n = c.createPanner();
      n.panningModel = SAVE.preset === 'ultra' ? 'HRTF' : 'equalpower';
      n.distanceModel = 'inverse';
      n.refDistance = 7;
      n.rolloffFactor = 0.85;
      if (n.positionZ) {
        /* the runner moves, so the source does: it comes, passes him and falls behind */
        n.positionX.value = x;
        n.positionY.value = 0.4;
        n.positionZ.setValueAtTime(z, t);
        n.positionZ.linearRampToValueAtTime(z + v * dur, t + dur);
      } else n.setPosition(x, 0.4, z);
      q = q.connect(n);
      if (v > 8 && z < -3 && -z / v < dur) {
        /* the note drops as it goes by */
        s.playbackRate.setValueAtTime(rate * (1 + v / 343), t);
        s.playbackRate.setTargetAtTime(rate * (1 - v / 343), t - z / v - 0.03, 0.06);
      }
      send *= 1 + Math.min(1.5, far / 25);
    } else if (o.pan && c.createStereoPanner) {
      const n = c.createStereoPanner();
      n.pan.value = clamp(o.pan, -1, 1);
      q = q.connect(n);
    }
    q.connect(o.menu ? this.menu : o.nature ? this.nature : this.sfx);
    if (send > 0.01 && this.verb) {
      const v = c.createGain();
      v.gain.value = send;
      q.connect(v).connect(this.verb);
    }
    s.start(t, from);
    this.voices.push({ g, vol, first, end: t + dur });
  },
  /* pitched to the music that is playing: k counts up its scale */
  note(k, o = {}) {
    const [root, scale] = score.key();
    this.recent.chime = -1;
    this.sample('chime', { ...o, rate: semi(root + scale[k % scale.length] + 12 * Math.floor(k / scale.length)) * (o.rate || 1) });
  },
  play(name, k = 0, o) {
    if (!this.ctx) return;
    if (this.ctx.state !== 'running') {
      /* the first touch wakes the sound and should itself be heard */
      const t0 = performance.now(),
        up = this.wake();
      if (up) up.then(() => this.ctx.state === 'running' && performance.now() - t0 < 450 && this.play(name, k, o));
      return;
    }
    const punch = PUNCH[name] || BEAST[beast(name)];
    if (punch) this.punch(punch);
    const v = VOICE[this.foe] || 1;
    switch (name) {
      case 'tap':
      case 'open':
      case 'close':
      case 'buy':
      case 'poor':
      case 'ready':
        this.sample(name, { ...o, menu: 1 });
        break;
      case 'step': {
        const on = o.on === 'water' ? 'Water' : o.on === 'wood' ? 'Wood' : GROUND[biome],
          push = clamp(0.62 + G.speed * 0.012, 0.6, 1),
          vol = SAVE.feetVol * push * (on === 'Water' ? 1.1 : 1);
        this.sample('step' + on, { pan: o.pan, skip: o.skip, vol, rate: 0.97 + push * 0.06 });
        /* what he carries answers every other step, a little after the foot */
        if (k) this.sample(this.gear(hero()), { pan: -o.pan, vol: vol * rand(0.25, 0.6), rate: rand(0.92, 1.1), delay: 0.05 });
        break;
      }
      /* a landing is the ground it happens on, how hard it was, and everything he carries coming down with him */
      case 'land': {
        const hit = (o && o.hit) || 1,
          on = 'step' + GROUND[biome];
        this.sample('land', { vol: 0.4 + hit * 0.55, rate: 1.16 - hit * 0.2 });
        this.recent[on] = -1;
        this.sample(on, { vol: (0.4 + hit * 0.5) * (0.4 + SAVE.feetVol * 0.6), rate: 0.82, skip: LEAD * 0.6 });
        this.sample(this.gear(hero()), { vol: 0.5 + hit * 0.5, rate: 0.9, delay: 0.03 });
        break;
      }
      case 'slide':
        this.sample('slide' + GROUND[biome], { vol: 1 });
        this.sample(this.gear(hero()), { vol: 0.6, rate: 0.85, delay: 0.08 });
        break;
      case 'combo':
        /* each step of the combo is the next note of the scale */
        this.note(k, { vol: 0.95 });
        this.note(k + 2, { vol: 0.5, delay: 0.08 });
        break;
      case 'chime':
        this.note(k);
        break;
      case 'near':
        this.sample('near', { rate: 0.9 + Math.min(0.4, G.speed / 120) });
        break;
      case 'level':
        this.sample(k % 10 === 0 ? 'level10' : k % 5 === 0 ? 'level5' : 'level', { rate: semi(score.key()[0]) });
        break;
      case 'relic':
        this.sample('relic', { ...o, rate: semi(score.key()[0]) * ((o && o.rate) || 1) });
        break;
      case 'powerUse':
        this.sample(SOUND['pw_' + (o && o.k)] ? 'pw_' + o.k : 'power', { vol: 1 });
        break;
      case 'quake':
        this.sample('quake', { vol: 1.1 });
        this.sample('sp_rock', { delay: 0.9, vol: 2.2, rate: 0.8 });
        break;
      case 'thunder':
        this.sample('thunder', { vol: 1, pan: rand(-0.6, 0.6), rate: rand(0.85, 1.05), ...o });
        break;
      /* a herd bolts: hooves, and one of them calls */
      case 'bolt':
        if (o.kind !== 'fox') this.sample('hooves', { nature: 1, vol: 1.6, ...o });
        if (o.kind === 'horse') this.sample('neigh', { nature: 1, vol: 1.8, delay: 0.25, ...o });
        if (o.kind === 'ibex') this.sample('bleat', { nature: 1, vol: 1.8, delay: 0.2, ...o });
        if (o.kind === 'oryx') this.sample('lowing', { nature: 1, vol: 1.6, delay: 0.2, rate: 1.25, ...o });
        break;
      case 'caravan':
        this.sample('lowing', { nature: 1, vol: 1.8, rate: 0.9, ...o });
        this.sample('gearMetal', { nature: 1, vol: 1.6, delay: 0.4, rate: 1.2, ...o });
        break;
      /* he is heard before he is seen: the roar comes at once and everything else makes room for it */
      case 'foeEnter':
        this.sample('jVoice', { rate: v, delay: 0.05, ...o });
        this.sample('jBoom', { vol: 0.8 });
        this.sample('el_' + this.foe, { vol: 0.8, delay: 0.5, ...o });
        break;
      case 'foeGrowl':
        this.sample('jGrowl', { rate: v, ...o });
        break;
      case 'foeLaugh':
        this.sample('jLaugh', { rate: v, ...o });
        /* the double has two mouths */
        if (this.foe === 'qareen') this.sample('jHurt', { rate: 0.8, vol: 0.4, delay: 0.12, ...o });
        break;
      case 'foeCry':
        this.sample('jHurt', { rate: v * 1.08, vol: 0.55, ...o });
        break;
      case 'foeWound':
        this.sample('jHurt', { rate: v, ...o });
        break;
      case 'foeDie':
        this.sample('jDie', { rate: 0.6 + v * 0.4, ...o });
        this.sample('el_' + this.foe, { vol: 0.8, delay: 0.3, ...o });
        break;
      case 'foeCharge':
        this.sample('jGrowl', { rate: v * 1.12, ...o });
        this.sample('foeCharge', { rate: 0.7 + v * 0.3, ...o });
        break;
      case 'foeOrb':
        this.sample('foeOrb', o);
        this.sample('el_' + this.foe, { vol: 0.45, rate: 1.3, ...o });
        break;
      case 'foeMiss':
        this.sample('near', { rate: 1.15 });
        break;
      default:
        this.sample(name, o);
    }
  },
  /* the runner's foot will be down in `ahead` seconds or less: that is when a step has to be started */
  footLead() {
    return LEAD + this.late();
  },
  setStorm(k) {
    score.now.storm = k;
  },
  setWind(k, air) {
    score.now.wind = k;
    score.now.air = air;
  },
  ambient(b) {
    score.now.biome = b;
    this.ready();
    for (const n of score.needs(b)) file(n, true);
  },
  tick(heat, running) {
    score.now.pace = heat;
    score.now.running = running;
  }
};
