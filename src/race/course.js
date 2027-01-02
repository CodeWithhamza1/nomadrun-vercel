import * as THREE from 'three';
import { LANE } from '../core/constants.js';
import { clamp } from '../core/helpers.js';
import { coinMesh } from '../game/gear-effects.js';
import { reflects } from '../render/mirror.js';
import { M4, cyl, merge, part } from '../render/geometry.js';
import { _e, _m, _q, _s, _v } from '../world/scenery.js';
import { BEND_GLSL, stdMat } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';
import { FLAME, GRANITE, lantern } from '../world/lake.js';
import { block } from '../world/models.js';
import { bend } from '../world/path.js';
import { LENGTH } from './layouts.js';
import { boulder, deck, flood, hole, open, pillar, rail, slabStone, splinter, stepping, vault } from './pieces.js';
import { oldRoad } from './roads.js';
import { REACH, hammer, slab } from './runner.js';

/* What stands on the race road. Every piece is built once, while the game loads; a race only puts the pieces in their places,
   so nothing has to be made ready while somebody runs. How many there are of each kind is the most any road needs (POOL). */
const SEE = 235, // metres ahead that anything is drawn
  WALL = 0.46,
  ARM = 5.55, // length of the chain with its iron ball
  PIVOT = 6.55;
const POOL = {
  arch: 8,
  strip: 12,
  gate: 7,
  wall: 7,
  hurdle: 9,
  low: 26,
  over: 26,
  block: 22,
  rock: 20,
  hole: 24,
  stone: 16,
  deck: 170,
  vault: 76
};
const HOLE = 4.2; // metres of planks that break at once
/* the picture each part has on its sign */
const ICON = { strips: 0, trail: 1, gates: 2, ways: 3, sprint: 4, line: 5, ford: 6, bridge: 7, walls: 8, tunnel: 9, rocks: 10 };
const RED = 0xa8643f;
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));

/* an arch over the road: two piers, a lintel, two lanterns and a sign that says what comes next */
function gateway() {
  const a = [];
  for (const k of [-1, 1]) {
    a.push(block(1.5, 1.5, 1.7, GRANITE, M4(k * 6.05, -0.35, 0), 20 + k));
    /* a dark heart, so that no light falls through the joints */
    a.push(part(new THREE.BoxGeometry(0.8, 5.6, 0.86), 0x3a342d, M4(k * 6.05, 2.8, 0)));
    for (let i = 0; i < 3; i++)
      a.push(
        block(1.02 - i * 0.04, 1.62, 1.12 - i * 0.05, i % 2 ? 0xc4bdb2 : 0xb0aaa1, M4(k * 6.05, 1.2 + i * 1.64, 0, 0, i * 0.02), 24 + i + k)
      );
    a.push(block(1.36, 0.34, 1.44, 0xd2cbc0, M4(k * 6.05, 5.45, 0), 30 + k));
    a.push(part(cyl(0.02, 0.02, 0.7, 5), 0x4a3820, M4(k * 4.75, 5.35, 0)));
    a.push(part(new THREE.CylinderGeometry(0.13, 0.16, 0.36, 8), FLAME, M4(k * 4.75, 4.82, 0), 1));
    a.push(part(new THREE.ConeGeometry(0.32, 0.22, 4).rotateY(0.785), 0x6b4e2c, M4(k * 4.75, 5.1, 0)));
    a.push(part(new THREE.BoxGeometry(0.36, 0.05, 0.36), 0x6b4e2c, M4(k * 4.75, 4.6, 0)));
  }
  /* the middle stone carries the sign and stands out a little */
  for (const k of [-2, -1, 1, 2]) a.push(block(2.98, 0.86, 1.02, k % 2 ? 0xc4bdb2 : 0xb4aea5, M4(k * 2.76, 6.06, 0), 40 + k));
  a.push(block(2.9, 1.5, 1.12, 0xc9c2b7, M4(0, 6.02, 0), 47));
  a.push(block(14.4, 0.26, 1.34, 0xd2cbc0, M4(0, 6.62, 0), 50));
  return merge(a);
}
/* the timber frame a hammer hangs from */
const gallows = () =>
  merge([
    ...[-1, 1].map((k) => block(0.6, 7.6, 0.6, RED, M4(k * 5.75, 2.9, 0, 0, 0, k * 0.03), 11 + k)),
    block(12.6, 0.55, 0.62, 0x9a5638, M4(0, PIVOT + 0.12, 0), 14),
    ...[-1, 1].map((k) => block(0.32, 2.7, 0.32, 0xb27248, M4(k * 4.8, 5.75, 0, 0, 0, k * -0.8), 17 + k)),
    ...[-1, 1].map((k) => part(new THREE.CylinderGeometry(0.4, 0.42, 0.2, 4).rotateY(0.785), 0x4a4038, M4(k * 5.7, 5.1, 0)))
  ]);
const ball = () =>
  merge([
    ...Array.from({ length: 19 }, (_, i) =>
      part(new THREE.TorusGeometry(0.1, 0.032, 4, 8).scale(0.8, 1.35, 1), 0x3a3634, M4(0, -0.15 - i * 0.262, 0, 0, i % 2 ? 1.57 : 0))
    ),
    part(new THREE.SphereGeometry(0.64, 22, 16), 0x2a2624, M4(0, -ARM, 0)),
    ...[-0.34, 0, 0.34].map((h) =>
      part(new THREE.TorusGeometry(Math.sqrt(0.65 * 0.65 - h * h), 0.034, 5, 28), 0xff6a24, M4(0, -ARM + h, 0, Math.PI / 2 + 0.25), 1)
    ),
    ...[0, 1].map((i) => part(new THREE.TorusGeometry(0.655, 0.055, 5, 26), 0x5a524a, M4(0, -ARM, 0, 0.25, i * 1.57 + 0.4)))
  ]);
/* two hurdles for one lane: a bar to jump, a beam to slide under */
const low = () =>
  merge([
    ...[-1, 1].map((k) => block(0.2, 0.66, 0.42, GRANITE, M4(k * 1.0, 0.3, 0), 60 + k)),
    part(new THREE.CylinderGeometry(0.1, 0.1, 1.94, 12).rotateZ(Math.PI / 2), 0xd8d2c8, M4(0, 0.47, 0)),
    part(new THREE.CylinderGeometry(0.106, 0.106, 0.5, 12).rotateZ(Math.PI / 2), 0xff6a24, M4(0, 0.47, 0), 1),
    part(new THREE.CylinderGeometry(0.07, 0.07, 1.94, 10).rotateZ(Math.PI / 2), 0x8a5a34, M4(0, 0.2, 0))
  ]);
const over = () =>
  merge([
    ...[-1, 1].map((k) => block(0.22, 2.5, 0.4, GRANITE, M4(k * 1.06, 1.1, 0), 64 + k)),
    block(2.3, 0.62, 0.36, 0x8a5a34, M4(0, 1.78, 0), 67),
    part(new THREE.CylinderGeometry(0.1, 0.1, 1.9, 12).rotateZ(Math.PI / 2), 0xff6a24, M4(0, 1.45, 0.02), 1),
    block(2.5, 0.16, 0.5, 0xd2cbc0, M4(0, 2.18, 0), 68)
  ]);

/* ---- light on the ground: strips, the short way, the lines of start and finish ---- */
/* kind 0: chevrons that run forwards on a dark plate, 1: chequers */
function paint(w, l, kind, col, rows, dim = 1) {
  const g = new THREE.PlaneGeometry(w, l, 1, Math.max(1, Math.round(l / 6))).rotateX(-Math.PI / 2),
    m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        uniforms: {
          ...bend,
          uTime: U.uTime,
          uFogD: U.uFogD,
          uHazeC: U.uHazeC,
          uC: { value: new THREE.Color(col).multiplyScalar(2.6 * dim) },
          uN: { value: rows },
          uGo: { value: 0 }
        },
        vertexShader: `${BEND_GLSL} varying vec2 vC; varying float vD; void main(){ vC=uv; vec4 mv=bendView(modelViewMatrix*vec4(position,1.0)); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `uniform vec3 uC,uHazeC; uniform float uTime,uN,uFogD,uGo; varying vec2 vC; varying float vD; void main(){
          vec2 q=vC; float f=1.0-exp(-uFogD*uFogD*vD*vD); vec3 c; float a;
          ${
            kind
              ? 'vec2 g=vec2(floor(q.x*uN),floor(q.y*3.0)); float k=mod(g.x+g.y,2.0); c=mix(vec3(0.02),uC,k); a=0.94;'
              : `float e=smoothstep(0.0,0.03,q.x)*smoothstep(1.0,0.97,q.x)*smoothstep(0.0,0.02,q.y)*smoothstep(1.0,0.98,q.y); float y=q.y*uN-abs(q.x-0.5)*1.1-uTime*1.5, s=fract(y), w=min(fwidth(y)*1.2,0.5), k=smoothstep(0.30-w,0.30+w,s)*smoothstep(0.78+w,0.78-w,s); float rim=smoothstep(0.045,0.02,min(q.x,1.0-q.x));
          c=mix(vec3(0.012,0.030,0.040),uC*(0.55+0.45*k),max(k*0.92,rim)); c+=uC*uGo*0.28; a=e*0.93;`
          }
          gl_FragColor=vec4(mix(c,uHazeC,f),a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
      })
    );
  m.frustumCulled = false;
  m.renderOrder = 3;
  return m;
}
/* the signs: a picture for each part of the race, and a flag for the line */
const SIGN = [
  'M10 14l16 16-16 16M26 14l16 16-16 16',
  'M30 8a22 22 0 1 0 0 44 22 22 0 1 0 0-44M30 20l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z',
  'M8 10h44M30 10L44 36M46 32a8 8 0 1 0 0 16 8 8 0 1 0 0-16',
  'M30 52V34L14 18V8M30 34l16-16V8M8 14l6-7 6 7M40 14l6-7 6 7',
  'M34 6L14 34h14l-4 20 22-30H32z',
  'M14 54V8M14 10h32v24H14M14 22h32M30 10v24',
  'M6 20q6-7 12 0t12 0 12 0 12 0M6 34q6-7 12 0t12 0 12 0 12 0M6 48q6-7 12 0t12 0 12 0 12 0',
  'M6 24h18M36 24h18M12 24v26M48 24v26M24 24l4 8M36 24l-4 10M28 40l2 8',
  'M20 12h20v36H20zM12 22l-8 8 8 8M48 22l8 8-8 8',
  'M8 50V30a22 22 0 0 1 44 0v20M20 50V32a10 10 0 0 1 20 0v18',
  'M30 14a16 16 0 1 0 0 32 16 16 0 1 0 0-32M22 24l8 6-3 9M8 54h44'
];
function signs() {
  const c = document.createElement('canvas');
  c.width = 128 * SIGN.length;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#04080c';
  x.fillRect(0, 0, c.width, 128);
  SIGN.forEach((d, i) => {
    x.save();
    x.translate(i * 128 + 14, 14);
    x.scale(100 / 60, 100 / 60);
    x.lineWidth = 5;
    x.lineCap = x.lineJoin = 'round';
    x.strokeStyle = '#fff';
    x.stroke(new Path2D(d));
    x.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = stage.maxAniso;
  return t;
}
function plaque(map, w = 2.05) {
  const g = new THREE.PlaneGeometry(w, w * 0.62);
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...bend, uFogD: U.uFogD, uHazeC: U.uHazeC, uT: { value: map }, uW: { value: 1 / SIGN.length }, uI: { value: 0 } },
      vertexShader: `${BEND_GLSL} uniform float uW,uI; varying vec2 vC; varying float vD; void main(){ vC=vec2((uI+0.5+(uv.x-0.5)*1.6)*uW,uv.y); vec4 mv=bendView(modelViewMatrix*vec4(position,1.0)); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D uT; uniform vec3 uHazeC; uniform float uFogD,uW,uI; varying vec2 vC; varying float vD; void main(){
        float k=step(uI*uW,vC.x)*step(vC.x,(uI+1.0)*uW)*texture2D(uT,vC).r, f=(1.0-exp(-uFogD*uFogD*vD*vD))*0.7;
        gl_FragColor=vec4(mix(mix(vec3(0.010,0.022,0.032),vec3(2.9,1.75,0.72),k),uHazeC,f),1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    })
  );
  m.frustumCulled = false;
  return m;
}

export const course = {
  root: null,
  items: [],
  build() {
    const stone = stdMat('r_granite', { base: 0x9c968c, glow: FLAME, glowK: 4.6 }),
      mark = stdMat('r_granite', { base: 0x9c968c, glow: 0xff7a24, glowK: 3.4, mark: 0xff8a2a }),
      wood = stdMat('b_pine', { base: 0x86694a }),
      iron = stdMat(null, { rough: 0.42, metal: 0.5, glow: 0xff6a24, glowK: 4, mark: 0xff7a24 }),
      map = signs(),
      root = (this.root = new THREE.Group()),
      solid = (geo, mat) => {
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
        return m;
      },
      put = (o, s, x = 0, y = 0, near = SEE, long = 0) => {
        root.add(o);
        o.position.x = x;
        o.position.y = y;
        this.items.push({ o, s, near, long });
        return o;
      };
    /* arches: the start, one before each part, the finish */
    const G = gateway();
    this.arches = Array.from({ length: POOL.arch }, () => {
      const a = solid(G, stone),
        p = (a.userData.sign = plaque(map));
      p.position.set(0, 6.02, 0.585);
      a.add(p);
      return put(reflects(a), 0);
    });
    put(paint(9.5, 2.2, 1, 0xffffff, 13, 0.42), 0, 0, 0.012, 90);
    put(paint(9.5, 3.2, 1, 0xffffff, 13, 0.5), LENGTH, 0, 0.012);
    /* strips */
    this.strips = many(POOL.strip, () => put(paint(2.16, 6.8, 0, 0x25c8ff, 4), 0, 0, 0.012, 150));
    /* gates */
    const F = gallows(),
      B = ball();
    this.gates = many(POOL.gate, () => {
      const g = solid(F, wood);
      g.userData.arms = [0, 1].map((i) => {
        const a = solid(B, iron);
        a.position.set(0, PIVOT, i ? -0.62 : 0.62);
        g.add(a);
        return a;
      });
      return put(reflects(g), 0);
    });
    /* walls that slide from side to side */
    const SL = slabStone(),
      RL = rail();
    this.walls = many(POOL.wall, () => {
      const g = solid(RL, stone),
        w = (g.userData.slab = solid(SL, mark));
      g.add(w);
      return put(reflects(g), 0);
    });
    /* the two ways: a low wall with small lights on it, the lit road of the short one, and its hurdles */
    const L = 250,
      piece = merge([
        block(0.34, WALL, 4.94, GRANITE, M4(0, WALL / 2, 0), 80),
        block(0.42, 0.1, 4.96, 0xd2cbc0, M4(0, WALL + 0.02, 0), 81),
        part(new THREE.BoxGeometry(0.1, 0.05, 0.9), FLAME, M4(0, WALL + 0.085, 0), 0.5)
      ]),
      wall = (this.wall = new THREE.InstancedMesh(piece, stone, L / 5));
    for (let i = 0; i < L / 5; i++) wall.setMatrixAt(i, new THREE.Matrix4().setPosition(0, 0, -(i * 5 + 2.5)));
    wall.frustumCulled = false;
    wall.castShadow = true;
    put(reflects(wall), 0, 0, 0, SEE, L);
    const head = (this.head = solid(lantern(), stone));
    put(reflects(head), 0);
    this.fast = put(paint(2.2, L, 0, 0x25c8ff, L / 3.4, 0.34), 0, 0, 0.012, SEE + L / 2, L / 2);
    const lowG = low(),
      overG = over();
    this.stock = {
      low: many(POOL.low, () => put(reflects(solid(lowG, mark)), 0, 0, 0, 170)),
      over: many(POOL.over, () => put(reflects(solid(overG, mark)), 0, 0, 0, 170))
    };
    const pill = pillar(),
      ballG = boulder();
    this.stock.block = many(POOL.block, () => put(reflects(solid(pill, mark)), 0, 0, 0, 190));
    this.stock.rock = many(POOL.rock, () => put(reflects(solid(ballG, mark)), 0, 0, 0.95, 170));
    /* planks: what lies there, what breaks, and what is seen falling */
    this.stock.hole = many(POOL.hole, () => {
      const h = hole(HOLE),
        g = new THREE.Group();
      h.position.y = 0.075;
      g.add(h);
      g.userData.h = h;
      return put(g, 0, 0, 0, 150);
    });
    const slabG = stepping();
    this.stock.stone = many(POOL.stone, () => put(reflects(solid(slabG, stone)), 0, 0, 0, 170, 8));
    const row = (geo, mat, n) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.frustumCulled = false;
      m.castShadow = m.receiveShadow = true;
      m.count = 0;
      return put(reflects(m), 0, 0, 0, SEE, 300);
    };
    this.deck = row(deck(), wood, POOL.deck);
    this.vault = row(
      vault(),
      stdMat('r_granite', { base: 0x9c968c, glow: FLAME, glowK: 4.6, side: THREE.DoubleSide, top: 0x8b857c }),
      POOL.vault
    );
    this.flood = put(flood(260), 0, 0, 0.03, SEE, 260);
    this.chips = new THREE.InstancedMesh(splinter(), wood, 24);
    this.chips.frustumCulled = false;
    this.chips.count = 0;
    this.fall = [];
    root.add(this.chips);
    /* tokens: the coins of the game, a size larger */
    const T = (this.tokens = new THREE.InstancedMesh(coinMesh.geometry, coinMesh.material, 40));
    for (let i = 0; i < 40; i++) T.setColorAt(i, new THREE.Color(1.5, 1.12, 0.62));
    T.count = 0;
    T.frustumCulled = false;
    reflects(T);
    stage.scene.add(root, T);
    root.visible = T.visible = false;
    this.lay(oldRoad(0));
    this.hide();
  },
  /* the pieces go to where this road wants them; what it has no use for goes far away */
  lay(R) {
    this.road = R;
    const at = new Map(this.items.map((q) => [q.o, q])),
      away = (o) => (at.get(o).s = -1e6),
      set = (list, all, f) =>
        list.forEach((o, i) => {
          if (!all[i]) return away(o);
          at.get(o).s = all[i].s;
          f(o, all[i], i);
        }),
      x = (l) => (l - 1) * LANE;
    set(
      this.arches,
      [{ s: 10, k: 'line' }, ...R.parts.map((q) => ({ s: q.from - 34, k: q.k })), { s: LENGTH, k: 'line' }],
      (a, q) => (a.userData.sign.material.uniforms.uI.value = ICON[q.k])
    );
    set(this.strips, R.strips, (o, q) => {
      o.position.x = x(q.lane);
      o.material.uniforms.uGo.value = 0;
    });
    set(this.gates, R.gates, (o, q) => (o.userData.arms[1].visible = q.n > 1));
    set(this.walls, R.walls, () => {});
    /* the two ways */
    const W = R.ways,
      side = W.hard ? 1 : -1,
      L = W.to - W.from;
    this.wall.count = Math.floor(L / 5);
    Object.assign(at.get(this.wall), { s: W.from, long: L });
    at.get(this.head).s = W.from - 0.6;
    Object.assign(at.get(this.fast), { s: W.from + L / 2 });
    this.fast.scale.z = L / 250;
    this.wall.position.x = this.head.position.x = side * 1.25;
    this.fast.position.x = side * LANE;
    this.fast.position.y = W.style === 'planks' ? 0.085 : 0.012; // on the planks, or on the stone
    /* everything that stands in one lane */
    const kind = (k) => [
      ...R.rows.filter((q) => q.k === k),
      ...R.hurdles.filter((q) => q.kind === k).map((q) => ({ s: q.s, lane: W.hard, way: 1 }))
    ];
    for (const k of ['low', 'over', 'block', 'rock', 'hole'])
      set(this.stock[k], kind(k), (o, q) => {
        o.position.x = x(q.lane);
        o.userData.q = q;
        if (k === 'hole') {
          o.userData.broken = 0;
          open(o.userData.h, 0);
          o.userData.h.scale.z = (q.way ? 3.2 : HOLE) / HOLE;
        }
      });
    set(this.stock.stone, R.ford ? R.ford.stones : [], (o, q) => (o.position.x = x(q.lane)));
    /* planks under every stretch where some of them break, a vault over what lies in the dark */
    const planks = [R.bridge, W.style === 'planks' && W].filter(Boolean),
      dark = [R.tunnel, W.style === 'tunnel' && W].filter(Boolean);
    this.fill(this.deck, planks, 3, at);
    this.fill(this.vault, dark, 6, at);
    this.dark = dark;
    const F = R.ford;
    if (F) {
      this.flood.scale.z = (F.to - F.from + 4) / 260;
      Object.assign(at.get(this.flood), { s: (F.from + F.to) / 2 });
    } else away(this.flood);
    this.fall.length = 0;
    this.chips.count = 0;
    this.taken = new Set();
    this.eaten = new Set();
    this.root.visible = this.tokens.visible = true;
  },
  /* pieces of the same length one behind the other, from the first of these stretches to the end of the last */
  fill(m, parts, step, at) {
    let n = 0;
    const s = parts.length ? Math.min(...parts.map((q) => q.from)) : -1e6,
      cap = m.instanceMatrix.count;
    for (const q of parts)
      for (let z = q.from; z < q.to && n < cap; z += step) m.setMatrixAt(n++, _m.makeTranslation(0, 0, -(z - s + step / 2)));
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    Object.assign(at.get(m), { s, long: parts.length ? Math.max(...parts.map((q) => q.to)) - s : 0 });
  },
  /* 0 in the open, 1 in the middle of a tunnel */
  shade(d) {
    return Math.max(0, ...this.dark.map((q) => clamp(Math.min(d - q.from + 4, q.to - d) / 14, 0, 1)));
  },
  /* the planks go just before he is there, and never while he could still be surprised: they have been marked all along */
  crack(o, z) {
    const D = o.userData;
    if (!D.broken && z > -17) {
      D.broken = 0.001;
      for (let i = 0; i < 5 && this.fall.length < 24; i++)
        this.fall.push({ x: o.position.x, s: D.q.s - 1.7 + i * 0.85, y: 0.05, v: -0.4 - i * 0.35, r: 0, w: (i % 2 ? 1 : -1) * (2 + i) });
      return true;
    }
    return false;
  },
  hide() {
    this.root.visible = this.tokens.visible = false;
  },
  strip(i) {
    this.strips[i].material.uniforms.uGo.value = 1;
  },
  /* d: how far he is, t: the clock of the race */
  update(dt, d, t) {
    for (const q of this.items) {
      const z = d - q.s;
      q.o.position.z = z;
      q.o.visible = z > -q.near && z - q.long < 14;
    }
    this.road.walls.forEach((q, i) => {
      const g = this.walls[i];
      if (!g.visible) return;
      const w = g.userData.slab;
      w.position.x = slab(q, t);
    });
    /* a boulder comes to meet him and is where the rules say when he gets there */
    for (const o of this.stock.rock) {
      if (!o.visible) continue;
      const z = o.position.z;
      o.position.z = z * 1.45;
      o.rotation.x = -z * 1.5;
    }
    for (const o of this.stock.hole) {
      if (!o.visible) continue;
      if (this.crack(o, o.position.z) && this.onCrack) this.onCrack(o.position.x, o.position.z);
      if (o.userData.broken) {
        o.userData.broken = Math.min(1, o.userData.broken + dt * 3.4);
        open(o.userData.h, o.userData.broken);
      }
    }
    if (this.fall.length || this.chips.count) {
      this.fall = this.fall.filter((c) => (c.y += (c.v -= 16 * dt) * dt) > -3);
      this.fall.forEach((c, i) => {
        c.r += c.w * dt;
        this.chips.setMatrixAt(
          i,
          _m.compose(
            _v.set(c.x, c.y, d - c.s),
            _q.setFromEuler(_e.set(c.r, 0, c.r * 0.4)),
            _s.setScalar(c.y < 0 ? clamp(1 + c.y / 3, 0, 1) : 1)
          )
        );
      });
      this.chips.count = this.fall.length;
      this.chips.instanceMatrix.needsUpdate = true;
    }
    this.road.gates.forEach((q, i) => {
      const g = this.gates[i];
      if (!g.visible) return;
      for (let k = 0; k < q.n; k++) g.userData.arms[k].rotation.z = Math.asin(clamp(hammer(q, t, k) / ARM, -1, 1));
    });
    for (const s of this.strips) {
      const u = s.material.uniforms.uGo;
      u.value = Math.max(0, u.value - dt * 2);
    }
    const T = this.tokens;
    let n = 0;
    for (const [list, gone] of [
      [this.road.tokens, this.taken],
      [this.road.crumbs, this.eaten]
    ])
      list.forEach((q, i) => {
        const z = d - q.s;
        if (z > 8 || z < -125 || n >= 40 || gone.has(i)) return;
        _e.set(0, U.uTime.value * 3.2 + q.s * 0.35, 0);
        T.setMatrixAt(n++, _m.compose(_v.set((q.lane - 1) * LANE, 0.95, z), _q.setFromEuler(_e), _s.setScalar(1.45)));
      });
    T.count = n;
    T.instanceMatrix.needsUpdate = true;
  },
  REACH
};
