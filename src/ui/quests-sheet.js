import { $ } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { SKINS } from '../data/cloaks.js';
import { MISSIONS } from '../data/missions.js';
import { quests } from '../game/quests.js';
import { state } from '../game/state.js';
import { streak } from '../game/streak.js';
import { cloakPicture } from '../render/textures.js';

const N = (n) => Math.floor(n).toLocaleString('en');
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const icon = (id) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  s.setAttribute('class', 'nrsw-ic');
  s.setAttribute('aria-hidden', 'true');
  u.setAttribute('href', '#nrsw-i-' + id);
  s.append(u);
  return s;
};
const many = (n, one, more) => `${N(n)} ${n === 1 ? one : more}`;
/* one line on how the streak stands */
function standing() {
  const s = streak.now,
    n = streak.days;
  if (s.note === 'ended' && !n) return `Your ${s.was}-day streak ended. Start a new one today`;
  if (s.note === 'kept' && !s.done) return `A rest day kept your ${n}-day streak`;
  if (!n) return 'Start your streak today';
  return `${many(n, 'day', 'days')} in a row`;
}
function dots() {
  const d = el('span', 'nrsw-streakdots');
  for (const q of streak.week) {
    const i = el('i', '');
    i.dataset.on = q.done;
    d.append(i);
  }
  return d;
}
/* the streak, all of it: how long, this week, today's challenge, and the cloaks it brings */
const cloaks = {};
function streakBox() {
  const n = streak.days,
    t = streak.today,
    box = el('section', 'nrsw-streakbox'),
    head = el('div', 'nrsw-streakhead'),
    flame = el('span', 'nrsw-streakflame'),
    week = el('ol', 'nrsw-streakweek'),
    gifts = el('div', 'nrsw-streakgifts');
  flame.dataset.lit = t.done;
  flame.append(icon('flame'));
  head.append(
    flame,
    el('b', 'nrsw-streaknum', standing()),
    el('span', 'nrsw-streakbest', streak.best ? `Best ${N(streak.best)}` : ''),
    el(
      'span',
      'nrsw-streakrest',
      streak.rest
        ? `${many(streak.rest, 'rest day', 'rest days')} left: miss a day and the streak stays.`
        : 'No rest days left. A full week brings one back.'
    )
  );
  for (const q of streak.week) {
    const d = el('li', 'nrsw-streakday', `Day ${N(q.day)}`),
      pay = el('b', '');
    d.dataset.done = q.done;
    d.dataset.now = q.now;
    if (q.gems) pay.append(el('span', 'nrsw-gem', String(q.gems)));
    else pay.append(el('span', 'nrsw-coin', String(q.coins)));
    d.append(q.done ? icon('flame') : pay);
    week.append(d);
  }
  SKINS.forEach((k, i) => {
    if (!k.streak) return;
    const g = el('div', 'nrsw-streakgift');
    g.append(
      (cloaks[i] ||= cloakPicture(k, 0.2)),
      el('b', '', k.name),
      el('span', '', SAVE.unlocked.includes(i) ? 'Yours' : `Day ${k.streak}, best ${N(streak.best)}`)
    );
    gifts.append(g);
  });
  box.append(
    head,
    week,
    row(
      { ...t, pay: t.coins, text: `Day ${N(t.day)}: ${t.text}` },
      t.have,
      t.done,
      t.done ? `Tomorrow: ${streak.tomorrow.text.replace(' today', '')}` : ''
    ),
    gifts
  );
  return box;
}
/* one challenge: what to do, what it pays, how far along */
function row(q, have, done, small) {
  const d = el('div', 'nrsw-miss'),
    k = done ? 1 : Math.min(1, have / q.need),
    line = el('span', 'nrsw-missline'),
    fill = el('i', '');
  d.dataset.done = done;
  fill.style.transform = `scaleX(${k.toFixed(3)})`;
  line.append(fill);
  const pay = el('span', 'nrsw-misspay');
  if (q.pay) pay.append(el('span', 'nrsw-coin', '+' + q.pay));
  if (q.gems) pay.append(el('span', 'nrsw-gem', '+' + q.gems));
  d.append(
    el('b', 'nrsw-misstext', q.text),
    pay,
    line,
    el('span', 'nrsw-missnum', done ? 'Done' : `${N(Math.min(have, q.need))} / ${N(q.need)}`)
  );
  if (small) d.append(el('small', 'nrsw-misssmall', small));
  return d;
}

export const questsUi = {
  /* the three missions of this run, on the pause and results screens */
  missionBox(id, open) {
    const box = $(id);
    box.textContent = '';
    for (const m of quests.active) if (!open || !quests.finished(m)) box.append(row(m, quests.progress(m), quests.finished(m)));
  },
  /* on the menu: today's streak challenge, and once it is done the mission closest to done */
  nextGoal() {
    if (state === 'menu') quests.begin();
    const box = $('nrsw-next'),
      m = [...quests.active]
        .filter((q) => !quests.finished(q))
        .sort((a, b) => quests.progress(b) / b.need - quests.progress(a) / a.need)[0];
    box.textContent = '';
    const t = streak.today,
      card = t.done ? m && row(m, quests.progress(m), false) : row({ ...t, pay: t.coins }, t.have, false);
    if (!card) return;
    const s = el('span', 'nrsw-streakrow'),
      f = icon('flame');
    f.dataset.lit = t.done;
    s.append(f, el('span', '', t.done ? `${many(streak.days, 'day', 'days')} in a row, next one tomorrow` : standing()), dots());
    card.append(s);
    box.append(card);
  },
  questSheet() {
    const box = $('nrsw-questlist');
    box.textContent = '';
    if (state === 'menu') quests.begin();
    $('nrsw-misscount').textContent = `${quests.total} of ${MISSIONS.length}`;
    const head = (t) => box.append(el('h3', 'nrsw-misshead', t));
    head('Daily streak');
    box.append(streakBox());
    head('Missions');
    for (const m of quests.active) box.append(row(m, quests.progress(m), quests.finished(m)));
    box.append(
      el(
        'p',
        'nrsw-souknote',
        quests.active.length
          ? 'Finish one and the next arrives with your next run.'
          : 'Every mission is finished. New daily and weekly ones keep coming.'
      )
    );
    const d = quests.today(),
      w = quests.week();
    head('Today');
    box.append(row(d, d.have, d.done, 'A new one every day'));
    head('This week');
    box.append(row(w, w.have, w.done, 'A new one every Monday'));
  }
};
