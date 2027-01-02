import { config } from '../account/config.js';
import { session } from '../account/session.js';

/* One live channel of Supabase Realtime, spoken directly: join, send, hear, and who is there. The channel is private: the
   database lets only members of the room in (supabase/migrations/20261231000004_races.sql). If the line breaks it is tied
   again by itself, and what everyone needs to know about this player is said once more. */
const BEAT = 24000,
  WAITS = [400, 1000, 2000, 4000, 7000];

export class Wire {
  /* on: { hear(event, payload), people(Map), state('live' | 'lost' | 'refused') } */
  constructor(topic, key, on) {
    Object.assign(this, { topic: 'realtime:' + topic, key, on, ref: 0, tries: 0, there: new Map(), meta: null, live: false, shut: false });
    this.wake = () => !this.live && !this.shut && this.again(0);
    /* back from another app: the line often died without a word */
    this.look = () => {
      if (document.hidden || !this.live) return;
      this.beat();
      clearTimeout(this.doubt);
      this.doubt = setTimeout(() => this.live && this.silent && this.again(0), 4000);
    };
    addEventListener('online', this.wake);
    document.addEventListener('visibilitychange', this.look);
    this.open();
  }
  async open() {
    clearTimeout(this.wait);
    let token;
    try {
      token = await session.token(this.stale);
      this.stale = false;
    } catch (e) {
      if (e.status === 401) return this.on.state('refused');
      return this.again();
    }
    if (this.shut) return;
    this.drop();
    const url = config.url.replace(/^http/, 'ws') + '/realtime/v1/websocket?vsn=1.0.0&apikey=' + encodeURIComponent(config.key),
      s = (this.socket = new WebSocket(url));
    this.token = token;
    const slow = setTimeout(() => s.close(), 9000);
    s.onopen = () => {
      this.join = String(this.ref + 1); // the number the next message gets
      this.send('phx_join', {
        config: { broadcast: { ack: false, self: false }, presence: { enabled: true, key: this.key }, postgres_changes: [], private: true },
        access_token: token
      });
      this.pulse = setInterval(() => this.beat(), BEAT);
    };
    s.onmessage = (e) => {
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m.topic === 'phoenix') return void (this.silent = 0);
      if (m.topic !== this.topic) return;
      const q = m.payload || {};
      if (m.event === 'phx_reply' && m.ref === this.join) {
        clearTimeout(slow);
        if (q.status === 'ok') {
          this.live = true;
          this.tries = 0;
          if (this.meta) this.track(this.meta);
          this.on.state('live');
        } else this.refuse(q.response && q.response.reason);
      } else if (m.event === 'broadcast') this.on.hear(q.event, q.payload || {});
      else if (m.event === 'presence_state') {
        this.there = new Map(Object.entries(q).map(([k, v]) => [k, v.metas || []]));
        this.tell();
      } else if (m.event === 'presence_diff') {
        /* someone who comes back is there twice for a moment: only the visit that ended is taken away */
        for (const [k, v] of Object.entries(q.joins || {})) {
          const refs = (v.metas || []).map((x) => x.phx_ref);
          this.there.set(k, [...(this.there.get(k) || []).filter((x) => !refs.includes(x.phx_ref)), ...(v.metas || [])]);
        }
        for (const [k, v] of Object.entries(q.leaves || {})) {
          const refs = (v.metas || []).map((x) => x.phx_ref),
            left = (this.there.get(k) || []).filter((x) => !refs.includes(x.phx_ref));
          if (left.length) this.there.set(k, left);
          else this.there.delete(k);
        }
        this.tell();
      } else if (m.event === 'phx_error' || m.event === 'phx_close') s.close();
      else if (m.event === 'system' && q.status === 'error') this.stale = /token|jwt/i.test(q.message || '');
    };
    s.onclose = () => {
      clearTimeout(slow);
      if (s === this.socket) this.again();
    };
  }
  /* turned away: once it may be an old token, twice means he is not in this room */
  refuse(why = '') {
    if (this.no) {
      this.shut = true;
      this.drop();
      return this.on.state('refused');
    }
    this.no = true;
    this.stale = /token|jwt|expired/i.test(why);
    this.again();
  }
  again(ms = WAITS[Math.min(this.tries++, WAITS.length - 1)] * (0.8 + Math.random() * 0.4)) {
    const was = this.live;
    this.drop();
    if (this.shut) return;
    if (was) this.on.state('lost');
    clearTimeout(this.wait);
    this.wait = setTimeout(() => this.open(), ms);
  }
  drop() {
    clearInterval(this.pulse);
    this.live = false;
    const s = this.socket;
    this.socket = null;
    if (!s) return;
    s.onopen = s.onmessage = s.onclose = null;
    s.close();
  }
  /* a sign of life; two that stay without an answer mean the line is dead though nobody has said so */
  beat() {
    if (!this.socket || this.socket.readyState !== 1) return;
    this.silent = (this.silent || 0) + 1;
    if (this.silent > 2) return this.again(0);
    this.socket.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++this.ref) }));
    session
      .token()
      .then((t) => {
        if (t === this.token || !this.live) return;
        this.token = t;
        this.send('access_token', { access_token: t });
      })
      .catch(() => {});
  }
  send(event, payload) {
    if (!this.socket || this.socket.readyState !== 1) return false;
    this.socket.send(JSON.stringify({ topic: this.topic, event, payload, ref: String(++this.ref), join_ref: this.join }));
    return true;
  }
  say(event, payload) {
    return this.live && this.send('broadcast', { type: 'broadcast', event, payload });
  }
  track(meta) {
    this.meta = meta;
    if (this.live) this.send('presence', { type: 'presence', event: 'track', payload: meta });
  }
  tell() {
    this.no = false;
    this.on.people(new Map([...this.there].filter(([, v]) => v.length).map(([k, v]) => [k, v[v.length - 1]])));
  }
  close() {
    this.shut = true;
    clearTimeout(this.wait);
    clearTimeout(this.doubt);
    removeEventListener('online', this.wake);
    document.removeEventListener('visibilitychange', this.look);
    if (this.live) this.send('phx_leave', {});
    this.drop();
  }
}
