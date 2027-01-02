import { audio } from '../audio/audio.js';
import { buzz } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { FOREST, PASS, STEPPE, journey } from '../data/biomes.js';
import { G, p } from './self.js';
import { charm } from './charm.js';
import { director } from './director.js';
import { events } from './events.js';
import { cobra } from './cobra.js';
import { errands } from './errands.js';
import { omens } from './omens.js';
import { titan } from './titans.js';
import { warden } from './jinn.js';
import { blade } from './khanjar.js';
import { powers } from './powerups.js';
import { satchel } from './satchel.js';
import { hoard } from './hoard.js';
import { KEYS_MAX } from '../data/economy.js';
import { mostPoints } from '../data/rewards.js';
import { quests } from './quests.js';
import { setGoal } from './rules.js';
import { tickets } from './tickets.js';
import { track } from './track.js';
import { mode } from '../race/mode.js';
import { motion } from '../input/motion.js';
import { profile } from '../player/profile.js';
import { stage } from '../render/stage.js';
import { reward } from '../ui/reward.js';
import { ui } from '../ui/ui.js';
import { look, setBiome } from '../world/look.js';

export const FLOW = {
  menu: ['calibrating'],
  calibrating: ['playing', 'menu'],
  playing: ['paused', 'gameover'],
  paused: ['playing', 'calibrating', 'menu'],
  gameover: ['calibrating', 'menu', 'playing']
};
export let state = 'menu';
export { G, p };
export function resetPlayer() {
  Object.assign(p, {
    lane: 1,
    x: 0,
    from: 0,
    to: 0,
    lt: 1,
    laneAge: 9,
    prevX: 0,
    prevLane: 1,
    y: 0,
    vy: 0,
    vx: 0,
    lv: 0,
    roll: 0,
    clean: false,
    mire: 0,
    slide: 0,
    slideAge: 9,
    jumpAge: 9,
    held: false,
    buffer: 0,
    sprint: false,
    dash: 0,
    cool: 0,
    stumble: 0,
    safe: 0,
    chill: 0,
    haze: 0,
    fly: 0,
    shield: 0,
    ride: false,
    twins: 0,
    air: 0
  });
}
/* every run sets out from somewhere else; the very first from the cedar forest */
let last = -1;
function first() {
  if (last < 0 && !profile.data.maps.biomes[FOREST]) return (last = FOREST);
  const q = [FOREST, STEPPE, 0, PASS].filter((b) => b !== last);
  return (last = q[Math.floor(Math.random() * q.length)]);
}
/* the way of the next run is settled while this one still goes on, so that its first land can be fetched in good time */
export let ahead = null;
export const plan = () => {
  ahead = journey(first(), profile.data.maps.biomes, omens.snake());
  ahead.omens = omens.titans(ahead);
  return ahead;
};
export function resetRun(keep) {
  resetPlayer();
  const order = keep ? G.order : ahead || plan();
  if (!keep) plan();
  Object.assign(G, {
    start: G.dist + 16.2,
    run: 0,
    score: 0,
    combo: 1,
    comboT: 0,
    chain: 0,
    stamina: 100,
    winded: 0,
    gap: 60,
    /* the run starts in the land shown on the menu */
    order,
    /* who is waiting along it (game/omens.js) */
    omens: order.omens || [],
    metSnake: false,
    metTitan: '',
    coins: 0,
    revives: 0,
    gems: 0,
    risen: 0,
    level: 1,
    kick: 0,
    fallDir: -1,
    dashes: 0,
    speed: 9,
    reach: 0,
    relics: 0,
    cause: '',
    dead: 0,
    near: 0,
    pact: false,
    slow: 1,
    /* the player's level counts in every point of the run */
    boost: 1 + profile.rank.bonus
  });
  track.clear(G.dist + 48);
  G.goals = 0;
  setGoal(1);
}
/* the points of this run as the player and the leaderboard see them */
export const points = () => Math.floor(Math.max(G.score, Math.min(G.score * (G.boost || 1), mostPoints(G.run) * 0.97)));
/* A race with friends (src/race) keeps its own books. It only tells the rest of the game which of these states is nearest to
   what is going on, so that input, camera, light and sound do the right thing. Coming home puts everything back. */
export function lend(next) {
  state = next;
  if (next !== 'menu') {
    ui.show(next);
    ui.cine(0);
    return;
  }
  ui.wipe();
  resetRun();
  setBiome(G.order[0], true);
  audio.ambient(G.order[0]);
  track.clear(1e12);
  stage.camT = 0;
  ui.show('menu');
}
export function go(next, data) {
  if (mode.on) return mode.go(next);
  if (!FLOW[state].includes(next)) return false;
  const from = state;
  /* given up from the pause menu: what was reached in the last moment still counts */
  if (from === 'paused' && next !== 'playing') {
    quests.wait = 0;
    quests.tick(0);
  }
  state = next;
  if (from === 'gameover') {
    stage.nomad.pose.fall = 0;
    stage.nomad.tumble = 0;
    stage.nomad.cloak.fresh = stage.nomad.scarf.fresh = true;
  }
  if (from === 'paused' && (next === 'calibrating' || next === 'menu')) profile.bank('quit');
  if (next === 'calibrating' || next === 'menu') {
    if (from !== 'menu') omens.close();
    profile.begin();
  }
  if (next === 'calibrating') {
    document.body.classList.remove('nrsw-cine');
    if (from !== 'menu') ui.wipe();
    director.begin();
    resetRun(from === 'menu');
    setBiome(G.order[0], from !== 'menu');
    audio.ambient(G.order[0]);
    G.calib = 0;
    G.samples = [];
    G.beep = 0;
    stage.camT = from === 'menu' ? 0 : 0.55;
  }
  if (next === 'playing') {
    if (from === 'paused' || from === 'gameover') G.slow = 0.15;
    else {
      audio.play('go');
      /* a good collection of artefacts puts a key on the ring */
      if (hoard.opened(1) && !hoard.keys && KEYS_MAX) profile.add('key_got');
      tickets.use();
    }
  }
  if (next === 'paused') {
    audio.duck(true);
  }
  if (from === 'paused') audio.duck(next === 'playing' && p.dash > 0);
  if (next === 'menu') {
    ui.wipe();
    resetRun();
    setBiome(G.order[0], true);
    audio.ambient(G.order[0]);
    track.clear(1e12);
    stage.camT = 0;
  }
  if (next === 'gameover') endRun(data);
  if (next === 'calibrating' || next === 'menu') {
    cobra.reset();
    titan.reset();
    titan.ready();
    errands.reset();
    warden.reset();
    blade.reset();
    powers.reset();
    satchel.reset();
    charm.reset();
    events.reset();
    quests.begin();
  }
  ui.show(state);
  /* home from a run: what it brought */
  if (next === 'menu' && from !== 'calibrating') reward.home();
  return true;
}
export function endRun(cause) {
  G.endCause = cause;
  G.cause = cause;
  G.dead = 0;
  const s = points(),
    /* what the card shows and what is kept: he still slides a few metres after this */
    d = (G.end = Math.max(0, Math.floor(G.run)));
  quests.wait = 0;
  quests.tick(0);
  G.newBest = s > SAVE.best;
  profile.bank(cause);
  director.end(d);
  /* trips throw the runner forward, solid hits throw them back */
  G.fallDir = cause === 'low' || cause === 'topple' || cause === 'pit' ? -1 : 1;
  if (cause === 'pit') {
    p.vy = 1.5;
    G.speed *= 0.16;
  } else if (cause !== 'storm') {
    p.vy = cause === 'low' ? 4 : 5.2;
    p.y = Math.max(p.y, 0.04);
    G.speed *= G.fallDir < 0 ? 0.55 : -0.28;
  }
  audio.play('crash');
  audio.duck(false);
  stage.shake = 1;
  p.dash = 0;
  if (cause !== 'storm' && cause !== 'pit') stage.fx.burst(p.x, 1, -0.3, 26, look.dust, 5, 0.22, 0.9);
  buzz(90);
}
/* reconnect sensors inside the Run tap (iOS only allows it there), then start */
export async function start() {
  if ((SAVE.tilt || SAVE.motion) && motion.status !== 'on' && motion.status !== 'waiting') await motion.enable();
  if (state === 'menu') go('calibrating');
}
