import { SAVE, persist, sane } from '../core/save.js';
import { BIOMES, NB } from '../data/biomes.js';
import { HEROES } from '../data/heroes.js';
import { JINN } from '../data/jinn.js';
import { MISSIONS } from '../data/missions.js';
import { ARTEFACTS } from '../data/artefacts.js';
import { COMBOS } from '../data/combos.js';
import { POWERS } from '../data/powers.js';
import { TRAINING } from '../data/souk.js';
import { warden } from '../game/jinn.js';
import { quests } from '../game/quests.js';
import { G } from '../game/state.js';
import { HIT } from '../game/track.js';
import { countryCode } from '../data/countries.js';
import { cloud } from './cloud.js';
import { stage } from '../render/stage.js';
import { biome } from '../world/look.js';

/* Everything known about one player lives here in one plain object, kept apart from settings:
   identity, totals, badges, the last runs, and an outbox of finished runs the server has not confirmed yet.
   This file only knows the device. player/cloud.js keeps it in step with the server. */
export const PROFILE_KEY = 'nomads-run.profile.v1';
export const RANKS = [
  [1, 'Wanderer'],
  [3, 'Traveller'],
  [6, 'Pathfinder'],
  [10, 'Caravan guard'],
  [15, 'Dune runner'],
  [21, 'Storm walker'],
  [28, 'Keeper of roads'],
  [36, 'Legend of the wilds']
];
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
  /* training bought in the Souk */
  ...Object.fromEntries(TRAINING.map((t) => ['up_' + t.k, 0]))
});
export const MAPS = {
  /* power-ups used, artefacts owned and combinations discovered: 40 names, all that the server takes at once */
  powers: () => [...POWERS, ...ARTEFACTS, ...COMBOS].map((q) => q.k),
  met: () => JINN.map((j) => j.id),
  beaten: () => JINN.map((j) => j.id),
  biomes: () => BIOMES.map((_, i) => String(i)),
  heroes: () => HEROES.map((_, i) => String(i)),
  ends: () => ['storm', 'quit', ...Object.keys(HIT)]
};
/* the first eight; later power-ups do not move this badge's goal */
const FIRST_EIGHT = ['magnet', 'shield', 'carpet', 'slow', 'double', 'gust', 'fire', 'horn'];
/* id, name, what it asks, coins, progress [have, need] */
export const BADGES = [
  ['first', 'First steps', 'Finish a run', 10, (s) => [s.stats.runs, 1]],
  ['km1', 'One kilometre', 'Run 1,000 m in one go', 20, () => [SAVE.bestDist, 1000]],
  ['km3', 'Far country', 'Run 3,000 m in one go', 60, () => [SAVE.bestDist, 3000]],
  ['km6', 'Edge of the map', 'Run 6,000 m in one go', 160, () => [SAVE.bestDist, 6000]],
  ['lands', 'Every land', 'Set foot in all twelve lands', 80, (s) => [BIOMES.filter((_, i) => s.maps.biomes[i] > 0).length, NB]],
  ['level10', 'Tenth level', 'Reach level 10', 40, () => [SAVE.bestLevel, 10]],
  ['jinn1', 'Smoke and steel', 'Drive off a jinn', 25, (s) => [s.stats.jinnBeaten, 1]],
  ['jinn7', 'Known by name', 'Drive off all eight jinn', 200, (s) => [JINN.filter((j) => s.maps.beaten[j.id] > 0).length, JINN.length]],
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
export const profile = {
  data: null,
  run: null,
  fresh: [],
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
    /* finished missions are kept next to the badges */
    for (const id of [...BADGES.map((b) => b[0]), ...MISSIONS.map((m) => m.id)])
      if (r.badges && num(r.badges[id])) out.badges[id] = num(r.badges[id]);
    const run = (q) =>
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
            biome: num(q.biome) % NB,
            difficulty: num(q.difficulty) % 3,
            jinn: num(q.jinn),
            continues: num(q.continues),
            cause: clean(q.cause, 12)
          }
        : null;
    for (const k of ['runs', 'outbox'])
      out[k] = (Array.isArray(r[k]) ? r[k] : [])
        .map(run)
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
    if (!raw) this.save();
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
  /* one run: counted as it happens, banked when it ends, corrected if the player continues */
  begin() {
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
  bank(cause) {
    const R = this.run,
      D = this.data;
    if (!R || (!R.counted && R.total < 2 && cause === 'quit')) return this.begin();
    if (!R.counted) {
      R.counted = true;
      R.s.runs++;
      this.tally('heroes', SAVE.hero);
    }
    this.tally('ends', cause);
    for (const k in R.s) D.stats[k] += R.s[k];
    for (const m in R.m) for (const k in R.m[m]) if (k in D.maps[m]) D.maps[m][k] += R.m[m][k];
    R.s = STAT0();
    for (const m in R.m) R.m[m] = {};
    const e = {
      id: R.id,
      at: R.at,
      dist: Math.floor(G.run),
      score: Math.floor(G.score),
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
    for (const k of ['runs', 'outbox']) {
      D[k] = [e, ...D[k].filter((q) => q.id !== e.id)].slice(0, k === 'runs' ? 30 : 200);
    }
    this.fresh = this.award();
    this.save();
    persist();
    cloud.soon(1200);
  },
  award() {
    const got = [];
    for (const [id, name, , pay, f] of BADGES)
      if (!this.data.badges[id]) {
        const [have, need] = f(this.data);
        if (have >= need) {
          this.data.badges[id] = Date.now();
          SAVE.coins += pay;
          got.push([name, pay]);
        }
      }
    return got;
  },
  get xp() {
    const s = this.data.stats;
    return Math.floor(s.dist / 10 + s.goals * 15 + s.jinnBeaten * 60 + s.near * 2 + Object.keys(this.data.badges).length * 80);
  },
  get rank() {
    const x = this.xp,
      n = 1 + Math.floor(Math.sqrt(x / 60)),
      a = 60 * (n - 1) * (n - 1),
      b = 60 * n * n;
    return { n, title: RANKS.filter((r) => r[0] <= n).pop()[1], k: (x - a) / (b - a), left: b - x };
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
      if (stage.nomad) {
        stage.nomad.dress(SAVE.skin);
        stage.nomad.become(SAVE.hero, SAVE.outfit);
      }
    }
    this.data = next;
    this.write();
    return true;
  }
};
