import { audio } from '../audio/audio.js';
import { SAVE, persist } from '../core/save.js';
import { WORTH, XP } from '../data/rewards.js';
import { DAILY, MISSIONS, WEEKLY, dailyPay } from '../data/missions.js';
import { G, points, state } from './state.js';
import { profile } from '../player/profile.js';
import { trove } from '../player/trove.js';
import { ui } from '../ui/ui.js';

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayNumber = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const yesterday = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayKey(d);
};
/* weeks start on Monday */
const weekNumber = () => Math.floor((dayNumber(new Date()) + 3) / 7);
const whole = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0);

/* Missions, the daily and the weekly. Everything reports through count(); constraints through mark(). */
export const quests = {
  active: [],
  run: {},
  marks: {},
  best: {},
  wait: 0,

  finished(m) {
    return !!profile.data.badges[m.id];
  },
  get total() {
    return MISSIONS.filter((m) => this.finished(m)).length;
  },
  /* a run keeps the three missions it started with; new ones arrive with the next run */
  begin() {
    this.active = MISSIONS.filter((m) => !this.finished(m)).slice(0, 3);
    this.run = {};
    this.marks = { hit: 0, coin: 0, power: 0, continue: 0 };
    this.best = {};
    this.today();
    this.week();
  },
  today() {
    const d = dayKey();
    if (!SAVE.daily || SAVE.daily.d !== d) {
      const old = SAVE.daily || {};
      /* paid once for each date: a clock that is turned back does not open an old day again */
      SAVE.daily = {
        d,
        have: 0,
        done: !!old.last && d <= old.last,
        streak: old.last === yesterday() ? whole(old.streak) : 0,
        last: old.last || ''
      };
    }
    const c = DAILY[dayNumber(new Date()) % DAILY.length];
    return {
      ...c,
      have: whole(SAVE.daily.have),
      done: !!SAVE.daily.done,
      streak: whole(SAVE.daily.streak),
      pay: dailyPay(whole(SAVE.daily.streak) + (SAVE.daily.done ? 0 : 1))
    };
  },
  week() {
    const w = weekNumber();
    if (!SAVE.week || SAVE.week.w !== w) {
      const paid = whole(SAVE.week && SAVE.week.paid);
      SAVE.week = { w, have: 0, done: paid >= w, paid };
    }
    return { ...WEEKLY[w % WEEKLY.length], w, have: whole(SAVE.week.have), done: !!SAVE.week.done };
  },
  count(k, n = 1) {
    this.run[k] = (this.run[k] || 0) + n;
    for (const m of this.active) if (m.kind === 'sum' && m.key === k) SAVE.quest[m.id] = whole(SAVE.quest[m.id]) + n;
    const d = DAILY[dayNumber(new Date()) % DAILY.length];
    if (d.key === k && !SAVE.daily.done) SAVE.daily.have = whole(SAVE.daily.have) + n;
    if (WEEKLY[weekNumber() % WEEKLY.length].key === k && !SAVE.week.done) SAVE.week.have = whole(SAVE.week.have) + n;
  },
  /* the player did what a constraint forbids: its distance starts over */
  mark(k) {
    this.marks[k] = Math.max(0, G.run);
  },
  progress(m) {
    if (this.finished(m)) return m.need;
    if (m.kind === 'sum') return whole(SAVE.quest[m.id]);
    if (state === 'menu') return 0;
    if (m.kind === 'free') return this.best[m.key] || 0;
    if (m.key === 'dist') return Math.max(0, G.run);
    if (m.key === 'score') return points();
    if (m.key === 'level') return G.level;
    return this.run[m.key] || 0;
  },
  tick(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.25;
    for (const k in this.marks) this.best[k] = Math.max(this.best[k] || 0, G.run - this.marks[k]);
    for (const m of this.active) if (!this.finished(m) && this.progress(m) >= m.need) this.finish(m);
    const d = this.today();
    if (!d.done && d.have >= d.need) {
      SAVE.daily.done = true;
      SAVE.daily.streak = d.streak + 1;
      SAVE.daily.last = SAVE.daily.d;
      profile.add('xp', XP.daily);
      this.pay('Daily challenge', dailyPay(SAVE.daily.streak), WORTH.daily);
    }
    const w = this.week();
    if (!w.done && w.have >= w.need) {
      SAVE.week.done = true;
      SAVE.week.paid = w.w;
      profile.add('xp', XP.weekly);
      this.pay('Weekly challenge', w.pay, WORTH.weekly);
    }
  },
  finish(m) {
    if (this.finished(m)) return;
    profile.data.badges[m.id] = Date.now();
    delete SAVE.quest[m.id];
    this.pay(m.text.split(':')[0], m.pay);
  },
  /* the coins wait in the reward chest until after the run */
  pay(name, n, worth = WORTH.mission) {
    trove.put(name, n, worth);
    persist();
    profile.write();
    audio.play('relic');
    ui.toast(`Done: ${name}\nreward in your chest`, 'relic');
  }
};
