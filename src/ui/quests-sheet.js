import { $ } from '../core/helpers.js';
import { MISSIONS } from '../data/missions.js';
import { quests } from '../game/quests.js';
import { state } from '../game/state.js';

const N = (n) => Math.floor(n).toLocaleString('en');
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
/* one challenge: what to do, what it pays, how far along */
function row(q, have, done, small) {
  const d = el('div', 'nrsw-miss'),
    k = done ? 1 : Math.min(1, have / q.need),
    line = el('span', 'nrsw-missline'),
    fill = el('i', '');
  d.dataset.done = done;
  fill.style.transform = `scaleX(${k.toFixed(3)})`;
  line.append(fill);
  d.append(
    el('b', 'nrsw-misstext', q.text),
    el('span', 'nrsw-misspay nrsw-coin', '+' + q.pay),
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
  /* the mission closest to done, on the menu */
  nextGoal() {
    if (state === 'menu') quests.begin();
    const box = $('nrsw-next'),
      m = [...quests.active]
        .filter((q) => !quests.finished(q))
        .sort((a, b) => quests.progress(b) / b.need - quests.progress(a) / a.need)[0];
    box.textContent = '';
    if (m) box.append(row(m, quests.progress(m), false));
  },
  questSheet() {
    const box = $('nrsw-questlist');
    box.textContent = '';
    if (state === 'menu') quests.begin();
    $('nrsw-misscount').textContent = `${quests.total} of ${MISSIONS.length}`;
    const head = (t) => box.append(el('h3', 'nrsw-misshead', t));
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
    box.append(
      row(
        d,
        d.have,
        d.done,
        d.streak
          ? `${d.streak} ${d.streak === 1 ? 'day' : 'days'} in a row. Each day pays 8 more, up to 7`
          : 'Finish one every day and each pays 8 more, up to 7'
      )
    );
    head('This week');
    box.append(row(w, w.have, w.done, 'A new one every Monday'));
  }
};
