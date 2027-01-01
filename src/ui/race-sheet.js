import { audio } from '../audio/audio.js';
import { $ } from '../core/helpers.js';
import { countryName } from '../data/countries.js';
import { lend } from '../game/state.js';
import { cloud } from '../player/cloud.js';
import { ranks } from '../player/ranks.js';
import { MOST, room } from '../race/room.js';
import { ORDINAL, hud, stamp } from '../race/hud.js';
import { race } from '../race/race.js';
import { ready } from '../race/ready.js';
import { voice } from '../race/voice.js';
import { back } from './back.js';

/* Racing with friends: the door (make a room, or enter a code), the room itself, and the card at the finish. */
const WORDS = {
  none: 'There is no room with this code.',
  full: 'This room is full. Four can race at once.',
  slow: 'Too many tries. Wait a minute, then try again.',
  offline: 'No connection. Races need the internet.',
  missing: 'Races are not open yet. Try again later.',
  gone: 'You are no longer in that room.',
  short: 'A code has six letters.'
};
const TROUBLE = {
  denied: 'The microphone is blocked. Allow it for this page in your browser settings.',
  nomic: 'No microphone was found.',
  busy: 'Another app is using the microphone. Close it and try again.',
  silent: 'Your microphone gives no sound. Check that it is not turned off in the phone settings.',
  relay: 'Voice chat is not connected yet. Still trying.'
};
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const icon = (id) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  s.setAttribute('class', 'nrsw-ic');
  s.setAttribute('aria-hidden', 'true');
  u.setAttribute('href', '#' + id);
  s.append(u);
  return s;
};

export const raceUi = {
  initRace() {
    if (!room.possible) return;
    $('nrrc-door').hidden = false;
    const tap = (id, f) =>
      $(id).addEventListener('click', () => {
        audio.init();
        audio.play('tap');
        f();
      });
    tap('nrrc-make', () => this.enterRoom(() => room.open()));
    $('nrrc-enter').addEventListener('submit', (e) => {
      e.preventDefault();
      audio.init();
      audio.play('tap');
      const code = $('nrrc-code')
        .value.replace(/[^a-z]/gi, '')
        .toUpperCase();
      if (code.length !== 6) return ($('nrrc-doornote').textContent = WORDS.short);
      $('nrrc-code').blur();
      this.enterRoom(() => room.join(code));
    });
    $('nrrc-code').addEventListener(
      'input',
      (e) =>
        (e.target.value = e.target.value
          .replace(/[^a-z]/gi, '')
          .toUpperCase()
          .slice(0, 6))
    );
    tap('nrrc-share', () => this.shareRoom());
    tap('nrrc-ready', () => room.setReady(!room.ready));
    tap('nrrc-table', () => {
      this.kind = 'race';
      this.openSheet('ranks');
    });
    tap('nrrc-again', () => {
      room.quit();
      this.toRoom();
    });
    tap('nrrc-home', () => this.leaveRoom());
    for (const b of document.querySelectorAll('[data-mic]'))
      b.addEventListener('click', () => {
        audio.init();
        voice.toggleMic();
      });
    for (const b of document.querySelectorAll('[data-speaker]'))
      b.addEventListener('click', () => {
        audio.init();
        voice.toggleSpeaker();
      });
    for (const b of $('nrrc-hearby').querySelectorAll('[data-way]')) b.addEventListener('click', () => voice.listenBy(b.dataset.way));
    room.change = () => this.drawRoom();
    room.back = () => this.toRoom();
    voice.change = () => this.drawVoice();
    hud.onResults = () => this.drawEnd(true);
    /* someone sent him a link with a room in it */
    const code = new URLSearchParams(location.search).get('room');
    if (code && /^[a-z]{6}$/i.test(code)) {
      history.replaceState(history.state, '', location.pathname + location.hash);
      $('nrrc-code').value = code.toUpperCase();
      this.openSheet('race');
    }
  },
  openRace() {
    this.drawRoom();
    /* once the sheet has come to rest */
    setTimeout(() => ready.prepare(), 420);
    if (!room.signedIn) return;
    ranks.racer().then(
      (r) => r && r.points && ($('nrrc-mypoints').textContent = `Your race points: ${r.points.toLocaleString('en')}. Leaderboard`),
      () => {}
    );
  },
  async enterRoom(go) {
    const note = $('nrrc-doornote');
    if (!room.signedIn) return this.openSheet('account');
    const all = [$('nrrc-make'), $('nrrc-join')];
    all.forEach((b) => (b.disabled = true));
    note.textContent = 'One moment';
    const no = await go();
    all.forEach((b) => (b.disabled = false));
    note.textContent = no ? WORDS[no] || 'The server did not answer. Try again soon.' : '';
    if (no === 'signed_out' || no === 'name') return this.openSheet('account');
    if (!no) {
      $('nrrc-code').value = '';
      this.drawRoom();
    }
  },
  async shareRoom() {
    const url = `${location.origin}/?room=${room.code}`,
      text = `Race me in Nomad's Run. Room code: ${room.code}`,
      b = $('nrrc-share');
    try {
      if (navigator.share) return await navigator.share({ title: "Nomad's Run", text, url });
      await navigator.clipboard.writeText(`${text}\n${url}`);
      b.textContent = 'Copied';
      setTimeout(() => (b.textContent = 'Share'), 1800);
    } catch {
      /* he changed his mind, or the browser does not allow it: the code is on the screen */
    }
  },
  /* closing the sheet inside a room means leaving it, so that is asked first */
  holdRoom() {
    if (room.state !== 'in') return false;
    if (!back.open) back.ask('room');
    return true;
  },
  leaveRoom() {
    room.leave();
    race.stop();
    hud.close();
    lend('menu');
    this.closeSheet();
  },
  toRoom() {
    race.stop();
    hud.close();
    lend('menu');
    race.visit();
    if (room.state === 'none') return;
    this.openSheet('race');
  },
  drawRoom() {
    const inside = room.state !== 'none',
      sheet = $('nrsw-sheet-race');
    sheet.dataset.view = inside ? 'room' : 'door';
    $('nrrc-title').textContent = inside ? 'Your room' : 'Race with friends';
    if (room.state === 'racing') {
      if (this.sheet === sheet) this.closeSheet(true);
      return this.drawEnd();
    }
    if (!inside) {
      if (room.note) {
        $('nrrc-doornote').textContent = WORDS[room.note];
        room.note = '';
      }
      return;
    }
    $('nrrc-bigcode').textContent = room.code;
    const P = room.people;
    $('nrrc-people').replaceChildren(
      ...P.map((q) => {
        const li = el('li'),
          who = el('span', 'nrrc-who', q.me ? q.name + ' (you)' : q.name),
          dot = el('i', 'nrrc-face'),
          say = el('span', 'nrrc-state', q.racing ? 'Racing' : q.ready ? 'Ready' : 'Not ready');
        dot.style.background = q.me ? '#f2b84b' : q.col;
        li.dataset.id = q.id;
        who.append(el('small', '', q.country ? countryName(q.country) : ''));
        say.dataset.on = q.ready;
        li.append(dot, who, say);
        if (!q.me && voice.ready) {
          const b = el('button', 'nrrc-mute');
          b.type = 'button';
          b.addEventListener('click', () => voice.mute(q.id));
          li.append(b);
        }
        return li;
      }),
      ...Array.from({ length: MOST - Math.max(1, P.length) }, () => {
        const li = el('li', 'nrrc-free');
        li.append(el('i', 'nrrc-face'), el('span', 'nrrc-who', 'Free place'));
        return li;
      })
    );
    const b = $('nrrc-ready');
    b.textContent = room.ready ? 'Cancel' : 'Ready';
    b.disabled = P.length < 2 || room.line !== 'live';
    const waiting = P.filter((q) => !q.ready).length;
    this.roomNote =
      room.line === 'lost'
        ? 'The connection broke. Trying again'
        : room.line !== 'live'
          ? 'Connecting'
          : P.length < 2
            ? 'Send the code to a friend. The race needs two or more.'
            : P.some((q) => q.racing)
              ? 'The others are still racing.'
              : !waiting
                ? 'Everyone is ready'
                : room.ready
                  ? 'Waiting for the others'
                  : 'The race starts when everyone is ready.';
    this.drawVoice();
  },
  drawVoice() {
    for (const e of document.querySelectorAll('[data-voice]')) e.hidden = !voice.ready;
    for (const b of document.querySelectorAll('[data-mic]')) {
      b.setAttribute('aria-pressed', voice.mic);
      b.dataset.live = voice.talking;
      b.querySelector('use').setAttribute('href', voice.mic ? '#nrrc-i-mic' : '#nrrc-i-nomic');
      b.disabled = voice.opening;
      if (b.lastElementChild.tagName === 'SPAN')
        b.lastElementChild.textContent = voice.opening ? 'Starting' : voice.mic ? 'Mic on' : 'Mic off';
    }
    $('nrrc-hearby').hidden = !voice.asks || !voice.mic;
    for (const b of $('nrrc-hearby').querySelectorAll('[data-way]')) b.setAttribute('aria-pressed', b.dataset.way === voice.way);
    for (const b of document.querySelectorAll('[data-speaker]')) {
      b.setAttribute('aria-pressed', voice.speaker);
      b.querySelector('use').setAttribute('href', voice.speaker ? '#nrrc-i-loud' : '#nrrc-i-quiet');
      if (b.lastElementChild.tagName === 'SPAN') b.lastElementChild.textContent = voice.speaker ? 'Speaker on' : 'Speaker off';
    }
    for (const li of $('nrrc-people').querySelectorAll('[data-id]')) {
      const id = li.dataset.id,
        q = room.people.find((o) => o.id === id),
        p = voice.lines.get(id),
        b = li.querySelector('.nrrc-mute');
      li.dataset.loud = q && q.me ? voice.talking : !!(p && p.loud);
      if (!b || !q) continue;
      const off = voice.muted.has(id);
      b.dataset.off = off;
      b.dataset.line = voice.state(id);
      b.setAttribute('aria-label', (off ? 'Hear ' : 'Mute ') + q.name);
      b.replaceChildren(icon(off ? 'nrrc-i-quiet' : q.mic ? 'nrrc-i-mic' : 'nrrc-i-loud'));
    }
    $('nrrc-roomnote').textContent =
      TROUBLE[voice.problem] ||
      (voice.mic && voice.list.some((q) => voice.state(q.id) === 'wait') ? 'Connecting voice' : this.roomNote) ||
      '';
    /* on the road the names light up when somebody speaks */
    if (room.state === 'racing' && hud.names)
      race.rivals.forEach((r, i) => {
        const p = voice.lines.get(r.id);
        if (hud.names[i]) hud.names[i].dataset.loud = !!(p && p.loud);
      });
  },
  /* the card at the finish: first what this phone knows, then what the server says */
  drawEnd(open) {
    const card = $('nrrc-end'),
      B = room.board;
    if (open) {
      card.dataset.on = true;
      card.inert = false;
      document.body.dataset.race = 'over';
    }
    if (card.dataset.on !== 'true' || !race.me) return;
    const known = (B && B.list) || [],
      mine = room.id,
      rows = known.length
        ? known
        : [
            { id: mine, name: 'You', ms: race.me.ms, hits: race.me.hits, tokens: race.me.tokens },
            ...race.rivals.map((r) => ({ id: r.id, name: r.name, ms: r.ms || null, quit: r.left }))
          ].sort((a, b) => (a.ms || 1e9) - (b.ms || 1e9));
    let place = 0;
    $('nrrc-list').replaceChildren(
      ...rows.map((q) => {
        const li = el('li'),
          n = q.ms ? q.place || ++place : 0,
          who = el('span', 'nrrc-who', q.name),
          got = el('span', 'nrrc-got', q.ms ? stamp(q.ms) : q.quit || (B && B.closed) ? 'Left' : 'Running');
        if (q.place) place = q.place;
        li.dataset.me = q.id === mine;
        if (q.ms && q.hits !== undefined) who.append(el('small', '', `${q.hits} ${q.hits === 1 ? 'hit' : 'hits'}, ${q.tokens} tokens`));
        if (B && B.closed && q.ms) got.append(el('small', '', q.points ? `+${q.points} points` : 'No points'));
        li.append(el('b', '', n || '–'), who, got);
        return li;
      })
    );
    const me = known.find((q) => q.id === mine),
      at = me && me.place;
    $('nrrc-endtitle').textContent = B && B.closed && at ? (at === 1 ? 'You win' : `You are ${ORDINAL[at]}`) : 'Finish';
    $('nrrc-endnote').textContent = !B
      ? 'Sending your time'
      : B.refused
        ? 'The server could not count this race.'
        : B.waiting
          ? 'No connection. Your time is sent as soon as there is one.'
          : B.closed
            ? me && me.ms && !me.points
              ? 'Only the first ten races of a day give points.'
              : me
                ? `${me.total.toLocaleString('en')} race points in all`
                : ''
            : `Waiting for the others, ${B.left} s at most`;
  }
};
