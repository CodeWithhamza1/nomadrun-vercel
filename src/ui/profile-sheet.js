import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { $, clamp } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { BIOMES, LANDS } from '../data/biomes.js';
import { HEROES } from '../data/heroes.js';
import { COBRA } from '../data/cobra.js';
import { TITANS } from '../data/titans.js';
import { JINN } from '../data/jinn.js';
import { powerOf } from '../data/powers.js';
import { TITLES } from '../data/rewards.js';
import { fillCountries } from '../data/countries.js';
import { cloud } from '../player/cloud.js';
import { BADGES, clean, profile } from '../player/profile.js';
import { _white } from '../render/stage.js';

export const profileUi = {
  /* profile sheet */
  card: 'about',
  initProfile() {
    const name = $('nrsw-pname');
    const land = $('nrsw-pland');
    fillCountries(land);
    const save = async () => {
      const player = profile.data.player;
      const next = clean(name.value, 16) || 'Nomad';
      if (next === player.name && land.value === player.country) return;
      if (cloud.signedIn) {
        /* names are unique online, so the server has the last word */
        try {
          await cloud.rename(next, land.value);
          this.note('Name saved');
        } catch (e) {
          this.note(
            {
              taken: 'That name is taken',
              blocked: 'That name can not be used',
              bad: 'Use 3 to 16 letters, numbers or _',
              country: 'Choose a country'
            }[e.code] || 'No connection. Name not changed'
          );
        }
      } else {
        Object.assign(player, { name: next, country: land.value });
        profile.save();
      }
      this.profile();
    };
    name.addEventListener('change', save);
    land.addEventListener('change', save);
    name.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') name.blur();
    });
    $('nrsw-pexport').addEventListener('click', () => {
      audio.play('tap');
      const a = document.createElement('a'),
        u = URL.createObjectURL(
          new Blob([JSON.stringify(Object.assign(profile.snapshot(), { runs: profile.data.runs }), null, 2)], { type: 'application/json' })
        );
      a.href = u;
      a.download = 'nomads-run-profile.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
      this.note('Profile file saved');
    });
    $('nrsw-pimport').addEventListener('click', () => $('nrsw-pfile').click());
    $('nrsw-pfile').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      let ok = false;
      try {
        ok = f.size < 2e6 && profile.adopt(JSON.parse(await f.text()));
      } catch (q) {
        ok = false;
      }
      this.note(ok ? 'Profile loaded' : "That file is not a Nomad's Run profile");
      this.profile();
    });
  },
  note(t) {
    this.pnote = t;
    this.sync();
    clearTimeout(this.pt);
    this.pt = setTimeout(() => {
      this.pnote = '';
      this.sync();
    }, 3000);
  },
  profile() {
    const D = profile.data,
      s = D.stats,
      r = profile.rank,
      N = (v) => Math.floor(v).toLocaleString('en'),
      km = (v) => (v >= 10000 ? (v / 1000).toFixed(1) + ' km' : N(v) + ' m'),
      hm = (v) => {
        const h = Math.floor(v / 3600),
          m = Math.floor((v % 3600) / 60);
        return h ? `${h} h ${m} min` : m ? `${m} min` : `${Math.floor(v)} s`;
      },
      el = (t, c, x) => {
        const e = document.createElement(t);
        if (c) e.className = c;
        if (x !== undefined) e.textContent = x;
        return e;
      };
    if (document.activeElement !== $('nrsw-pname')) $('nrsw-pname').value = D.player.name;
    if (document.activeElement !== $('nrsw-pland')) $('nrsw-pland').value = D.player.country;
    $('nrsw-prank').textContent = `Level ${r.n}, ${r.title}`;
    $('nrsw-pxp').style.transform = `scaleX(${clamp(r.k, 0, 1).toFixed(3)})`;
    $('nrsw-pleft').textContent = N(r.left) + ' XP to level ' + (r.n + 1);
    this.sync();
    for (const b of document.querySelectorAll('[data-card]')) b.setAttribute('aria-pressed', b.dataset.card === this.card);
    const box = $('nrsw-pbody');
    box.textContent = '';
    const list = (rows) => {
        const d = el('dl', 'nrsw-stats nrsw-pstats');
        for (const [k, v] of rows) d.append(el('dt', '', k), el('dd', '', v));
        box.append(d);
      },
      head = (t) => box.append(el('h3', 'nrsw-phead', t)),
      bar = (name, v, max, note, col) => {
        const w = el('div', 'nrsw-pbar'),
          l = el('span', '', name),
          n = el('b', '', note),
          t = el('i'),
          f = el('u');
        f.style.transform = `scaleX(${max ? clamp(v / max, 0, 1).toFixed(3) : 0})`;
        f.style.background = col;
        t.append(f);
        w.append(l, n, t);
        box.append(w);
      },
      hex = (c) => '#' + new THREE.Color(c).getHexString();
    if (this.card === 'about') {
      const h = profile.top('heroes'),
        pw = profile.top('powers');
      list([
        ['Score bonus from your level', `+${Math.round(r.bonus * 100)}%`],
        ['Next rank', r.next ? `${r.next.name}, level ${r.next.at}` : 'You have the highest'],
        ['Best score', N(SAVE.best)],
        ['Longest run', km(SAVE.bestDist)],
        ['Highest level in a run', N(SAVE.bestLevel)],
        ['Runs', N(s.runs)],
        ['Time on the road', hm(s.time)],
        ['Distance in all', km(s.dist)],
        ['Average run', km(s.runs ? s.dist / s.runs : 0)],
        ['Favourite hero', h === null ? 'None yet' : HEROES[h].name],
        ['Favourite power', pw === null ? 'None yet' : powerOf(pw).name],
        ['Coins collected', N(s.coins)],
        ['Coins spent', N(s.spent)],
        ['Diamonds found', N(s.gem_got)],
        ['Continues', N(s.continues)]
      ]);
      head('Moves');
      list([
        ['Jumps', N(s.jump)],
        ['Slides', N(s.slide)],
        ['Dashes', N(s.dash)],
        ['Near misses', N(s.near)],
        ['Obstacles smashed', N(s.smash)],
        ['Daggers thrown', N(s.khanjar)],
        ['Power-ups found', N(s.power)],
        ['Relics found', N(s.relics)],
        ['Level goals', N(s.goals)]
      ]);
      head('Account');
      list([
        ['Player ID', D.player.id.slice(0, 13)],
        ['Playing since', new Date(D.player.created).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })]
      ]);
    }
    if (this.card === 'world') {
      const mx = Math.max(1, ...Object.values(D.maps.biomes));
      head('Distance in each land');
      BIOMES.slice(0, LANDS).forEach((b, i) =>
        bar(b.name, D.maps.biomes[i], mx, km(D.maps.biomes[i]), hex(new THREE.Color(b.rim).lerp(_white, 0.15)))
      );
      head('Enemies');
      JINN.forEach((j) => {
        const a = D.maps.beaten[j.id],
          m = D.maps.met[j.id];
        bar(j.name, a, Math.max(1, m), m ? `${a} of ${m} driven off` : 'Not met yet', hex(new THREE.Color(j.hot).lerp(_white, 0.15)));
      });
      for (const q of [COBRA, ...TITANS]) {
        const c = D.maps.beaten[q.id],
          m = D.maps.met[q.id];
        bar(q.name, c, Math.max(1, m), m ? `${c} of ${m} defeated` : 'Not met yet', hex(new THREE.Color(q.hot).lerp(_white, 0.15)));
      }
    }
    if (this.card === 'badges') {
      head('Ranks');
      TITLES.forEach((t) => {
        const got = r.n >= t.at;
        bar(t.name, Math.min(r.n, t.at), t.at, got ? 'Reached' : `Level ${t.at}`, '#' + new THREE.Color(t.metal).getHexString());
        box.lastChild.dataset.done = got;
      });
      head('Badges');
      box.append(el('p', 'nrsw-jinnnote', `${BADGES.filter((b) => D.badges[b[0]]).length} of ${BADGES.length} earned`));
      for (const [id, name, ask, pay, f] of BADGES) {
        const [a, n] = f(D),
          done = !!D.badges[id];
        bar(name, done ? 1 : a, done ? 1 : n, done ? 'Earned' : `${N(Math.min(a, n))} / ${N(n)}`, done ? '#ffcf5e' : '#35d3bd');
        box.lastChild.append(el('small', '', `${ask}. ${pay} coins`));
        box.lastChild.dataset.done = done;
      }
    }
    if (this.card === 'runs') {
      if (!D.runs.length) box.append(el('p', 'nrsw-jinnnote', 'No runs yet. Your last 30 will be listed here.'));
      for (const q of D.runs) {
        const d = el('div', 'nrsw-prun'),
          when = new Date(q.at);
        d.append(
          el('b', '', N(q.dist) + ' m'),
          el('span', '', N(q.score) + ' points'),
          el(
            'small',
            '',
            `${HEROES[q.hero].name}, level ${q.level}, ${BIOMES[q.biome].name}${q.jinn ? ', ' + q.jinn + ' jinn driven off' : ''}`
          ),
          el(
            'small',
            '',
            when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) +
              ' ' +
              when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) +
              ', ' +
              hm(q.time)
          )
        );
        box.append(d);
      }
    }
  }
};
