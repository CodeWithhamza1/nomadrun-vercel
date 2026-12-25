import { go, state } from '../game/state.js';
import { ui } from './ui.js';

/* The phone's Back button steps out of what is open (a sheet, a run, the results) instead of leaving the game.
   One spare history entry stands guard and is only ever used up by the player, so the page can never leave by itself. */
let armed = false;
export const back = {
  sync() {
    if (armed || (!ui.sheet && state === 'menu')) return;
    armed = true;
    history.pushState({ nrsw: 1 }, '');
  },
  init() {
    addEventListener('popstate', () => {
      if (!armed) return;
      armed = false;
      if (ui.sheet) ui.closeSheet();
      else if (state === 'playing') go('paused');
      else if (state === 'paused' || state === 'gameover') go('menu');
      this.sync();
    });
  }
};
