import { go, state } from '../game/state.js';
import { $ } from '../core/helpers.js';
import { audio } from '../audio/audio.js';
import { profile } from '../player/profile.js';
import { SAVE } from '../core/save.js';
import { purchase } from './purchase.js';
import { reward } from './reward.js';
import { guide } from './guide.js';
import { ui } from './ui.js';
import { mode } from '../race/mode.js';
import { race } from '../race/race.js';

/* The phone's Back button never throws the player out of the game. In a run it pauses, on a sheet it closes the sheet, and
   from the pause card or the menu it asks first.

   A page only hears Back while there is an entry of its own in the history to go back to, and browsers skip entries that
   were added without the player having touched the page since the last Back. So a few are kept in store, and every touch
   tops the store up again. */
const STORE = 4;
const depth = () => (history.state && history.state.nrsw) || 0;
const TEXT = {
  menu: () => [
    'Leaving so soon?',
    SAVE.best
      ? `${profile.data.player.name}, the road will wait. Your ${SAVE.coins.toLocaleString('en')} coins and all progress are saved.`
      : 'The road will wait. All progress is saved.',
    'Stay',
    'Leave the game'
  ],
  run: () => ['End this run?', 'Coins you have picked up are yours to keep, but this run stops here.', 'Keep running', 'End run'],
  room: () => ['Leave the room?', 'The others stay. With the code you can come back.', 'Stay', 'Leave the room'],
  race: () => ['Leave the race?', 'The others keep running. You get no points for this race.', 'Keep running', 'Leave the race']
};
let leaving = false,
  free = null;
const ready = () => window.top === window;
function fill() {
  if (!ready() || leaving) return;
  if (free) {
    free.onclose = null;
    free.destroy();
    free = null;
  }
  for (let d = depth(); d < STORE; d++) history.pushState({ nrsw: d + 1 }, '');
}
/* without a touch the history can not be used, but newer browsers hand out one press of Back directly */
function arm() {
  if (depth() || free || leaving) return;
  try {
    free = new CloseWatcher();
    free.onclose = () => {
      free = null;
      back.step();
    };
  } catch {
    free = null;
  }
}
export const back = {
  open: '',
  ask(kind) {
    this.open = kind;
    const [title, text, stay, leave] = TEXT[kind]();
    $('nrsw-exittitle').textContent = title;
    $('nrsw-exittext').textContent = text;
    $('nrsw-stay').textContent = stay;
    $('nrsw-leave').textContent = leave;
    $('nrsw-leave').hidden = false;
    const e = $('nrsw-exit');
    e.inert = false;
    e.classList.add('nrsw-on');
    $('nrsw-stay').focus({ preventScroll: true });
    audio.play('tap');
  },
  shut() {
    this.open = '';
    const e = $('nrsw-exit');
    e.classList.remove('nrsw-on');
    e.inert = true;
  },
  /* one press of Back */
  step() {
    if (this.open) this.shut();
    else if (guide.on && state === 'playing') guide.shut();
    else if (purchase.shut()) return;
    else if (reward.back()) return;
    else if (ui.sheet) ui.closeSheet();
    else if (mode.on && race.phase === 'done') ui.leaveRoom();
    else if (mode.on) mode.go('paused');
    else if (state === 'playing') go('paused');
    else if (state === 'paused') this.ask('run');
    else if (state === 'gameover' || state === 'calibrating') go('menu');
    else if (state === 'menu') this.ask('menu');
  },
  leave() {
    if (this.open === 'room') {
      this.shut();
      ui.leaveRoom();
      return;
    }
    if (this.open === 'race') {
      this.shut();
      mode.quit();
      return;
    }
    if (this.open === 'run') {
      this.shut();
      go('menu');
      return;
    }
    /* out through the front of our own entries. An installed app has nothing before it, and a page may not close itself there */
    leaving = true;
    history.go(-depth() - 1);
    setTimeout(() => {
      window.close();
      $('nrsw-exittitle').textContent = 'Safe travels';
      $('nrsw-exittext').textContent = 'Everything is saved. Press Back once more to close the game.';
      $('nrsw-leave').hidden = true;
    }, 450);
  },
  sync() {},
  init() {
    $('nrsw-stay').addEventListener('click', () => {
      audio.play('tap');
      const run = this.open === 'run' && !leaving;
      leaving = false;
      this.shut();
      fill();
      if (run) go('playing');
    });
    $('nrsw-leave').addEventListener('click', () => this.leave());
    if (!ready()) return;
    let was = depth();
    addEventListener('popstate', () => {
      const now = depth(),
        backwards = now < was;
      was = now;
      if (!leaving && backwards) this.step();
      arm();
    });
    for (const t of ['pointerup', 'keyup'])
      addEventListener(
        t,
        () => {
          fill();
          was = depth();
        },
        true
      );
    arm();
  }
};
