import { audio } from '../audio/audio.js';
import { BIOME_LEN, DASH_COOLDOWN, DASH_TIME, LANE } from '../core/constants.js';
import { buzz, clamp, damp, lerp, pick, rand } from '../core/helpers.js';
import { diff } from '../core/quality.js';
import { SAVE, persist } from '../core/save.js';
import { BIOMES, biomeAt, realm } from '../data/biomes.js';
import { hero } from '../data/heroes.js';
import { GOALS, LEVELS, baseSpeed, levelOf, tune } from '../data/levels.js';
import { of } from '../data/realms.js';
import { charm } from './charm.js';
import { debris } from './debris.js';
import { COIN, PAY } from '../data/economy.js';
import { director } from './director.js';
import { events } from './events.js';
import { finds } from './finds.js';
import { forks } from './forks.js';
import { cobra } from './cobra.js';
import { errands } from './errands.js';
import { blade } from './khanjar.js';
import { shatter } from './obstacles.js';
import { coins, powers } from './powerups.js';
import { quests } from './quests.js';
import { G, go, p, state } from './state.js';
import { prints } from '../world/prints.js';
import { river } from '../world/rivers.js';
import { bits } from '../world/bits.js';
import { puddle } from '../world/terrain.js';
import { satchel } from './satchel.js';
import { found } from './shards.js';
import { HIT, STAGGER, knock, track } from './track.js';
import { mode } from '../race/mode.js';
import { motion } from '../input/motion.js';
import { profile } from '../player/profile.js';
import { U, stage } from '../render/stage.js';
import { trail } from '../world/path.js';
import { ui } from '../ui/ui.js';
import { biome, look, setBiome } from '../world/look.js';

/* How well the feet hold the road, 1 = dry stone. Rain and ice let him slide past the lane and drift back;
   in the air and in a slide there is less to push against. */
const grip = () => (1 - 0.42 * events.wet) * (biome === 2 ? 0.86 : realm(biome) ? realm(biome).slick : 1);
export const act = {
  /* flick: how fast the swipe was, 1 = ordinary. A sharp flick is a sharp push */
  lane(d, flick = 1) {
    if (mode.on) return mode.act.lane(d, flick);
    if (state !== 'playing' || (SAVE.tilt && motion.live)) return;
    const n = clamp(p.lane + d, 0, 2);
    if (n === p.lane) return;
    /* rock on that side: he scrapes along it */
    if (!forks.open(n)) {
      p.lv += d * 5;
      audio.play('thud', 0, { vol: 0.35, rate: 1.7, pan: d * 0.5 });
      return;
    }
    p.from = p.x;
    p.prevX = p.x;
    p.prevLane = p.lane;
    p.lane = n;
    p.to = (n - 1) * LANE;
    p.lt = 0;
    p.laneAge = 0;
    p.lv += d * (p.y > 0.05 ? 5 : 9) * clamp(flick, 0.7, 1.7);
    if (powers.on('mirror')) powers.flash(n);
    audio.play('swish', 0, { pan: d * 0.6, vol: 0.75 + 0.35 * flick, rate: 0.88 + 0.14 * flick });
  },
  jump() {
    if (mode.on) return mode.act.jump();
    if (state !== 'playing' || p.fly > 0 || p.ride) return;
    p.held = true;
    if (p.y > 0.02 && (hero().air || powers.leaf) && !p.air) {
      p.air = 1;
      p.vy = 9.2;
      p.jumpAge = 0;
      audio.play('jump', 0, { rate: 1.25 });
      stage.fx.burst(p.x, p.y + 0.1, 0, 14, 0xbfeaff, 3, 0.12, 0.5, 0);
      goal('jump', 1);
      return;
    }
    if (p.y > 0.02) {
      p.buffer = 0.16;
      return;
    }
    p.slide = 0;
    p.vy = powers.on('feather') ? 11.6 : 10.4;
    p.y = 0.03;
    p.jumpAge = 0;
    p.roll = 0;
    stage.nomad.leap();
    audio.play('jump', 0, { rate: 0.94 + G.speed * 0.003 });
    goal('jump', 1);
  },
  release() {
    if (mode.on) return mode.act.release();
    p.held = false;
  },
  slide() {
    if (mode.on) return mode.act.slide();
    if (state !== 'playing' || p.fly > 0 || p.ride) return;
    if (p.y > 0.02) {
      /* swiping down just before the ground turns the fall into a roll */
      if (p.vy < -1 && p.y < 1.25) p.clean = true;
      p.vy = -24;
      p.qslide = true;
      return;
    }
    p.slide = 0.66;
    p.slideAge = 0;
    profile.add('slide');
    if (p.roll <= 0) audio.play('slide');
  },
  sprint(on) {
    if (mode.on) return mode.act.sprint(on);
    p.sprint = on;
  },
  toss() {
    if (mode.on) return;
    blade.toss();
  },
  dash() {
    if (state !== 'playing' || p.cool > 0 || mode.on) return;
    p.dash = DASH_TIME * (hero().dashMul || 1);
    p.cool = DASH_COOLDOWN * (hero().coolMul || 1);
    G.dashes++;
    cobra.hear(30);
    profile.add('dash');
    audio.play('dash');
    audio.duck(true);
    ui.flash('dash');
    stage.shake = Math.max(stage.shake, 0.35);
    buzz(40);
  }
};
/* is there a hole under the runner? A little of each edge still carries, so a late jump and a short landing count */
export function overPit(slack = 0) {
  for (const o of track.obs)
    if (o.type === 'pit' && !o.gone && Math.abs(G.dist - o.s) < o.hd - slack && Math.abs(p.x - o.x) < o.w - 0.3) return o;
  return null;
}
/* everything that multiplies score, held to three times so that no mix of extras can run away */
export const scoreMul = () => Math.min(3, (powers.on('double') ? 2 : 1) * (events.k && events.k !== 'gold' ? 1.5 : 1) * (G.pact ? 2 : 1));
/* a mistake that did not end the run */
export function slip() {
  cobra.hear(34);
  G.hitThisLevel = true;
  quests.mark('hit');
  director.bad();
}
export function setGoal(lv) {
  const [k, n, t] = GOALS[(lv - 1) % GOALS.length];
  G.goal = { k, n, t, have: 0, done: false };
  G.hitThisLevel = false;
}
export function goal(k, n) {
  if (k !== 'coins') profile.add(k, n);
  const q = G.goal;
  if (!q || q.done || q.k !== k) return;
  q.have = Math.min(q.n, q.have + n);
  if (q.have < q.n) return;
  q.done = true;
  G.goals++;
  director.good(2);
  profile.add('goals');
  coins.add(PAY.goal(G.level) * (hero().tribute || 1));
  G.score += 150 * G.level;
  G.gap = Math.min(100, G.gap + 12);
  G.stamina = Math.min(100, G.stamina + 30);
  audio.play('relic');
  ui.toast('Goal done  +' + 150 * G.level, 'relic');
}
export function comboUp(k) {
  const was = G.combo;
  G.chain = Math.min(7.5, G.chain + k);
  G.combo = Math.min(8, 1 + Math.floor(G.chain));
  if (G.combo > was) audio.play('combo', G.combo);
  G.comboT = 5;
}
export function simulate(dt) {
  /* --- advance --- */
  const run = G.run,
    v0 = baseSpeed(run);
  let want = v0;
  const sprinting = p.sprint && G.stamina > 0 && G.winded <= 0 && p.dash <= 0;
  if (sprinting) {
    G.stamina -= 21 * (hero().drain || 1) * dt;
    want = Math.min(64, want * 1.22);
    if (G.stamina <= 0) {
      G.stamina = 0;
      G.winded = 1.6;
      audio.play('winded');
      ui.toast('Winded', 'warn');
    }
  } else G.stamina = Math.min(100, G.stamina + 1.6 * dt);
  G.sprinting = sprinting;
  if (G.winded > 0) {
    G.winded -= dt;
    want *= 0.84;
  }
  if (p.chill > 0) {
    p.chill -= dt;
    want *= 0.88;
  }
  if (p.stumble > 0) want *= 0.62;
  if (p.mire > 0) {
    p.mire -= dt;
    want *= 0.7;
  }
  /* nothing to push against in the air; a slide starts fast and rubs itself slow, unless the road is wet */
  if (p.y > 0.05 && p.fly <= 0 && !p.ride) want *= 0.98;
  else if (p.slide > 0) want *= lerp(1.06, 0.92 + 0.1 * (1 - grip()), clamp(p.slideAge / 0.66, 0, 1));
  if (p.dash > 0) want = Math.min(65, v0 * 1.55);
  if (powers.on('rush')) want = Math.min(65, Math.max(v0 * 1.5, v0 + 13));
  /* a hill takes speed, and gives it back on the other side */
  want *= 1 - clamp(trail.grade * 0.55, -0.05, 0.06);
  /* he has weight: legs can only add so much speed each second, though losing it is quick */
  const boost = p.dash > 0 || powers.on('rush');
  G.speed += clamp((want - G.speed) * (boost ? 6 : want > G.speed ? 2.4 : 3.6), -34, boost ? 70 : 9) * dt;
  const dz = G.speed * dt,
    prev = G.dist;
  G.dist += dz;
  G.run = G.dist - G.start;
  {
    const R = profile.run;
    R.total += dt;
    R.s.time += dt;
    R.s.dist += dz;
    quests.count('dist', dz);
    const b = biomeAt(G.run);
    R.m.biomes[b] = (R.m.biomes[b] || 0) + dz;
  }
  if (sprinting) goal('sprint', dz);
  G.score += dz * G.combo * scoreMul() * director.bonus;
  /* --- storm --- */
  if (run > 160) {
    const storm = v0 + Math.min(Math.min(2.6, 1 + run / 4200) * diff().storm * director.storm, Math.max(0.8, (64 - v0) * 0.55));
    G.gap = Math.min(100, G.gap + (G.speed - storm) * dt);
  }
  if (G.gap <= 0) {
    /* The storm no longer ends a run. It rolls over him: combo and breath are gone, and for a moment so is the view */
    G.gap = 45;
    G.combo = 1;
    G.chain = 0;
    G.stamina = Math.min(G.stamina, 25);
    p.haze = 2.2;
    p.stumble = 0.45;
    p.safe = Math.max(p.safe, 1.8);
    stage.flash = 1;
    stage.shake = Math.max(stage.shake, 0.7);
    audio.play('dust');
    audio.play('thunder');
    buzz(120);
    ui.toast('The storm rolls over you\ncombo and stamina lost', 'warn');
  }
  /* --- timers --- */
  director.update(dt);
  for (const k of ['stumble', 'safe', 'haze', 'buffer', 'cool', 'roll']) p[k] = Math.max(0, p[k] - dt);
  if (p.dash > 0 && (p.dash -= dt) <= 0) {
    p.dash = 0;
    p.safe = 0.5;
    audio.duck(false);
  }
  p.laneAge += dt;
  p.jumpAge += dt;
  p.slideAge += dt;
  if (G.combo > 1 || G.chain > 0) {
    G.comboT -= dt;
    if (G.comboT <= 0) {
      G.chain = Math.max(0, Math.floor(G.chain) - 1);
      G.combo = 1 + Math.floor(G.chain);
      G.comboT = 1.6;
    }
  }
  /* --- lateral --- */
  const ox = p.x;
  if (SAVE.tilt && motion.live) {
    const k = motion.steer(),
      tgt = k * LANE,
      snap = Math.round(k) * LANE;
    p.x = damp(p.x, lerp(tgt, snap, 0.35), 13, dt);
    p.lane = clamp(Math.round(p.x / LANE) + 1, 0, 2);
    p.to = p.x;
    p.lt = 1;
    p.lv = (p.x - ox) / dt;
  } else {
    /* a spring pulls him to the middle of the lane he chose. It keeps whatever sideways speed he already has, so two quick
       swipes run together and a change of mind has to be braked first */
    const g = grip(),
      hold = g * (p.y > 0.05 ? 0.84 : p.slide > 0 ? 0.9 : 1),
      w = (17.5 + Math.min(G.speed, 40) * 0.14) * hold,
      z = 0.9 - (1 - g) * 0.85,
      h = dt / 3;
    for (let i = 0; i < 3; i++) {
      p.lv += (-w * w * (p.x - p.to) - 2 * z * w * p.lv) * h;
      p.x += p.lv * h;
    }
    const edge = LANE + 0.5;
    if (Math.abs(p.x) > edge) {
      p.x = Math.sign(p.x) * edge;
      p.lv *= -0.3;
    }
    const left = Math.abs(p.x - p.to);
    p.lt = left < 0.12 && Math.abs(p.lv) < 4 ? 1 : clamp(1 - left / Math.max(0.5, Math.abs(p.to - p.from)), 0, 0.99);
    /* feet scrape when the push is hard */
    if (p.lt < 0.6 && p.y === 0 && Math.abs(p.lv) > 7 && Math.random() < dt * 50)
      stage.fx.add(p.x - Math.sign(p.lv) * 0.2, 0.08, 0.25, -p.lv * 0.12, 0.8, 2, 0.13, 0.4, look.dust, -2, 0.5, 2.2);
  }
  forks.hold();
  p.vx = damp(p.vx, (p.x - ox) / dt, 24, dt);
  /* --- vertical: holding the swipe lowers gravity on the way up --- */
  const wasRiding = p.ride;
  p.ride = !!track.ride && G.dist > track.ride.s0 - 1.5 && G.dist < track.ride.s1 + 1;
  if (p.ride !== wasRiding) {
    audio.play('whoosh', 0, { rate: 0.75, vol: 1.2 });
    if (p.ride) ui.hint('');
    else {
      p.vy = Math.min(p.vy, 0);
      p.safe = Math.max(p.safe, 0.5);
      profile.add('cross');
      coins.add(PAY.crossing, 'Across the ravine');
    }
  }
  if (p.fly > 0) {
    p.fly -= dt;
    if (p.fly <= 0 && !p.ride && track.obs.some((o) => o.type === 'pit' && Math.abs(G.dist + G.speed * 0.25 - o.s) < o.hd + G.speed * 0.3))
      p.fly = 0.03;
    p.vy = 0;
    p.y = damp(p.y, 3.3 + Math.sin(U.uTime.value * 2.2) * 0.12, 4.5, dt);
    if (p.fly <= 0) {
      p.fly = 0;
      p.safe = Math.max(p.safe, 1.6);
      for (const o of track.obs) if (!o.gone && !o.passed && o.s - G.dist > -2 && o.s - G.dist < G.speed * 0.95) shatter(o);
    }
  } else if (p.ride) {
    p.vy = p.slide = 0;
    p.qslide = false;
    p.y = damp(p.y, 1.1 + Math.sin(U.uTime.value * 2.2) * 0.08, 7, dt);
  } else if (p.y > 0 || p.vy > 0) {
    const apex = Math.abs(p.vy) < 1.8 ? 0.8 : 1;
    const fell = p.vy;
    /* one arc: about 1.75 m and two thirds of a second, up to 2.4 m while the finger stays down */
    const pull = powers.on('feather') && p.vy > -8 ? 21 : p.vy > 0 && p.held ? 22.5 : p.vy < 0 ? 33 : 31;
    p.vy -= pull * apex * dt;
    p.y += p.vy * dt;
    /* the landing is heard when it is seen, however slow the speaker is */
    if (p.vy > 0) p.thump = false;
    if (p.y > 0 && p.vy < -3 && !p.thump && p.y + p.vy * audio.late() <= 0) {
      p.thump = true;
      audio.play('land', 0, { hit: p.clean && p.qslide ? 0.5 : clamp(-p.vy / 16, 0.45, 1.35) });
    }
    if (p.y <= 0) {
      const impact = -fell,
        neat = p.clean && p.qslide;
      p.clean = false;
      stage.nomad.land(neat ? impact * 0.4 : impact);
      stage.shake = Math.max(stage.shake, clamp(impact / 70, 0, 0.28));
      if (impact > 13 && !neat) cobra.hear(8);
      p.y = 0;
      p.vy = 0;
      p.air = 0;
      if (!p.thump) audio.play('land', 0, { hit: neat ? 0.5 : clamp(impact / 16, 0.45, 1.35) });
      p.thump = false;
      if (neat) {
        /* perfect roll: the speed of the fall goes into the run */
        p.roll = 0.46;
        G.speed = Math.min(65, G.speed * 1.06);
        comboUp(0.35);
        G.score += 20 * G.combo;
        G.gap = Math.min(100, G.gap + 2);
        goal('roll', 1);
        audio.play('roll');
        ui.toast('Perfect roll', 'near');
      } else if (impact > 13 && !p.qslide) G.speed *= 0.965;
      stage.fx.burst(p.x, 0.1, 0, Math.round(3 + impact * 0.35), look.dust, 1.2 + impact * 0.05, 0.16, 0.45, -2);
      if (p.qslide) {
        p.qslide = false;
        act.slide();
      } else if (p.buffer > 0) {
        const h = p.held;
        act.jump();
        p.held = h;
      }
    }
  }
  if (p.slide > 0) {
    p.slide -= dt;
    if (Math.random() < dt * 40)
      stage.fx.add(p.x + rand(-0.3, 0.3), 0.1, 0.4, rand(-1, 1), rand(0.5, 1.6), 3, 0.15, 0.5, look.dust, -3, 0.5, 2);
  }
  track.spawn(G.dist, G.start);
  collide(prev, dt);
  if (state !== 'playing') return dz;
  /* the splash of running into a ford */
  const ford = river.wade(G.dist) && p.y < 0.4;
  if (ford && !G.ford) {
    audio.play('splash');
    stage.fx.burst(p.x, 0.2, -0.6, 26, 0xe8f8ff, 5.5, 0.18, 0.8, -9);
  }
  G.ford = ford;
  /* --- footsteps --- */
  if (p.y === 0 && p.slide <= 0 && !p.ride) {
    /* the sound is sent off early enough to be heard at the very moment the foot is down */
    const N = stage.nomad,
      ahead = (N.phase + N.gait * audio.footLead()) / Math.PI - 0.04,
      m = Math.floor(ahead);
    if (m !== G.heard) {
      G.heard = m;
      const at = G.dist + G.speed * audio.footLead(),
        fx = p.x + (m & 1 ? 0.1 : -0.1),
        wet = river.wade(at) || puddle(fx, at + 0.2) > 0.5;
      audio.play('step', m & 1, {
        pan: m & 1 ? 0.12 : -0.12,
        on: wet ? 'water' : river.onBridge(at) ? 'wood' : '',
        skip: Math.min(0.03, ((ahead - m) * Math.PI) / N.gait)
      });
    }
    const n = Math.floor(N.phase / Math.PI - 0.04);
    if (n !== G.foot) {
      G.foot = n;
      const right = n & 1,
        wet = river.wade(G.dist),
        fx = p.x + (right ? 0.1 : -0.1),
        pool = wet ? 0 : puddle(fx, G.dist + 0.2),
        deck = !wet && river.onBridge(G.dist);
      bits.step(fx, G.dist);
      if (pool > 0.3 && !deck) {
        /* water jumps out sideways from under the sole */
        U.uSplash.value.set(fx, (G.dist + 0.2) % 512, 0);
        for (let i = 0; i < 9; i++) {
          const a = rand(6.28);
          stage.fx.add(
            fx,
            0.06,
            -0.15,
            Math.cos(a) * rand(1, 3),
            rand(1, 2.8),
            Math.sin(a) * 1.6 + 3,
            rand(0.03, 0.08),
            0.45,
            0xe6f2f8,
            -9,
            0.7,
            1.4
          );
        }
      }
      if (wet) {
        stage.fx.burst(p.x + (right ? 0.15 : -0.15), 0.12, 0, 9, 0xe8f8ff, 3.2, 0.13, 0.55, -9);
        stage.fx.add(p.x, 0.1, 0.3, rand(-1, 1), 1.6, 3, 0.3, 0.4, 0xdff2fa, -4, 0.35, 2);
      } else if (!deck) prints.step(p.x, G.dist, right, biome);
      if (!wet && !deck)
        stage.fx.add(p.x + (right ? 0.12 : -0.12), 0.08, 0.2, rand(-0.4, 0.4), 0.7, 2, 0.13, 0.45, look.dust, -1, 0.45, 2.5);
    }
  }
  /* --- level: every 250 m the pace, density and hazard set step up --- */
  const lv = levelOf(G.run);
  if (lv > G.level) {
    if (!G.hitThisLevel) goal('clean', 1);
    G.level = lv;
    setGoal(lv);
    coins.add(hero().tribute ? 4 : PAY.level);
    G.score += 100 * lv;
    G.kick = 0.5;
    audio.play('level', lv);
    ui.levelCard(lv, (LEVELS[lv + tune.lift] || { t: 'Faster and denser' }).t);
    buzz(25);
  }
  quests.tick(dt);
  /* --- biome --- */
  audio.ahead(biomeAt(G.run + 220));
  const reach = Math.floor(G.run / BIOME_LEN);
  if (reach > G.reach) {
    G.reach = reach;
    setBiome(biomeAt(G.run));
    audio.ambient(biome);
    if (biome !== biomeAt(G.run - BIOME_LEN)) audio.play('shift');
    if (biome !== biomeAt(G.run - BIOME_LEN)) ui.biomeCard(BIOMES[biome].name);
  }
  return dz;
}
/* A gust takes him one lane further every now and then, unless he lies low in a slide, flies or dashes. The last one comes early
   enough that he can still get back to the side it blows from */
function blown(o, d, dt) {
  const into = d - (o.s - o.hd),
    left = o.s + o.hd - d;
  if (into < 0 || left < 0) return;
  p.lv += o.dir * 9 * dt;
  if (o.next === undefined) o.next = 0.32;
  if ((o.next -= dt) > 0 || left < G.speed * 0.35) return;
  o.next = 0.74;
  const n = clamp(p.lane + o.dir, 0, 2);
  audio.play('whoosh', 0, { pan: -o.dir * 0.5, vol: 1.1, rate: 0.7 });
  if (n === p.lane || p.slide > 0 || p.fly > 0 || p.ride || p.dash > 0 || powers.on('feather') || !forks.open(n)) return;
  p.from = p.prevX = p.x;
  p.prevLane = p.lane;
  p.lane = n;
  p.to = (n - 1) * LANE;
  p.lt = 0;
  p.laneAge = 0;
  p.lv += o.dir * 8;
  stage.nomad.jolt(0.5, o.dir);
  if (!o.felt) {
    o.felt = true;
  }
}
/* rising water holds his feet; the slabs are dry */
function soaked(o, d) {
  const at = d - o.s;
  if (Math.abs(at) > o.hd || !o.open || p.y > 0.08 || p.fly > 0 || p.ride || p.dash > 0 || powers.on('tide')) return;
  if (o.way.some((w) => at > w[0] - 0.4 && at < w[1] + 0.4 && Math.abs(p.x - (w[2] - 1) * LANE) < 1.5)) return;
  p.mire = 0.14;
  if (Math.random() < 0.35)
    stage.fx.add(p.x + rand(-0.3, 0.3), 0.15, -0.3, rand(-2, 2), rand(1.5, 4), 2, 0.1, 0.5, 0xe2fbf4, -10, 0.8, 1.4);
  if (o.hit) return;
  o.hit = true;
  G.gap -= 4;
  slip();
  audio.play('splash');
  ui.toast('Rising water  the storm gains', 'warn');
}
/* what the tide pearl shrugs off */
const WET = ['wave', 'geyser', 'tentacle'];
export function collide(prev, dt) {
  const d = G.dist,
    height = p.slide > 0 ? 0.72 : 1.62,
    /* in the air he draws his feet up under him */
    feet = p.y + (p.y > 0.12 ? 0.22 : 0);
  for (const o of track.obs) {
    if (o.gone) {
      o.passed = true;
      continue;
    }
    if (o.type === 'pit') {
      if (!o.passed && !o.ravine && fell(o, prev)) return;
      continue;
    }
    if (o.type === 'gale' || o.type === 'flood') {
      if (prev > o.s + o.hd) {
        if (!o.passed && !o.hit) errands.past(o.type);
        o.passed = true;
      } else if (o.type === 'gale') blown(o, d, dt);
      else soaked(o, d);
      if (!o.taught && o.s - o.hd - d < G.speed * 1.7) {
        o.taught = 1;
        if (ui.teach(o.type)) director.breath(0.1);
      }
      continue;
    }
    if (o.type === 'mire') {
      if (prev > o.s + o.hd) o.passed = true;
      else if (
        Math.abs(d - o.s) < o.hd &&
        Math.abs(p.x - o.x) < o.hw &&
        p.y < 0.05 &&
        p.fly <= 0 &&
        !p.ride &&
        p.dash <= 0 &&
        !powers.on('tide')
      ) {
        p.mire = 0.14;
        if (!o.hit) {
          o.hit = true;
          G.gap -= 3;
          audio.play('squelch');
          ui.toast(
            [
              'Quicksand',
              'Bog',
              'Slush',
              'Deep ash',
              'Mud',
              'Crystal dust',
              'Mud',
              'Wet sand',
              'Mud',
              'Quicksand',
              'Scree',
              'Deep snow',
              'Swamp',
              ...of('bog')
            ][o.b] + '  the storm gains',
            'warn'
          );
          stage.fx.burst(p.x, 0.2, 0, 8, BIOMES[o.b].dust, 2.4, 0.16, 0.6, -4);
        }
      } else if (!o.taught && o.s - d < G.speed * 2 && o.s > d) {
        o.taught = 1;
        if (ui.teach('mire')) director.breath(0.1);
      }
      continue;
    }
    let [hd, y0, y1] = HIT[o.type];
    /* the post in the middle of the blades */
    if (o.type === 'rotor' && Math.abs(p.x) < 0.85) y1 = 9;
    if (o.type === 'spike' && !o.go) continue;
    if (o.type === 'swing') y0 = o.yb;
    if (o.type === 'beam') {
      y0 = o.yb - 0.14;
      y1 = o.yb + 0.14;
    }
    if (o.type === 'snap') y1 = o.yt;
    /* fallen bamboo lies on the road or hangs above it */
    if (o.hy) [y0, y1] = o.hy;
    if (o.type === 'topple' && o.a < 0.95) y1 = 9;
    if (y1 > 2.1 && y0 === 0 && o.type !== 'beam' && powers.on('feather')) y1 = 2.1;
    const a = o.s - hd - 0.22,
      b = o.s + hd + 0.22,
      gx = Math.abs(p.x - o.x) - o.hw - 0.24;
    if (o.passed) continue;
    if (p.fly > 0 || powers.on('veil') || (powers.on('tide') && WET.includes(o.type))) {
      if (prev > b) o.passed = true;
      continue;
    }
    if (!o.taught && o.s - d < G.speed * 2.1 && o.s > d) {
      o.taught = 1;
      if (ui.teach(o.type)) director.breath(0.12);
    }
    if (d < a) {
      continue;
    }
    if (prev > b) {
      o.passed = true;
      if (!o.hit) errands.past(o.type);
      if (['block', 'slider', 'boulder', 'swing', 'drop', 'topple', 'shard', 'press', 'spire'].includes(o.type))
        audio.play('whoosh', 0, { pan: clamp((o.x - p.x) / 3, -1, 1), vol: clamp(G.speed / 26, 0.4, 1.3), rate: 0.85 + G.speed / 90 });
      if (o.out && p.laneAge < 0.24 && !o.hit) director.late();
      if (!o.hit && o.near) {
        comboUp(1);
        knock(o, Math.sign(o.x - p.x) || 1, 0.16, 0.2);
        G.score += 25 * G.combo;
        G.near++;
        director.good();
        goal('near', 1);
        if (hero().grace) {
          coins.add(hero().grace);
          charm.add(hero().grace);
        }
        ui.toast('Near miss', 'near');
        audio.play('near');
      }
      continue;
    }
    const overlap = gx < 0 && o.live && feet < y1 && p.y + height > y0;
    if (!overlap) {
      if (gx >= 0) o.out = 1;
      if (gx < 0) {
        if (
          (!o.live && o.type === 'geyser') ||
          (y0 === 0 && y1 < 5 && (p.jumpAge < 0.34 || p.y < y1 + 0.4)) ||
          (y0 > 0 && p.slideAge < 0.26)
        )
          o.near = 1;
      } else if (o.live && (gx < 0.55 || (p.laneAge < 0.42 && Math.abs(p.prevX - o.x) < o.hw + 0.24))) o.near = 1;
      continue;
    }
    if (o.hit) continue;
    /* the benefit of the doubt: just jumped, just ducked, already over the middle and landing, or already leaving the lane */
    if (p.dash <= 0 && y0 === 0 && y1 < 1.2 && ((p.vy > 0 && p.jumpAge < 0.15) || (p.y > 0.02 && p.vy < 0 && d > o.s - 0.05))) {
      o.near = 1;
      o.passed = true;
      continue;
    }
    if (p.dash <= 0 && y0 > 0 && p.slide > 0) {
      o.near = 1;
      o.passed = true;
      continue;
    }
    /* he was past the middle of it before he stepped over: nothing left there to run into */
    if (p.dash <= 0 && o.out && p.laneAge < 0.4 && d > o.s) {
      o.near = 1;
      o.passed = true;
      continue;
    }
    const leaving =
      p.dash <= 0 &&
      p.lt < 1 &&
      (p.to - p.from) * (p.x - o.x) >= 0 &&
      Math.abs(p.to - o.x) > o.hw + 0.1 &&
      ['block', 'slider', 'low', 'over', 'drop', 'boulder', 'geyser', 'spire', 'spike', 'press', 'avalanche', 'bolt', 'swoop'].includes(
        o.type
      );
    if (leaving) {
      o.hit = o.passed = true;
      if (p.safe <= 0) {
        slip();
        p.stumble = 0.35;
        p.safe = 0.5;
        stage.nomad.jolt(0.7, Math.sign(p.x - o.x) || 1);
        knock(o, Math.sign(o.x - p.x) || 1, 0.8, 0.4);
        G.gap -= 8;
        stage.shake = Math.max(stage.shake, 0.3);
        audio.play('stumble');
        buzz(35);
        ui.toast('Clipped  the storm gains', 'warn');
      }
      continue;
    }
    o.hit = true;
    if (p.dash > 0) {
      smashObstacle(o);
      continue;
    }
    /* clipping the side of something solid shoves the runner back instead of ending the run */
    if (
      o.out &&
      p.laneAge < 0.28 &&
      forks.open(p.prevLane) &&
      ['block', 'low', 'over', 'slider', 'spire', 'spike', 'press'].includes(o.type) &&
      !(SAVE.tilt && motion.live)
    ) {
      const back = p.prevLane;
      p.prevLane = p.lane;
      p.lane = back;
      p.from = p.x;
      p.to = (back - 1) * LANE;
      p.lt = 0;
      p.laneAge = 1;
      /* thrown back off the side of it */
      p.lv = -p.lv * 0.55 + Math.sign(p.x - o.x) * 7;
      stage.nomad.jolt(1, Math.sign(p.x - o.x) || 1);
      knock(o, Math.sign(o.x - p.x) || 1, 1, 0.5);
      slip();
      p.stumble = 0.4;
      p.safe = 0.5;
      G.gap -= 8;
      stage.shake = Math.max(stage.shake, 0.5);
      audio.play('stumble');
      buzz(40);
      debris.spray(o.x + Math.sign(p.x - o.x) * o.hw, 1, 0, 4, BIOMES[o.b].dust, Math.sign(p.x - o.x) * 3, 2, -3, 0.5);
      ui.toast('Clipped  the storm gains', 'warn');
      continue;
    }
    if (p.safe > 0) continue;
    if (o.type === 'spore') {
      G.stamina = Math.max(0, G.stamina - 35);
      slip();
      p.haze = 3;
      G.chain = 0;
      G.combo = 1;
      p.safe = 0.4;
      audio.play('stumble');
      ui.toast('Spore haze  -35 stamina', 'warn');
      stage.fx.burst(p.x, 1.3, 0, 14, 0xb26bff, 2.5, 0.3, 1, 0);
    } else if (STAGGER[o.type]) {
      slip();
      p.stumble = 0.55;
      p.safe = 1.1;
      G.speed *= 0.86;
      stage.nomad.jolt(1.3, Math.sign(p.x - o.x) || 1);
      G.gap -= 18;
      G.chain = 0;
      G.combo = 1;
      stage.shake = Math.max(stage.shake, 0.6);
      audio.play('stumble');
      if (o.type === 'shard') p.chill = 2;
      ui.toast(
        o.type === 'shard' ? 'Chilled  the storm gains' : o.type === 'twister' ? 'Tossed  the storm gains' : 'Stumble  the storm gains',
        'warn'
      );
      if (['swing', 'wave'].includes(o.type)) {
        stage.nomad.sqv -= 2;
        if (o.type === 'wave') {
          audio.play('splash');
          stage.fx.burst(p.x, 0.8, 0, 22, 0xeafcff, 5, 0.2, 0.9, -6);
        }
        continue;
      }
      if (o.type === 'twister') {
        const to = p.lane === 1 ? pick([0, 2]) : 1;
        p.prevLane = p.lane;
        p.lane = to;
        p.from = p.x;
        p.to = (to - 1) * LANE;
        p.lt = 0;
        p.vy = 8.6;
        p.y = Math.max(p.y, 0.05);
        p.safe = 1.6;
        o.passed = true;
        continue;
      }
      debris.spray(o.x, 0.9, 0, 6, o.type === 'shard' ? 0xdff4ff : 0x8a5a2c, 0, 3, -4, 0.5);
      stage.fx.burst(p.x, 0.8, -0.2, 14, o.type === 'shard' ? 0xdff4ff : 0xb98542, 4, 0.14, 0.8);
      buzz(50);
      o.gone = o.passed = true;
    } else if (powers.absorb()) {
      if (!['geyser', 'beam'].includes(o.type)) shatter(o);
      else o.passed = true;
    } else if (secondWind()) {
      if (['geyser', 'beam'].includes(o.type)) o.passed = true;
      else shatter(o);
    } else {
      knock(o, Math.sign(o.x - p.x) || 1, 0.5, 1.3);
      go('gameover', o.type);
      return;
    }
  }
  for (const m of track.motes) {
    if (m.s > d + 1 || m.dead) continue;
    if (m.c && d - m.s < 1.4 && Math.abs(m.x - p.x) < 1.05 && Math.abs(m.y - (p.y + 0.85)) < 1.2) {
      m.dead = true;
      /* with double coins on, it is worth two everywhere: in the purse, for goals and for missions */
      const worth = coins.add(COIN[m.c], '', true);
      goal('coins', worth);
      quests.count('coins', worth);
      quests.mark('coin');
      charm.add(Math.min(5, COIN[m.c]));
      audio.play('coin', 0, {
        rate: [0, 1, 1.22, 0.8][m.c] + Math.min(0.5, (G.coinRun = d - (G.coinAt || 0) < 9 ? (G.coinRun || 0) + 1 : 0) * 0.035)
      });
      G.coinAt = d;
      stage.fx.burst(m.x, m.y, -0.2, 4, [0, 0xd98a4a, 0xdfeaff, 0xffcf4a][m.c], 2.2 + m.c * 0.6, 0.04 + m.c * 0.012, 0.3 + m.c * 0.1, 0);
      continue;
    }
    if (m.c) continue;
    if (d - m.s < 1.4 && Math.abs(m.x - p.x) < 1 && Math.abs(m.y - (p.y + 0.85)) < 1.15) {
      m.dead = true;
      G.stamina = Math.min(100, G.stamina + 7);
      comboUp(0.1);
      goal('motes', 1);
      G.score += 5 * G.combo;
      audio.play('chime', Math.min(14, Math.floor(G.chain * 4)));
      stage.fx.burst(m.x, m.y, -0.2, 5, look.mote, 2.4, 0.045, 0.32, 0);
    }
  }
  const it = track.item;
  if (it && Math.abs(it.s - d) < 1.3 && Math.abs(it.x - p.x) < 1.25 && p.y < 2.4) {
    track.took = { x: it.x, at: U.uTime.value };
    track.item = null;
    satchel.take(it.k);
  }
  finds.collect();
  const r = track.relic;
  if (r && Math.abs(r.s - d) < 1.1 && Math.abs(r.x - p.x) < 1.15 && p.y < 2) {
    track.had = { x: r.x, s: r.s, at: U.uTime.value };
    track.relic = null;
    const what = found(r.b);
    persist();
    comboUp(1);
    G.score += 200;
    audio.play('relic');
    stage.fx.burst(r.x, 1.2, 0, 22, 0xffe2a0, 4, 0.16, 1, -2);
    ui.toast(what, 'relic');
  }
}
/* returns true when the run ended */
function fell(o, prev) {
  const d = G.dist,
    late = Math.min(o.hd * 0.4, 0.45 + G.speed * 0.035),
    over = Math.abs(p.x - o.x) < o.w - 0.35;
  if (!o.taught && o.s - o.hd - d < G.speed * 2 && o.s > d) {
    o.taught = 1;
    if (ui.teach(o.w > 4 ? 'gap' : 'broken')) director.breath(0.12);
  }
  if (prev > o.s + o.hd - late) {
    o.passed = true;
    if (o.crossed) {
      profile.add('gap');
      comboUp(0.5);
      G.score += 25 * G.combo;
    }
    return false;
  }
  if (d < o.s - o.hd + late || !over) return false;
  if (p.y > 0.03 || p.fly > 0) {
    o.crossed = p.fly <= 0;
    return false;
  }
  if (p.dash > 0 || p.safe > 0 || powers.on('veil')) return false;
  /* whatever saves a runner from a wall also throws him clear of a hole */
  const saved = powers.absorb() || secondWind();
  if (!saved) {
    go('gameover', 'pit');
    return true;
  }
  p.vy = 10.4;
  p.y = 0.05;
  p.slide = 0;
  o.passed = true;
  return false;
}
/* Zynep's gift: once in a run, a fall is not the end */
export function secondWind() {
  if (!hero().rise || G.risen) return false;
  G.risen = 1;
  slip();
  p.safe = 2.6;
  p.stumble = 0.5;
  G.gap = Math.max(G.gap, 40);
  audio.play('relic');
  buzz(60);
  ui.toast('Second wind', 'power');
  stage.fx.burst(p.x, 1, 0, 18, 0xff7fa6, 4, 0.1, 0.9, -1);
  return true;
}
export function smashObstacle(o) {
  cobra.hear(24);
  goal('smash', 1);
  if (hero().loot) coins.add(hero().loot);
  if (['geyser', 'spore', 'beam', 'twister'].includes(o.type)) {
    o.passed = true;
    return;
  }
  shatter(o);
  if (o.type === 'swing') o.gone = false;
  G.score += 50 * G.combo;
  comboUp(0.5);
  stage.shake = Math.max(stage.shake, 0.45);
}
