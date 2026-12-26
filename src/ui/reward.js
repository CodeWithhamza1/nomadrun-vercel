import { audio } from '../audio/audio.js';
import { REDUCED } from '../core/device.js';
import { $, buzz, clamp } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { TITLES, TITLE_GIFT, bonusOf, xpOfLevel } from '../data/rewards.js';
import { hoard } from '../game/hoard.js';
import { state } from '../game/state.js';
import { cloud } from '../player/cloud.js';
import { profile } from '../player/profile.js';
import { ranks } from '../player/ranks.js';
import { trove } from '../player/trove.js';
import { vault } from '../render/vault.js';
import { ui } from './ui.js';

/* AFTER THE RUN: the chest with what finished challenges have paid, then the medallion with experience, level and title,
   then the place on the leaderboard. Everything has been paid before it starts (player/trove.js), so it can be hurried
   with a tap, skipped or interrupted at any moment. */
const N = (n) => Math.floor(n).toLocaleString('en');
const WHY = { dist: 'Distance', goals: 'Goals', jinn: 'Jinn', near: 'Near misses', work: 'Challenges' };
const many = (n, one, more) => `${N(n)} ${n === 1 ? one : more}`;
const percent = (n) => `+${Math.round(bonusOf(n) * 100)}%`;
const el = (t, c, x) => {
  const e = document.createElement(t);
  if (c) e.className = c;
  if (x !== undefined) e.textContent = x;
  return e;
};

export const reward = {
  run: 0, // each showing has a number: one that was closed stops at its next step
  tapped: null,
  after: null,
  still: false,

  init() {
    $('nrsw-rw').addEventListener('click', (e) => {
      if (e.target.closest('#nrsw-rw-skip')) return this.close();
      this.tap();
    });
    $('nrsw-chestchip').addEventListener('click', () => this.open());
    $('nrsw-overchest').addEventListener('click', () => this.open());
  },
  /* get the room and its sounds ready while something else is on the screen */
  prepare() {
    audio.want('vault', ['cSeal', 'cUnlock', 'cOpen', 'cPour', 'cChain', 'cRise', 'cTitle', 'chime', 'coin']);
    return vault.prepare();
  },
  /* on the way home from a run */
  home() {
    if (trove.news) this.open();
  },
  async open() {
    if (vault.on || this.busy) return;
    this.busy = true;
    const e = $('nrsw-rw');
    this.head('', '');
    this.clear();
    $('nrsw-rw-go').hidden = true;
    e.dataset.lit = false;
    e.classList.add('nrsw-on');
    e.inert = false;
    document.body.dataset.vault = true;
    audio.play('open');
    /* the place before this run, or the last one we know */
    this.place = cloud.signedIn && !cloud.expired ? ranks.mine().catch(() => null) : null;
    try {
      await this.prepare();
    } catch {
      this.busy = false;
      trove.claim();
      return this.close();
    }
    this.busy = false;
    if (!e.classList.contains('nrsw-on')) return;
    const id = ++this.run,
      R = trove.claim();
    this.purse(SAVE.coins - R.coins - R.giftCoins, hoard.gems - R.gems - R.giftGems);
    this.still = false;
    vault.enter(R.grade, R.list.length > 0);
    vault.onSeal = vault.onCoin = null;
    e.dataset.lit = true;
    try {
      if (R.list.length) await this.chest(id, R);
      await this.medal(id, R);
    } catch (q) {
      if (q !== 'closed') throw q;
    }
  },
  close() {
    if (this.busy && !vault.on) this.run++;
    this.run++;
    const e = $('nrsw-rw');
    e.classList.remove('nrsw-on');
    e.inert = true;
    document.body.dataset.vault = '';
    vault.leave();
    this.tapped = null;
    delete audio.pins.vault;
    audio.play('close');
    ui.progress();
    if (state === 'menu') ui.menuLine();
    if (state === 'gameover') ui.chestLine();
  },
  tap() {
    if (this.tapped) {
      const f = this.tapped;
      this.tapped = null;
      audio.play('tap');
      f();
    } else vault.rate = 3;
  },
  /* one step of the show takes this long, unless the player taps */
  async pause(id, s) {
    await vault.wait(s);
    if (id !== this.run) throw 'closed';
  },
  /* a button, and nothing goes on until it (or anything else) is touched; `s` seconds at most when given */
  async ask(id, text, s) {
    const b = $('nrsw-rw-go');
    vault.rate = 1;
    b.textContent = '';
    b.append(el('span', '', text));
    b.hidden = false;
    b.focus({ preventScroll: true });
    this.still = !s;
    await Promise.race([new Promise((r) => (this.tapped = r)), ...(s ? [vault.wait(s)] : [])]);
    this.tapped = null;
    this.still = false;
    if (id !== this.run) throw 'closed';
    b.hidden = true;
  },
  head(over, title) {
    const a = $('nrsw-rw-over'),
      b = $('nrsw-rw-title');
    a.textContent = over;
    if (b.textContent === title) return;
    b.textContent = title;
    b.classList.remove('nrsw-rw-in');
    void b.offsetWidth;
    b.classList.add('nrsw-rw-in');
  },
  clear() {
    $('nrsw-rw-list').textContent = '';
    $('nrsw-rw-card').textContent = '';
    $('nrsw-rw').dataset.part = '';
  },
  purse(c, g) {
    this.coins = Math.max(0, c);
    this.gems = Math.max(0, g);
    $('nrsw-rw-coins').textContent = N(this.coins);
    $('nrsw-rw-gems').textContent = N(this.gems);
  },
  /* where on the screen something is, as the room's camera counts: -1 to 1 */
  spot(e) {
    const r = e.getBoundingClientRect();
    return [((r.left + r.width / 2) / innerWidth) * 2 - 1, 1 - ((r.top + r.height / 2) / innerHeight) * 2];
  },
  /* a line of the card at the bottom */
  line(name, value, cls = '') {
    const r = el('p', 'nrsw-rw-line'),
      v = el('b', cls, value);
    r.append(el('span', '', name), v);
    $('nrsw-rw-card').append(r);
    return v;
  },

  /* ---------------------------------------------------------------- the chest */
  async chest(id, R) {
    const n = R.list.length,
      list = $('nrsw-rw-list');
    $('nrsw-rw').dataset.part = 'chest';
    this.head(`${many(n, 'challenge', 'challenges')} finished`, R.name);
    /* the last ones are named; with very many the rest are only counted */
    const rows = R.list.slice(innerHeight < 700 ? -3 : -4).map(([name, c]) => {
      const li = el('li', 'nrsw-rw-row');
      li.append(el('span', '', name), el('b', 'nrsw-coin', '+' + N(c)));
      list.append(li);
      return li;
    });
    if (n > rows.length) list.append(el('li', 'nrsw-rw-row nrsw-rw-more', `and ${N(n - rows.length)} more`));
    await this.pause(id, 0.75);
    vault.frameUp('lock');
    let hits = 0;
    vault.onSeal = (i) => {
      hits++;
      audio.play('cSeal', 0, { rate: 0.94 + (i / Math.max(1, n)) * 0.2 });
      buzz(14);
      const row = rows[i - (n - rows.length)];
      if (row) row.dataset.on = true;
    };
    const gap = clamp(2.6 / n, 0.12, 0.6);
    for (let i = 0; i < n; i++) {
      const row = rows[Math.max(0, i - (n - rows.length))],
        [x, y] = this.spot(row);
      vault.seal(i, n, { x: x * 0.6, y });
      await this.pause(id, gap);
    }
    while (hits < n) await this.pause(id, 0.05);
    await this.pause(id, 0.35);
    await this.ask(id, 'Open the chest', 7);
    audio.punch && audio.punch(2.2);
    vault.unlock();
    audio.play('cUnlock');
    buzz([20, 60, 30]);
    await this.pause(id, REDUCED ? 0.3 : 0.75);
    $('nrsw-rw').dataset.part = 'open';
    vault.frameUp('open');
    vault.lift(R.coins, R.gems);
    let clinks = 0;
    vault.onCoin = (hit) => {
      const now = performance.now();
      if (now - clinks < 70) return;
      clinks = now;
      audio.play('coin', 0, { vol: clamp(hit * 0.09, 0.08, 0.4), rate: 0.8 + Math.random() * 0.5 });
    };
    audio.play('cOpen');
    audio.play('cPour', 0, { delay: 0.35 });
    buzz(60);
    await this.pause(id, 0.55);
    this.count(this.line('In the chest', '', 'nrsw-coin'), R.coins, id);
    if (R.gems) {
      await this.pause(id, 0.5);
      audio.play('relic', 0, { rate: 1.25, vol: 0.7 });
      this.line('Diamond', '+' + R.gems, 'nrsw-gem');
    }
    await this.pause(id, 2.7);
    /* into the purse */
    vault.onCoin = null;
    const from = this.coins,
      [x, y] = this.spot($('nrsw-rw-coins'));
    let last = 0;
    const done = new Promise((r) =>
      vault.gather(
        x,
        y,
        (got, all) => {
          $('nrsw-rw-coins').textContent = N(from + (R.coins * got) / all);
          const now = performance.now();
          if (now - last > 55) {
            last = now;
            audio.play('coin', 0, { vol: 0.5, rate: 1 + (got / all) * 0.35 });
          }
        },
        r
      )
    );
    if (R.gems) vault.takeGems(...this.spot($('nrsw-rw-gems')));
    await Promise.race([done, vault.wait(4)]);
    if (id !== this.run) throw 'closed';
    this.purse(from + R.coins, this.gems + R.gems);
    this.bump('nrsw-rw-coins');
    await this.pause(id, 0.35);
    vault.rate = 1;
  },
  bump(e) {
    const q = $(e);
    q.classList.remove('nrsw-rw-bump');
    void q.offsetWidth;
    q.classList.add('nrsw-rw-bump');
  },
  /* a number that counts itself out */
  count(e, to, id, unit = '') {
    const t0 = vault.t,
      step = () => {
        if (id !== this.run) return;
        const k = clamp((vault.t - t0) / 0.9, 0, 1);
        e.textContent = '+' + N(Math.round(to * (1 - Math.pow(1 - k, 3)))) + unit;
        if (k < 1) requestAnimationFrame(step);
      };
    if (REDUCED) e.textContent = '+' + N(to) + unit;
    else step();
  },

  /* ---------------------------------------------------------------- the medallion */
  async medal(id, R) {
    const a = profile.rankAt(R.from),
      b = profile.rankAt(R.to),
      box = $('nrsw-rw');
    this.clear();
    box.dataset.part = 'medal';
    vault.frameUp('medal');
    vault.medal(a.tier, a.n, a.k);
    audio.play('cChain');
    this.head(`Level ${a.n}`, a.title);
    const card = $('nrsw-rw-card'),
      gain = el('p', 'nrsw-rw-gain'),
      xp = el('b', '', '+0 XP'),
      left = el('span', '', '');
    gain.append(xp, left);
    card.append(gain);
    if (R.why.length) {
      const why = el('p', 'nrsw-rw-why');
      for (const [k, v] of R.why) {
        const s = el('span', '', WHY[k] + ' ');
        s.append(el('b', '', '+' + N(v)));
        why.append(s);
      }
      card.append(why);
    }
    const bonus = this.line('Score bonus', percent(a.n));
    left.textContent = `${N(a.left)} XP to level ${a.n + 1}`;
    await this.pause(id, 0.9);
    this.count(xp, R.to - R.from, id, ' XP');
    /* the ring fills; whenever it is full the medallion turns to the next level. After a very long absence only the last few */
    let n = Math.max(a.n, b.n - 4),
      titles = [...R.titles],
      note = 0;
    while (true) {
      const full = n < b.n,
        to = full ? 1 : b.k,
        way = Math.max(0, to - vault.fillK);
      if (full) vault.ahead(n + 1);
      vault.fillTo = to;
      for (let i = 0; i < Math.ceil(way * 6); i++) {
        if (audio.ctx) audio.note(note++, { vol: 0.5 });
        await this.pause(id, 0.09);
      }
      await this.pause(id, full ? 0.25 : 0.5);
      if (!full) break;
      n++;
      vault.fillK = 0;
      vault.fillTo = 0;
      vault.levelUp(n);
      audio.play('cRise');
      buzz(40);
      note = 0;
      this.head('Level up', `Level ${n}`);
      bonus.textContent = `${percent(n - 1)}  to  ${percent(n)}`;
      bonus.classList.add('nrsw-rw-lit');
      left.textContent = n < b.n ? '' : `${N(xpOfLevel(n + 1) - R.to)} XP to level ${n + 1}`;
      await this.pause(id, 1.45);
      const t = titles.find((q) => q.at <= n);
      if (t) {
        titles = titles.filter((q) => q !== t);
        await this.title(id, t, n);
      }
    }
    /* reached on a run that was not shown, or while the levels above were skipped */
    for (const t of titles) await this.title(id, t, b.n);
    left.textContent = `${N(b.left)} XP to level ${b.n + 1}`;
    bonus.textContent = percent(b.n);
    if (b.n > a.n) this.head(`Level ${b.n}`, b.title);
    if (b.next) this.line('Next rank', `${b.next.name}, level ${b.next.at}`);
    await this.board(id, R);
    await this.pause(id, 0.4);
    await this.ask(id, state === 'gameover' ? 'Back to the results' : 'Continue');
    this.close();
  },
  async title(id, t) {
    vault.titleUp(TITLES.indexOf(t));
    audio.play('cTitle');
    buzz([30, 50, 80]);
    this.head('New rank', t.name);
    await this.pause(id, 1.75);
    vault.gift(TITLE_GIFT.gems);
    audio.play('relic', 0, { rate: 1.25, vol: 0.7 });
    const row = this.line('Gift', '+' + TITLE_GIFT.coins, 'nrsw-coin');
    row.after(el('b', 'nrsw-gem', '+' + TITLE_GIFT.gems));
    await this.pause(id, 1.5);
    vault.takeGems(...this.spot($('nrsw-rw-gems')));
    await this.pause(id, 0.6);
    this.purse(this.coins + TITLE_GIFT.coins, this.gems + TITLE_GIFT.gems);
    this.bump('nrsw-rw-gems');
    audio.play('coins', 0, { vol: 0.7 });
  },
  /* what the run did for his place on the leaderboard */
  async board(id, R) {
    if (!this.place) return;
    const me = await Promise.race([this.place, vault.wait(3).then(() => null)]);
    if (id !== this.run) throw 'closed';
    if (!me || !me.listed || !me.world) return;
    const up = R.place && R.place > me.world ? R.place - me.world : 0,
      row = this.line('World leaderboard', `No. ${N(me.world)}`);
    if (up) {
      row.classList.add('nrsw-rw-lit');
      row.textContent = `No. ${N(R.place)}  to  No. ${N(me.world)}`;
      audio.play('level');
    }
    trove.placed(me.world);
  },
  /* Back, Escape */
  back() {
    if (!vault.on && !this.busy) return false;
    this.close();
    return true;
  }
};
