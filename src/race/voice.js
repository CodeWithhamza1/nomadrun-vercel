import { request } from '../account/api.js';
import { session } from '../account/session.js';
import { audio } from '../audio/audio.js';

/* Talking to the others in a room, phone to phone (WebRTC), but always by way of a relay: it works on every mobile network, and
   nobody ever learns where somebody else is. The room's live channel only carries the two letters with which a pair agrees on how
   to talk. Nothing is recorded or kept anywhere.

   The microphone is off until he turns it on. From then on it opens by itself while he speaks and shuts again, so the others do
   not hear his breath and his street all the time. */
const OPEN = 0.014, // loudness that opens the microphone in a quiet room
  HOLD = 550, // milliseconds it stays open after the last word
  LIFE = 90 * 60e3; // the keys of the relay are good for two hours
const can = () => 'RTCPeerConnection' in window && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

/* an ear of its own, apart from the sound of the game: that one sleeps while the game's sound is off, and he may still want to talk */
let hears = null;
const listening = () => {
  hears ||= new (window.AudioContext || window.webkitAudioContext)();
  if (hears.state !== 'running') hears.resume().catch(() => {});
  return hears;
};
/* how loud a stream is right now */
class Ear {
  constructor(stream) {
    const c = listening();
    this.from = c.createMediaStreamSource(stream);
    this.an = c.createAnalyser();
    this.an.fftSize = 512;
    this.from.connect(this.an);
    this.buf = new Float32Array(512);
  }
  get level() {
    if (!this.an) return 0;
    this.an.getFloatTimeDomainData(this.buf);
    let s = 0;
    for (const v of this.buf) s += v * v;
    return Math.sqrt(s / 512);
  }
  close() {
    if (this.from) this.from.disconnect();
  }
}

export const voice = {
  ready: false, // the game's server has a relay
  mic: false,
  speaker: true,
  talking: false, // his own microphone is open right now
  muted: new Set(),
  pairs: new Map(), // id -> { pc, el, ear, out, loud }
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
    this.problem = '';
    this.ask();
    clearInterval(this.watch);
    this.watch = setInterval(() => this.listen(), 60);
  },
  leave() {
    clearInterval(this.watch);
    this.quiet();
    for (const id of [...this.pairs.keys()]) this.part(id);
    this.keys = null;
    this.list = [];
    audio.talk(false);
    if (hears) hears.close().catch(() => {});
    hears = null;
  },
  people(list) {
    this.list = list.filter((q) => !q.me);
    for (const id of [...this.pairs.keys()]) if (!this.list.some((q) => q.id === id)) this.part(id);
    /* whoever has the microphone on needs a line to everyone */
    if (this.mic) this.reach();
    this.change();
  },

  /* ---- his own microphone ---- */
  async toggleMic() {
    this.problem = '';
    if (this.mic) this.quiet();
    else {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
          video: false
        });
        if (!this.room || !this.room.code) return s.getTracks().forEach((t) => t.stop());
        this.own = s;
        /* one copy listens for his voice, the other goes to the friends and is silent in between */
        this.sent = s.getAudioTracks()[0].clone();
        this.sent.enabled = false;
        this.ear = new Ear(s);
        this.floor = OPEN / 3;
        this.mic = true;
        s.getAudioTracks()[0].onended = () => {
          this.quiet();
          this.room.show();
        };
        for (const p of this.pairs.values()) p.out.replaceTrack(this.sent).catch(() => {});
        this.reach();
      } catch (e) {
        this.problem = e.name === 'NotAllowedError' ? 'denied' : 'nomic';
      }
    }
    if (this.room) this.room.show();
    this.change();
  },
  quiet() {
    if (this.ear) this.ear.close();
    for (const t of [...(this.own ? this.own.getTracks() : []), this.sent]) if (t) t.stop();
    for (const p of this.pairs.values()) p.out.replaceTrack(null).catch(() => {});
    this.ear = this.own = this.sent = null;
    this.mic = this.talking = false;
  },
  toggleSpeaker() {
    this.speaker = !this.speaker;
    for (const p of this.pairs.values()) this.volume(p);
    this.change();
  },
  mute(id) {
    if (!this.muted.delete(id)) this.muted.add(id);
    const p = this.pairs.get(id);
    if (p) this.volume(p);
    this.change();
  },
  volume(p) {
    p.el.muted = !this.speaker || this.muted.has(p.id);
  },
  /* sixteen times a second: is he speaking, is anybody else */
  listen() {
    const now = performance.now();
    if (this.ear) {
      const l = this.ear.level;
      /* what is always there, a fan or a street, is learnt and has to be spoken over */
      this.floor = l < this.floor ? l * 0.3 + this.floor * 0.7 : this.floor * 1.002 + 1e-6;
      if (l > Math.max(OPEN, this.floor * 2.6)) this.until = now + HOLD;
      const on = now < (this.until || 0);
      if (on !== this.talking) {
        this.talking = on;
        if (this.sent) this.sent.enabled = on;
        this.change();
      }
    }
    let any = false;
    for (const p of this.pairs.values()) {
      if (p.ear && p.ear.level > 0.008) p.until = now + 400;
      const on = now < (p.until || 0) && !p.el.muted;
      any = any || on;
      if (on !== p.loud) {
        p.loud = on;
        this.change();
      }
    }
    audio.talk(any);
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
  /* of two, the one with the lower id writes the first letter; the other can only ask for it */
  reach() {
    for (const { id } of this.list) {
      if (this.pairs.has(id)) continue;
      if (this.me < id) this.call(id);
      else this.room.wire && this.room.wire.say('s', { to: id, from: this.me, k: 'call' });
    }
  },
  async pair(id) {
    this.part(id);
    const mine = (this.making ||= new Map()),
      token = {};
    mine.set(id, token);
    const servers = await this.relay();
    if (mine.get(id) !== token || !this.room || !this.room.code) return null;
    mine.delete(id);
    const pc = new RTCPeerConnection({ iceServers: servers, iceTransportPolicy: 'relay', bundlePolicy: 'max-bundle' }),
      el = document.createElement('audio');
    el.autoplay = true;
    el.setAttribute('playsinline', '');
    const p = { id, pc, el, ear: null, out: null, loud: false };
    this.volume(p);
    this.pairs.set(id, p);
    pc.ontrack = (e) => {
      const s = new MediaStream([e.track]);
      el.srcObject = s;
      el.play().catch(() => {});
      if (p.ear) p.ear.close();
      p.ear = new Ear(s);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') p.tries = 0;
      if (pc.connectionState === 'failed') this.broken(id, pc);
      if (pc.connectionState === 'disconnected') setTimeout(() => pc.connectionState === 'disconnected' && this.broken(id, pc), 6000);
      this.change();
    };
    return p;
  },
  part(id) {
    if (this.making) this.making.delete(id);
    const p = this.pairs.get(id);
    if (!p) return;
    this.pairs.delete(id);
    p.pc.onconnectionstatechange = p.pc.ontrack = null;
    p.pc.close();
    if (p.ear) p.ear.close();
    p.el.srcObject = null;
  },
  /* a line that broke is tied again, not too often */
  broken(id, pc) {
    const p = this.pairs.get(id);
    if (!p || p.pc !== pc) return;
    this.part(id);
    this.again = (this.again || 0) + 1;
    if (this.again < 12) setTimeout(() => (this.mic || this.list.some((q) => q.id === id && q.mic)) && this.reach(), 1500);
  },
  /* everything the relay has to offer goes into the letter itself: one message there, one back */
  async letter(pc) {
    if (pc.iceGatheringState !== 'complete')
      await new Promise((r) => {
        const t = setTimeout(r, 3500);
        pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && (clearTimeout(t), r()));
        /* a relay answers with one or two addresses; the first is enough to begin with */
        pc.addEventListener('icecandidate', (e) => e.candidate && setTimeout(r, 400));
      });
    return pc.localDescription.sdp;
  },
  lean(sdp) {
    /* speech needs little: 20 kbit/s, one channel, and next to nothing while nobody speaks */
    return sdp.replace(/(a=fmtp:\d+ [^\r\n]*useinbandfec=1)/g, '$1;usedtx=1;stereo=0;maxaveragebitrate=20000');
  },
  async call(id) {
    try {
      const p = await this.pair(id);
      if (!p) return;
      const t = p.pc.addTransceiver('audio', { direction: 'sendrecv' });
      p.out = t.sender;
      if (this.sent) await p.out.replaceTrack(this.sent);
      const offer = await p.pc.createOffer();
      await p.pc.setLocalDescription({ type: 'offer', sdp: this.lean(offer.sdp) });
      const sdp = await this.letter(p.pc);
      if (this.pairs.get(id) === p) this.room.wire.say('s', { to: id, from: this.me, k: 'offer', sdp });
      /* no answer: the letter may have been lost */
      setTimeout(() => this.pairs.get(id) === p && p.pc.signalingState === 'have-local-offer' && this.broken(id, p.pc), 9000);
    } catch {
      this.part(id);
      this.problem = 'relay';
      this.change();
    }
  },
  async hear(q) {
    if (!q || q.to !== this.me || !this.list.some((o) => o.id === q.from) || !can()) return;
    const id = q.from;
    try {
      if (q.k === 'call' && this.me < id) {
        const p = this.pairs.get(id);
        if (!p || !['connected', 'connecting', 'new'].includes(p.pc.connectionState)) await this.call(id);
      } else if (q.k === 'offer' && id < this.me && typeof q.sdp === 'string') {
        const p = await this.pair(id);
        if (!p) return;
        await p.pc.setRemoteDescription({ type: 'offer', sdp: q.sdp });
        const t = p.pc.getTransceivers()[0];
        t.direction = 'sendrecv';
        p.out = t.sender;
        if (this.sent) await p.out.replaceTrack(this.sent);
        const answer = await p.pc.createAnswer();
        await p.pc.setLocalDescription({ type: 'answer', sdp: this.lean(answer.sdp) });
        const sdp = await this.letter(p.pc);
        if (this.pairs.get(id) === p) this.room.wire.say('s', { to: id, from: this.me, k: 'answer', sdp });
      } else if (q.k === 'answer' && typeof q.sdp === 'string') {
        const p = this.pairs.get(id);
        if (p && p.pc.signalingState === 'have-local-offer') await p.pc.setRemoteDescription({ type: 'answer', sdp: q.sdp });
      }
    } catch {
      this.part(id);
    }
  }
};
/* nobody is listened to behind his back: with the game out of sight the microphone is off */
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && hears) listening();
  if (!document.hidden || !voice.mic) return;
  voice.quiet();
  if (voice.room) voice.room.show();
  voice.change();
});
