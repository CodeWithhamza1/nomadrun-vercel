import * as THREE from 'three';
import { $ } from '../core/helpers.js';
import { JINN } from '../data/jinn.js';

export const codexUi = {
  codex() {
    const box = $('nrsw-jinnlist');
    box.textContent = '';
    for (const j of JINN) {
      const d = document.createElement('article'),
        h = document.createElement('h3'),
        a = document.createElement('span'),
        q = document.createElement('p'),
        r = document.createElement('p');
      d.className = 'nrsw-jinn';
      d.style.borderColor = '#' + new THREE.Color(j.hot).getHexString();
      h.textContent = j.name + ' ';
      a.textContent = j.ar;
      a.lang = 'ar';
      h.append(a);
      q.textContent = j.about;
      r.textContent = j.ref;
      r.className = 'nrsw-jinnref';
      d.append(h, q, r);
      box.append(d);
    }
  }
};
