import { REDUCED } from '../core/device.js';
import { $, clamp } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { BIOMES, SEA } from '../data/biomes.js';
import { hoard } from '../game/hoard.js';
import { warden } from '../game/jinn.js';
import { revive } from '../game/powerups.js';
import { quests } from '../game/quests.js';
import { G } from '../game/state.js';
import { profile } from '../player/profile.js';
import { biome } from '../world/look.js';

const N = (n) => Math.floor(n).toLocaleString('en');

export const resultsUi = {
  results() {
    const c = {
      low: 'You tripped',
      over: 'You hit a low bar',
      block: 'You ran straight into it',
      geyser: 'Caught by a geyser',
      topple: 'Flattened by a pillar',
      slider: 'You ran into a slider',
      boulder: 'Rolled over by a boulder',
      drop: [
        'Hit by a falling rock',
        'Hit by a falling pod',
        'Hit by falling ice',
        'Hit by a lava bomb',
        'Hit by falling masonry',
        'Hit by a falling crystal',
        'Hit by a falling rock',
        'Hit by a falling anchor',
        'Hit by a falling rock',
        'Hit by a falling rock',
        'Hit by a falling rock',
        'Hit by a snowball'
      ][biome],
      beam: 'Cut by a crystal beam',
      snap: 'Bitten by a snapper',
      pit: 'You fell into a gap',
      spire: 'You flew into a spire',
      spike: 'Caught by spikes',
      log: 'Flattened by a log',
      guard: 'Stopped by a stone guard',
      press: 'Crushed by a closing wall',
      rotor: 'Caught by spinning blades',
      tentacle: 'Struck by the kraken'
    };
    if (biome === SEA) c.geyser = 'Caught by a water jet';
    if (biome === 6) c.geyser = 'Struck by lightning';
    if (biome === 4 || biome === 2) c.geyser = 'Caught by a water jet';
    $('nrsw-cause').textContent = c[G.cause];
    $('nrsw-newbest').hidden = !G.newBest;
    const r = {
      'nrsw-r-dist': N(G.run),
      'nrsw-r-score': Math.floor(G.score).toLocaleString('en'),
      'nrsw-r-best': SAVE.best.toLocaleString('en'),
      'nrsw-r-level': G.level,
      'nrsw-r-goals': G.goals,
      'nrsw-r-coins': '+' + G.coins.toLocaleString('en'),
      'nrsw-r-foe': warden.banished,
      'nrsw-r-dash': G.dashes,
      'nrsw-r-biome': BIOMES[biome].name,
      'nrsw-r-relic': G.relics,
      'nrsw-r-gem': G.gems
    };
    for (const k in r) $(k).textContent = r[k];
    /* the distance counts itself out */
    if (!REDUCED) {
      const e = $('nrsw-r-dist'),
        end = Math.floor(G.run),
        t0 = performance.now(),
        tick = (t) => {
          const k = clamp((t - t0) / 900, 0, 1);
          e.textContent = N(Math.round(end * (1 - Math.pow(1 - k, 3))));
          if (k < 1) requestAnimationFrame(tick);
        };
      requestAnimationFrame(tick);
    }
    /* what was finished since the last time this card was up, each reward once */
    {
      const e = $('nrsw-badge'),
        won = [...quests.done, ...profile.fresh];
      e.hidden = !won.length;
      e.textContent = '';
      for (const [n, c] of won) {
        const row = document.createElement('span'),
          pay = document.createElement('b');
        row.textContent = n;
        pay.textContent = '+' + N(c);
        pay.className = 'nrsw-coin';
        row.append(pay);
        e.append(row);
      }
      quests.done = [];
      profile.fresh = [];
      this.missionBox('nrsw-overmiss', true);
    }
    for (const k of ['goals', 'foe', 'dash', 'relic', 'gem']) {
      const e = $('nrsw-r-' + k),
        z = !+e.textContent;
      e.hidden = e.previousElementSibling.hidden = z;
    }
    {
      const c = revive.cost,
        ok = hoard.gems >= c,
        many = (n) => `${N(n)} ${n === 1 ? 'diamond' : 'diamonds'}`,
        b = $('nrsw-revive');
      b.disabled = !ok;
      b.innerHTML = '<span>Continue</span>';
      b.append(Object.assign(document.createElement('span'), { className: 'nrsw-gem', textContent: c ? N(c) : 'Free' }));
      $('nrsw-revnote').textContent = ok
        ? `You have ${many(hoard.gems)}`
        : `You need ${N(c - hoard.gems)} more. Look in the forests, lava and crystal lands`;
      $('nrsw-retry').classList.toggle('nrsw-btn-main', !ok);
      b.classList.toggle('nrsw-btn-main', ok);
    }
    const e = document.querySelector('[data-screen="gameover"]');
    e.classList.add('nrsw-on');
    e.inert = false;
  }
};
