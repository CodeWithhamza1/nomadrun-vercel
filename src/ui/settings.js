import { audio } from '../audio/audio.js';
import { $ } from '../core/helpers.js';
import { gfx } from '../core/quality.js';
import { SAVE, persist } from '../core/save.js';
import { motion } from '../input/motion.js';
import { pace, perf } from '../render/performance.js';
import { zone } from '../world/terrain.js';

export const settingsUi = {
  /* settings are described as data; each row writes straight to SAVE and re-applies */
  schema: [
    [
      'graphics',
      'preset',
      'Quality',
      'seg',
      [
        ['auto', 'Auto'],
        ['low', 'Low'],
        ['medium', 'Med'],
        ['high', 'High'],
        ['ultra', 'Ultra']
      ]
    ],
    ['graphics', 'res', 'Resolution', 'range', [40, 100, 5, 100, '%'], 1],
    [
      'graphics',
      'shadows',
      'Shadows',
      'seg',
      [
        [0, 'Off'],
        [1, 'Low'],
        [2, 'High'],
        [3, 'Max']
      ],
      1
    ],
    ['graphics', 'bloom', 'Glow', 'sw', 0, 1],
    ['graphics', 'rays', 'Sun rays and glare', 'sw', 0, 1],
    ['graphics', 'shafts', 'Light shafts and mist', 'sw', 0, 1],
    ['graphics', 'detail', 'Ground and rock detail', 'sw', 0, 1],
    ['graphics', 'reflect', 'Reflections', 'sw', 0, 1],
    ['graphics', 'grade', 'Film colour and grain', 'sw', 0, 1],
    ['graphics', 'blur', 'Speed blur', 'sw', 0, 1],
    ['graphics', 'aa', 'Smooth edges', 'sw', 0, 1],
    ['graphics', 'particles', 'Weather particles', 'range', [0, 150, 10, 100, '%'], 1],
    ['graphics', 'scenery', 'Amount of scenery', 'range', [20, 100, 5, 100, '%'], 1],
    ['graphics', 'view', 'View distance', 'range', [70, 130, 5, 100, '%'], 1],
    [
      'graphics',
      'fpsCap',
      'Frame limit',
      'seg',
      [
        [0, 'Auto'],
        [30, '30'],
        [60, '60'],
        [120, 'Max']
      ]
    ],
    ['graphics', 'showFps', 'Show frame rate (FPS)', 'sw'],
    [
      'controls',
      'tilt',
      'Steering',
      'seg',
      [
        [false, 'Swipe'],
        [true, 'Tilt']
      ]
    ],
    ['controls', 'tiltSens', 'Tilt sensitivity', 'range', [50, 220, 10, 100, '%']],
    ['controls', 'tiltDead', 'Ignore small tilts', 'range', [0, 8, 1, 1, '°']],
    ['controls', 'tiltInvert', 'Reverse tilt', 'sw'],
    ['controls', 'shakeSens', 'Shake sensitivity', 'range', [50, 200, 10, 100, '%']],
    ['controls', 'swipePx', 'Swipe length', 'range', [15, 70, 5, 1, ' px']],
    ['controls', 'lefty', 'Dash button on left', 'sw'],
    ['controls', 'vibrate', 'Vibration', 'sw'],
    ['sound', 'mute', 'Mute', 'sw'],
    ['sound', 'volume', 'Master volume', 'range', [0, 100, 5, 100, '%']],
    ['sound', 'musicVol', 'Music', 'range', [0, 100, 5, 100, '%']],
    ['sound', 'sfxVol', 'Effects', 'range', [0, 100, 5, 100, '%']],
    ['sound', 'natureVol', 'Nature and weather', 'range', [0, 100, 5, 100, '%']],
    ['sound', 'feetVol', 'Footsteps', 'range', [0, 100, 5, 100, '%']],
    ['game', 'focus', 'Simple screen (fewer buttons and numbers)', 'sw'],
    [
      'game',
      'difficulty',
      'Difficulty',
      'seg',
      [
        [0, 'Relaxed'],
        [1, 'Standard'],
        [2, 'Brutal']
      ]
    ],
    ['game', 'smart', 'Smart difficulty (follows your level and rank)', 'sw'],
    ['game', 'paceMul', 'Run speed', 'range', [50, 125, 5, 100, '%']],
    [
      'game',
      'jinn',
      'Enemy attacks (jinn, King Cobra)',
      'seg',
      [
        [0, 'Off'],
        [1, 'Easy'],
        [2, 'Normal'],
        [3, 'Hard']
      ]
    ],
    ['game', 'autoThrow', 'Throw dagger automatically', 'sw'],
    ['game', 'autoPower', 'Use powers the moment I find them', 'sw'],
    ['game', 'fov', 'Camera width', 'range', [-10, 20, 2, 1, '°']],
    ['game', 'shakeAmt', 'Camera shake', 'range', [0, 150, 10, 100, '%']],
    ['game', 'bars', 'Film bars', 'sw'],
    ['game', 'tips', 'Obstacle tips', 'sw']
  ],
  rows: {},
  buildSettings() {
    for (const [tab, key, label, type, opt, isGfx] of this.schema) {
      const row = document.createElement(type === 'seg' ? 'div' : 'label');
      row.className = 'nrsw-row nrsw-row-' + type;
      const name = document.createElement('span');
      name.textContent = label;
      name.id = 'nrsw-l-' + key;
      row.append(name);
      let show;
      const write = (v) => {
        if (isGfx && SAVE.preset !== 'custom') {
          Object.assign(SAVE, gfx());
          SAVE.preset = 'custom';
        }
        SAVE[key] = v;
        persist();
        this.changed(key);
      };
      const read = () => (isGfx ? gfx()[key] : SAVE[key]);
      if (type === 'sw') {
        const e = document.createElement('input');
        e.type = 'checkbox';
        e.className = 'nrsw-switch';
        e.id = 'nrsw-s-' + key;
        e.addEventListener('change', () => {
          audio.play('tap');
          write(e.checked);
        });
        row.append(e);
        show = () => {
          e.checked = read();
        };
      }
      if (type === 'range') {
        const [lo, hi, st, k, unit] = opt,
          w = document.createElement('span'),
          e = document.createElement('input'),
          o = document.createElement('output');
        w.className = 'nrsw-slide';
        e.type = 'range';
        e.id = 'nrsw-s-' + key;
        e.min = lo;
        e.max = hi;
        e.step = st;
        e.addEventListener('input', () => {
          o.textContent = e.value + unit;
          if (!isGfx) write(e.value / k);
        });
        e.addEventListener('change', () => {
          write(e.value / k);
          if (key === 'feetVol') audio.play('step', 1, { pan: 0.1, on: '' });
          else if (tab === 'sound') audio.play('chime', 3);
        });
        w.append(e, o);
        row.append(w);
        show = () => {
          e.value = Math.round(read() * k);
          o.textContent = e.value + unit;
        };
      }
      if (type === 'seg') {
        const g = document.createElement('div');
        g.className = 'nrsw-seg';
        g.setAttribute('role', 'group');
        g.setAttribute('aria-labelledby', name.id);
        const bs = opt.map(([v, t]) => {
          const b = document.createElement('button');
          b.textContent = t;
          b.dataset.key = key;
          b.dataset.val = v;
          b.addEventListener('click', () => {
            audio.play('tap');
            write(v);
          });
          g.append(b);
          return [b, v];
        });
        row.append(g);
        show = () => bs.forEach(([b, v]) => b.setAttribute('aria-pressed', read() === v));
      }
      this.rows[key] = show;
      $('nrsw-pane-' + tab).append(row);
    }
    this.syncSettings();
  },
  syncSettings() {
    for (const k in this.rows) this.rows[k]();
    document.body.dataset.lefty = SAVE.lefty;
    document.body.dataset.focus = SAVE.focus;
    $('nrsw-fps').hidden = !SAVE.showFps;
  },
  changed(key) {
    if (key === 'focus') {
      zone.run = zone.key = '';
      perf.apply();
      if (SAVE.focus) document.body.classList.remove('nrsw-cine');
    }
    if (['volume', 'musicVol', 'sfxVol', 'natureVol', 'mute'].includes(key)) {
      audio.init();
      audio.setVolume();
    }
    if (key === 'tilt') {
      if (SAVE.tilt && motion.status !== 'on') {
        SAVE.tilt = false;
        motion.enable(true);
      } else if (SAVE.tilt) this.calibrateNow();
      this.motion();
    }
    if (key === 'preset' || key === 'fpsCap') {
      SAVE.autoLevel = 0;
      SAVE.autoDiv = 0;
      pace.div = 1;
      perf.ceil = 1;
      perf.scaleTo(1);
      perf.reset();
      persist();
    }
    if (key === 'preset' || this.schema.find((r) => r[1] === key)[5]) perf.apply();
    this.syncSettings();
  },
  tab(n) {
    for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === n);
    for (const e of document.querySelectorAll('[data-pane]')) e.hidden = e.dataset.pane !== n;
    $('nrsw-panes').scrollTop = 0;
  },
  calibrateNow() {
    if (!motion.live) return;
    SAVE.neutral = motion.angle;
    persist();
    $('nrsw-calib').textContent = 'Centre saved';
    setTimeout(() => ($('nrsw-calib').textContent = 'Set current angle as centre'), 1400);
  },
  motion() {
    const st = motion.status,
      note = {
        off: '',
        waiting: 'Looking for a motion sensor. Allow access if your phone asks.',
        on: '',
        denied:
          'Your browser refused motion access. Allow "Motion sensors" for this site in the browser settings, then reload. On iPhone, close the tab and open it again to be asked.',
        framed:
          'This preview window blocks motion sensors. Open the game from its own https:// address in Chrome or Safari and tilt will work.',
        insecure: 'Browsers only share motion sensors over https://. Open the game from an https:// address.',
        none: 'No motion sensor answered. Swipes and the dash button still work.'
      }[st];
    for (const b of document.querySelectorAll('[data-motion]')) {
      b.textContent =
        st === 'on' ? (SAVE.tilt ? 'Steering: tilt' : 'Steering: swipe') : st === 'waiting' ? 'Checking sensors' : 'Tilt to steer';
      b.disabled = st === 'waiting';
      if (b.closest('.nrsw-setbox')) b.hidden = st === 'on';
    }
    for (const n of document.querySelectorAll('[data-motionnote]')) n.textContent = note;
    $('nrsw-calib').disabled = !motion.live;
    document.body.dataset.tilt = st === 'on' && SAVE.tilt;
    for (const e of document.querySelectorAll('[data-meter]')) e.hidden = st !== 'on';
  }
};
