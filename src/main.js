import './styles/index.css';
import * as THREE from 'three';
import { audio } from './audio/audio.js';
import { score } from './audio/score.js';
import { SOUND } from './audio/bank.js';
import { REDUCED, TOUCH, installed } from './core/device.js';
import { $, clamp, damp, rand } from './core/helpers.js';
import { COUNT, SAVE, persist } from './core/save.js';
import { LAKE, LANDS, SEA, realm } from './data/biomes.js';
import { SKINS } from './data/cloaks.js';
import { HEROES, OUTFITS } from './data/heroes.js';
import { GOALS, baseSpeed, levelOf, levelSpeed, tune } from './data/levels.js';
import { POWERS } from './data/powers.js';
import { debris } from './game/debris.js';
import { buildGear, carpet, coinMesh, falcon, gearFx, guardMesh, iconTex, pick3d, updateGear } from './game/gear-effects.js';
import { mind } from './game/jinn-mind.js';
import { warden } from './game/jinn.js';
import { cobra } from './game/cobra.js';
import { errands } from './game/errands.js';
import { titan } from './game/titans.js';
import { REALM_TRAPS, boltShape } from './game/realm-traps.js';
import { sample } from './world/titans/blows.js';
import { COIN } from './data/economy.js';
import { hoard } from './game/hoard.js';
import { finds } from './game/finds.js';
import { forks } from './game/forks.js';
import { riddle } from './game/riddle.js';
import { satchel } from './game/satchel.js';
import { streak } from './game/streak.js';
import { blade } from './game/khanjar.js';
import { Nomad } from './game/nomad.js';
import { GEO, buildTrack, give } from './game/obstacles.js';
import { charm } from './game/charm.js';
import { director } from './game/director.js';
import { events } from './game/events.js';
import { coins, powers, revive } from './game/powerups.js';
import { quests } from './game/quests.js';
import { tickets } from './game/tickets.js';
import { act, overPit, simulate } from './game/rules.js';
import { G, go, p, resetRun, state, plan } from './game/state.js';
import { simurgh } from './game/simurgh.js';
import { HIT, track } from './game/track.js';
import { twins } from './game/twins.js';
import { mode } from './race/mode.js';
import { room } from './race/room.js';
import { voice } from './race/voice.js';
import { clock, race } from './race/race.js';
import { hud } from './race/hud.js';
import { ghosts } from './race/ghosts.js';
import { course } from './race/course.js';
import { forLater, ready } from './race/ready.js';
import { input } from './input/controls.js';
import { motion } from './input/motion.js';
import { session } from './account/session.js';
import { cloud } from './player/cloud.js';
import { BADGES, profile } from './player/profile.js';
import { trove } from './player/trove.js';
import { Burst } from './render/burst.js';
import { fit, resize, updateCamera } from './render/camera.js';
import { pace, perf } from './render/performance.js';
import { mirror, reflects } from './render/mirror.js';
import { post } from './render/post.js';
import { U, stage } from './render/stage.js';
import { weldAll } from './render/weld.js';
import { photos, placeholders } from './render/photos.js';
import { loadFlora } from './render/flora.js';
import { loadStones } from './render/stones.js';
import { TEX, buildTextures } from './render/textures.js';
import { vault } from './render/vault.js';
import { app } from './ui/install.js';
import { notify } from './ui/notify.js';
import { push } from './pwa/push.js';
import { guide } from './ui/guide.js';
import { reward } from './ui/reward.js';
import { ui } from './ui/index.js';
import { buildLife, flock, jellies } from './world/life.js';
import { biome, look, setBiome, syncZone } from './world/look.js';
import { herds } from './world/herds.js';
import { landmarks } from './world/landmarks.js';
import { buildScenery } from './world/scenery.js';
import { buildSilhouettes, buildSky } from './world/sky.js';
import { buildGround, groundMats, groundMesh, scenery, silMeshes, zone } from './world/terrain.js';
import { WEATHER, buildStorm, cardMesh, particleMesh } from './world/weather.js';
import { buildSealife } from './world/sealife.js';
import { bendAt } from './world/path.js';
import { bits } from './world/bits.js';
import { buildPrints, prints } from './world/prints.js';
import { buildRivers, river, riverParts } from './world/rivers.js';
import { purchase } from './ui/purchase.js';
import { buildMood } from './world/mood.js';
import { buildLights, updateWorld } from './world/world.js';

/* what the music was told last: it goes on while the road stands still behind the reward room */
let heard = null;
export function update(dt) {
  /* the guide card holds the run exactly as Pause does */
  if (state === 'paused' || (guide.on && state === 'playing')) {
    updateCamera(dt);
    return;
  }
  if (G.slow < 1 && state === 'playing') G.slow = Math.min(1, G.slow + dt * 1.1);
  const real = dt;
  if (state === 'playing') dt *= G.slow * (powers.on('slow') ? 0.58 : 1) * powers.calm;
  U.uTime.value += dt;
  let dz = 0;
  if (mode.on) dz = race.update(dt);
  else if (state === 'menu') {
    dz = 8.5 * dt;
    G.dist += dz;
    G.speed = 8.5;
  } else if (state === 'calibrating') {
    dz = 9 * dt;
    G.dist += dz;
    G.run = 0;
    G.speed = 9;
    G.calib += dt;
    track.spawn(G.dist, G.start);
    const b = Math.floor(G.calib / 0.55);
    if (b > G.beep && b < 4) {
      G.beep = b;
      audio.play('ready');
    }
    const tilt = SAVE.tilt && motion.live;
    if (tilt && G.calib > 0.5) G.samples.push(motion.angle);
    ui.set('nrsw-calmsg', tilt ? 'Hold steady' : 'Get ready');
    ui.set('nrsw-calsub', SAVE.smart ? `Challenge ${director.tier} of 10` : '');
    if (G.calib > 1.8) {
      if (G.samples.length) {
        SAVE.neutral = G.samples.reduce((a, c) => a + c, 0) / G.samples.length;
        persist();
      }
      go('playing');
    }
  } else if (state === 'playing') {
    input.poll();
    dz = simulate(dt);
  } else if (state === 'gameover') {
    const was = G.dead;
    G.dead += dt;
    if (!REDUCED && G.cause !== 'storm' && G.dead < 0.9) dt *= 0.5;
    G.speed = damp(G.speed, 0, G.cause === 'storm' ? 1.4 : 2.6, dt);
    dz = G.speed * dt;
    G.dist += dz;
    const hole = p.y <= 0.3 && overPit();
    if (p.y > 0 || p.vy > 0 || hole || p.y < 0) {
      p.vy -= 24 * dt;
      p.y = Math.max(-12, p.y + p.vy * dt);
      if (p.y <= 0 && !hole && p.y > -0.6) {
        p.y = 0;
        p.vy = p.vy < -3 ? -p.vy * 0.32 : 0;
        if (p.vy > 0) {
          audio.play('thud');
          stage.shake = Math.max(stage.shake, 0.3);
          stage.fx.burst(p.x, 0.1, 0, 6, look.dust, 2, 0.25, 0.6, -2);
        }
      }
    }
    p.vx = damp(p.vx, 0, 8, dt);
    p.slide = 0;
    if (was < 0.95 && G.dead >= 0.95) ui.results();
  }
  const near = state === 'menu' ? 0.25 : state === 'gameover' && G.cause === 'storm' ? 1 : clamp(1 - G.gap / 42, 0, 1);
  G.stormK = damp(G.stormK || 0, near, 2.5, dt);
  if (!mode.on) {
    events.update(dt);
    track.update(dt, G.dist);
    warden.update(dt);
    cobra.update(dt);
    titan.update(dt);
    errands.update();
    blade.update(dt);
  }
  updateGear(dt);
  stage.nomad.update(dt, p, G.speed, state === 'gameover' && G.cause !== 'storm' ? 'dead' : 'run');
  stage.fx.update(dt, dz);
  debris.update(dt, dz);
  ui.meter();
  prints.update(G.dist);
  updateWorld(
    dt,
    G.dist,
    dz,
    1 +
      (p.haze > 0 ? Math.min(1, p.haze) * 1.3 : 0) +
      events.dust * 0.85 +
      (state === 'gameover' && G.cause === 'storm' ? Math.min(2.5, G.dead * 3) : 0),
    state === 'menu' ? 0 : G.stormK
  );
  if (p.dash > 0 && !REDUCED)
    for (let i = 0; i < 2; i++)
      stage.fx.add(p.x + (i ? 1 : -1) * rand(0.8, 1.9), rand(0.2, 2.4), rand(-3, 0), 0, 0, 14, 0.07, 0.35, 0x9fe4ff, 0, 0.6, 1);
  /* past 24 m/s the wind draws lines at the edges of the road */
  if (state === 'playing' && G.speed > 24 && !REDUCED && Math.random() < dt * (G.speed - 24) * 2)
    stage.fx.add((Math.random() < 0.5 ? -1 : 1) * rand(3, 5.5), rand(0.3, 3), rand(-22, -8), 0, 0, 16, 0.045, 0.7, 0xf2e6d2, 0, 0.6, 1);
  /* storm presentation: distance, lightning, thunder */
  const sz = state === 'menu' ? 16 : 6 + G.gap * 0.5;
  stage.stormWall.position.z = damp(stage.stormWall.position.z, sz, 2, dt);
  stage.stormWall.visible = stage.camT < 0.98 && !mode.on;
  stage.nextFlash -= dt;
  if (stage.nextFlash < 0) {
    const far = !!(realm(biome) && realm(biome).flash); // over the Thunder Peaks there is always lightning somewhere
    stage.nextFlash = rand(3, 9) * (cobra.storm || far ? 0.6 : 1.3 - G.stormK);
    stage.flash = 1;
    if (((G.stormK > 0.2 || cobra.storm || far) && state === 'playing') || state === 'menu')
      audio.play('thunder', 0, { vol: state === 'menu' || (far && G.stormK < 0.2) ? 0.3 : 0.45 + G.stormK * 0.5 });
  }
  stage.flash = Math.max(0, stage.flash - dt * 3.2);
  stage.stormWall.material.uniforms.uFlash.value = REDUCED ? 0 : stage.flash * stage.flash;
  ui.css('nrsw-dark', 'opacity', (state === 'menu' ? 0 : G.stormK * 0.92).toFixed(2));
  post.ca = damp(post.ca, p.dash > 0 && !REDUCED ? 0.02 : 0, 8, dt);
  post.blur = damp(
    post.blur,
    state !== 'playing' || REDUCED
      ? 0
      : (p.dash > 0 ? 0.2 : 0) + (SAVE.focus ? 0 : (G.sprinting ? 0.1 : 0) + clamp((G.speed - 20) / 24, 0, 1) * 0.08),
    6,
    dt
  );
  post.vig = damp(post.vig, p.dash > 0 ? 0.9 : p.haze > 0 ? 0.6 : 0, 6, dt);
  audio.setStorm(state === 'gameover' ? 0 : G.stormK);
  audio.setWind(state === 'playing' ? clamp((G.speed - 8) / 60, 0, 1) : state === 'menu' ? 0.12 : 0, p.y > 0.1);
  audio.tick(clamp((G.speed - 12) / 25, 0, 1), state === 'playing');
  score.scene(
    audio,
    real,
    (heard = {
      level: G.level + tune.lift * 0.5,
      combo: G.combo,
      danger: state === 'playing' ? G.stormK : 0,
      speed: G.speed,
      biome,
      state,
      playing: state === 'playing',
      dead: state === 'gameover',
      cloth: stage.nomad.cloak.stir(),
      paused: state === 'paused',
      slow: powers.on('slow'),
      dazed: p.haze > 0 || p.mire > 0,
      night: events.night,
      rain: events.rain,
      dust: events.dust,
      quake: events.quake,
      gold: events.gold,
      river: river.near(G.dist)
    })
  );
  updateCamera(real);
  if (mode.on) race.hud();
  else if (state === 'playing' || state === 'gameover') ui.hud();
}
/* Milliseconds between pictures when nobody is steering. The road needs every frame; a menu does not, and a paused game
   needs a new picture only when something on it has changed. Counted in frames, this is most of what a phone's battery
   is spent on between runs. */
let since = 0,
  was = '';
export function idle(t) {
  const now = state + document.body.dataset.sheet;
  if (now !== was) {
    was = now;
    since = t;
    stage.fresh = true;
  }
  if (vault.on) return reward.still ? 33 : 0;
  if (state === 'playing' || state === 'calibrating') return 0;
  const still = t - since;
  if (state === 'paused') return stage.fresh || still < 400 ? 33 : 1000;
  if (state === 'gameover') return still < 2600 ? 0 : still < 30000 ? 33 : 100;
  if (ui.sheet && ui.sheet.dataset.preview !== 'true') return 66;
  return still < 90000 ? 33 : 66;
}
export let lastRaf = 0;
export function frame(t) {
  requestAnimationFrame(frame);
  pace.tick(t - lastRaf);
  lastRaf = t;
  if (document.hidden) {
    stage.last = t;
    return;
  }
  pace.idle = idle(t);
  if (!pace.ready(t)) return;
  const raw = Math.min(0.25, (t - stage.last) / 1000 || 0.016);
  stage.last = t;
  perf.sample(raw);
  stage.fresh = false;
  const dt = pace.idle ? Math.min(raw, 0.1) : pace.smooth(raw),
    n = Math.ceil(dt / 0.022);
  perf.ease(raw);
  if (vault.on) {
    vault.update(raw);
    if (heard) score.scene(audio, raw, heard);
    U.uTime.value += raw;
    post.show(vault.scene, vault.camera);
    return;
  }
  photos.update(raw > pace.gap / 720, state !== 'playing');
  for (let i = 0; i < n; i++) update(dt / n);
  post.render();
}
/* Draws every single thing there is once, also what is hidden or out of sight: its shaders and shadows are then ready. A
   shader that is built when something first appears costs a phone several pictures in the middle of a run. */
function warm() {
  const was = [],
    wait = new Set();
  /* what belongs to the races is made ready when somebody wants to race */
  forLater().forEach((top) => top.traverse((o) => wait.add(o)));
  stage.scene.traverse((o) => {
    if ((!o.isMesh && !o.isGroup) || wait.has(o)) return;
    was.push([o, o.visible, o.frustumCulled]);
    o.visible = true;
    o.frustumCulled = false;
  });
  /* Shadows of plain things. Which shader three.js takes for them depends on what was drawn just before, so every kind is
     drawn here: each way a surface can face, single and in numbers, with a picture on it and without */
  const g = new THREE.BoxGeometry(0.01, 0.01, 0.01),
    dots = [];
  for (const map of [null, TEX.grit.map])
    for (const side of [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide])
      for (const many of [1, 0]) {
        const mat = new THREE.MeshBasicMaterial({ side, map, colorWrite: false, depthWrite: false }),
          m = many ? new THREE.InstancedMesh(g, mat, 1) : new THREE.Mesh(g, mat);
        if (many) m.setMatrixAt(0, new THREE.Matrix4());
        m.castShadow = true;
        m.frustumCulled = false;
        m.position.set(0, 1, -5);
        stage.scene.add(m);
        dots.push(m);
      }
  post.warm();
  for (const m of dots) {
    stage.scene.remove(m);
    m.material.dispose();
    if (m.dispose) m.dispose();
  }
  g.dispose();
  for (const [o, v, f] of was) {
    o.visible = v;
    o.frustumCulled = f;
  }
}
export async function boot() {
  audio.load(installed());
  profile.load();
  cloud.load();
  const bar = $('nrsw-loadbar'),
    breathe = (v) => {
      bar.style.transform = `scaleX(${v})`;
      return new Promise((r) => setTimeout(r, 0));
    };
  try {
    stage.renderer = new THREE.WebGLRenderer({ canvas: $('nrsw-canvas'), antialias: false, powerPreference: 'high-performance' });
  } catch (e) {
    $('nrsw-loadmsg').textContent = 'This game needs WebGL, which this browser has turned off or does not support.';
    return;
  }
  stage.renderer.toneMapping = THREE.ACESFilmicToneMapping;
  stage.renderer.toneMappingExposure = 1;
  stage.renderer.shadowMap.enabled = true;
  stage.renderer.shadowMap.type = TOUCH ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  stage.maxAniso = Math.min(TOUCH ? 4 : 8, stage.renderer.capabilities.getMaxAnisotropy());
  if (SAVE.autoDiv) pace.div = SAVE.autoDiv;
  post.scale = SAVE.autoScale;
  stage.scene = new THREE.Scene();
  stage.scene.fog = new THREE.FogExp2(0xffffff, 0.01);
  stage.camera = new THREE.PerspectiveCamera(60, 1, 0.12, 1000);
  placeholders();
  resetRun();
  /* first what has to be there before anything can be built, then the photographs */
  const kits = Promise.all([loadStones(), loadFlora()]),
    pictures = kits.then(() => photos.first([G.order[0]]));
  await buildTextures((k) => (bar.style.transform = `scaleX(${0.7 * k})`));
  await kits;
  buildLights();
  buildSky();
  buildSilhouettes();
  buildGround();
  buildRivers();
  buildPrints();
  await breathe(0.75);
  buildScenery();
  landmarks.build();
  herds.build();
  bits.build();
  stage.weather = WEATHER.map((w) => particleMesh(Object.assign({}, w, { n: Math.round(w.n * 1.4) })));
  stage.wisps = particleMesh({ n: 240, size: 0.5, asp: 2.4, col: 0x332222, a: 0.5, vel: [0, 0, 0], sway: 1, add: 0 });
  buildStorm();
  stage.shafts = cardMesh(16, 0);
  stage.mist = cardMesh(22, 1);
  buildLife();
  buildSealife();
  stage.fx = new Burst(260);
  await breathe(0.88);
  buildTrack();
  warden.build();
  cobra.build();
  blade.build();
  finds.build();
  forks.build();
  riddle.build();
  buildGear();
  race.build();
  buildMood();
  debris.init();
  weldAll(stage.scene);
  stage.nomad = new Nomad();
  /* what the lake of the races mirrors, besides what its scenery adds (world/lake.js) */
  for (const o of [
    stage.sky,
    stage.hemi,
    stage.sun,
    stage.fill,
    groundMesh,
    stage.nomad.root,
    stage.nomad.fused.group,
    ...stage.nomad.loose()
  ])
    reflects(o);
  silMeshes.forEach((m) => m.userData.b === LAKE && reflects(m));
  post.init();
  setBiome(G.order[0], true);
  audio.ambient(G.order[0]);
  syncZone(G.dist);
  track.clear(1e12);
  const healed = streak.heal();
  ui.init();
  hud.init();
  if (healed) ui.toast(streak.news, 'relic');
  streak.gifts();
  notify.init();
  input.init();
  resize();
  addEventListener('resize', resize);
  setInterval(fit, 1000);
  if ((SAVE.tilt || SAVE.motion) && !motion.asks.length) motion.enable();
  addEventListener('orientationchange', () => setTimeout(resize, 200));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      persist();
      profile.save();
      cloud.leave();
      if (state === 'playing') go('paused');
      profile.park();
      if (audio.ctx) audio.ctx.suspend();
    } else {
      audio.wake();
      /* it may be another day by now */
      if (state === 'menu' && !ui.sheet && !vault.on) ui.menuLine();
    }
  });
  $('nrsw-canvas').addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (state === 'playing') go('paused');
  });
  $('nrsw-canvas').addEventListener('webglcontextrestored', () => photos.again());
  /* compile every biome's shaders up front so transitions do not stall */
  update(0.016);
  scenery.forEach((m) => {
    if (m.userData.b === LAKE) return;
    m.visible = true;
    m.count = m.userData.all = Math.max(1, m.count);
    m.userData.near = Math.max(1, m.userData.near);
  });
  stage.weather.forEach((m) => (m.visible = true));
  silMeshes.forEach((m) => (m.visible = m.userData.b !== LAKE));
  riverParts().forEach((m) => (m.visible = true));
  jellies.visible = flock.visible = stage.wisps.visible = true;
  stage.stormSides.forEach((m) => (m.visible = true));
  for (const k in TEX) for (const q of ['map', 'normal', 'orm']) if (TEX[k][q]) stage.renderer.initTexture(TEX[k][q]);
  for (const k in iconTex) stage.renderer.initTexture(iconTex[k]);
  for (const m of groundMats.slice(0, 4)) {
    groundMesh.material = m;
    post.render();
  }
  groundMesh.material = groundMats[0];
  for (let b = 0; b < LANDS; b++)
    for (const t of ['topple', 'boulder', 'slider', 'swing', 'drop', 'geyser']) track.add(b, t, 1, G.dist + 20);
  for (let b = 0; b < LANDS; b++) {
    track.add(b, 'spire', 1, G.dist + 20);
    track.pit(b, 0, 2, G.dist + 20, 3);
    track.pit(b, 0, 2, G.dist + 20, 3, true);
    for (const t of ['spike', 'press', 'rotor']) track.add(b, t, 1, G.dist + 20);
    track.mire(b, 1, G.dist + 20, 3);
  }
  for (const t of ['tentacle', 'wave']) track.add(SEA, t, 1, G.dist + 20);
  for (let b = 0; b < LANDS; b++)
    for (const t of realm(b) ? new Set(realm(b).hazards) : []) if (REALM_TRAPS[t]) track.add(b, t, 1, G.dist + 20);
  for (const t of ['log']) track.add(1, t, 1, G.dist + 20).a = 0.5;
  for (let b = 0; b < LANDS; b++)
    for (const t of ['low', 'over', 'block']) {
      track.add(b, t, 1, G.dist + 20);
      if (t !== 'block') track.add(b, t, 1, G.dist + 20, true);
    }
  for (const t of ['beam', 'twister', 'snap', 'spore', 'tumble', 'shard']) track.add(5, t, 1, G.dist + 20);
  stage.nomad.aura.visible = true;
  track.motes.push({ s: G.dist + 8, x: 0, y: 1 }, { s: G.dist + 9, x: 1, y: 1, c: 1 });
  track.relic = { s: G.dist + 9, x: -1, b: 0 };
  track.item = { s: G.dist + 9, x: 1, k: 'magnet' };
  debris.spray(0, 1, -5, 2, 0xffffff, 0, 0, 0);
  debris.update(0.001, 0);
  track.update(0.001, G.dist);
  for (let b = 0; b < LANDS; b++) {
    forks.warm(b);
    track.add(b, 'guard', 1, G.dist + 20);
  }
  forks.show(true);
  herds.show(true);
  finds.add('key', G.dist + 9, 0);
  finds.add('gem', G.dist + 9, 1);
  finds.add('wood', G.dist + 9, 0);
  finds.add('iron', G.dist + 9, 0);
  riddle.lay(G.dist + 9, 2);
  finds.update(G.dist);
  riddle.update(G.dist);
  landmarks.list.forEach((q) => (q.m.visible = true));
  warden.root.visible = true;
  warden.forms.forEach((g) => (g.visible = true));
  warden.root.position.set(0, 1, -12);
  for (const k in warden.pool) warden.pool[k].forEach((o) => (o.visible = true));
  post.render();
  blade.list.forEach((b) => (b.o.visible = true));
  post.render();
  forks.show(false);
  herds.show(false);
  landmarks.list.forEach((q) => (q.m.visible = q.on));
  /* the lands out of reach go back to sleep */
  scenery.forEach((m) => {
    if (!m.userData.asleep) return;
    m.count = m.userData.all = 0;
    m.visible = false;
  });
  blade.list.forEach((b) => (b.o.visible = false));
  warden.root.visible = false;
  for (const k in warden.pool) warden.pool[k].forEach((o) => (o.visible = false));
  const struck = sample(boltShape);
  const gf = [
    ...gearFx.discs,
    gearFx.magnet,
    gearFx.flame,
    gearFx.gust,
    gearFx.pillar,
    gearFx.plates,
    gearFx.dial,
    ...gearFx.hands,
    gearFx.crown,
    gearFx.knives,
    ...gearFx.rings.map((r) => r.m)
  ];
  gf.forEach((o) => (o.visible = true));
  for (const o of [coinMesh, pick3d, carpet, guardMesh, falcon]) o.visible = true;
  carpet.scale.setScalar(1);
  twins.dress();
  for (const o of [twins.group, simurgh.root, ...stage.lamps, stage.rain, stage.sand]) o.visible = true;
  coinMesh.count = 1;
  guardMesh.material.uniforms.uA.value = 0.5;
  for (const k in stage.nomad.hg) stage.nomad.hg[k].visible = true;
  for (const k in stage.nomad.gear) stage.nomad.gear[k].visible = true;
  for (const k in stage.nomad.armKit) stage.nomad.armKit[k].visible = true;
  post.render();
  warm();
  struck.forEach(give);
  stage.nomad.become(SAVE.hero, SAVE.outfit);
  track.clear(1e12);
  debris.list.forEach((d) => (d.l = 0));
  /* on a slow line the photographs of the first land arrive while the menu is up */
  await Promise.race([pictures, new Promise((r) => setTimeout(r, 2500))]);
  await breathe(1);
  setBiome(G.order[0], true);
  update(0.001);
  perf.drawn = true;
  $('nrsw-load').classList.add('nrsw-done');
  setTimeout(() => audio.stock(), 600);
  /* the reward room is built while the menu is up and nothing is moving fast */
  setTimeout(() => state === 'menu' && vault.prepare(), 5000);
  if (import.meta.env.VITE_TEST && location.hash === '#dev')
    window.nomadDev = {
      bendAt,
      river,
      landmarks,
      herds,
      satchel,
      hoard,
      forks,
      finds,
      riddle,
      COIN,
      fit,

      app,
      profile,
      cloud,
      session,
      post,
      gearFx,
      zone,
      scenery,
      BADGES,
      powers,
      revive,
      coins,
      HEROES,
      streak,
      purchase,
      COUNT,
      POWERS,
      SKINS,
      OUTFITS,
      blade,
      pace,
      warden,
      cobra,
      titan,
      plan,
      GEO,
      raceCourse: course,
      errands,
      guide,
      landmarks,
      mind,
      flock,
      jellies,
      GOALS,
      THREE,
      camera: stage.camera,
      scene: stage.scene,
      renderer: stage.renderer,
      nomad: stage.nomad,
      ui,
      U,
      levelOf,
      levelSpeed,
      debris,
      G,
      p,
      track,
      act,
      go,
      update,
      post,
      perf,
      motion,
      SAVE,
      HIT,
      setBiome,
      audio,
      input,
      charm,
      director,
      tune,
      baseSpeed,
      score,
      BANK: SOUND,
      events,
      quests,
      tickets,
      simurgh,
      twins,
      stage,
      vault,
      reward,
      trove,
      TEX,
      photos,
      mirror,
      race,
      room,
      voice,
      push,
      ghosts,
      raceClock: clock,
      raceReady: ready,
      mode,
      get state() {
        return state;
      },
      get biome() {
        return biome;
      },
      get speed() {
        return G.speed;
      }
    };
  else requestAnimationFrame(frame);
}
boot();
