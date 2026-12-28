import { SAVE, persist } from '../core/save.js';
import { CHESTS, TITLE_GIFT, TITLES, chestOf, titleOf } from '../data/rewards.js';
import { cloud } from './cloud.js';
import { profile, sum } from './profile.js';

/* THE REWARD CHEST
   Finished challenges wait here until the player opens the chest after a run. It is part of the save, so closing the game
   in between loses nothing, and claim() pays everything in one step before the first picture of it is drawn: whatever
   interrupts the show, the rewards are already in the purse.

   list    [name, coins, diamonds] of every challenge in the chest
   worth   how full it is; decides which chest it is
   titles  titles reached and not celebrated yet
   seen    experience the player has already been shown, by where it came from
   place   his place in the world when it was last shown */
const whole = (v) => (Number.isFinite(+v) && +v > 0 ? Math.floor(+v) : 0);

export const trove = {
  get data() {
    const t = SAVE.trove;
    if (!Array.isArray(t.list)) t.list = [];
    if (!Array.isArray(t.titles)) t.titles = [];
    if (!t.seen || typeof t.seen !== 'object') t.seen = profile.worth;
    return t;
  },
  load() {
    /* somebody who played before there was a chest: nothing old is celebrated or paid again */
    if (!SAVE.trove.seen) {
      SAVE.trove = { list: [], worth: 0, titles: [], seen: profile.worth, place: 0 };
      this.mark(profile.rank.n);
    }
  },
  /* titles up to this level count as celebrated */
  mark(level) {
    for (const t of TITLES) if (t.at > 1 && t.at <= level) profile.data.badges['r_' + t.at] ||= Date.now();
  },
  put(name, coins, worth, gems = 0) {
    const t = this.data,
      list = [...t.list, [String(name).slice(0, 80), whole(coins), whole(gems)]];
    /* past forty the oldest share one line; what they pay is never dropped */
    while (list.length > 40) {
      const [a, b] = list.splice(0, 2);
      list.unshift(['Earlier challenges', whole(a[1]) + whole(b[1]), whole(a[2]) + whole(b[2])]);
    }
    t.list = list;
    t.worth = whole(t.worth) + worth;
  },
  /* a run has been counted: were titles passed on the way? Kept with the badges, so each is given once on all devices */
  rise(before, after) {
    for (const t of TITLES)
      if (t.at > before && t.at <= after && !profile.data.badges['r_' + t.at]) {
        profile.data.badges['r_' + t.at] = Date.now();
        this.data.titles.push(t.at);
      }
  },
  get count() {
    return this.data.list.length;
  },
  get grade() {
    return chestOf(whole(this.data.worth));
  },
  /* experience already shown */
  get seen() {
    return Math.min(profile.xp, whole(sum(this.data.seen)));
  },
  get gained() {
    return profile.xp - this.seen;
  },
  /* anything to show? */
  get waiting() {
    return this.count > 0 || this.data.titles.length > 0 || this.gained >= 1;
  },
  /* worth stopping for on the way home */
  get news() {
    return this.count > 0 || this.data.titles.length > 0 || this.gained >= 5;
  },
  claim() {
    const t = this.data,
      grade = this.grade,
      full = t.list.length > 0,
      titles = [...t.titles].sort((a, b) => a - b),
      now = profile.worth,
      from = this.seen;
    const out = {
      list: t.list.map(([n, c, g]) => [String(n), whole(c), whole(g)]),
      grade,
      name: CHESTS[grade].name,
      extra: full ? CHESTS[grade].coins : 0,
      gems: full ? CHESTS[grade].gems : 0,
      titles: titles.map((at) => TITLES[titleOf(at)]),
      from,
      to: profile.xp,
      /* [what, experience] */
      why: ['dist', 'goals', 'jinn', 'near', 'work'].map((k) => [k, Math.round(now[k] - (+t.seen[k] || 0))]).filter((q) => q[1] > 0),
      place: whole(t.place)
    };
    out.coins = out.list.reduce((a, q) => a + q[1], 0) + out.extra;
    out.gems += out.list.reduce((a, q) => a + q[2], 0);
    out.giftCoins = titles.length * TITLE_GIFT.coins;
    out.giftGems = titles.length * TITLE_GIFT.gems;
    SAVE.coins += out.coins + out.giftCoins;
    profile.data.stats.gem_got += out.gems + out.giftGems;
    SAVE.trove = { list: [], worth: 0, titles: [], seen: now, place: out.place };
    persist();
    profile.save();
    cloud.soon(800);
    return out;
  },
  /* experience that came from another device is not news here */
  shift(before) {
    const now = profile.worth,
      t = this.data;
    for (const k in now) t.seen[k] = (+t.seen[k] || 0) + Math.max(0, now[k] - before[k]);
  },
  placed(n) {
    this.data.place = whole(n);
    persist();
  }
};
