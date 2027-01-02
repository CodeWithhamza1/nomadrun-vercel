import { Ear } from './mic.js';

/* The line between this phone and one friend (WebRTC), always by way of the relay. The two agree on it in letters that travel over
   the room's live channel: an offer, an answer, and every further address the relay gives out after the letter has gone. */
const lean = (sdp) =>
  /* speech needs little: 24 kbit/s, one channel, and next to nothing while nobody speaks */
  sdp.replace(/(a=fmtp:\d+ [^\r\n]*useinbandfec=1)(?![^\r\n]*usedtx)/g, '$1;usedtx=1;stereo=0;maxaveragebitrate=24000');

/* sound that the browser did not want to start by itself is started with the next touch */
const waiting = new Set();
const wake = () => {
  for (const el of waiting)
    el.play().then(
      () => waiting.delete(el),
      () => {}
    );
};
for (const e of ['pointerup', 'touchend', 'keydown']) addEventListener(e, wake, { passive: true, capture: true });

export class Line {
  /* on: { say(letter), change(line) } */
  constructor(id, servers, on) {
    Object.assign(this, { id, on, n: '', born: performance.now(), loud: false, until: 0, ear: null, out: null, posted: false, early: [] });
    const pc = (this.pc = new RTCPeerConnection({ iceServers: servers, iceTransportPolicy: 'relay', bundlePolicy: 'max-bundle' })),
      el = (this.el = document.createElement('audio'));
    el.autoplay = true;
    el.setAttribute('playsinline', '');
    el.hidden = true;
    document.body.append(el);
    /* another app took the sound for a moment */
    el.onpause = () => setTimeout(() => this.pc === pc && el.srcObject && this.play(), 400);
    pc.ontrack = (e) => {
      const s = new MediaStream([e.track]);
      el.srcObject = s;
      this.play();
      if (this.ear) this.ear.close();
      try {
        this.ear = new Ear(s);
      } catch {
        this.ear = null; // he is heard all the same, only his name does not light up
      }
    };
    pc.onicecandidate = (e) => e.candidate && this.posted && on.say({ k: 'ice', n: this.n, c: e.candidate.toJSON() });
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') this.good = this.fed = performance.now();
      if (pc.connectionState === 'disconnected') this.shaky = performance.now();
      on.change(this);
    };
  }
  get state() {
    return this.pc.connectionState;
  }
  play() {
    this.el.play().then(
      () => waiting.delete(this.el),
      () => waiting.add(this.el)
    );
  }
  /* the relay answers with an address or two at once and the rest later; the first ones go into the letter itself */
  gathered() {
    const pc = this.pc;
    return new Promise((r) => {
      const t = setTimeout(r, 2500),
        look = () => pc.iceGatheringState === 'complete' && (clearTimeout(t), r());
      pc.addEventListener('icegatheringstatechange', look);
      pc.addEventListener('icecandidate', (e) => e.candidate && setTimeout(r, 250));
      look();
    });
  }
  async send(track) {
    if (this.out) await this.out.replaceTrack(track || null);
  }
  async post(k) {
    await this.gathered();
    if (this.state === 'closed') return;
    this.posted = true;
    this.letter = { k, n: this.n, sdp: this.pc.localDescription.sdp };
    this.repeat();
  }
  repeat() {
    this.sent = performance.now();
    this.on.say(this.letter);
  }
  /* an offer that nobody answers may have been lost on the way */
  get unanswered() {
    return this.letter && this.pc.signalingState === 'have-local-offer' ? performance.now() - this.sent : 0;
  }
  async offer(track) {
    this.n = Math.random().toString(36).slice(2, 10);
    this.out = this.pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
    await this.send(track);
    await this.pc.setLocalDescription(await this.pc.createOffer());
    await this.post('offer');
  }
  async answer(q, track) {
    this.n = q.n || '';
    await this.pc.setRemoteDescription({ type: 'offer', sdp: lean(q.sdp) });
    const t = this.pc.getTransceivers()[0];
    t.direction = 'sendrecv';
    this.out = t.sender;
    await this.send(track);
    await this.rest();
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    await this.post('answer');
  }
  async accept(q) {
    if (this.pc.signalingState !== 'have-local-offer' || (q.n && q.n !== this.n)) return;
    await this.pc.setRemoteDescription({ type: 'answer', sdp: lean(q.sdp) });
    await this.rest();
  }
  /* an address that came after the letter, or even before it */
  async address(q) {
    if (q.n !== this.n || !q.c) return;
    this.early.push(q.c);
    if (this.pc.remoteDescription) await this.rest();
  }
  async rest() {
    for (const c of this.early.splice(0)) await this.pc.addIceCandidate(c).catch(() => {});
  }
  /* does anything arrive? With the friend's microphone on something always does, even while he is silent */
  async feed(now) {
    const s = await this.pc.getStats();
    let n = 0;
    s.forEach((x) => x.type === 'inbound-rtp' && (n += x.packetsReceived || 0));
    if (n !== this.got) this.fed = now;
    this.got = n;
  }
  close() {
    const { pc, el } = this;
    pc.onconnectionstatechange = pc.ontrack = pc.onicecandidate = el.onpause = null;
    waiting.delete(el);
    if (this.ear) this.ear.close();
    pc.close();
    el.srcObject = null;
    el.remove();
  }
}
