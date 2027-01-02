import { TITANS } from '../data/titans.js';
import { SAVE, persist, sane } from '../core/save.js';
import { BIOMES, LANDS } from '../data/biomes.js';
import { HEROES } from '../data/heroes.js';
import { JINN } from '../data/jinn.js';
import { MISSIONS } from '../data/missions.js';
import { ARTEFACTS } from '../data/artefacts.js';
import { COMBOS } from '../data/combos.js';
import { POWERS } from '../data/powers.js';
import { TRAINING } from '../data/souk.js';
import { TITLES, WORTH, XP, bonusOf, levelOfXp, titleOf, xpOfLevel } from '../data/rewards.js';
import { warden } from '../game/jinn.js';
import { quests } from '../game/quests.js';
import { G, points, state } from '../game/state.js';
import { HIT } from '../game/track.js';
import { countryCode } from '../data/countries.js';
import { cloud } from './cloud.js';
import { trove } from './trove.js';
import { stage } from '../render/stage.js';
import { biome } from '../world/look.js';

/* Everything known about one player lives here in one plain object, kept apart from settings:
   identity, totals, badges, the last runs, and an outbox of finished runs the server has not confirmed yet.
   This file only knows the device. player/cloud.js keeps it in step with the server. */
export const PROFILE_KEY = 'nomads-run.profile.v1';
const OPEN_KEY = 'nomads-run.open.v1';
export const STAT0 = () => ({
  runs: 0,
  time: 0,
  dist: 0,
  score: 0,
  coins: 0,
  spent: 0,
  jump: 0,
  slide: 0,
  dash: 0,
  near: 0,
  smash: 0,
  motes: 0,
  goals: 0,
  relics: 0,
  continues: 0,
  power: 0,
  khanjar: 0,
  jinnMet: 0,
  jinnBeaten: 0,
  gap: 0,
  cross: 0,
  night: 0,
  rain: 0,
  dust: 0,
  quake: 0,
  roll: 0,
  charm: 0,
  /* keys on the ring are what was found less what was spent */
  key_got: 0,
  key_used: 0,
  /* diamonds in hand are what was found less what was spent, plus the few everybody starts with */
  gem_got: 0,
  gem_used: 0,
  chest: 0,
  fork: 0,
  riddle: 0,
  /* experience that no other counter stands for: daily and weekly challenges. With this the list is 40 long, and the server
     takes 40 at once */
  xp: 0,
  /* training bought in the Souk */
  ...Object.fromEntries(TRAINING.map((t) => ['up_' + t.k, 0]))
});
export const MAPS = {
  /* power-ups used, artefacts owned and combinations discovered: 40 names, all that the server takes at once */
  powers: () => [...POWERS, ...ARTEFACTS, ...COMBOS].map((q) => q.k),
  /* the King Cobra and the monsters of the outer realms are no jinn, but they are counted next to them */
  met: () => [...JINN.map((j) => j.id), 'cobra', ...TITANS.map((t) => t.id)],
  beaten: () => [...JINN.map((j) => j.id), 'cobra', ...TITANS.map((t) => t.id)],
  biomes: () => Array.from({ length: LANDS }, (_, i) => String(i)),
  heroes: () => HEROES.map((_, i) => String(i)),
  ends: () => ['storm', 'quit', 'cobra', ...TITANS.map((t) => t.id), ...Object.keys(HIT)]
};
/* the first eight; later power-ups do not move this badge's goal */
const FIRST_EIGHT = ['magnet', 'shield', 'carpet', 'slow', 'double', 'gust', 'fire', 'horn'];
/* id, name, what it asks, coins, progress [have, need] */
export const BADGES = [
  ['first', 'First steps', 'Finish a run', 10, (s) => [s.stats.runs, 1]],
  ['km1', 'One kilometre', 'Run 1,000 m in one go', 20, () => [SAVE.bestDist, 1000]],
  ['km3', 'Far country', 'Run 3,000 m in one go', 60, () => [SAVE.bestDist, 3000]],
  ['km6', 'Edge of the map', 'Run 6,000 m in one go', 160, () => [SAVE.bestDist, 6000]],
  ['lands', 'Every land', 'Set foot in all eighteen lands', 80, (s) => [BIOMES.filter((_, i) => s.maps.biomes[i] > 0).length, LANDS]],
  ['level10', 'Tenth level', 'Reach level 10', 40, () => [SAVE.bestLevel, 10]],
  ['jinn1', 'Smoke and steel', 'Drive off a jinn', 25, (s) => [s.stats.jinnBeaten, 1]],
  ['jinn7', 'Known by name', 'Drive off all eight jinn', 200, (s) => [JINN.filter((j) => s.maps.beaten[j.id] > 0).length, JINN.length]],
  ['cobra', 'King slayer', 'Defeat the King Cobra', 150, (s) => [s.maps.beaten.cobra, 1]],
  [
    'realms',
    'Beyond the map',
    'Set foot in all five outer realms',
    60,
    (s) => [TITANS.filter((t) => s.maps.biomes[t.land] > 0).length, TITANS.length]
  ],
  ...TITANS.map((t) => [t.id, t.badge, `Defeat the ${t.name}`, 80, (s) => [s.maps.beaten[t.id] || 0, 1]]),
  [
    'titans',
    'Monster hunter',
    'Defeat all five monsters',
    250,
    (s) => [TITANS.filter((t) => s.maps.beaten[t.id] > 0).length, TITANS.length]
  ],
  [
    'hoard',
    'Full shelf',
    'Find all eighteen treasures',
    200,
    (s) => [ARTEFACTS.filter((a) => s.maps.powers[a.k] > 0).length, ARTEFACTS.length]
  ],
  ['near', 'Close enough', '100 near misses', 50, (s) => [s.stats.near, 100]],
  ['coins', 'Full purse', 'Collect 1,000 coins', 60, (s) => [s.stats.coins, 1000]],
  [
    'powers',
    'Eight gifts',
    'Use the eight classic power-ups',
    50,
    (s) => [FIRST_EIGHT.filter((k) => s.maps.powers[k] > 0).length, FIRST_EIGHT.length]
  ],
  ['goals', 'Goal keeper', 'Finish 25 level goals', 50, (s) => [s.stats.goals, 25]],
  ['heroes', 'Whole caravan', 'Unlock every hero', 120, () => [SAVE.heroes.length, HEROES.length]],
  ['runs', 'Road habit', 'Finish 50 runs', 80, (s) => [s.stats.runs, 50]]
];
export const uid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));
export const okId = (v) => typeof v === 'string' && /^[\w-]{8,64}$/.test(v);
export const num = (v, d = 0) => (Number.isFinite(+v) && +v >= 0 && +v < 1e13 ? +v : d);
export const clean = (t, n) =>
  String(t === undefined || t === null ? '' : t)
    .replace(/[\u0000-\u001f<>]/g, '')
    .trim()
    .slice(0, n);
export const sum = (o) => Object.values(o).reduce((a, v) => a + v, 0);
/* one line of the list of runs */
const entry = (q) =>
  q && typeof q === 'object' && okId(q.id)
    ? {
        id: q.id,
        at: num(q.at),
        dist: num(q.dist),
        score: num(q.score),
        level: num(q.level, 1),
        coins: num(q.coins),
        time: num(q.time),
        hero: num(q.hero) % HEROES.length,
        biome: num(q.biome) % LANDS,
        difficulty: num(q.difficulty) % 3,
        jinn: num(q.jinn),
        continues: num(q.continues),
        cause: clean(q.cause, 12)
      }
    : null;
export const profile = {
  data: null,
  run: null,
  /* accept anything, keep only what makes sense: old saves, edited files and server replies all pass through here */
  shape(raw) {
    const r = raw && typeof raw === 'object' ? raw : {},
      P = r.player || {},
      out = {
        v: 1,
        player: {
          id: okId(P.id) ? P.id : uid(),
          name: clean(P.name, 16) || 'Nomad',
          country: countryCode(P.country),
          created: num(P.created, Date.now()),
          updated: num(P.updated, Date.now())
        },
        stats: STAT0(),
        maps: {},
        badges: {},
        runs: [],
        outbox: []
      };
    for (const k in out.stats) out.stats[k] = num(r.stats && r.stats[k]);
    for (const k in MAPS) {
      out.maps[k] = {};
      for (const q of MAPS[k]()) out.maps[k][q] = num(r.maps && r.maps[k] && r.maps[k][q]);
    }
    /* finished missions and titles that were celebrated are kept next to the badges */
    for (const id of [...BADGES.map((b) => b[0]), ...MISSIONS.map((m) => m.id), ...TITLES.map((t) => 'r_' + t.at)])
      if (r.badges && num(r.badges[id])) out.badges[id] = num(r.badges[id]);
    for (const k of ['runs', 'outbox'])
      out[k] = (Array.isArray(r[k]) ? r[k] : [])
        .map(entry)
        .filter(Boolean)
        .slice(0, k === 'runs' ? 30 : 200);
    return out;
  },
  load() {
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(PROFILE_KEY));
    } catch (e) {
      /* unreadable: start fresh */
    }
    this.data = this.shape(raw);
    trove.load();
    /* a hero he has run with is his, even if an older version forgot to keep him */
    HEROES.forEach((_, i) => {
      if (this.data.maps.heroes[i] > 0 && !SAVE.heroes.includes(i)) SAVE.heroes.push(i);
    });
    if (!raw) this.save();
    this.reopen();
    this.begin();
  },
  save() {
    this.data.player.updated = Date.now();
    this.write();
  },
  write() {
    if (cloud.stale) return;
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(this.data));
    } catch (e) {
      /* private mode */
    }
  },
  /* The page can be closed in the middle of a run, and a phone does it without asking. What has not been counted yet is set
     aside whenever the page is hidden, and counted at the next start if he never came back to it */
  park() {
    const R = this.run;
    if (!R || cloud.stale || (state !== 'playing' && state !== 'paused') || (!R.counted && R.total < 2)) return;
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify({ run: R, e: this.line('quit') }));
    } catch (e) {
      /* private mode */
    }
  },
  unpark() {
    try {
      localStorage.removeItem(OPEN_KEY);
    } catch (e) {
      /* private mode */
    }
  },
  reopen() {
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(OPEN_KEY));
    } catch (e) {
      /* unreadable */
    }
    this.unpark();
    const e = raw && raw.run && entry(raw.e);
    if (!e) return;
    const R = { counted: !!raw.run.counted, sc: num(raw.run.sc), s: STAT0(), m: {} };
    for (const k in R.s) R.s[k] = num(raw.run.s && raw.run.s[k]);
    for (const m in MAPS) {
      R.m[m] = {};
      for (const k of MAPS[m]()) R.m[m][k] = num(raw.run.m && raw.run.m[m] && raw.run.m[m][k]);
    }
    this.settle(R, e);
  },
  /* one run: counted as it happens, banked when it ends, corrected if the player continues */
  begin() {
    this.unpark();
    this.run = {
      id: uid(),
      at: Date.now(),
      counted: false,
      t: 0,
      total: 0,
      s: STAT0(),
      m: { powers: {}, met: {}, beaten: {}, biomes: {}, heroes: {}, ends: {} }
    };
  },
  add(k, n = 1) {
    const s = this.run.s;
    if (!(k in s)) return;
    s[k] += n;
    /* coins are counted where they are picked up: rewards do not count towards a mission */
    if (k !== 'coins') quests.count(k, n);
  },
  tally(m, k, n = 1) {
    const q = this.run.m[m];
    q[k] = (q[k] || 0) + n;
  },
  /* the run as the list shows it, up to this moment */
  line(cause) {
    const R = this.run;
    return {
      id: R.id,
      at: R.at,
      dist: Math.max(0, Math.floor(G.run)),
      score: points(),
      level: G.level,
      coins: G.coins,
      time: Math.round(R.total),
      hero: SAVE.hero,
      biome,
      difficulty: SAVE.difficulty,
      jinn: warden.banished,
      continues: G.revives || 0,
      cause
    };
  },
  bank(cause) {
    const R = this.run;
    if (!R || (!R.counted && R.total < 2 && cause === 'quit')) return this.begin();
    this.unpark();
    this.settle(R, this.line(cause));
    cloud.soon(1200);
  },
  /* however a run ends, by a fall, from the pause menu or by closing the game, it counts the same: totals, bests, badges */
  settle(R, e) {
    const D = this.data,
      before = this.rank.n,
      tally = (m, k) => (R.m[m][k] = (R.m[m][k] || 0) + 1);
    if (!R.counted) {
      R.counted = true;
      R.s.runs++;
      tally('heroes', e.hero);
    }
    tally('ends', e.cause);
    R.s.score += Math.max(0, e.score - (R.sc || 0));
    R.sc = Math.max(R.sc || 0, e.score);
    SAVE.best = Math.max(SAVE.best, e.score);
    SAVE.bestDist = Math.max(SAVE.bestDist, e.dist);
    SAVE.bestLevel = Math.max(SAVE.bestLevel, e.level);
    for (const k in R.s) D.stats[k] += R.s[k];
    for (const m in R.m) for (const k in R.m[m]) if (k in D.maps[m]) D.maps[m][k] += R.m[m][k];
    R.s = STAT0();
    for (const m in R.m) R.m[m] = {};
    for (const k of ['runs', 'outbox']) {
      D[k] = [e, ...D[k].filter((q) => q.id !== e.id)].slice(0, k === 'runs' ? 30 : 200);
    }
    this.award();
    trove.rise(before, this.rank.n);
    this.save();
    persist();
  },
  award() {
    for (const [id, name, , pay, f] of BADGES)
      if (!this.data.badges[id]) {
        const [have, need] = f(this.data);
        if (have >= need) {
          this.data.badges[id] = Date.now();
          trove.put(name, pay, WORTH.badge);
        }
      }
  },
  /* experience by where it came from */
  get worth() {
    const s = this.data.stats,
      badges = Object.keys(this.data.badges).filter((k) => !k.startsWith('r_')).length;
    return {
      dist: s.dist * XP.metre,
      goals: s.goals * XP.goal,
      jinn: s.jinnBeaten * XP.jinn,
      near: s.near * XP.near,
      work: badges * XP.badge + s.xp
    };
  },
  get xp() {
    return Math.floor(sum(this.worth));
  },
  get rank() {
    return this.rankAt(this.xp);
  },
  rankAt(x) {
    const n = levelOfXp(x),
      a = xpOfLevel(n),
      b = xpOfLevel(n + 1),
      t = titleOf(n);
    return { n, tier: t, title: TITLES[t].name, next: TITLES[t + 1] || null, k: (x - a) / (b - a), left: b - x, bonus: bonusOf(n) };
  },
  top(map) {
    const e = Object.entries(this.data.maps[map])
      .filter(([k]) => !/^(art|c)_/.test(k))
      .sort((a, b) => b[1] - a[1])[0];
    return e && e[1] > 0 ? e[0] : null;
  },
  /* what a database row set needs: identity, progress, totals, badges */
  snapshot() {
    const D = this.data,
      S = SAVE;
    return {
      v: 1,
      player: Object.assign({}, D.player),
      progress: {
        best: S.best,
        bestDist: S.bestDist,
        bestLevel: S.bestLevel,
        coins: S.coins,
        shards: [...S.shards],
        unlocked: [...S.unlocked],
        skin: S.skin,
        heroes: [...S.heroes],
        hero: S.hero,
        outfits: [...S.outfits],
        outfit: S.outfit
      },
      stats: Object.assign({}, D.stats),
      maps: JSON.parse(JSON.stringify(D.maps)),
      badges: Object.assign({}, D.badges)
    };
  },
  /* take a snapshot back in (file or server); progress is checked by the same rules as a save file */
  adopt(raw) {
    if (!raw || !raw.player || !raw.stats) return false;
    const next = this.shape(Object.assign({ runs: this.data.runs, outbox: this.data.outbox }, raw));
    if (raw.progress) {
      const c = sane(Object.assign(JSON.parse(JSON.stringify(SAVE)), raw.progress));
      for (const k of ['best', 'bestDist', 'bestLevel', 'coins', 'shards', 'unlocked', 'skin', 'heroes', 'hero', 'outfits', 'outfit'])
        SAVE[k] = c[k];
      persist();
      if (stage.nomad) stage.nomad.wearing(SAVE);
    }
    this.data = next;
    trove.data.seen = this.worth;
    trove.mark(this.rank.n);
    persist();
    this.write();
    return true;
  }
};
