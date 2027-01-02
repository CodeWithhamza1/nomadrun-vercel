import * as THREE from 'three';
import { stage } from './stage.js';
import { TEX, bakeMore } from './textures.js';
import { of } from '../data/realms.js';
import { state } from '../game/state.js';

/* Photographs of real ground, rock and bark (sources: src/assets/gfx/SOURCES.md). Each is a tile of a few metres: a colour
   picture, and a second file with its relief, roughness and glow. They are fetched one land at a time, well before he gets
   there, and leave the graphics memory again behind him, so that the phone never holds more than two or three lands. */
const files = import.meta.glob('../assets/gfx/*.webp', { eager: true, query: '?url', import: 'default' }),
  url = (n) => files[`../assets/gfx/${n}.webp`];

/* what a land is made of: the trail, the ground beside it, its rock; and what to paint instead if a file does not arrive */
export const LAND = [
  ['g_salt', 'v_sand', 'r_sand'],
  ['g_moss', 'v_moss', 'r_moss'],
  ['g_ice', 'v_snow', 'r_cliff', 'r_ice'],
  ['g_ash', 'v_ash', 'r_basalt'],
  ['g_dust', 'v_grass', 'r_ruin', 'b_palm'],
  ['g_geode', 'v_ash', 'r_cliff', 'r_ice'],
  ['g_slate', 'v_rock', 'r_basalt'],
  ['g_shore', 'v_sand', 'r_sand'],
  ['g_litter', 'v_moss', 'r_moss', 'b_cedar'],
  ['g_trail', 'v_grass', 'r_granite', 'b_pine'],
  ['g_stones', 'v_rock', 'r_cliff', 'b_pine'],
  ['g_snow', 'v_snow', 'r_granite', 'b_pine'],
  /* the jungle: the causeway, moss, mossy rock, bark, carved temple stone and the hide of its king */
  ['g_temple', 'v_moss', 'r_moss', 'b_cedar', 'r_carve', 's_cobra'],
  ...of('photos'),
  /* the lake: cut stone, the meadows on its shore, its mountains */
  ['r_granite', 'v_grass', 'r_cliff', 'b_pine']
];
/* the rock of a land on something that turns up in many of them; base = the colour in its shape that stands for the bare photograph */
const _k = new THREE.Color();
export function wearRock(mat, b, base) {
  const t = TEX[LAND[b][2]];
  mat.map = t.map;
  mat.normalMap = mat.roughnessMap = t.normal;
  if (base !== undefined) {
    _k.set(base);
    mat.color.setRGB(1 / _k.r, 1 / _k.g, 1 / _k.b);
  }
}
/* the same rock, but leaning towards a colour: the base that makes a thing painted `stone` come out halfway between it and the photograph */
export function toned(b, stone, k = 0.5) {
  const m = new THREE.Color().setRGB(...MEAN[LAND[b][2]].map((v) => v / 255), THREE.SRGBColorSpace),
    s = new THREE.Color(stone),
    f = (x) => (s[x] * m[x]) / (m[x] + (s[x] - m[x]) * k);
  return new THREE.Color(f('r'), f('g'), f('b'));
}
const PAINT = {
  g_salt: ['salt', 3.2],
  v_sand: ['salt', 3.2],
  g_moss: ['moss', 3.4],
  v_moss: ['moss', 3.4],
  g_ice: ['ice', 2.6],
  r_ice: ['ice', 2.6],
  v_snow: ['snow', 2.4],
  g_snow: ['snow', 2.4],
  g_ash: ['basalt', 4],
  v_ash: ['basalt', 4],
  g_geode: ['geode', 3],
  g_dust: ['marsh', 3.4],
  v_grass: ['meadow', 3],
  g_slate: ['slate', 3.6],
  g_shore: ['salt', 3.2],
  g_litter: ['litter', 3.4],
  g_trail: ['meadow', 3],
  g_stones: ['granite', 4],
  v_rock: ['granite', 4],
  r_basalt: ['basalt', 4],
  b_pine: ['bark', 3.2],
  b_cedar: ['bark', 3.2],
  b_palm: ['bark', 3.2],
  g_temple: ['slate', 3.6],
  r_carve: ['granite', 4],
  s_cobra: ['basalt', 4]
};
const small = (navigator.deviceMemory || 4) <= 2,
  have = new Map(); // name -> 'coming' | 'here' | 'painted'
const dot = (r, g, b, a = 255) => ({ data: new Uint8Array([r, g, b, a]), width: 1, height: 1 });
function texture(image, colour) {
  const t = new THREE.DataTexture(image.data, 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.flipY = false;
  t.anisotropy = stage.maxAniso;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
/* until the picture is there a surface has its average colour */
const MEAN = {
  r_ice: [96, 122, 158],
  b_cedar: [66, 47, 35],
  b_palm: [91, 74, 55],
  b_pine: [69, 51, 39],
  g_ash: [40, 33, 29],
  g_dust: [105, 88, 64],
  g_geode: [82, 77, 100],
  g_ice: [101, 111, 126],
  g_litter: [69, 50, 35],
  g_moss: [38, 33, 28],
  g_salt: [118, 97, 78],
  g_shore: [143, 122, 97],
  g_slate: [64, 64, 69],
  g_snow: [185, 196, 211],
  g_stones: [104, 96, 86],
  g_trail: [109, 88, 60],
  g_temple: [79, 74, 54],
  r_basalt: [43, 40, 38],
  r_carve: [102, 96, 70],
  s_cobra: [105, 89, 65],
  r_cliff: [120, 103, 86],
  r_granite: [117, 111, 102],
  r_moss: [82, 83, 56],
  r_ruin: [112, 98, 74],
  r_sand: [148, 110, 79],
  v_ash: [45, 39, 36],
  v_grass: [90, 86, 46],
  v_moss: [60, 60, 29],
  v_rock: [102, 96, 82],
  v_sand: [158, 127, 95],
  v_snow: [214, 223, 234]
};
const SKIES = ['sky_day', 'sky_wild'],
  RIDGES = ['ridge_alps', 'ridge_hills', 'ridge_dunes'];
export function placeholders() {
  /* clouds, only density and light: they stay for the whole game */
  for (const n of SKIES) {
    const t = texture(dot(0, 128, 0, 128));
    t.wrapS = THREE.MirroredRepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    TEX[n] = { map: null, normal: t, orm: t, packed: true };
  }
  /* the ranges on the horizon */
  for (const n of RIDGES) {
    const t = texture(dot(128, 128, 0, 0));
    t.wrapT = THREE.ClampToEdgeWrapping;
    TEX[n] = { map: t, normal: null, orm: null };
  }
  for (const n of new Set(LAND.flat())) {
    const map = outside(true),
      packed = outside(false);
    TEX[n] = { map, normal: packed, orm: packed, packed: true };
  }
  placed();
}
/* a texture that three.js only binds; what is in it is looked after further down */
function outside(colour) {
  const t = new THREE.Texture();
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/* ---- pixels ---- */
let helper,
  asked = 0;
function worker() {
  if (helper !== undefined) return helper;
  try {
    helper = new Worker(new URL('./photo-worker.js', import.meta.url), { type: 'module' });
    helper.wait = new Map();
    helper.onmessage = (e) => {
      const [ok, no] = helper.wait.get(e.data.id);
      helper.wait.delete(e.data.id);
      if (e.data.error) no(new Error(e.data.error));
      else ok(e.data);
    };
    helper.onerror = () => {
      const w = helper.wait;
      helper = null;
      for (const [, no] of w.values()) no(new Error('no worker'));
    };
  } catch (e) {
    helper = null;
  }
  return helper;
}
const pause = () => new Promise((r) => setTimeout(r, 3));
/* what: {levels, colour} for the picture with its smaller copies, {} for the four planes alone */
function work(blob, what = {}) {
  const here = () =>
      import('./photo-planes.js').then((m) => (what.levels ? m.levels(blob, what.colour, small, pause) : m.planes(blob, small, pause))),
    w = worker();
  if (!w) return here();
  return new Promise((ok, no) => {
    w.wait.set(++asked, [ok, no]);
    w.postMessage({ id: asked, blob, half: small, ...what });
  }).catch(here);
}
const get = (u) =>
  fetch(u).then((r) => {
    if (!r.ok) throw new Error(u + ' ' + r.status);
    return r.blob();
  });

/* ---- on their way to the graphics chip ---- */
/* A picture of this size takes a phone the better part of a frame if it is handed over at once, and four or five of them on the way
   into every land were felt as a stutter. So each gets its own piece of graphics memory, is filled a few rows a frame, and takes the
   place of the plain colour only when its last row is in. three.js never uploads them: it is told the name of the finished texture. */
const PLAIN = {}; // name -> the plain colours, [map, relief]: they stay for good
const props = (t) => stage.renderer.properties.get(t);
function hold(t, handle) {
  const q = props(t);
  q.__webglInit = true;
  q.__webglTexture = handle;
}
/* Graphics memory is made before the first run and never given back: a land that is left hands its pieces on to the next one. To
   make a piece this large in the middle of a run stops some phones for a picture or two, because the browser has to wipe it first */
const spare = { true: [], false: [] }, // [handle, width] free to be filled, for colour and for relief
  owned = new Map(), // handle -> [width, colour]
  ENOUGH = small ? 7 : 9; // pictures of each kind: what two lands that border each other need together
function storage(w, colour) {
  const free = spare[!!colour],
    i = free.findIndex((h) => owned.get(h)[0] === w);
  if (i >= 0) return free.splice(i, 1)[0];
  const h = fresh(w, colour);
  owned.set(h, [w, !!colour]);
  return h;
}
function recycle(h) {
  if (!owned.has(h)) return; // a plain colour: it stays where it is
  const [w, colour] = owned.get(h);
  if (spare[colour].length < ENOUGH) return spare[colour].push(h);
  owned.delete(h);
  stage.renderer.getContext().deleteTexture(h);
}
/* one more piece in stock, if there are not enough yet. False when there is nothing to do */
function stock() {
  for (const colour of [true, false]) {
    const w = (colour ? 1024 : 512) >> small;
    let n = 0;
    for (const q of owned.values()) if (q[0] === w && q[1] === colour) n++;
    if (n >= ENOUGH) continue;
    const h = fresh(w, colour),
      row = new Uint8Array(w * 4);
    owned.set(h, [w, colour]);
    spare[colour].push(h);
    /* touched once, so that the wiping is done now */
    for (let l = 0; w >> l; l++) rows(h, row, 0, l, w >> l, 0, 1);
    return true;
  }
  return false;
}
function fresh(w, colour) {
  const gl = stage.renderer.getContext(),
    h = gl.createTexture();
  stage.renderer.state.bindTexture(gl.TEXTURE_2D, h);
  gl.texStorage2D(gl.TEXTURE_2D, Math.log2(w) + 1, colour ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, w);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, w > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  const x = gl.getExtension('EXT_texture_filter_anisotropic');
  if (x && w > 1) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, stage.maxAniso);
  return h;
}
/* rows from..from+n of level l */
function rows(h, d, at, l, w, y, n) {
  const r = stage.renderer,
    gl = r.getContext();
  r.state.bindTexture(gl.TEXTURE_2D, h);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.texSubImage2D(gl.TEXTURE_2D, l, 0, y, w, n, gl.RGBA, gl.UNSIGNED_BYTE, d, at);
}
function plain(rgba, colour) {
  const h = fresh(1, colour);
  rows(h, new Uint8Array(rgba), 0, 0, 1, 0, 1);
  return h;
}
function placed() {
  for (const n of new Set(LAND.flat())) {
    PLAIN[n] = [plain([...MEAN[n], 255], true), plain([128, 128, 215, 0], false)];
    hold(TEX[n].map, PLAIN[n][0]);
    hold(TEX[n].normal, PLAIN[n][1]);
  }
}
function release(t, instead) {
  const old = props(t).__webglTexture;
  hold(t, instead);
  if (old && old !== instead) recycle(old);
}
const moving = []; // pictures being handed over: one at a time, in this order
function move(n, i, d, w) {
  return new Promise((done) => moving.push({ n, i, d, w, l: 0, y: 0, at: 0, h: null, done }));
}
/* hands over about this many bytes */
function send(bytes) {
  while (bytes > 0 && moving.length) {
    const q = moving[0];
    if (!have.has(q.n)) {
      /* he has turned back or died in the meantime */
      if (q.h) recycle(q.h);
      finish(moving.shift());
      continue;
    }
    q.h ||= storage(q.w, q.i === 0);
    const w = q.w >> q.l,
      n = Math.min(w - q.y, Math.max(1, Math.floor(bytes / (w * 4))));
    rows(q.h, q.d, q.at, q.l, w, q.y, n);
    q.at += n * w * 4;
    q.y += n;
    bytes -= n * w * 4 + 2048;
    if (q.y < w) continue;
    q.y = 0;
    if (w > 1) {
      q.l++;
      continue;
    }
    release(q.i ? TEX[q.n].normal : TEX[q.n].map, q.h);
    finish(moving.shift());
    stage.fresh = true;
  }
}
function finish(q) {
  if (helper && q.d.buffer) helper.postMessage({ back: q.d.buffer }, [q.d.buffer]);
  q.done();
}

/* ---- one land after the other ---- */
async function painted(n) {
  /* no signal: paint something like it on the spot */
  const p = PAINT[n] || ['strata', 3],
    m = await import('./photo-planes.js');
  await bakeMore([[p[0], 512, p[1]]]);
  const q = TEX[p[0]],
    s = q.normal.image,
    o = q.orm.image.data,
    c = q.map.image,
    all = (w) => new Uint8Array(m.sizeOf(w)),
    d = all(s.width),
    e = all(c.width);
  for (let i = 0; i < s.data.length; i += 4) {
    d[i] = s.data[i];
    d[i + 1] = s.data[i + 1];
    d[i + 2] = o[i + 1];
    d[i + 3] = o[i];
  }
  e.set(c.data);
  return [
    { d: await m.shrink(e, c.width, true, pause), w: c.width },
    { d: await m.shrink(d, s.width, false, pause), w: s.width }
  ];
}
let line = Promise.resolve(),
  door = Promise.resolve();
/* asking for eight files at once takes a phone half a picture, so they are asked for one after another */
const turn = () => (door = door.then(() => new Promise((r) => setTimeout(r, state === 'playing' ? 60 : 0))));
function bring(n) {
  have.set(n, 'coming');
  /* fetched side by side, unpacked and handed over one after the other: there is never more than one picture in the air */
  const files = Promise.all(['', '.n'].map((x) => turn().then(() => get(url(n + x)))));
  files.catch(() => {});
  return (line = line.then(async () => {
    if (have.get(n) !== 'coming') return;
    let state = 'here';
    try {
      const [c, r] = await files,
        a = await work(c, { levels: true, colour: true });
      await move(n, 0, a.d, a.w);
      const b = await work(r, { levels: true });
      await move(n, 1, b.d, b.w);
    } catch (e) {
      const [a, b] = await painted(n);
      await Promise.all([move(n, 0, a.d, a.w), move(n, 1, b.d, b.w)]);
      state = 'painted';
    }
    if (have.has(n)) have.set(n, state);
  })).catch(() => {});
}
function drop(n) {
  have.delete(n);
  release(TEX[n].map, PLAIN[n][0]);
  release(TEX[n].normal, PLAIN[n][1]);
}

/* ---- clouds and horizons: once, before the first picture ---- */
const ready = [];
function put([t, image, data, done]) {
  t.dispose();
  /* DataTexture and picture differ only in how the pixels are handed over */
  t.isDataTexture = !!data;
  t.image = image;
  t.unpackAlignment = data ? 1 : 4;
  t.needsUpdate = true;
  t.onUpdate = data ? null : () => image.close && image.close();
  stage.renderer.initTexture(t);
  done();
}
async function range(n) {
  try {
    const b = await createImageBitmap(await get(url(n)), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    return new Promise((done) => ready.push([TEX[n].map, b, false, done]));
  } catch (e) {
    /* an open horizon, then */
  }
}
async function cloudscape(n) {
  try {
    const r = await work(await get(url(n)));
    return new Promise((done) => ready.push([TEX[n].normal, { data: r.d, width: r.w, height: r.d.length / 4 / r.w }, true, done]));
  } catch (e) {
    /* a clear sky, then */
  }
}
export const photos = {
  /* at the start: everything for the first land as fast as it comes */
  first(lands) {
    const all = [...SKIES.map(cloudscape), ...RIDGES.map(range), ...this.want(lands)];
    let on = true;
    const push = () => {
      while (ready.length) put(ready.shift());
      send(3e6);
      if (on) setTimeout(push, 16);
    };
    push();
    return Promise.all(all).then(() => (on = false));
  },
  /* the lands in reach now, and whatever else is needed by name; the rest goes */
  want(lands, also = []) {
    const names = new Set([...lands].flatMap((b) => LAND[b]).concat(also));
    for (const n of [...have.keys()]) if (!names.has(n)) drop(n);
    const jobs = [];
    for (const n of names) if (!have.has(n)) jobs.push(bring(n));
    return jobs;
  },
  /* A few rows go over with every frame; none after a frame that came late, but never more than two such in a row.
     calm: nobody is running, so there is time for more */
  update(late, calm) {
    if (ready.length) return put(ready.shift());
    if (!moving.length) {
      if (calm && this.full !== true && (this.beat = !this.beat)) this.full = !stock();
      return;
    }
    if (calm) return send(1e6);
    if (late && (this.held = (this.held || 0) + 1) < 3) return;
    this.held = 0;
    send(small ? 98304 : 262144);
  },
  /* the browser took the graphics memory away and gave it back */
  again() {
    const names = [...have.keys()];
    have.clear();
    owned.clear();
    spare.true.length = spare.false.length = 0;
    this.full = false;
    for (const q of moving) Object.assign(q, { h: null, l: 0, y: 0, at: 0 });
    placed();
    for (const n of names) bring(n);
    SKIES.forEach(cloudscape);
    RIDGES.forEach(range);
  },
  get here() {
    return [...have].map(([n, s]) => n + ':' + s);
  },
  get busy() {
    return moving.length;
  }
};
