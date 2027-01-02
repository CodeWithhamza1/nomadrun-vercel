import { rpc } from '../account/api.js';
import { config } from '../account/config.js';
import { session } from '../account/session.js';
import { HEROES, OUTFITS } from '../data/heroes.js';
import { SAVE } from '../core/save.js';
import { cloud } from '../player/cloud.js';
import { profile } from '../player/profile.js';
import { ranks } from '../player/ranks.js';
import { ghosts } from './ghosts.js';
import { race } from './race.js';
import { landOf } from './roads.js';
import { voice } from './voice.js';
import { Wire } from './wire.js';

/* A room for two to four friends. The database knows who is in it and says when a race starts; everything else travels between
   the phones over one live channel: who is ready, where everybody is, and the first handshake of the voice chat. */
export const MOST = 4;
const COLOURS = ['#58d0ff', '#ff9470', '#9be86a', '#d9a2ff'];
const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const call = async (name, args, o) => rpc(name, args, { token: await session.token(), ...o });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const room = {
  code: '',
  id: '', // this player
  state: 'none', // none, in, racing
  people: [], // everybody in the room, himself too, in the order they came
  ready: false,
  line: '', // live, lost
  board: null, // how the last race stands
  note: '',
  change: () => {}, // set by the screen
  get possible() {
    return config.on && 'WebSocket' in window;
  },
  get signedIn() {
    return cloud.signedIn && !cloud.expired;
  },
  /* the clock of the server, in seconds of this phone's own */
  local(at) {
    return (at - this.ahead) / 1000;
  },

  /* ---- coming and going ---- */
  open() {
    return this.enter(() => call('race_open', {}));
  },
  get land() {
    return landOf(this.code);
  },
  join(code) {
    return this.enter(() => call('race_join', { room: code }));
  },
  /* answers '' when he is in, else what went wrong */
  async enter(ask) {
    if (!this.signedIn) return 'signed_out';
    let r;
    try {
      /* the server must know his name, and what he has just bought or put on */
      if (cloud.unsaved) await cloud.sync().catch(() => {});
      r = await this.timed(ask);
    } catch (e) {
      return e.code === 'RNAME'
        ? 'name'
        : e.code === 'RSLOW'
          ? 'slow'
          : e.status === 404
            ? 'missing'
            : e.status === 401
              ? 'signed_out'
              : e.code;
    }
    if (r.error) return r.error;
    this.quiet();
    Object.assign(this, { code: r.code, id: session.now.uid, state: 'in', ready: false, line: '', board: null, note: '', people: [] });
    this.at = Math.round(performance.now() + this.ahead);
    this.wire = new Wire('race:' + r.code, this.id, {
      hear: (event, q) => this.hear(event, q),
      people: (m) => this.meet(m),
      state: (s) => this.heardLine(s)
    });
    this.show();
    /* a sign of life now and then: a place that nobody uses is given to someone else after twelve minutes */
    this.alive = setInterval(() => this.timed(() => call('race_join', { room: this.code })).catch(() => {}), 240000);
    voice.enter(this);
    race.visit(this.land);
    return '';
  },
  /* how far the server's clock is ahead of this phone's, from the quickest answer there has been */
  async timed(ask) {
    const a = performance.now(),
      r = await ask(),
      b = performance.now();
    if (r && r.now && (!this.best || b - a < this.best)) {
      this.best = b - a;
      this.ahead = r.now - (a + b) / 2;
    }
    return r;
  },
  /* what the others see of him */
  show() {
    if (!this.wire) return;
    this.wire.track({
      n: profile.data.player.name,
      c: profile.data.player.country,
      h: SAVE.hero,
      o: SAVE.outfit,
      r: this.ready,
      v: 2, // which roads this version of the game knows (roads.js)
      at: this.at,
      go: this.state === 'racing' ? this.race : '',
      m: voice.mic
    });
  },
  setReady(on) {
    this.ready = on;
    this.show();
    const me = this.people.find((q) => q.id === this.id);
    if (me) me.ready = on;
    this.change();
    this.maybe();
  },
  leave() {
    if (this.state === 'none') return;
    const code = this.code;
    if (this.state === 'racing') this.quit();
    voice.leave();
    this.quiet();
    Object.assign(this, { state: 'none', code: '', people: [], ready: false, board: null });
    call('race_leave', { room: code }, { keepalive: true }).catch(() => {});
    this.change();
  },
  quiet() {
    clearInterval(this.alive);
    clearTimeout(this.starting);
    clearTimeout(this.asking);
    if (this.wire) this.wire.close();
    this.wire = null;
  },
  heardLine(s) {
    this.line = s;
    if (s === 'refused') {
      this.note = 'gone';
      const racing = this.state === 'racing';
      if (!racing) {
        voice.leave();
        this.quiet();
        Object.assign(this, { state: 'none', code: '', people: [], ready: false });
      }
    }
    this.change();
  },
  /* the list the channel keeps; nothing in it is trusted further than it can be shown */
  meet(m) {
    const was = this.people,
      text = (v, n) => String(v === undefined || v === null ? '' : v).slice(0, n),
      whole = (v, list) => (Number.isInteger(v) && list[v] ? v : 0);
    this.people = [...m]
      .filter(([id]) => UUID.test(id))
      .map(([id, q]) => ({
        id,
        name: text(q.n, 16).replace(/[^A-Za-z0-9_]/g, '') || 'Nomad',
        country: /^[A-Z]{2}$/.test(q.c) ? q.c : '',
        hero: whole(q.h, HEROES),
        outfit: whole(q.o, OUTFITS),
        ready: q.r === true,
        roads: q.v === 2,
        at: +q.at || 0,
        racing: q.go ? text(q.go, 36) : '',
        mic: q.m === true,
        me: id === this.id
      }))
      .sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))
      .slice(0, MOST);
    this.people.forEach((q, i) => (q.col = COLOURS[i]));
    for (const q of was) if (!this.people.some((o) => o.id === q.id)) this.lost(q.id);
    voice.people(this.people);
    /* what the others wear is learnt while everybody still stands about */
    clearTimeout(this.learning);
    this.learning = setTimeout(() => {
      if (this.state === 'in') for (const q of this.people) if (!q.me) ghosts.learn(q.hero, q.outfit);
    }, 350);
    this.change();
    this.maybe();
  },
  /* his line may only have broken: a few seconds to come back before the others see him go */
  lost(id) {
    if (this.state !== 'racing') return;
    setTimeout(() => this.state === 'racing' && !this.people.some((q) => q.id === id) && race.gone(id), 9000);
  },

  /* ---- the start ---- */
  /* everyone is ready: whoever has been here longest asks for a race, and if nothing comes of it, the next one does */
  maybe() {
    clearTimeout(this.starting);
    const all = this.people;
    if (this.state !== 'in' || all.length < 2 || !this.ready || !all.every((q) => q.ready && !q.racing)) return;
    const turn = all.findIndex((q) => q.me);
    if (turn < 0) return;
    this.starting = setTimeout(() => this.ask(), 500 + turn * 2500);
  },
  async ask() {
    const all = this.people.map((q) => q.id);
    try {
      const r = await this.timed(() => call('race_start', { room: this.code, roster: all }));
      /* the race they have just left does not count: ask again in a moment */
      if (r.error || r.race === this.race) throw new Error(r.error || 'old');
      /* one friend whose game is older only knows the four old roads: then they are run by all */
      r.roads = this.people.filter((q) => r.roster.includes(q.id)).every((q) => q.roads) ? 2 : 1;
      this.wire.say('go', r);
      this.begin(r);
    } catch (e) {
      this.starting = setTimeout(() => this.maybe(), 1500);
    }
  },
  begin({ race: id, layout, at, roster, roads }) {
    if (this.state !== 'in' || !UUID.test(id) || !Number.isFinite(at) || !Array.isArray(roster) || !roster.includes(this.id)) return;
    const go = this.local(at),
      now = performance.now() / 1000;
    if (go < now - 4 || go > now + 12 || id === this.race) return;
    clearTimeout(this.starting);
    this.race = id;
    this.state = 'racing';
    this.ready = false;
    this.board = null;
    this.done = null;
    this.show();
    race.talk = (m) => this.wire && this.wire.say('p', { i: this.id, m });
    race.quit = () => {
      this.quit();
      this.back();
    };
    /* whoever has sent the start has said which roads it is; an older game says nothing about it, and runs the old ones */
    race.begin({
      layout: Math.abs(layout | 0),
      seed: roads === 2 ? id : '',
      land: this.land,
      go,
      others: this.people.filter((q) => !q.me && roster.includes(q.id)),
      done: (r) => this.finish(r)
    });
    this.change();
  },
  hear(event, q) {
    if (event === 'go') this.begin(q);
    else if (event === 's') voice.hear(q);
    else if (this.state === 'racing') {
      if (event === 'p' && Array.isArray(q.m)) race.hear(q.i, q.m);
      if (event === 'f' && Number.isFinite(q.ms)) {
        race.finished(q.i, q.ms);
        if (this.done) this.soon(600);
      }
      if (event === 'q') race.gone(q.i);
    }
  },

  /* ---- the finish ---- */
  async finish(r) {
    const id = this.race;
    this.done = r;
    this.wire.say('f', { i: this.id, ms: r.ms });
    /* the result is worth waiting for: a line that is down for a moment must not cost him the race */
    for (let k = 0; k < 25 && this.race === id; k++) {
      try {
        const b = await call('race_finish', { race: id, ms: r.ms, hits: r.hits, tokens: r.tokens });
        this.stands(b.error ? { closed: true, refused: true, list: [] } : b);
        return;
      } catch (e) {
        if (e.status && e.status !== 429 && e.status < 500 && e.code !== 'RSLOW')
          return this.stands({ closed: true, refused: true, list: [] });
        this.board = this.board || { closed: false, waiting: true, list: [] };
        this.change();
        await sleep(1500);
      }
    }
  },
  stands(b) {
    this.board = b;
    for (const q of b.list || []) if (q.ms) race.finished(q.id, q.ms);
    this.change();
    if (!b.closed) this.soon(3000);
    else ranks.stale();
  },
  soon(ms) {
    clearTimeout(this.asking);
    const id = this.race;
    this.asking = setTimeout(async () => {
      if (this.race !== id || !this.board || this.board.closed) return;
      try {
        const b = await call('race_state', { race: id });
        if (this.race === id && !b.error) this.stands(b);
      } catch {
        this.soon(3000);
      }
    }, ms);
  },
  /* out of the race, still in the room */
  quit() {
    if (this.state !== 'racing') return;
    if (!this.done) {
      call('race_quit', { race: this.race }, { keepalive: true }).catch(() => {});
      if (this.wire) this.wire.say('q', { i: this.id });
    }
    race.stop();
    race.talk = null;
    this.state = 'in';
    this.show();
  },
  /* set by the screen: shows the room again */
  back() {}
};
