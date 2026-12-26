import { audio } from '../audio/audio.js';
import { $ } from '../core/helpers.js';
import { countryName, fillCountries } from '../data/countries.js';
import { TITLES, titleOf } from '../data/rewards.js';
import { cloud } from '../player/cloud.js';
import { profile } from '../player/profile.js';
import { ranks } from '../player/ranks.js';

const N = (n) => n.toLocaleString('en');
const HOME = 'PK'; // shown to guests who have not chosen a country

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
/* weeks start on Monday 00:00 UTC; players see it in their own time */
function nextWeek() {
  const d = new Date();
  d.setUTCHours(24 * ((8 - (d.getUTCDay() || 7)) % 7 || 7), 0, 0, 0);
  return d.toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' });
}

export const ranksUi = {
  board: 'world',
  land: '',

  initRanks() {
    if (!cloud.on) return;
    $('nrsw-overranks').hidden = false;
    const land = $('nrsw-rankland');
    fillCountries(land);
    land.options[0].remove();
    land.addEventListener('change', () => {
      this.land = land.value;
      this.drawRanks();
    });
    for (const b of document.querySelectorAll('[data-board]'))
      b.addEventListener('click', () => {
        audio.play('tap');
        this.board = b.dataset.board;
        this.drawRanks();
      });
    $('nrsw-rankbtn').addEventListener('click', async () => {
      audio.play('tap');
      const me = ranks.me;
      if (!me) return this.openSheet('account');
      const button = $('nrsw-rankbtn');
      button.disabled = true;
      try {
        await ranks.show(!me.listed);
      } catch {
        /* the line below still shows the old state */
      }
      button.disabled = false;
      this.drawRanks();
    });
  },
  openRanks() {
    this.land = this.land || profile.data.player.country || HOME;
    this.drawRanks();
  },

  /* what is already known is drawn at once, then replaced when the server answers */
  async drawRanks() {
    const { board, land } = this;
    for (const b of document.querySelectorAll('[data-board]')) b.setAttribute('aria-pressed', b.dataset.board === board);
    $('nrsw-rankland').hidden = board !== 'country';
    $('nrsw-rankland').value = land;
    $('nrsw-rankscroll').scrollTop = 0;
    const same = () => this.board === board && this.land === land;
    const known = ranks.known(board, land);
    this.fillRanks(known && known.rows, known ? '' : 'Loading');
    this.myRank();
    const [list] = await Promise.allSettled([
      ranks.board(board, land),
      ranks.mine().then(
        () => same() && this.myRank(),
        () => {}
      )
    ]);
    if (!same()) return;
    if (list.status === 'fulfilled') this.fillRanks(list.value.rows, '');
    else if (!known)
      this.fillRanks(
        null,
        list.reason.code === 'offline'
          ? 'No connection. The leaderboard needs the internet.'
          : 'The leaderboard did not answer. Try again soon.'
      );
  },
  fillRanks(rows, problem) {
    const list = $('nrsw-ranklist');
    const empty = this.board === 'week' ? 'Nobody has run this week. Be the first.' : 'Nobody is here yet. Be the first.';
    $('nrsw-ranknote').textContent =
      problem ||
      (rows.length
        ? this.board === 'week'
          ? 'Starts again ' + nextWeek()
          : this.board === 'countries'
            ? 'The ten best players of each country, added up'
            : ''
        : empty);
    list.textContent = '';
    if (!rows) return;
    const mine = cloud.signedIn ? profile.data.player : {};
    list.append(
      ...rows.map((r, i) => {
        const nation = this.board === 'countries';
        const [title, small, score, me] = nation
          ? [countryName(r[0]), 'Best: ' + r[2], r[1], r[0] === mine.country]
          : [r[0], `${countryName(r[1])}, ${N(r[3])} m`, r[2], r[0] === mine.name];
        /* the level is there once the third database file has been run */
        const level = nation ? 0 : r[4] || (me ? profile.rank.n : 0);
        const row = el('li', 'nrsw-rankrow');
        row.dataset.top = i < 3;
        row.dataset.me = me;
        const who = el('span', 'nrsw-rankwho', title);
        who.append(el('small', '', small));
        if (level) who.append(el('small', 'nrsw-ranklevel', `Level ${level}, ${TITLES[titleOf(level)].name}`));
        row.append(el('b', 'nrsw-rankno', i + 1), who, el('span', 'nrsw-rankscore', N(score)));
        return row;
      })
    );
  },
  /* the strip under the list */
  myRank() {
    const line = $('nrsw-rankline');
    const button = $('nrsw-rankbtn');
    const me = cloud.signedIn && !cloud.expired ? ranks.me : null;
    button.hidden = !!me && (me.banned || !me.name);
    button.textContent = me ? (me.listed ? 'Hide me' : 'Show me') : 'Sign in';
    if (!me) {
      line.textContent = cloud.signedIn && !cloud.expired ? 'Finding your place' : 'Sign in to take your place.';
      button.hidden = cloud.signedIn && !cloud.expired;
    } else if (!me.listed) line.textContent = 'You are not shown on the leaderboard.';
    else {
      const [place, score] = {
        world: [me.world, me.score],
        country: [me.land, me.score],
        week: [me.week, me.weekScore],
        countries: [me.world, me.score]
      }[this.board];
      const where = { world: 'in the world', country: 'in ' + countryName(me.country), week: 'this week', countries: 'in the world' }[
        this.board
      ];
      line.textContent = place
        ? `You are number ${N(place)} ${where} with ${N(score)}.`
        : this.board === 'week'
          ? 'No run from you this week yet.'
          : 'Finish a run to take your place.';
    }
  }
};
