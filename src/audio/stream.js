import { MUSIC } from './bank.js';
import { decode, file } from './files.js';

/* Music that never sits in memory as a whole. One decoded minute and a half of stereo is 35 MB; here only the next few
   seconds are ever decoded. Every MP3 frame in these files has the same size and stands on its own, so any piece can be
   cut out by counting, and because each piece brings the frames around it along, the joints are exact.
   For the same reason a tune can start while most of its file is still on the way. */
const FRAME = 0.024,
  BYTES = 288,
  PIECE = 200, // 4.8 s
  PRE = 5, // five frames are a whole number of samples at 44.1 kHz as well as at 48
  POST = 4,
  JOIN = 0.008;

export class Stream {
  /* layers: files of one length, played together */
  constructor(ctx, layers, out, from = 0) {
    this.ctx = ctx;
    this.names = layers;
    this.frames = MUSIC[layers[0].slice(6)];
    this.at = (Math.floor(from / PIECE) * PIECE) % this.frames;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(out);
    this.lines = layers.map((_, i) => {
      const g = ctx.createGain();
      g.gain.value = i ? 0 : 1;
      g.connect(this.bus);
      return g;
    });
    this.live = new Set();
    this.next = 0; // when the next piece starts, on the audio clock
    this.first = null; // a decoded piece that waits for its turn
    this.armed = false;
    this.busy = false;
    this.over = false;
    this.files = layers.map((n) => file(n, true));
  }
  get lost() {
    return this.files.some((f) => f.failed);
  }
  has(a, n) {
    return this.files.every((f) => f.have >= Math.min(this.frames, a + n + POST) * BYTES);
  }
  slice(f, a, n) {
    const out = new Uint8Array((PRE + n + POST) * BYTES),
      size = this.frames * BYTES;
    /* the run-up to the very first piece is the end of the file; if that has not arrived, its own beginning will do */
    let i = (a < PRE && !f.done ? 0 : (a - PRE + this.frames) % this.frames) * BYTES,
      o = 0;
    while (o < out.length) {
      const own = a < PRE && !f.done && o < PRE * BYTES,
        k = Math.min(out.length - o, size - i, own ? PRE * BYTES - o : Infinity);
      out.set(f.bytes.subarray(i, i + k), o);
      o += k;
      i = own ? a * BYTES : 0;
    }
    return out.buffer;
  }
  /* call often; it does something about once in five seconds. Until begin() it only gets the first piece ready */
  pump() {
    if (this.over) return;
    if (this.armed && this.first) this.lay();
    if (this.busy || this.first || (this.next && this.next > this.ctx.currentTime + 4)) return;
    let a = this.at,
      n = Math.min(PIECE, this.frames - a);
    if (!this.has(a, n)) {
      /* the place to go on from is still on the way: better the beginning now than that place later */
      if (this.next || !a || !this.has(0, PIECE)) return;
      a = this.at = 0;
      n = PIECE;
    }
    this.busy = true;
    Promise.all(this.files.map((f) => decode(this.slice(f, a, n), this.ctx.sampleRate, 'music', true))).then(
      (bufs) => {
        this.busy = false;
        if (this.over) return;
        this.first = { bufs, a, n };
        if (this.armed) this.lay();
      },
      () => (this.busy = false)
    );
  }
  begin(when) {
    this.armed = true;
    this.next = when;
    this.pump();
  }
  lay() {
    const c = this.ctx,
      { bufs, a, n } = this.first,
      grid = (x) => Math.ceil(x * c.sampleRate - 0.01) / c.sampleRate,
      /* after a long stall (a phone call, a sleeping tab) it carries on from here rather than play the past */
      t = grid(Math.max(this.next, c.currentTime + 0.03)),
      len = n * FRAME;
    this.first = null;
    bufs.forEach((b, i) => {
      const s = c.createBufferSource(),
        g = c.createGain();
      s.buffer = b;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + JOIN);
      g.gain.setValueAtTime(1, t + len);
      g.gain.linearRampToValueAtTime(0, t + len + JOIN);
      s.connect(g).connect(this.lines[i]);
      s.start(t, PRE * FRAME, len + JOIN * 2);
      this.live.add(s);
      s.onended = () => {
        this.live.delete(s);
        g.disconnect();
      };
    });
    this.start = this.start || t;
    this.next = t + len;
    this.at = (a + n) % this.frames;
  }
  fade(v, sec) {
    this.bus.gain.setTargetAtTime(v, this.ctx.currentTime, sec / 3);
  }
  layer(i, v, sec) {
    if (this.lines[i]) this.lines[i].gain.setTargetAtTime(v, this.ctx.currentTime, sec / 3);
  }
  /* returns where it was, to pick the tune up there again */
  stop(sec) {
    const c = this.ctx;
    this.over = true;
    this.fade(0, sec);
    setTimeout(
      () => {
        this.live.forEach((s) => s.stop());
        this.bus.disconnect();
      },
      sec * 1700 + 100
    );
    const back = Math.max(0, Math.ceil((this.next - c.currentTime) / (PIECE * FRAME)));
    return (this.at - back * PIECE + this.frames * 4) % this.frames;
  }
}
