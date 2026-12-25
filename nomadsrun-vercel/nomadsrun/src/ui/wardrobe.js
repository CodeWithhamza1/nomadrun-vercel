import { cloud } from '../player/cloud.js';
import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { RELIC_COST } from '../core/constants.js';
import { $ } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { BIOMES } from '../data/biomes.js';
import { SKINS } from '../data/cloaks.js';
import { HEROES, OUTFITS } from '../data/heroes.js';
import { profile } from '../player/profile.js';
import { stage } from '../render/stage.js';
import { cloakTexture } from '../render/textures.js';

export const wardrobeUi = {
  /* wardrobe: heroes, cloaks, outfits; the menu runner is the live preview */
  wear: 'heroes',
  wardrobe() {
    const W = {
        heroes: { list: HEROES, own: 'heroes', cur: 'hero' },
        cloaks: { list: SKINS, own: 'unlocked', cur: 'skin' },
        outfits: { list: OUTFITS, own: 'outfits', cur: 'outfit' }
      }[this.wear],
      box = $('nrsw-cloaklist'),
      top = box.parentElement.scrollTop;
    box.textContent = '';
    $('nrsw-purse').textContent = SAVE.coins.toLocaleString('en');
    for (const b of document.querySelectorAll('[data-wear]')) b.setAttribute('aria-pressed', b.dataset.wear === this.wear);
    stage.viewBack = this.wear === 'cloaks' ? 1 : 0;
    const hex = (n) => '#' + new THREE.Color(n).getHexString();
    W.list.forEach((k, i) => {
      const own = SAVE[W.own].includes(i),
        worn = SAVE[W.cur] === i,
        sh = this.wear === 'cloaks' && k.shard >= 0,
        have = sh ? SAVE.shards[k.shard] : SAVE.coins,
        price = sh ? RELIC_COST : k.cost || 0,
        unit = sh ? BIOMES[k.shard].shard.toLowerCase() + 's' : 'coins',
        b = document.createElement('button'),
        sw = document.createElement('span'),
        t = document.createElement('span'),
        d = document.createElement('span');
      b.className = 'nrsw-cloak';
      b.dataset.worn = worn;
      sw.className = 'nrsw-swatch';
      t.className = 'nrsw-cloakname';
      d.className = 'nrsw-cloakcost';
      const f = k.fit || HEROES[SAVE.hero].fit;
      if (this.wear === 'cloaks') {
        const c = cloakTexture(k);
        sw.style.background = `url(${c.image.toDataURL('image/jpeg', 0.7)}) center/100% 100%`;
        c.dispose();
      } else sw.style.background = `linear-gradient(${hex(f[1])} 24%, ${hex(f[0])} 24% 58%, ${hex(f[3])} 58% 68%, ${hex(f[2])} 68%)`;
      t.textContent = k.role ? `${k.name}, ${k.role}` : k.name;
      const st = worn
        ? this.wear === 'heroes'
          ? 'Running now'
          : 'Wearing'
        : own
          ? this.wear === 'heroes'
            ? 'Choose'
            : 'Wear'
          : have >= price
            ? `Unlock for ${price} ${unit}`
            : `${price} ${unit}, you have ${have}`;
      d.textContent = st;
      if (k.power) {
        const q = document.createElement('span');
        q.className = 'nrsw-power';
        q.textContent = k.power;
        b.append(sw, t, q, d);
        b.classList.add('nrsw-herorow');
      } else b.append(sw, t, d);
      b.disabled = !own && have < price;
      b.addEventListener('click', () => {
        if (!own) {
          if (sh) SAVE.shards[k.shard] -= price;
          else {
            SAVE.coins -= price;
            profile.data.stats.spent += price;
          }
          SAVE[W.own].push(i);
          profile.award();
          profile.save();
          audio.play('relic');
        } else audio.play('tap');
        SAVE[W.cur] = i;
        persist();
        cloud.soon(2000);
        stage.nomad.dress(SAVE.skin);
        stage.nomad.become(SAVE.hero, SAVE.outfit);
        this.wardrobe();
      });
      box.append(b);
    });
    box.parentElement.scrollTop = top;
  }
};
