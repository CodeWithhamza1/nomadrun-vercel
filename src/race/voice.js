import { request } from '../account/api.js';
import { session } from '../account/session.js';
import { audio } from '../audio/audio.js';
import { Line } from './line.js';
import { ANDROID, Mic, awake, deaf } from './mic.js';

/* Talking to the others in a room, phone to phone, but always by way of a relay: it works on every mobile network, and nobody ever
   learns where somebody else is. Nothing is recorded or kept anywhere. The microphone is off until he turns it on.

   While somebody in the room has his microphone on, there is a line between him and everybody else. tend() looks after the lines:
   one that is missing is asked for, one that does not come about or falls silent is made anew, as often as it takes. */
const LIFE = 90 * 60e3, // the keys of the relay are good for two hours
  SLOW = 13000, // a line that is not up by then will not be
  MUTE = 9000, // nothing at all has arrived for so long, though his microphone is on
  LATE = 15000; // after that the players are told
const can = () => 'RTCPeerConnection' in window && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

export const voice = {
  ready: false, // the game's server has a relay
  mic: false,
  opening: false,
  speaker: true,
  talking: false, // he is speaking right now
  way: '', // how he listens: ears (earphones) or loud (the phone's loudspeaker)
  asks: ANDROID, // elsewhere the difference does not matter
  muted: new Set(),
  lines: new Map(), // id -> Line
  tries: new Map(), // id -> { n, at }: how often a line was begun, and when the next may be
  loose: new Map(), // addresses whose letter has not come yet
  list: [],
  problem: '',
  change: () => {}, // set by the screen

  /* does this copy of the game have a relay at all? */
  async ask() {
    if (this.asked || !can()) return;
    this.asked = true;
    try {
      this.ready = (await request('/api/voice', { method: 'GET' })).on === true;
    } catch {
      this.asked = false;
    }
    this.change();
  },
  enter(room) {
    this.room = room;
    this.me = room.id;
    this.muted.clear();
    this.tries.clear();
    this.loose.clear();
    this.problem = '';
    this.refused = 0;
    this.ask();
    clearInterval(this.watch);
    this.watch = setInterval(() => this.listen(), 60);
  },
  leave() {
    clearInterval(this.watch);
    this.quiet();
    for (const id of [...this.lines.keys()]) this.part(id);
    this.keys = this.making = null;
    this.list = [];
    audio.talk(false);
    deaf();
  },
  people(list) {
    this.list = list.filter((q) => !q.me);
    for (const id of [...this.lines.keys()]) if (!this.list.some((q) => q.id === id)) this.part(id);
    this.tend(performance.now());
    this.change();
  },

  /* ---- his own microphone ---- */
  async toggleMic() {
    if (this.opening) return;
    this.problem = '';
    if (this.mic) this.quiet();
    else await this.open();
    this.tell();
  },
  /* the other way of listening, when the two notes were wrong about it */
  async listenBy(way) {
    if (this.opening || !this.mic || way === this.way) return;
    this.quiet();
    await this.open(way);
    this.tell();
  },
  tell() {
    if (this.room) this.room.show();
    this.tend(performance.now());
    this.change();
  },
  async open(way) {
    const code = this.room && this.room.code,
      here = () => code && this.room.code === code;
    this.opening = true;
    this.change();
    let m = null;
    try {
      m = await Mic.open(way || (ANDROID ? 'ears' : 'loud'));
      if (ANDROID && !way && here()) {
        audio.talk(true);
        const self = await m.hearsItself();
        audio.talk(false);
        if (self) {
          m.close();
          m = await Mic.open('loud');
        }
      }
      /* the phone's own question about the microphone may still cover the game */
      for (let i = 0; i < 20 && document.hidden; i++) await new Promise((r) => setTimeout(r, 100));
      if (!here() || document.hidden) return m.close();
      this.own = m;
      this.way = m.way;
      this.mic = true;
      m.raw.onended = () => {
        if (this.own !== m) return;
        this.quiet();
        this.tell();
      };
      /* trying again begins at once, whatever went wrong before */
      this.tries.clear();
      this.refused = 0;
      for (const l of this.lines.values()) l.send(m.track).catch(() => {});
    } catch (e) {
      if (m) m.close();
      this.problem =
        e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'denied' : e.name === 'NotReadableError' ? 'busy' : 'nomic';
    } finally {
      this.opening = false;
    }
  },
  quiet() {
    for (const l of this.lines.values()) l.send(null).catch(() => {});
    if (this.own) this.own.close();
    this.own = null;
    this.mic = this.talking = false;
    if (this.problem === 'silent') this.problem = '';
  },
  toggleSpeaker() {
    this.speaker = !this.speaker;
    for (const l of this.lines.values()) this.volume(l);
    this.change();
  },
  mute(id) {
    if (!this.muted.delete(id)) this.muted.add(id);
    const l = this.lines.get(id);
    if (l) this.volume(l);
    this.change();
  },
  volume(l) {
    l.el.muted = !this.speaker || this.muted.has(l.id);
  },
  /* sixteen times a second: is he speaking, is anybody else */
  listen() {
    const now = performance.now();
    if (this.own) {
      if (this.own.tend(now)) {
        this.talking = this.own.talking;
        this.change();
      }
      if (this.own.silent !== (this.problem === 'silent') && (!this.problem || this.problem === 'silent')) {
        this.problem = this.own.silent ? 'silent' : '';
        this.change();
      }
    }
    let any = false;
    for (const l of this.lines.values()) {
      if (l.ear && l.ear.level > 0.008) l.until = now + 400;
      const on = now < l.until && !l.el.muted;
      any = any || on;
      if (on !== l.loud) {
        l.loud = on;
        this.change();
      }
    }
    if (!this.opening) audio.talk(any);
    if (now - (this.looked || 0) > 1000) {
      this.looked = now;
      this.tend(now);
    }
  },

  /* ---- the lines ---- */
  /* the relay's keys, short-lived and only for members of the room */
  async relay() {
    if (this.keys && Date.now() - this.keys.at < LIFE) return this.keys.servers;
    this.fetching ||= (async () => {
      const r = await request('/api/voice', { body: { room: this.room.code }, token: await session.token(), timeout: 12000 });
      this.keys = { at: Date.now(), servers: r.iceServers };
      return r.iceServers;
    })().finally(() => (this.fetching = null));
    return this.fetching;
  },
  /* how it stands with one friend: '' nobody has a microphone on, wait, on */
  state(id) {
    const q = this.list.find((o) => o.id === id),
      l = this.lines.get(id);
    if (l && l.state === 'connected') return 'on';
    return q && (this.mic || q.mic) ? 'wait' : '';
  },
  tend(now) {
    if (!this.room || !this.room.code || !this.ready) return;
    let late = false;
    for (const q of this.list) {
      const l = this.lines.get(q.id),
        t = this.tries.get(q.id) || { n: 0, at: 0, since: 0 };
      if (l) {
        if (l.state === 'connected') {
          t.n = t.since = 0;
          if (q.mic) {
            l.feed(now).catch(() => {});
            if (!l.micOn) l.fed = now;
          }
          l.micOn = q.mic;
          if (!q.mic || now - l.fed < MUTE) continue;
        } else if (l.state !== 'failed' && now - l.born < SLOW && !(l.state === 'disconnected' && now - l.shaky > 5000)) {
          if (l.unanswered > 4000) l.repeat();
          late = late || (t.since && now - t.since > LATE);
          continue;
        }
        this.part(q.id);
      }
      if (!this.mic && !q.mic) {
        this.tries.delete(q.id);
        continue;
      }
      t.since ||= now;
      this.tries.set(q.id, t);
      late = late || now - t.since > LATE;
      if (now < t.at || now < this.refused || (this.making && this.making.has(q.id))) continue;
      t.n++;
      t.at = now + Math.min(20000, 2500 * t.n);
      /* of two, the one with the lower id writes the letter; the other can only ask for it */
      if (this.me < q.id) this.make(q.id, (line) => line.offer(this.track));
      else this.say(q.id, { k: 'call' });
    }
    late = !!late || now < this.refused;
    if (late !== (this.problem === 'relay') && (!this.problem || this.problem === 'relay')) {
      this.problem = late ? 'relay' : '';
      this.change();
    }
  },
  get track() {
    return this.own ? this.own.track : null;
  },
  say(to, letter) {
    return this.room.wire && this.room.wire.say('s', { to, from: this.me, ...letter });
  },
  /* one line at a time for each friend: whatever was begun before is dropped */
  async make(id, go) {
    this.part(id);
    const token = {};
    (this.making ||= new Map()).set(id, token);
    try {
      const servers = await this.relay();
      if (!this.making || this.making.get(id) !== token || !this.room.code) return;
      const l = new Line(id, servers, {
        say: (letter) => this.lines.get(id) === l && this.say(id, letter),
        change: () => this.change()
      });
      this.volume(l);
      this.lines.set(id, l);
      this.making.delete(id);
      await go(l);
      /* the microphone may have been turned on or off in the meantime */
      await l.send(this.track);
    } catch (e) {
      if (this.making && this.making.get(id) === token) this.making.delete(id);
      /* the server has no working relay: asking again at once would not help */
      if (e.code === 'relay' || e.code === 'setup') {
        this.refused = performance.now() + 30000;
        this.problem ||= 'relay';
      }
      if (!this.lines.has(id)) this.change();
      else this.part(id);
    }
  },
  part(id) {
    if (this.making) this.making.delete(id);
    const l = this.lines.get(id);
    if (!l) return;
    this.lines.delete(id);
    l.close();
  },
  /* a letter from a friend */
  async hear(q) {
    if (!q || q.to !== this.me || !this.list.some((o) => o.id === q.from) || !can()) return;
    const id = q.from,
      l = this.lines.get(id),
      now = performance.now();
    if (q.k === 'call' && this.me < id) {
      /* he asks only when he has no line: an old one on this side is of no use any more */
      if (now < this.refused || (this.making && this.making.has(id)) || (l && l.state !== 'connected' && now - l.born < 4000)) return;
      this.make(id, (line) => line.offer(this.track));
    } else if (q.k === 'offer' && id < this.me && typeof q.sdp === 'string') {
      /* the same letter once more: then it was the answer that did not arrive */
      if (l && q.n && l.n === q.n) return l.letter && l.repeat();
      this.make(id, (line) => {
        line.early = this.loose.get(id + q.n) || [];
        this.loose.clear();
        return line.answer(q, this.track);
      });
    } else if (q.k === 'answer' && typeof q.sdp === 'string') {
      if (l) l.accept(q).catch(() => this.part(id));
    } else if (q.k === 'ice' && q.n && q.c) {
      if (l && l.n === q.n) return l.address(q);
      const k = id + q.n;
      if (this.loose.size < 8) this.loose.set(k, [...(this.loose.get(k) || []), q.c].slice(0, 20));
    }
  }
};
/* nobody is listened to behind his back: with the game out of sight the microphone is off */
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    awake();
    for (const l of voice.lines.values()) l.play();
  }
  if (!document.hidden || !voice.mic) return;
  voice.quiet();
  if (voice.room) voice.room.show();
  voice.change();
});
