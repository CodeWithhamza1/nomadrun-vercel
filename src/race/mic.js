/* The microphone, made ready to be sent to friends, and the ear that says how loud something is.

   Android has two ways to open a microphone. With the phone's own echo filter it goes into "call mode": all sound leaves the
   earphones and comes out of the loudspeaker, the game included, and wireless earphones fall silent. Without that filter the sound
   stays where it is. So it is opened without it first, and two short notes find out whether the phone can hear itself. If it can,
   he is listening through the loudspeaker, where the filter is needed and changes nothing; if not, he has earphones on. What the
   filter would have done for a quiet voice, this file does by itself. */
export const ANDROID = /Android/i.test(navigator.userAgent);
const APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const WAYS = {
  ears: { filter: false, least: 0.0009, shut: 0.05, most: 50, first: 0.007 },
  loud: { filter: true, least: 0.004, shut: 0.12, most: 4, first: 0.06 }
};
const LOUD = 0.06, // what a voice is brought to before the limiter, which adds some more
  HOLD = 650; // milliseconds the microphone stays open after the last word

/* a sound system of its own, apart from the game's: that one sleeps while the game's sound is off, and he may still want to talk */
let context = null;
export function listening() {
  context ||= new (window.AudioContext || window.webkitAudioContext)();
  if (context.state !== 'running') context.resume().catch(() => {});
  return context;
}
export function deaf() {
  if (context) context.close().catch(() => {});
  context = null;
}
export const awake = () => context && listening();

const loudness = (an, buf) => {
  an.getFloatTimeDomainData(buf);
  let s = 0;
  for (const v of buf) s += v * v;
  return Math.sqrt(s / buf.length);
};
/* how loud a friend is right now */
export class Ear {
  constructor(stream) {
    const c = listening();
    this.from = c.createMediaStreamSource(stream);
    this.an = c.createAnalyser();
    this.an.fftSize = 2048;
    this.from.connect(this.an);
    this.buf = new Float32Array(2048);
  }
  get level() {
    return loudness(this.an, this.buf);
  }
  close() {
    this.from.disconnect();
  }
}

export class Mic {
  static async open(way) {
    const on = WAYS[way].filter,
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: on, noiseSuppression: on, autoGainControl: on, channelCount: 1 },
        video: false
      });
    const m = new Mic(stream, way);
    await m.begin();
    return m;
  }
  constructor(stream, way) {
    Object.assign(this, { stream, way, talking: false, level: 0, silent: false });
    this.raw = stream.getAudioTracks()[0];
    this.track = this.raw;
    this.until = 0;
    this.said = WAYS[way].first;
    this.lows = [];
  }
  /* microphone, rumble filter, level, a moment of delay so that the first syllable is not cut off, gate, limiter, friends */
  async begin() {
    const c = listening(),
      w = WAYS[this.way],
      node = (kind, set) => Object.assign(c['create' + kind](), set);
    try {
      this.from = c.createMediaStreamSource(this.stream);
      const low = node('BiquadFilter', { type: 'highpass' });
      low.frequency.value = 110;
      this.from.connect(low);
      let end = low;
      if (!w.filter) {
        end = node('BiquadFilter', { type: 'lowpass' });
        end.frequency.value = 7600;
        low.connect(end);
      }
      this.an = node('Analyser', { fftSize: 2048 });
      this.buf = new Float32Array(2048);
      end.connect(this.an);
      if (APPLE) return;
      this.pre = c.createGain();
      this.pre.gain.value = Math.min(w.most, LOUD / w.first);
      const late = c.createDelay(0.2);
      late.delayTime.value = 0.06;
      this.gate = c.createGain();
      this.gate.gain.value = w.shut;
      const top = c.createDynamicsCompressor();
      top.threshold.value = -16;
      top.knee.value = 8;
      top.ratio.value = 8;
      top.attack.value = 0.003;
      top.release.value = 0.15;
      const out = c.createMediaStreamDestination();
      out.channelCount = 1;
      end.connect(this.pre).connect(late).connect(this.gate).connect(top).connect(out);
      /* a sound system that does not start would send silence: then the microphone goes out just as it is */
      for (let i = 0; i < 14 && c.state !== 'running'; i++) await new Promise((r) => setTimeout(r, 50));
      if (c.state === 'running') this.track = out.stream.getAudioTracks()[0];
    } catch {
      this.an = this.an || null;
      this.track = this.raw;
    }
  }
  /* sixteen times a second. Returns true when he has just begun to speak or stopped */
  tend(now) {
    const was = this.talking,
      w = WAYS[this.way];
    if (!this.an) return false;
    const l = (this.level = loudness(this.an, this.buf));
    /* a phone can shut off every microphone in its settings: then there is nothing at all, not even hiss */
    if (l > 1e-7) this.alive = now;
    this.alive ||= now;
    this.silent = now - this.alive > 3000;
    /* what is always there, a fan or a street, is the quietest moment of the last three seconds; a voice stands out from it */
    const part = Math.floor(now / 500);
    if (this.part !== part) {
      this.part = part;
      this.lows.push(l);
      if (this.lows.length > 6) this.lows.shift();
    } else this.lows[this.lows.length - 1] = Math.min(l, this.lows[this.lows.length - 1]);
    const floor = Math.min(...this.lows),
      voice = l > Math.max(w.least, floor * 2.4);
    if (voice) this.until = now + HOLD;
    else if (was && l > Math.max(w.least * 0.7, floor * 1.7)) this.until = Math.max(this.until, now + 350);
    this.talking = now < this.until;
    if (this.pre) {
      const t = context.currentTime;
      if (voice) {
        /* a quiet voice is brought up and a loud one down, slowly */
        this.said += (l - this.said) * (l > this.said ? 0.25 : 0.03);
        this.pre.gain.setTargetAtTime(Math.min(w.most, Math.max(0.25, LOUD / this.said)), t, 0.2);
      }
      /* never quite shut: if a voice is not recognised as one, the friends still hear something */
      if (this.talking !== was) this.gate.gain.setTargetAtTime(this.talking ? 1 : w.shut, t, this.talking ? 0.008 : 0.09);
    }
    return this.talking !== was;
  }
  /* plays two short notes and listens for them: a tone stands out from what is beside it, and it holds still, which a voice never
     does for long. Wireless loudspeakers answer up to a third of a second late */
  async hearsItself() {
    const c = listening();
    if (!this.from || c.state !== 'running') return false;
    const an = Object.assign(c.createAnalyser(), { fftSize: 2048, smoothingTimeConstant: 0 }),
      bins = new Float32Array(an.frequencyBinCount),
      notes = [2349.3, 3136].map((f) => ({ f, bin: Math.round((f / c.sampleRate) * 2048), run: [] })),
      listen = async (ms) => {
        for (const n of notes) Object.assign(n, { best: -99, at: 0, run: [] });
        for (const end = performance.now() + ms; performance.now() < end;) {
          an.getFloatFrequencyData(bins);
          for (const n of notes) {
            let beside = 0;
            for (let k = 5; k < 13; k++) beside += (bins[n.bin - k] + bins[n.bin + k]) / 16;
            n.run = [...n.run.slice(-4), Math.max(bins[n.bin - 1], bins[n.bin], bins[n.bin + 1]) - beside];
            const held = n.run.length > 4 ? Math.min(...n.run) : -99;
            if (held > n.best) Object.assign(n, { best: held, at: performance.now() });
          }
          await new Promise((r) => setTimeout(r, 20));
        }
        return notes.map((n) => n.best);
      };
    this.from.connect(an);
    const before = await listen(320);
    notes.forEach(({ f }, i) => {
      const o = c.createOscillator(),
        g = c.createGain(),
        t = c.currentTime + 0.02 + i * 0.22;
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.01);
      g.gain.setValueAtTime(0.14, t + 0.17);
      g.gain.linearRampToValueAtTime(0, t + 0.2);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.22);
    });
    const after = await listen(860),
      apart = notes[1].at - notes[0].at;
    this.from.disconnect(an);
    this.test = { before, after, apart };
    /* he may be talking meanwhile: one note can be faint if the other is beyond doubt */
    return after.every((v, i) => v > 8 && v > before[i] + 5) && after[0] + after[1] > 30 && apart > 40 && apart < 360;
  }
  close() {
    for (const t of [this.raw, this.track]) t.stop();
    if (this.from) this.from.disconnect();
    this.talking = false;
  }
}
