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
import { LENGTH, LAYOUTS, PARTS } from './layouts.js';
import { HARD, REACH, hammer } from './runner.js';

/* What stands on the race road. Every piece is built once, while the game loads; a race only puts the pieces in their places,
   so nothing has to be made ready while somebody runs. */
const SEE = 235, // metres ahead that anything is drawn
  WALL = 0.46,
  ARM = 5.55, // length of the chain with its iron ball
  PIVOT = 6.55;
const RED = 0xa8643f;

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
  'M14 54V8M14 10h32v24H14M14 22h32M30 10v24'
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
function plaque(map, i, w = 2.05) {
  const g = new THREE.PlaneGeometry(w, w * 0.62),
    u = g.attributes.uv;
  for (let k = 0; k < 4; k++) u.setXY(k, (i + 0.5 + (u.getX(k) - 0.5) * 1.6) / SIGN.length, u.getY(k));
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...bend, uFogD: U.uFogD, uHazeC: U.uHazeC, uT: { value: map }, uW: { value: 1 / SIGN.length }, uI: { value: i } },
      vertexShader: `${BEND_GLSL} varying vec2 vC; varying float vD; void main(){ vC=uv; vec4 mv=bendView(modelViewMatrix*vec4(position,1.0)); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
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
    [10, ...PARTS.map((q) => q.from - 34), LENGTH].forEach((s, i) => {
      const a = solid(G, stone),
        p = plaque(map, i && i <= PARTS.length ? i - 1 : 5);
      p.position.set(0, 6.02, 0.585);
      a.add(p);
      put(reflects(a), s);
    });
    put(paint(9.5, 2.2, 1, 0xffffff, 13, 0.42), 0, 0, 0.012, 90);
    put(paint(9.5, 3.2, 1, 0xffffff, 13, 0.5), LENGTH, 0, 0.012);
    /* strips */
    this.strips = LAYOUTS[0].strips.map((q) => put(paint(2.16, 6.8, 0, 0x25c8ff, 4), q.s, 0, 0.012, 150));
    /* gates */
    const F = gallows(),
      B = ball();
    this.gates = LAYOUTS[0].gates.map((q) => {
      const g = solid(F, wood);
      g.userData.arms = [0, 1].map((i) => {
        const a = solid(B, iron);
        a.position.set(0, PIVOT, i ? -0.62 : 0.62);
        g.add(a);
        return a;
      });
      return put(reflects(g), q.s);
    });
    /* the two ways: a low wall with small lights on it, the lit road of the short one, and its hurdles */
    const L = HARD.to - HARD.from,
      piece = merge([
        block(0.34, WALL, 4.94, GRANITE, M4(0, WALL / 2, 0), 80),
        block(0.42, 0.1, 4.96, 0xd2cbc0, M4(0, WALL + 0.02, 0), 81),
        part(new THREE.BoxGeometry(0.1, 0.05, 0.9), FLAME, M4(0, WALL + 0.085, 0), 0.5)
      ]),
      wall = (this.wall = new THREE.InstancedMesh(piece, stone, L / 5));
    for (let i = 0; i < L / 5; i++) wall.setMatrixAt(i, new THREE.Matrix4().setPosition(0, 0, -(i * 5 + 2.5)));
    wall.frustumCulled = false;
    wall.castShadow = true;
    put(reflects(wall), HARD.from, 0, 0, SEE, L);
    const head = (this.head = solid(lantern(), stone));
    put(reflects(head), HARD.from - 0.6);
    this.fast = put(paint(2.2, L, 0, 0x25c8ff, L / 3.4, 0.34), HARD.from + L / 2, 0, 0.012, SEE + L / 2, L / 2);
    const lowG = low(),
      overG = over();
    this.hurdles = LAYOUTS[0].hurdles.map((q) => {
      const h = new THREE.Group();
      h.userData.kinds = { low: solid(lowG, mark), over: solid(overG, mark) };
      h.add(h.userData.kinds.low, h.userData.kinds.over);
      return put(reflects(h), q.s, 0, 0, 170);
    });
    /* tokens: the coins of the game, a size larger */
    const T = (this.tokens = new THREE.InstancedMesh(coinMesh.geometry, coinMesh.material, 40));
    for (let i = 0; i < 40; i++) T.setColorAt(i, new THREE.Color(1.5, 1.12, 0.62));
    T.count = 0;
    T.frustumCulled = false;
    reflects(T);
    stage.scene.add(root, T);
    root.visible = T.visible = false;
  },
  /* the pieces go to where this road wants them */
  lay(n) {
    const R = (this.road = LAYOUTS[n % LAYOUTS.length]);
    R.strips.forEach((q, i) => {
      this.strips[i].position.x = (q.lane - 1) * LANE;
      this.strips[i].material.uniforms.uGo.value = 0;
    });
    R.gates.forEach((q, i) => (this.gates[i].userData.arms[1].visible = q.n > 1));
    const side = R.hard ? 1 : -1;
    this.wall.position.x = this.head.position.x = side * 1.25;
    this.fast.position.x = side * LANE;
    R.hurdles.forEach((q, i) => {
      const h = this.hurdles[i];
      h.position.x = side * LANE;
      for (const k in h.userData.kinds) h.userData.kinds[k].visible = k === q.kind;
    });
    this.taken = new Set();
    this.eaten = new Set();
    this.root.visible = this.tokens.visible = true;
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
