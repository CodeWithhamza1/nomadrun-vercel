import { BAMBOO, CITADEL, HIGHLANDS, KINGDOM, LAKE, PEAKS } from '../data/biomes.js';
import { LAYOUTS, LENGTH, PARTS } from './layouts.js';

/* The road of a race. Every race has one of its own, made from the number the database gives the race: all phones in the room
   make the same road from it, piece by piece, without having to tell each other anything.

   A road is a plain description; nothing here knows about pictures or about who runs. All places are metres from the start.

     parts     what the road is made of, in order: { k, from, to, name, tip }
     strips    { s, lane }                    run over them for speed
     tokens    { s, lane }                    ten in a row give a boost
     gates     { s, n, ph }                   hammers that swing with the clock of the race
     walls     { s, ph }                      slabs that slide from side to side with the same clock
     rows      { s, lane, k, l }              things in one lane, in order of s. They depend on nothing but the place:
                 low jump, over slide, block leave the lane, rock a boulder that rolls towards him (jump or leave),
                 hole a stretch of l metres where the planks break (jump or leave)
     ford      { from, to, stones }           water on the road; stones: { s, lane, l } stay dry
     bridge, tunnel  { from, to }             where the planks and the vault are
     ways      { from, to, hard, style }      a wall down the road: the lane `hard` is the short way
     hurdles   { s, kind }                    what stands on the short way; crumbs { s, lane } lie on the long one
     sprint    where the last stretch begins
     land, sky where it is run, and in what light

   It gets harder from part to part. No row closes all three lanes to somebody who reacts in time, and two things that ask for
   different moves are never closer than GAP. */
export const GAP = 21;
/* a small generator that gives the same numbers on every phone */
export function dice(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
const NAMES = {
  strips: ['Speed strips', 'Run over the glowing strips'],
  trail: ['Token trail', 'Ten in a row give a boost'],
  ford: ['Flooded road', 'Stay on the stones: water slows you down'],
  bridge: ['Rotten bridge', 'The dark planks break'],
  gates: ['Swinging gates', 'Pick the lane that will be clear'],
  walls: ['Moving walls', 'Wait for the gap, then go'],
  tunnel: ['Tunnel', 'Beams and steps in the dark'],
  rocks: ['Rolling stones', 'One lane stays clear'],
  ways: ['Two ways', ''],
  sprint: ['Final sprint', 'Hold to run on your energy']
};
const STYLES = ['hurdles', 'planks', 'tunnel'];
export const LANDS = [LAKE, KINGDOM, CITADEL, BAMBOO, PEAKS, HIGHLANDS];
export const SKIES = ['clear', 'gold', 'mist', 'rain', 'night'];
/* the same land for a whole evening in one room, so that its pictures are there before the first race */
export const landOf = (code) => LANDS[Math.floor(dice('land ' + code)() * LANDS.length)];

export function makeRoad(seed, land = LAKE) {
  const q = dice('road ' + seed),
    any = (a) => a[Math.floor(q() * a.length)],
    draw = (a) => a.splice(Math.floor(q() * a.length), 1)[0],
    R = {
      v: 2,
      land,
      sky: any(SKIES),
      parts: [],
      strips: [],
      tokens: [],
      gates: [],
      walls: [],
      rows: [],
      hurdles: [],
      crumbs: [],
      ford: null,
      bridge: null,
      tunnel: null
    };
  /* one step to the side at most, so that there is always time for it */
  const beside = (l) => any([0, 1, 2].filter((k) => k !== l && Math.abs(k - l) < 2));
  const others = (...l) => [0, 1, 2].filter((k) => !l.includes(k));
  const row = (s, lane, k, l = 0) => R.rows.push({ s, lane, k, l });
  /* five tokens in one lane */
  const knot = (s, lane) => {
    if (R.tokens.length < 60) for (let i = 0; i < 5; i++) R.tokens.push({ s: s + i * 3.6, lane });
  };
  let lane = 1;
  const MAKE = {
    strips(a, b) {
      for (let s = a + 4; s < b - 6 && R.strips.length < 10; s += 27) {
        R.strips.push({ s, lane });
        lane = q() < 0.72 ? beside(lane) : lane;
      }
      /* towards the end something stands between two of them */
      for (let i = 4; i < R.strips.length - 1; i += 3) {
        const s = R.strips[i].s + 13.5;
        row(s, R.strips[i].lane, q() < 0.5 ? 'low' : 'over');
      }
    },
    trail(a, b) {
      for (let s = a + 6; s < b - 16; s += 25) {
        knot(s, lane);
        if (q() < 0.55) row(s + 20, lane, any(['low', 'low', 'over', 'block']));
        lane = q() < 0.75 ? beside(lane) : lane;
      }
    },
    ford(a, b) {
      R.ford = { from: a, to: b, stones: [] };
      for (let s = a + 3, i = 0; s < b - 12; s += 17, i++) {
        R.ford.stones.push({ s: s + 7, lane, l: 14 });
        if (i % 3 === 1) knot(s, lane);
        if (i % 4 === 3) row(s + 8, lane, 'low');
        lane = beside(lane);
      }
    },
    bridge(a, b) {
      R.bridge = { from: a, to: b };
      for (let s = a + 24, i = 0; s < b - 12; s += 26, i++) {
        /* one lane holds, or a jump over what breaks */
        const shut = i % 3 === 2 ? others(lane) : q() < 0.5 ? [lane] : [lane, any(others(lane))];
        shut.forEach((l) => row(s, l, 'hole', 4.2));
        const free = others(...shut);
        if (i % 2) knot(s - 7, any(free));
        lane = free.reduce((x, l) => (Math.abs(l - lane) < Math.abs(x - lane) ? l : x), free[0]);
      }
    },
    gates(a, b) {
      for (let s = a + 4, i = 0; s < b - 4; s += 44, i++) {
        R.gates.push({ s, n: i > 2 ? 2 : 1 + (i % 2), ph: q() * 6.28 });
        if (i % 2) knot(s + 13, any([0, 1, 2]));
      }
    },
    walls(a, b) {
      for (let s = a + 4, i = 0; s < b - 4; s += 40, i++) {
        R.walls.push({ s, ph: q() * 6.28 });
        if (i % 2 === 0) knot(s + 11, any([0, 1, 2]));
        else if (i > 2) row(s + 20, any([0, 1, 2]), any(['low', 'over']));
      }
    },
    tunnel(a, b) {
      R.tunnel = { from: a, to: b };
      for (let s = a + 24, i = 0; s < b - 14; s += 25, i++) {
        const k = i % 3;
        if (k === 0) for (const l of [0, 1, 2]) row(s, l, i % 2 ? 'low' : 'over');
        else if (k === 1) others(lane).forEach((l) => row(s, l, 'block'));
        else {
          const two = [lane, any(others(lane))].sort();
          two.forEach((l, j) => row(s, l, j ? 'over' : 'low'));
          knot(s - 9, lane);
        }
        if (k === 1) lane = beside(lane);
      }
    },
    rocks(a, b) {
      for (let s = a + 22, i = 0; s < b - 8; s += 24, i++) {
        const free = i ? beside(lane) : lane;
        others(free).forEach((l) => row(s, l, 'rock'));
        lane = free;
        if (i % 3 === 1) knot(s + 3, lane);
      }
    },
    ways(a, b) {
      const hard = any([0, 2]),
        style = any(STYLES);
      R.ways = { from: a, to: b, hard, style };
      const kinds = { hurdles: ['low', 'over'], planks: ['hole', 'hole', 'over'], tunnel: ['over', 'low', 'over'] }[style];
      for (let s = a + 24, last = ''; s < b - 8; s += 27) {
        last = any(kinds.filter((k) => k !== last || q() < 0.3).concat(kinds[0]));
        R.hurdles.push({ s, kind: last });
      }
      for (let i = 0; i < 8; i++) R.crumbs.push({ s: a + 18 + i * 27, lane: 1 + (hard ? -1 : 1) * (i % 4 > 1 ? 1 : 0) });
      lane = 1;
    },
    sprint(a, b) {
      for (let s = a + 32, i = 0; s < b - 40; s += 46, i++) {
        const free = beside(lane);
        others(free).forEach((l) => row(s, l, i % 2 ? 'over' : 'low'));
        lane = free;
      }
      /* the last two strips lie where the brave run */
      for (const s of [a + 55, a + 147]) R.strips.push({ s, lane: any([0, 1, 2]) });
    }
  };
  const second = ['trail', 'ford', 'bridge'],
    third = ['gates', 'walls'],
    plan = ['strips', draw(second), draw(third), 'ways', '', 'sprint'];
  plan[4] = any([third[0], 'tunnel', 'rocks', ...second.filter((k) => k !== 'trail')]);
  /* which of the first two comes first is drawn as well */
  if (q() < 0.5) plan.splice(0, 2, plan[1], plan[0]);
  const PLACES = [
    [190, 476],
    [548, 806],
    [880, 1128],
    [1204, 1442],
    [1516, 1716],
    [1780, LENGTH]
  ];
  plan.forEach((k, i) => {
    const [from, to] = PLACES[i];
    /* something small on the way there, so that no stretch is only running */
    if (i && k !== 'sprint') {
      const s = from - 46,
        free = beside(lane);
      if (q() < 0.5) for (const l of [0, 1, 2]) row(s, l, any(['low', 'over']) && (i % 2 ? 'low' : 'over'));
      else others(free).forEach((l) => row(s, l, 'block'));
      lane = free;
    }
    const [name, tip] = NAMES[k];
    R.parts.push({ k, from, to, name, tip });
    MAKE[k](from, to);
  });
  R.parts[3].tip = {
    hurdles: ['fast, with hurdles', 'safe'],
    planks: ['fast, over broken planks', 'safe'],
    tunnel: ['fast, through the low tunnel', 'safe']
  }[R.ways.style]
    .map((t, i) => [`${(R.ways.hard === 0) === (i === 0) ? 'Left' : 'Right'}: ${t}`, (R.ways.hard === 0) === (i === 0) ? 0 : 1])
    .sort((a, b) => a[1] - b[1])
    .map((t) => t[0])
    .join('. ');
  R.sprint = PLACES[5][0];
  for (const k of ['rows', 'strips', 'tokens']) R[k].sort((a, b) => a.s - b.s || a.lane - b.lane);
  return R;
}
/* The four roads of the first version. Friends whose game has not been brought up to date yet only know these, so a room with
   one of them in it runs on them. */
const OLD = LAYOUTS.map((L) => ({
  v: 1,
  land: LAKE,
  sky: 'clear',
  parts: PARTS.map((q) =>
    q.k === 'ways' ? { ...q, tip: L.hard ? 'Left: safe. Right: fast, with hurdles' : 'Left: fast, with hurdles. Right: safe' } : q
  ),
  ...L,
  walls: [],
  rows: [],
  ford: null,
  bridge: null,
  tunnel: null,
  ways: { from: PARTS[3].from, to: PARTS[3].to, hard: L.hard, style: 'hurdles' },
  sprint: PARTS[4].from
}));
export const oldRoad = (n) => OLD[n % OLD.length];
