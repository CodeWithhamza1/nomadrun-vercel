import { audio } from '../audio/audio.js';
import { $ } from '../core/helpers.js';
import { ui } from './ui.js';

/* Nothing is bought with a single tap. Every purchase in the shop and among the characters comes through here: it says what
   the thing costs and what is left afterwards, and asks. If the purse does not reach, it says how much is missing.

   what   name of the thing            about  one line on what it does            ware   true for things, not people
   price  what it costs                have   what the player owns of it
   unit   'coins', or the shards of a land    from   where such shards are found
   pay    does the buying              undo   takes back what was only tried on */
const N = (n) => n.toLocaleString('en');
export const purchase = {
  now: null,
  ask(q) {
    const coin = q.unit === 'coins',
      left = q.have - q.price;
    if (left >= 0)
      return this.tell({
        title: q.ware ? `Buy “${q.what}”?` : `Buy ${q.what}?`,
        text: q.about,
        coin,
        rows: [
          ['Price', q.price],
          ['You have', q.have],
          ['Left after buying', left]
        ],
        yes: [`Buy for ${N(q.price)} ${q.unit}`, q.pay, 'buy'],
        no: 'Not now',
        undo: q.undo
      });
    this.tell({
      short: true,
      title: `Not enough ${q.unit}`,
      text:
        `You need ${N(-left)} more ${left === -1 ? q.unit.slice(0, -1) : q.unit} for ${q.what}.` +
        (coin ? '' : ` They lie on the road in ${q.from}.`),
      coin,
      rows: [
        ['Price', q.price],
        ['You have', q.have],
        ['Still missing', -left]
      ],
      yes: coin ? ['See how to earn coins', () => ui.openSheet('quests')] : ['OK'],
      no: coin ? 'Close' : '',
      undo: q.undo
    });
  },
  /* title, text, rows of [name, number], yes: [words, what it does, its sound], no: words; short = something is missing */
  tell(q) {
    this.now = q;
    $('nrsw-buytitle').textContent = q.title;
    $('nrsw-buytext').textContent = q.text || '';
    $('nrsw-buytext').hidden = !q.text;
    $('nrsw-buysum').hidden = !q.rows;
    $('nrsw-buysum').replaceChildren(
      ...(q.rows || []).map(([k, v]) => {
        const d = document.createElement('div'),
          t = document.createElement('dt'),
          b = document.createElement('dd');
        t.textContent = k;
        b.textContent = N(v);
        if (q.coin) b.className = 'nrsw-coin';
        d.append(t, b);
        return d;
      })
    );
    $('nrsw-buyyes').textContent = q.yes[0];
    $('nrsw-buyno').textContent = q.no === undefined ? 'Close' : q.no;
    $('nrsw-buyno').hidden = q.no === '';
    const e = $('nrsw-buy');
    e.dataset.short = !!q.short;
    e.dataset.preview = !!(ui.sheet && ui.sheet.dataset.preview === 'true');
    e.inert = false;
    e.classList.add('nrsw-on');
    /* a stray Enter must not buy anything */
    $(q.no === '' ? 'nrsw-buyyes' : 'nrsw-buyno').focus({ preventScroll: true });
    audio.play(q.short ? 'poor' : 'open');
  },
  /* true if there was something to close */
  shut(kept) {
    const q = this.now;
    if (!q) return false;
    this.now = null;
    const e = $('nrsw-buy');
    e.classList.remove('nrsw-on');
    e.inert = true;
    if (!kept && q.undo) q.undo();
    return true;
  },
  init() {
    $('nrsw-buyyes').addEventListener('click', () => {
      const q = this.now;
      if (!q) return;
      const [, act, sound] = q.yes;
      this.shut(sound === 'buy');
      audio.play(sound || 'tap');
      if (act) act();
    });
    $('nrsw-buyno').addEventListener('click', () => {
      audio.play('tap');
      this.shut();
    });
    $('nrsw-buy').addEventListener('click', (v) => {
      if (v.target === $('nrsw-buy')) this.shut();
    });
  }
};
