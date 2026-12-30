import { audio } from '../audio/audio.js';
import { $ } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { ARMS } from '../data/cobra.js';
import { cobra } from '../game/cobra.js';
import { G, state } from '../game/state.js';

/* What the runner has to know about the King Cobra, in good time and no longer than it takes to read:

     card    the first two times: the run stands still until he taps. The three powers, what each is for, what is coming
     note    after that, and close to the border: one line at the top while he runs on
     tray    three small signs under the distance: which of the powers he has */
const icon = (q) => `<svg viewBox="0 0 60 60" aria-hidden="true"><path d="${q.icon}"/></svg>`;
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
let made = false;

export const guide = {
  on: false, // the card is up and time stands still
  init() {
    $('nrkc-arms').innerHTML = ARMS.map(
      (q) => `<li class="nrkc-arm" style="color:${hex(q.col)}">${icon(q)}<span class="nrkc-armtext"><b>${q.name}</b>${q.tip}</span></li>`
    ).join('');
    $('nrkt-tray').innerHTML = ARMS.map(
      (q) =>
        `<span class="nrkt-arm" data-arm="${q.k}" data-have="false" style="color:${hex(q.col)}" title="${q.name}">${icon(q)}<i></i></span>`
    ).join('');
    $('nrkc-go').addEventListener('click', () => {
      audio.init();
      audio.play('tap');
      this.shut();
    });
    made = true;
  },
  reset() {
    this.shut(true);
    clearTimeout(this.nt);
    if (made) $('nrkn-note').dataset.on = 'false';
    this.tray();
  },
  shut(quiet) {
    if (!this.on) return;
    this.on = false;
    const e = $('nrkc-card');
    e.dataset.on = 'false';
    e.inert = true;
    document.body.dataset.guide = 'false';
    if (!quiet) {
      G.slow = 0.15;
      audio.duck(false);
    }
  },
  card(title, text, go) {
    this.on = true;
    const e = $('nrkc-card');
    $('nrkc-title').textContent = title;
    $('nrkc-text').textContent = text;
    $('nrkc-go').textContent = go;
    e.dataset.on = 'true';
    e.inert = false;
    document.body.dataset.guide = 'true';
    audio.duck(true);
    $('nrkc-go').focus({ preventScroll: true });
  },
  note(title, text, ms = 4600) {
    const e = $('nrkn-note');
    $('nrkn-title').textContent = title;
    $('nrkn-text').textContent = text;
    e.dataset.on = 'true';
    clearTimeout(this.nt);
    this.nt = setTimeout(() => (e.dataset.on = 'false'), ms);
  },
  hush() {
    clearTimeout(this.nt);
    $('nrkn-note').dataset.on = 'false';
  },
  /* what: '' only the powers, no danger (jinn are switched off) */
  tell(what) {
    if (!what) return;
    const have = ARMS.filter((q) => cobra.kit[q.k]).length,
      T = SAVE.taught;
    if (what === 'hunt') {
      audio.play('cb_omen');
      if ((T.cobraCard || 0) < 2) {
        T.cobraCard = (T.cobraCard || 0) + 1;
        persist();
        return this.card(
          'Next: the Deep Jungle',
          'The King Cobra rules it, and it attacks at once. Find these three powers on this road first. Without them the fight is much harder.',
          "I'm ready"
        );
      }
      return this.note('Deep Jungle ahead', 'Find the talwar, the shield and the wind');
    }
    if (what === 'asleep') {
      audio.play('cb_omen');
      if (!T.cobraSleep) {
        T.cobraSleep = 1;
        persist();
        return this.card(
          'Next: the Deep Jungle',
          'You beat the King Cobra once. Now it sleeps far away and lets you pass, as long as you are quiet. Dash, crashes and breaking things wake it. Take these with you, in case.',
          'Quiet, then'
        );
      }
      return this.note('Deep Jungle ahead', 'The King Cobra sleeps. Run quietly');
    }
    if (what === 'last')
      this.note(
        have === 3 ? 'You have all three' : `${have} of 3 powers`,
        have === 3 ? 'Be ready for the real danger' : have ? 'Be ready, this will be a hard fight' : 'No powers. This will be very hard',
        4200
      );
    if (what === 'near') this.note('Quiet now', 'The King Cobra sleeps in this jungle', 3600);
    if (what === 'quiet') this.note('It is far away, asleep', 'No Dash, no crashes, no sprints', 4600);
  },
  /* once a frame, from the HUD */
  tray(show) {
    if (!made) return;
    const e = $('nrkt-tray'),
      on = !!show && state === 'playing',
      K = cobra.kit,
      k = on ? 1 + K.talwar + K.aegis * 2 + K.wind * 8 : 0;
    if (this.was === k) return;
    this.was = k;
    e.dataset.on = on;
    for (const c of e.children) {
      const n = cobra.kit[c.dataset.arm];
      c.dataset.have = n > 0;
      c.lastElementChild.textContent = c.dataset.arm === 'aegis' && n > 0 ? n : '';
    }
  }
};
