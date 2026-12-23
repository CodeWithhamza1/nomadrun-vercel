import { audio } from '../audio/audio.js';
import { $ } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { charm } from '../game/charm.js';
import { revive } from '../game/powerups.js';
import { act } from '../game/rules.js';
import { go, start, state } from '../game/state.js';
import { motion } from '../input/motion.js';
import { cloud } from '../player/cloud.js';
import { profile } from '../player/profile.js';
import { stage } from '../render/stage.js';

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
    this.initProfile();
    this.initAccount();
    this.initRanks();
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
    if (s === 'calibrating') this.cine(2.3);
    if (s === 'gameover') this.cine(60);
    else if (s === 'menu') this.cine(0);
  },
  menuLine() {
    $('nrsw-wallet').textContent = SAVE.coins.toLocaleString('en') + ' coins';
    $('nrsw-hello').textContent = profile.data.player.name;
    $('nrsw-best').textContent = SAVE.best
      ? 'Best ' + SAVE.best.toLocaleString('en') + ' · ' + SAVE.bestDist.toLocaleString('en') + ' m'
      : '';
  },
  openSheet(n) {
    this.closeSheet();
    document.body.dataset.sheet = n;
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
    if (n === 'profile') {
      this.sheet.dataset.preview = state === 'menu';
      stage.viewBack = 0;
      this.profile();
    }
  },
  closeSheet() {
    stage.viewBack = -1;
    document.body.dataset.sheet = '';
    if (!this.sheet) return;
    this.sheet.classList.remove('nrsw-on');
    this.sheet.inert = true;
    this.sheet = null;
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
