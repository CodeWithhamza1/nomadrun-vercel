import { $ } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { BIOMES, SEA } from '../data/biomes.js';
import { warden } from '../game/jinn.js';
import { revive } from '../game/powerups.js';
import { quests } from '../game/quests.js';
import { G } from '../game/state.js';
import { profile } from '../player/profile.js';
import { biome } from '../world/look.js';

export const resultsUi = {
  results() {
    const c = {
      storm: 'The storm caught you',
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
        'Hit by a falling anchor'
      ][biome],
      beam: 'Cut by a crystal beam',
      snap: 'Bitten by a snapper',
      pit: 'You fell into a gap',
      spire: 'You flew into a spire',
      spike: 'Caught by spikes',
      log: 'Flattened by a log',
      press: 'Crushed by a closing wall',
      rotor: 'Caught by spinning blades',
      serpent: 'Struck by a sand serpent',
      tentacle: 'Struck by the kraken'
    };
    if (biome === SEA) {
      c.serpent = 'Struck by the Tinnin';
      c.geyser = 'Caught by a water jet';
    }
    if (biome === 6) c.geyser = 'Struck by lightning';
    if (biome === 4 || biome === 2) c.geyser = 'Caught by a water jet';
    $('nrsw-cause').textContent = c[G.cause];
    $('nrsw-newbest').hidden = !G.newBest;
    const r = {
      'nrsw-r-dist': Math.floor(G.run).toLocaleString('en') + ' m',
      'nrsw-r-score': Math.floor(G.score).toLocaleString('en'),
      'nrsw-r-best': SAVE.best.toLocaleString('en'),
      'nrsw-r-level': G.level,
      'nrsw-r-goals': G.goals,
      'nrsw-r-coins': '+' + G.coins.toLocaleString('en'),
      'nrsw-r-foe': warden.banished,
      'nrsw-r-dash': G.dashes,
      'nrsw-r-biome': BIOMES[biome].name,
      'nrsw-r-relic': G.relics
    };
    for (const k in r) $(k).textContent = r[k];
    {
      const f = profile.fresh,
        e = $('nrsw-badge');
      e.hidden = !f.length;
      e.textContent = f.map(([n, c]) => `${n}  +${c} coins`).join('\n');
    }
    {
      const e = $('nrsw-questdone');
      e.hidden = !quests.done.length;
      e.textContent = quests.done.map(([n, c]) => `${n}  +${c} coins`).join('\n');
      this.missionBox('nrsw-overmiss');
    }
    for (const k of ['goals', 'foe', 'dash', 'relic']) {
      const e = $('nrsw-r-' + k),
        z = !+e.textContent;
      e.hidden = e.previousElementSibling.hidden = z;
    }
    {
      const c = revive.cost,
        ok = SAVE.coins >= c,
        b = $('nrsw-revive');
      b.disabled = !ok;
      b.textContent = `Continue for ${c} coins`;
      $('nrsw-revnote').textContent = ok
        ? `You have ${SAVE.coins.toLocaleString('en')} coins`
        : `You have ${SAVE.coins.toLocaleString('en')} coins. ${c - SAVE.coins} more needed`;
      $('nrsw-retry').classList.toggle('nrsw-btn-main', !ok);
      b.classList.toggle('nrsw-btn-main', ok);
    }
    const e = document.querySelector('[data-screen="gameover"]');
    e.classList.add('nrsw-on');
    e.inert = false;
  }
};
