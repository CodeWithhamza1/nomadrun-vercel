import { audio } from '../audio/audio.js';
import { dayKey, dayNumber, keyOf, numberOf } from '../core/days.js';
import { SAVE, persist } from '../core/save.js';
import { SKINS } from '../data/cloaks.js';
import { WORTH, XP } from '../data/rewards.js';
import { REST_MAX, REST_START, STREAK, challengeOf } from '../data/streak.js';
import { cloud } from '../player/cloud.js';
import { profile } from '../player/profile.js';
import { trove } from '../player/trove.js';
import { ui } from '../ui/ui.js';

/* metres arrive in parts of a metre, picture by picture: `have` keeps them, everything else is a whole number */
const amount = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0),
  whole = (v) => Math.floor(amount(v));

/* Days in a row with that day's challenge done.

   n     how long the streak is          best  the longest so far
   last  the day it was last added to    rest  rest days in hand
   d     the day `have` belongs to       note  what to tell him about it: 'kept' or 'ended', and how long it was
   v     which version counted it, see heal() */
export const streak = {
  /* brings the record up to the present day; cheap enough to ask at any time */
  get now() {
    const s = SAVE.streak,
      d = dayKey();
    if (s.d === d) return s;
    if (!s.d) {
      /* the daily challenge used to keep a streak of its own: it goes on here */
      const old = SAVE.daily || {},
        n = dayNumber() - numberOf(old.last) <= 1 ? whole(old.streak) : 0;
      Object.assign(s, { n, best: n, rest: REST_START, last: n ? keyOf(dayNumber() - 1) : '' });
    }
    const missed = s.last ? dayNumber() - numberOf(s.last) - 1 : 0;
    s.d = d;
    s.have = 0;
    s.note = '';
    /* each date counts once: a clock that is turned back does not open an old day again */
    s.done = missed < 0;
    if (missed > 0 && whole(s.n)) {
      if (missed <= whole(s.rest)) {
        s.rest = whole(s.rest) - missed;
        s.last = keyOf(dayNumber() - 1);
        s.note = 'kept';
      } else {
        s.note = 'ended';
        s.was = s.n;
        s.n = 0;
      }
    }
    persist();
    return s;
  },
  get days() {
    return whole(this.now.n);
  },
  get best() {
    return Math.max(whole(this.now.best), this.days);
  },
  get done() {
    return !!this.now.done;
  },
  get rest() {
    return Math.min(REST_MAX, whole(this.now.rest));
  },
  /* today's challenge; once it is done, the same one */
  get today() {
    const s = this.now,
      day = whole(s.n) - (s.done ? 1 : 0);
    return { ...challengeOf(Math.max(0, day)), day: Math.max(0, day) + 1, have: whole(s.have), done: !!s.done };
  },
  get tomorrow() {
    return challengeOf(this.days);
  },
  /* the week he is in: [challenge, done, is it the present one] */
  get week() {
    const t = this.today.day - 1,
      from = t - (t % STREAK.length);
    return STREAK.map((_, i) => ({ ...challengeOf(from + i), day: from + i + 1, done: from + i < this.days, now: from + i === t }));
  },
  count(k, n) {
    const s = this.now;
    if (!s.done && STREAK[whole(s.n) % STREAK.length].key === k) s.have = amount(s.have) + n;
  },
  tick() {
    const s = this.now;
    if (s.done || amount(s.have) < challengeOf(whole(s.n)).need) return;
    profile.add('xp', XP.streak);
    this.finish();
    audio.play('streak');
    ui.toast(this.news, 'relic');
  },
  get news() {
    const n = whole(SAVE.streak.n);
    return `${n === 1 ? 'Streak started' : `${n} days in a row`}\nreward in your chest`;
  },
  /* the day that is open is done */
  finish() {
    const s = SAVE.streak,
      q = challengeOf(whole(s.n));
    s.done = true;
    s.last = s.d;
    s.n = whole(s.n) + 1;
    s.best = Math.max(whole(s.best), s.n);
    if (s.n % STREAK.length === 0) s.rest = Math.min(REST_MAX, whole(s.rest) + 1);
    trove.put(`Streak, day ${s.n}`, q.coins, WORTH.streak, q.gems);
    this.gifts();
    persist();
    profile.write();
  },
  /* The first version threw away every part of a metre, so a run of 1,000 m came out as two. The list of runs knows better:
     the day that was open then is put right once, before anything asks for the present day. True when that finished it */
  heal() {
    const s = SAVE.streak,
      old = s.d && !s.v;
    s.v = 2;
    if (!old || s.done || challengeOf(whole(s.n)).key !== 'dist') return false;
    const ran = profile.data.runs.filter((r) => dayKey(new Date(r.at)) === s.d).reduce((a, r) => a + r.dist, 0);
    s.have = Math.max(amount(s.have), ran);
    if (s.have < challengeOf(whole(s.n)).need) return false;
    /* no run is going on that could carry the experience */
    const level = profile.rank.n;
    profile.data.stats.xp += XP.streak;
    trove.rise(level, profile.rank.n);
    this.finish();
    return true;
  },
  /* cloaks that only a streak brings; checked at every start too, for a longer streak on record */
  gifts() {
    SKINS.forEach((k, i) => {
      if (!k.streak || this.best < k.streak || SAVE.unlocked.includes(i)) return;
      SAVE.unlocked.push(i);
      persist();
      cloud.soon(2000);
      ui.toast(`New cloak: ${k.name}`, 'power');
    });
  }
};
