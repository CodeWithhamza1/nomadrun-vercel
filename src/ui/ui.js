import { audio } from '../audio/audio.js';
import { $, clamp } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { charm } from '../game/charm.js';
import { hoard } from '../game/hoard.js';
import { revive } from '../game/powerups.js';
import { act } from '../game/rules.js';
import { satchel } from '../game/satchel.js';
import { BIOMES } from '../data/biomes.js';
import { G, go, start, state } from '../game/state.js';
import { motion } from '../input/motion.js';
import { cloud } from '../player/cloud.js';
import { CHESTS } from '../data/rewards.js';
import { trove } from '../player/trove.js';
import { purchase } from './purchase.js';
import { reward } from './reward.js';
import { profile } from '../player/profile.js';
import { fit } from '../render/camera.js';
import { stage } from '../render/stage.js';
import { back } from './back.js';
import { guide } from './guide.js';

export const ui = {
  sheet: null,
  cache: {},
  init() {
    const tap = (id, f) =>
      $(id).addEventListener('click', () => {
        audio.init();
        audio.play('tap');
        f();
      });
    tap('nrsw-play', start);
    tap('nrsw-resume', () => go('playing'));
    tap('nrsw-restart', () => go('calibrating'));
    tap('nrsw-quit', () => go('menu'));
    tap('nrsw-revive', () => revive.use());
    tap('nrsw-retry', () => go('calibrating'));
    tap('nrsw-home', () => go('menu'));
    tap('nrsw-pausebtn', () => go('paused'));
    for (const b of document.querySelectorAll('[data-sheet]'))
      b.addEventListener('click', () => {
        audio.init();
        audio.play('tap');
        this.openSheet(b.dataset.sheet);
      });
    for (const b of document.querySelectorAll('[data-close]'))
      b.addEventListener('click', () => {
        audio.play('tap');
        this.closeSheet();
      });
    for (const b of document.querySelectorAll('[data-motion]'))
      b.addEventListener('click', () => {
        audio.init();
        audio.play('tap');
        if (motion.status === 'on') {
          SAVE.tilt = !SAVE.tilt;
          persist();
          this.syncSettings();
          this.motion();
        } else motion.enable(true);
      });
    $('nrsw-throw').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      act.toss();
    });
    $('nrsw-dash').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      act.dash();
    });
    $('nrsw-charm').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      charm.use();
    });
    /* click, not press: a swipe that happens to start on a pocket is still a swipe */
    for (const b of document.querySelectorAll('[data-slot]'))
      b.addEventListener('click', () => (b.dataset.slot === 'hand' ? satchel.useHand() : satchel.use(+b.dataset.slot)));
    for (const b of document.querySelectorAll('[data-page]'))
      b.addEventListener('click', () => {
        audio.play('tap');
        this.page = b.dataset.page;
        this.codex();
      });
    for (const b of document.querySelectorAll('[data-stall]'))
      b.addEventListener('click', () => {
        audio.play('tap');
        this.stall = b.dataset.stall;
        this.souk();
      });
    $('nrsw-calib').addEventListener('click', () => {
      audio.play('tap');
      this.calibrateNow();
    });
    for (const b of document.querySelectorAll('[data-wear]'))
      b.addEventListener('click', () => {
        audio.play('tap');
        this.wear = b.dataset.wear;
        this.wardrobe();
      });
    for (const b of document.querySelectorAll('[data-card]'))
      b.addEventListener('click', () => {
        audio.play('tap');
        this.card = b.dataset.card;
        this.profile();
      });
    /* a tap beside a sheet closes it */
    for (const e of document.querySelectorAll('.nrsw-sheet'))
      e.addEventListener('click', (v) => {
        if (v.target === e) this.closeSheet();
      });
    back.init();
    guide.init();
    reward.init();
    purchase.init();
    this.initProfile();
    this.initAccount();
    this.initRanks();
    this.initRace();
    for (const b of document.querySelectorAll('[data-tab]'))
      b.addEventListener('click', () => {
        audio.play('tap');
        this.tab(b.dataset.tab);
      });
    this.buildSettings();
    this.tab('graphics');
    this.motion();
    this.show('menu');
  },
  show(s) {
    document.body.dataset.state = s;
    for (const e of document.querySelectorAll('[data-screen]')) {
      const on = e.dataset.screen.split(' ').includes(s) && s !== 'gameover';
      e.classList.toggle('nrsw-on', on);
      e.inert = !on;
    }
    if (s === 'menu') {
      this.menuLine();
      cloud.atMenu();
    }
    if (s !== 'playing') {
      this.hint('');
    }
    if (s === 'paused') this.missionBox('nrsw-pausemiss');
    /* the film bars belong to the fall and to the start of a run. Any other state gets the whole screen back at once */
    if (s === 'calibrating') this.cine(2.3);
    else if (s === 'gameover')
      this.cine(1.1); // only while he falls: the results get the whole screen
    else this.cine(0);
    fit();
    back.sync();
  },
  menuLine() {
    const r = profile.rank;
    $('nrsw-wallet').textContent = SAVE.coins.toLocaleString('en');
    $('nrsw-gems').textContent = hoard.gems.toLocaleString('en');
    $('nrsw-hello').textContent = profile.data.player.name;
    $('nrsw-chiprank').textContent = r.n;
    $('nrsw-chiptitle').textContent = r.title;
    $('nrsw-chipxp').style.strokeDashoffset = (119.4 * (1 - clamp(r.k, 0, 1))).toFixed(1);
    $('nrsw-from').textContent = BIOMES[G.order[0]].name;
    $('nrsw-best').textContent = SAVE.best ? `Best ${SAVE.bestDist.toLocaleString('en')} m\n${SAVE.best.toLocaleString('en')} points` : '';
    $('nrsw-moves').hidden = SAVE.best > 0;
    /* a chest that was not opened: the game was closed on the results card */
    $('nrsw-chestchip').hidden = !trove.count;
    $('nrsw-chipchest').textContent = CHESTS[trove.grade].name;
    this.nextGoal();
  },
  openSheet(n) {
    this.closeSheet(true);
    document.body.dataset.sheet = n;
    audio.play('open');
    this.sheet = $('nrsw-sheet-' + n);
    this.sheet.classList.add('nrsw-on');
    this.sheet.inert = false;
    if (n === 'cloaks') {
      this.sheet.dataset.preview = state === 'menu';
      this.wardrobe();
    }
    if (n === 'jinn') this.codex();
    if (n === 'quests') this.questSheet();
    if (n === 'souk') this.souk();
    if (n === 'account') this.openAccount();
    if (n === 'ranks') this.openRanks();
    if (n === 'race') this.openRace();
    if (n === 'profile') {
      this.sheet.dataset.preview = state === 'menu';
      stage.viewBack = 0;
      this.profile();
    }
    back.sync();
  },
  closeSheet(swap) {
    if (!swap && this.sheet && this.sheet.id === 'nrsw-sheet-race' && this.holdRoom()) return;
    purchase.shut();
    stage.viewBack = -1;
    document.body.dataset.sheet = '';
    if (!this.sheet) return;
    /* the account that was played with is gone: start the page anew as a guest */
    if (this.acct.gone) return location.reload();
    this.sheet.classList.remove('nrsw-on');
    this.sheet.inert = true;
    this.sheet = null;
    if (!swap) {
      audio.play('close');
      if (state === 'menu') this.menuLine();
      back.sync();
    }
  },
  wipe() {
    const e = $('nrsw-wipe');
    e.classList.remove('nrsw-pop');
    void e.offsetWidth;
    e.classList.add('nrsw-pop');
  },
  flash() {
    const e = $('nrsw-flash');
    e.classList.remove('nrsw-pop');
    void e.offsetWidth;
    e.classList.add('nrsw-pop');
  },
  set(id, v) {
    if (this.cache[id] !== v) {
      this.cache[id] = v;
      $(id).textContent = v;
    }
  },
  css(id, prop, v) {
    const k = id + prop;
    if (this.cache[k] !== v) {
      this.cache[k] = v;
      $(id).style[prop] = v;
    }
  }
};
