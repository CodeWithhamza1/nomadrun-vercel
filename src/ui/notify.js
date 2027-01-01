import { audio } from '../audio/audio.js';
import { $ } from '../core/helpers.js';
import { installed } from '../core/device.js';
import { profile } from '../player/profile.js';
import { push } from '../pwa/push.js';
import { idle } from './install.js';
import { purchase } from './purchase.js';
import { ui } from './ui.js';

/* Offers notifications to players who have installed the game, and holds the two switches for them in the settings. */
const WORDS = {
  denied: 'Notifications are blocked. Allow them for this game in the settings of your phone or browser.',
  failed: 'This browser could not turn notifications on.',
  offline: 'No connection. Try again when you are online.'
};
const AGAIN = 6 * 864e5,
  KINDS = ['reminders', 'events'];

const draw = () => {
  for (const k of KINDS) {
    const e = $('nrnt-' + k);
    e.checked = push.on && push[k];
    e.disabled = push.busy;
  }
  $('nrnt-note').textContent = WORDS[push.problem] || (push.on ? 'One a day at most, never at night.' : '');
};
const offer = () => {
  push.asked = Date.now();
  push.asks++;
  push.store();
  purchase.tell({
    title: 'Turn on notifications?',
    text:
      'A reminder when you have not run for a while' +
      (push.land === 'PK' ? ', and a greeting on Eid, 14 August and other festivals' : '') +
      '. One a day at most, never at night.',
    yes: [
      'Turn on',
      async () => {
        if (await push.turnOn()) ui.toast('Notifications are on', 'relic');
        else if (WORDS[push.problem]) ui.toast(WORDS[push.problem]);
      }
    ],
    no: 'Not now'
  });
};
export const notify = {
  init() {
    if (!push.possible) return;
    push.change = draw;
    push.start();
    for (const k of KINDS)
      $('nrnt-' + k).addEventListener('change', (e) => {
        audio.play('tap');
        push.want(k, e.target.checked).then(draw);
      });
    draw();
    push.key().then((key) => ($('nrnt-box').hidden = !key));
    /* only in an installed game, after a first finished run, on a quiet menu, and twice at most */
    const wait = setInterval(async () => {
      if (!installed() || push.on || push.allowed === 'denied' || push.asks > 1 || Date.now() - push.asked < AGAIN) return;
      if (!idle() || purchase.now || !profile.data.stats.runs || !(await push.key())) return;
      if (idle() && !purchase.now) offer();
      if (push.asks > 1) clearInterval(wait);
    }, 3000);
  }
};
