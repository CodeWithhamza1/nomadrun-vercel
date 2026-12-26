import { SIZE } from './bank.js';

/* Where the recordings live and how they get here. A file is used while it is still arriving: whoever needs its first
   kilobytes does not wait for the last ones. A broken connection carries on where it stopped. */
const FILES = import.meta.glob('../assets/audio/*.mp3', { eager: true, query: '?url', import: 'default' });
const TRIES = 4,
  SULK = 8000; // ms before a file that did not come is asked for again
const held = new Map();
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

class Recording {
  constructor(name, soon) {
    this.name = name;
    this.size = SIZE[name];
    this.bytes = new Uint8Array(this.size);
    this.have = 0;
    this.failed = false;
    this.waits = [];
    this.run(soon);
  }
  get done() {
    return this.have >= this.size;
  }
  async run(soon) {
    for (let i = 0; i < TRIES && !this.done; i++) {
      if (i) await nap(500 * 2 ** i);
      try {
        await this.pull(soon);
      } catch {
        /* the next round tries again */
      }
    }
    if (this.done) return;
    this.failed = true;
    this.waits.forEach((w) => w.no(new Error('no sound file ' + this.name)));
    this.waits.length = 0;
    setTimeout(() => held.get(this.name) === this && held.delete(this.name), SULK);
  }
  async pull(soon) {
    const from = this.have,
      r = await fetch(FILES['../assets/audio/' + this.name + '.mp3'], {
        priority: soon ? 'high' : 'low',
        headers: from ? { Range: `bytes=${from}-` } : {}
      });
    if (!r.ok) throw new Error(this.name + ' ' + r.status);
    let at = r.status === 206 ? from : 0;
    const take = (b) => {
      this.bytes.set(b.subarray(0, Math.max(0, this.size - at)), at);
      at += b.length;
      if (at > this.have) this.have = Math.min(at, this.size);
      this.waits = this.waits.filter((w) => this.have < w.n || w.yes());
    };
    const reader = r.body && r.body.getReader && r.body.getReader();
    if (!reader) take(new Uint8Array(await r.arrayBuffer()));
    else for (let q = await reader.read(); !q.done; q = await reader.read()) take(q.value);
  }
  /* resolves when the first n bytes are here */
  until(n = this.size) {
    if (this.have >= n) return Promise.resolve();
    if (this.failed) return Promise.reject(new Error('no sound file ' + this.name));
    return new Promise((yes, no) => this.waits.push({ n, yes, no }));
  }
  cut(from = 0, n = this.size) {
    return this.bytes.slice(from, from + n).buffer;
  }
}
export function file(name, soon) {
  if (!held.has(name)) held.set(name, new Recording(name, soon));
  return held.get(name);
}
export const forget = (name) => held.delete(name);

/* Decoding needs no permission to play, so it can be finished before the first touch. At most three at a time, and what is
   wanted this very moment goes to the front of the line. */
const desks = {};
const line = [];
let busy = 0;
function desk(rate) {
  const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!desks[rate])
    try {
      desks[rate] = new C(1, 1, rate);
    } catch {
      desks[rate] = desk(44100); // a browser that does not know this rate
    }
  return desks[rate];
}
function work() {
  while (busy < 3 && line.length) {
    const j = line.shift(),
      end = (f) => (v) => {
        busy--;
        f(v);
        work();
      };
    busy++;
    desk(j.rate).decodeAudioData(j.bytes, end(j.yes), end(j.no));
  }
}
export function decode(bytes, rate, tag, rush) {
  return new Promise((yes, no) => {
    line[rush ? 'unshift' : 'push']({ bytes, rate, tag, yes, no });
    work();
  });
}
export function hurry(tag) {
  for (let i = 0; i < line.length; i++) if (line[i].tag === tag) line.unshift(...line.splice(i, 1));
}
