import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { REDUCED, TOUCH } from '../core/device.js';
import { clamp, damp, lerp, rand, smooth } from '../core/helpers.js';
import { TITLES } from '../data/rewards.js';
import { post } from './post.js';
import { U, stage } from './stage.js';
import { TREASURE_JOBS } from './treasure-surfaces.js';
import { TEX, bakeMore, canvasOf } from './textures.js';

/* THE VAULT: the small room where the reward chest is opened and the medallion of the player's level hangs.
   It is a scene of its own. While it is shown the road is not drawn at all, so it costs less than the game does.
   This file only knows things and how they move; what happens when is told by ui/reward.js. */

const W = 1.7, // the chest: width, height of the body, depth, height of the lid
  H = 0.72,
  D = 1.08,
  L = 0.46,
  HINGE = [H, -D / 2 + 0.03];
const COINS = 132,
  HEAP = 48, // the ones that stay in the chest
  SPARKS = TOUCH ? 220 : 320;
const LOOK = [
  { wood: 0x8a5a34, metal: 0x79706a, rough: 1.05, stone: 0 },
  { wood: 0x5c3620, metal: 0xc98a4a, rough: 0.95, stone: 0x1f8f8c },
  { wood: 0x2c1c18, metal: 0xffc45a, rough: 0.8, stone: 0xc0243c }
];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
const Q = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  E = new THREE.Euler(),
  A = V(0, 0, 0),
  B = V(0, 0, 0),
  C = new THREE.Color(),
  UP = V(0, 1, 0),
  T4 = new THREE.Matrix4();

/* ---------------------------------------------------------------- shapes */
/* the picture lies on a thing as if projected from its six sides: k turns for each metre */
function wrapUV(g, k, turn = false, off = 0) {
  const P = g.attributes.position,
    N = g.attributes.normal,
    U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const x = Math.abs(N.getX(i)),
      y = Math.abs(N.getY(i)),
      z = Math.abs(N.getZ(i));
    let u, v;
    if (x > y && x > z) {
      u = P.getZ(i);
      v = P.getY(i);
    } else if (y > z) {
      u = P.getX(i);
      v = P.getZ(i);
    } else {
      u = P.getX(i);
      v = P.getY(i);
    }
    U.setXY(i, (turn ? v : u) * k + off, (turn ? u : v) * k + off * 0.37);
  }
  return g;
}
const box = (w, h, d, r = 0.018, s = 2) => new RoundedBoxGeometry(w, h, d, s, r);
/* a metal bar with the engraving along its longest side, once for each `len` metres */
function bar(w, h, d, m, len = 0.17) {
  const g = box(w, h, d, Math.min(w, h, d) * 0.3),
    P = g.attributes.position,
    N = g.attributes.normal,
    U = g.attributes.uv,
    long = w > h ? 0 : 1;
  for (let i = 0; i < P.count; i++) {
    const p = [P.getX(i), P.getY(i), P.getZ(i)],
      n = [Math.abs(N.getX(i)), Math.abs(N.getY(i)), Math.abs(N.getZ(i))],
      face = n[2] > 0.5 || n[0] + n[1] < 0.5,
      across = long ? w : h;
    U.setXY(i, p[long] / len, face ? 0.5 + p[1 - long] / across : 0.02);
  }
  return g.applyMatrix4(m);
}
/* half of a dome over the chest: a strip that follows the lid */
function arch(width, a, b, thick, len = 0.17, seg = 26) {
  const pos = [],
    uv = [],
    idx = [];
  let run = 0,
    px = a,
    py = 0;
  const ring = [];
  for (let i = 0; i <= seg; i++) {
    const t = (i / seg) * Math.PI,
      c = Math.cos(t),
      s = Math.sin(t),
      z = a * c,
      y = b * s;
    if (i) run += Math.hypot(z - px, y - py);
    px = z;
    py = y;
    const nx = c / a,
      ny = s / b,
      l = Math.hypot(nx, ny),
      oz = z + (nx / l) * thick,
      oy = y + (ny / l) * thick;
    ring.push([z, y, oz, oy, run / len]);
  }
  /* outside, then the two edges; every face has its own corners so that the edges stay sharp */
  const quad = (p, q, r, s, ua, ub, va, vb) => {
    const k = pos.length / 3;
    pos.push(...p, ...q, ...r, ...s);
    uv.push(ua, va, ua, vb, ub, vb, ub, va);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const x0 = -width / 2,
    x1 = width / 2;
  for (let i = 0; i < seg; i++) {
    const [z0, y0, oz0, oy0, u0] = ring[i],
      [z1, y1, oz1, oy1, u1] = ring[i + 1];
    quad([x0, oy0, oz0], [x1, oy0, oz0], [x1, oy1, oz1], [x0, oy1, oz1], u0, u1, 0, 1);
    quad([x1, y0, z0], [x1, y1, z1], [x1, oy1, oz1], [x1, oy0, oz0], 0.02, 0.02, 0.02, 0.04);
    quad([x0, oy0, oz0], [x0, oy1, oz1], [x0, y1, z1], [x0, y0, z0], 0.02, 0.02, 0.02, 0.04);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/* flat round things: rings and discs with rounded edges, facing +z, the picture of size R laid flat on them */
function ringOf(r0, r1, h, R, seg = 56) {
  const b = Math.min(h * 0.45, (r1 - r0) * 0.25),
    p =
      r0 > 0
        ? [
            [r0, 0],
            [r0, h - b],
            [r0 + b, h],
            [r1 - b, h],
            [r1, h - b],
            [r1, 0]
          ]
        : [
            [0.0001, h],
            [r1 - b, h],
            [r1, h - b],
            [r1, 0]
          ];
  const g = new THREE.LatheGeometry(
    p.map((q) => new THREE.Vector2(q[0], q[1])),
    seg
  ).toNonIndexed();
  g.computeVertexNormals();
  g.rotateX(Math.PI / 2);
  /* the lathe may be wound inside out for this order of points: turn it so that it faces us */
  const N = g.attributes.normal;
  let s = 0;
  for (let i = 0; i < N.count; i++) s += N.getZ(i);
  if (s < 0) {
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i += 3) {
      A.fromBufferAttribute(P, i);
      B.fromBufferAttribute(P, i + 1);
      P.setXYZ(i, B.x, B.y, B.z);
      P.setXYZ(i + 1, A.x, A.y, A.z);
    }
    g.computeVertexNormals();
  }
  const P = g.attributes.position,
    U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) U.setXY(i, 0.5 + (P.getX(i) / R) * 0.5, 0.5 + (P.getY(i) / R) * 0.5);
  return g;
}
const stud = (r, m) => {
  const g = new THREE.SphereGeometry(r, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const U = g.attributes.uv;
  for (let i = 0; i < U.count; i++) U.setXY(i, 0.5, 0.5);
  return g.rotateX(Math.PI / 2).applyMatrix4(m);
};
const join = (a) => mergeGeometries(a.map((g) => (g.index ? g.toNonIndexed() : g)));
/* a brilliant */
function brilliant() {
  const g = new THREE.LatheGeometry(
    [
      [0.001, -0.62],
      [0.5, 0],
      [0.47, 0.05],
      [0.3, 0.22],
      [0.001, 0.221]
    ].map((q) => new THREE.Vector2(...q)),
    10
  ).toNonIndexed();
  g.computeVertexNormals();
  return g;
}

/* ---------------------------------------------------------------- the room */
export const vault = {
  on: false,
  t: 0,
  rate: 1,
  waits: [],
  coins: [],
  tokens: [],

  /* textures, shapes and shaders are made before they are needed, in small steps */
  prepare() {
    /* half the size on phones with little memory */
    const k = (navigator.deviceMemory || 4) <= 3 ? 2 : 1;
    return (this.making ||= bakeMore(TREASURE_JOBS.map(([n, size, deep]) => [n, size / k, deep]))
      .then(() => new Promise((r) => setTimeout(r, 30)))
      .then(() => {
        this.build();
        return new Promise((r) => setTimeout(r, 30));
      })
      .then(() => this.warm()));
  },
  std(tex, o) {
    const t = TEX[tex];
    return new THREE.MeshStandardMaterial({
      ...(t && { map: t.map, normalMap: t.normal, roughnessMap: t.orm }),
      ...(t && o.metalness && { metalnessMap: t.orm }),
      envMap: this.env,
      ...o
    });
  },
  /* what the metal mirrors: a dark room with a warm window, a cool one and the glow of a lamp */
  mirror() {
    const s = new THREE.Scene(),
      add = (w, h, x, y, z, col, k) => {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })
        );
        m.position.set(x, y, z);
        m.lookAt(0, 0, 0);
        s.add(m);
      };
    s.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(20, 16, 10),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          vertexShader:
            'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
          fragmentShader:
            'varying vec3 p; void main(){ vec3 c=mix(vec3(0.16,0.085,0.04),vec3(0.05,0.055,0.09),smoothstep(-0.3,0.7,p.y)); gl_FragColor=vec4(c*(0.8+0.4*sin(p.x*6.0+p.y*3.0)),1.0); }'
        })
      )
    );
    add(7, 9, -11, 7, 6, 0xffd9a0, 7);
    add(2, 10, 12, 3, 5, 0x8fb4ff, 3.2);
    add(14, 1.2, 0, 10, 9, 0xffe8c8, 5);
    add(5, 3, 3, -4, 13, 0xffa860, 1.2);
    /* behind the camera: what a face turned towards us shows */
    add(12, 5, -2, 1.5, 14, 0xffe2bd, 0.95);
    const g = new THREE.PMREMGenerator(stage.renderer),
      t = g.fromScene(s, 0.02).texture;
    g.dispose();
    s.traverse((m) => m.isMesh && (m.geometry.dispose(), m.material.dispose()));
    return t;
  },
  build() {
    const S = (this.scene = new THREE.Scene());
    S.background = new THREE.Color(0x0b0806);
    S.fog = new THREE.FogExp2(0x120c08, 0.075);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
    this.eye = V(0, 1.5, 7);
    this.aim = V(0, 0.6, 0);
    this.eye2 = this.eye.clone();
    this.aim2 = this.aim.clone();
    this.env = this.mirror();
    /* light: a high warm window, a cool rim, the glow from the ground */
    const key = (this.key = new THREE.DirectionalLight(0xffdcae, 2.6));
    key.position.set(-3.2, 5.2, 4.2);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(TOUCH ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.6, bottom: -2.6, near: 1, far: 14 });
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.02;
    const rim = new THREE.DirectionalLight(0x86a8ff, 1.1);
    rim.position.set(4, 3, -3);
    this.fire = new THREE.PointLight(0xffb347, 0, 9, 1.7);
    this.fire.position.set(0, H + 0.05, 0.1);
    this.bulb = new THREE.PointLight(0xffc878, 0, 7, 1.8);
    S.add(key, key.target, rim, new THREE.HemisphereLight(0x6f86b8, 0x3a2412, 0.95), this.fire, this.bulb);
    this.room();
    this.chest();
    this.lights();
    this.money();
    this.medallion();
    this.paint(0);
    this.home();
  },
  /* the first picture of a new shader costs time: everything is drawn once, out of sight, after the shaders were built beside
     the game. They are built for the buffer the game draws into, which is not the same as for the screen */
  async warm() {
    const R = stage.renderer,
      S = this.scene,
      was = [];
    S.traverse((o) => {
      was.push([o, o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
    });
    this.pile.count = 1;
    const back = () => {
      for (const [o, v, f] of was) {
        o.visible = v;
        o.frustumCulled = f;
      }
      this.pile.count = 0;
    };
    R.setRenderTarget(post.rt);
    const built = R.compileAsync(S, this.camera);
    R.setRenderTarget(null);
    await built.catch(() => {});
    if (!this.on) {
      R.setRenderTarget(post.rt);
      R.render(S, this.camera);
      R.setRenderTarget(null);
    }
    back();
  },
  room() {
    const S = this.scene;
    /* sand, drawn up against whatever stands in it */
    const n = 46,
      grid = new THREE.PlaneGeometry(13, 13, n, n).rotateX(-Math.PI / 2).translate(0, 0, 3),
      P = grid.attributes.position,
      col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i),
        z = P.getZ(i),
        dx = Math.max(0, Math.abs(x) - 1.75),
        dz = Math.max(0, Math.abs(z - 0.15) - 1.25),
        far = Math.hypot(dx, dz),
        h = smooth(clamp(far / 1.6, 0, 1)) * (0.1 + 0.1 * Math.sin(x * 1.3 + z * 0.7) + 0.05 * Math.sin(z * 2.9 - x)) - 0.015,
        k = clamp(1.05 - Math.hypot(x * 0.17, (z + 0.2) * 0.2), 0.05, 1);
      P.setY(i, h + smooth(clamp((-z - 1.6) / 1.1, 0, 1)) * 0.35);
      col.set([k, k, k], i * 3);
    }
    grid.setAttribute('color', new THREE.BufferAttribute(col, 3));
    grid.computeVertexNormals();
    wrapUV(grid, 0.3);
    const sand = new THREE.Mesh(grid, this.std('salt', { color: 0xc9a27a, roughness: 1, vertexColors: true, envMapIntensity: 0.35 }));
    sand.material.normalScale.setScalar(0.55);
    sand.receiveShadow = true;
    /* the rug: not quite flat, one corner turned */
    const r = new THREE.PlaneGeometry(3.35, 2.31, 40, 28).rotateX(-Math.PI / 2),
      RP = r.attributes.position;
    for (let i = 0; i < RP.count; i++) {
      const x = RP.getX(i),
        z = RP.getZ(i),
        e = clamp((Math.abs(x) - 1.0) / 0.7, 0, 1),
        c = clamp((x + z - 2.05) / 0.75, 0, 1);
      RP.setY(i, 0.022 + e * 0.02 * Math.sin(x * 9 + z * 5) * Math.sin(z * 4.2 + 1) + e * 0.012 + c * c * 0.24);
      RP.setX(i, x - c * c * 0.16);
    }
    r.computeVertexNormals();
    const rug = new THREE.Mesh(r, this.std('rug', { roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.4 }));
    rug.position.set(0, 0, 0.16);
    rug.rotation.y = 0.045;
    rug.receiveShadow = rug.castShadow = true;
    /* the carved wall behind, with a niche of light falling on it */
    const w = new THREE.PlaneGeometry(13, 7.8, 1, 1),
      U = w.attributes.uv;
    for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 10, U.getY(i) * 6);
    const wall = new THREE.Mesh(w, this.std('girih', { color: 0x8f959e, roughness: 1, envMapIntensity: 0.3 }));
    wall.position.set(0, 3.7, -2.75);
    wall.material.normalScale.setScalar(1.4);
    wall.receiveShadow = true;
    /* two pillars carry it */
    const pg = join([
      box(0.62, 0.34, 0.62, 0.04).applyMatrix4(M(0, 0.17, 0)),
      box(0.5, 0.16, 0.5, 0.04).applyMatrix4(M(0, 0.42, 0)),
      new THREE.CylinderGeometry(0.17, 0.2, 5.6, 24).applyMatrix4(M(0, 3.2, 0))
    ]);
    wrapUV(pg, 0.8);
    const pm = this.std('strata', { color: 0xa79c90, roughness: 1, envMapIntensity: 0.35 });
    for (const x of [-2.35, 2.35]) {
      const m = new THREE.Mesh(pg, pm);
      m.position.set(x, 0, -2.1);
      m.castShadow = m.receiveShadow = true;
      S.add(m);
    }
    S.add(sand, rug, wall);
  },

  /* ---------------------------------------------------------------- the chest */
  chest() {
    const root = (this.box = new THREE.Group()),
      lid = (this.lid = new THREE.Group());
    this.wood = this.std('plank', { roughness: 1 });
    this.metal = this.std('strap', { metalness: 1, roughness: 1 });
    this.stone = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.1, envMap: this.env, envMapIntensity: 1.6 });
    const wood = [],
      met = [],
      lw = [],
      lm = [],
      st = [],
      ls = [];
    const f = 0.07; // it stands on feet
    /* four walls and a floor; the front leans out a little at the top like an old travelling chest */
    wood.push(wrapUV(box(W, H - f, 0.075), 0.62, false, 0.1).applyMatrix4(M(0, f + (H - f) / 2, D / 2 - 0.0375)));
    wood.push(wrapUV(box(W, H - f, 0.075), 0.62, false, 0.5).applyMatrix4(M(0, f + (H - f) / 2, -D / 2 + 0.0375)));
    for (const s of [-1, 1])
      wood.push(wrapUV(box(0.075, H - f, D - 0.15), 0.62, false, 0.3 + s * 0.2).applyMatrix4(M(s * (W / 2 - 0.0375), f + (H - f) / 2, 0)));
    wood.push(wrapUV(box(W - 0.1, 0.06, D - 0.1), 0.62).applyMatrix4(M(0, f + 0.03, 0)));
    /* bands: around the top and the foot, and three down the front */
    const z = D / 2 + 0.012;
    for (const y of [H - 0.055, f + 0.055]) {
      met.push(bar(W + 0.05, 0.105, 0.036, M(0, y, z)));
      met.push(bar(W + 0.05, 0.105, 0.036, M(0, y, -z)));
      for (const s of [-1, 1]) met.push(bar(D + 0.05, 0.105, 0.036, M(s * (W / 2 + 0.012), y, 0, 0, (s * Math.PI) / 2, 0)));
    }
    for (const x of [-0.56, 0.56]) met.push(bar(0.13, H - f, 0.05, M(x, f + (H - f) / 2, z)));
    /* corners */
    for (const x of [-1, 1]) {
      met.push(bar(0.07, H - f + 0.01, 0.07, M(x * (W / 2 - 0.005), f + (H - f) / 2, D / 2 - 0.005)));
      met.push(bar(0.07, H - f + 0.01, 0.07, M(x * (W / 2 - 0.005), f + (H - f) / 2, -D / 2 + 0.005)));
      for (const q of [-1, 1]) {
        const foot = new THREE.SphereGeometry(0.085, 16, 10).applyMatrix4(
          M(x * (W / 2 - 0.08), 0.055, q * (D / 2 - 0.08), 0, 0, 0, 1, 0.72, 1)
        );
        met.push(foot);
      }
      /* a ring to carry it by */
      met.push(stud(0.06, M(x * (W / 2 + 0.02), 0.44, 0.13, 0, (x * Math.PI) / 2, 0)));
      met.push(stud(0.06, M(x * (W / 2 + 0.02), 0.44, -0.13, 0, (x * Math.PI) / 2, 0)));
      const ring = new THREE.TorusGeometry(0.13, 0.021, 10, 26, Math.PI);
      met.push(ring.applyMatrix4(M(x * (W / 2 + 0.065), 0.44, 0, 0, Math.PI / 2, Math.PI + x * 0.16)));
    }
    /* studs, and stones on the finer chests */
    for (const x of [-0.56, 0.56]) for (const y of [0.24, 0.5]) st.push(stud(0.032, M(x, y, z + 0.022)));
    for (const x of [-0.8, -0.3, 0.3, 0.8]) for (const y of [H - 0.055, f + 0.055]) met.push(stud(0.024, M(x, y, z + 0.016)));
    /* lid: staves bent over the chest, two half-round ends */
    const a = D / 2 - 0.02,
      b = L - 0.03,
      n = 9;
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * Math.PI,
        t1 = ((i + 1) / n) * Math.PI,
        z0 = a * Math.cos(t0),
        y0 = b * Math.sin(t0),
        z1 = a * Math.cos(t1),
        y1 = b * Math.sin(t1),
        len = Math.hypot(z1 - z0, y1 - y0);
      const g = wrapUV(box(W - 0.02, len + 0.012, 0.06, 0.014), 0.62, false, 0.13 * i + 0.05);
      lw.push(g.applyMatrix4(M(0, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, y1 - y0), 0, 0)));
    }
    const end = new THREE.Shape();
    end.moveTo(-a, 0);
    for (let i = 0; i <= 24; i++) end.lineTo(-a * Math.cos((i / 24) * Math.PI), b * Math.sin((i / 24) * Math.PI));
    end.lineTo(-a, 0);
    for (const s of [-1, 1]) {
      const g = new THREE.ExtrudeGeometry(end, { depth: 0.05, bevelEnabled: false, curveSegments: 2 });
      g.computeVertexNormals();
      lw.push(wrapUV(g.applyMatrix4(M(s * (W / 2 - 0.045) - 0.025, 0, 0, 0, Math.PI / 2, 0)), 0.62, false, 0.4 + s * 0.2));
    }
    for (const x of [-0.56, 0.56]) lm.push(arch(0.13, D / 2 + 0.004, L + 0.004, 0.032).applyMatrix4(M(x, 0, 0)));
    for (const x of [-1, 1]) lm.push(arch(0.085, D / 2 + 0.006, L + 0.006, 0.03).applyMatrix4(M(x * (W / 2 - 0.03), 0, 0)));
    lm.push(arch(0.17, D / 2 + 0.004, L + 0.004, 0.022).applyMatrix4(M(0, 0, 0)));
    for (const q of [-1, 1]) lm.push(bar(W + 0.04, 0.08, 0.036, M(0, 0.042, q * (D / 2 + 0.012))));
    for (const x of [-0.56, 0.56])
      for (const t of [0.5, 1.05, 1.57]) {
        const y = (L + 0.034) * Math.sin(t),
          q = (D / 2 + 0.034) * Math.cos(t);
        ls.push(stud(0.032, M(x, y, q, -t, 0, 0)));
      }
    /* the hasp: comes down from the lid over the plate of the lock */
    lm.push(bar(0.15, 0.2, 0.04, M(0, -0.045, D / 2 + 0.062), 0.2));
    /* all of the lid turns about the hinge */
    const shift = M(0, 0, D / 2 - 0.03);
    for (const g of [...lw, ...lm, ...ls]) g.applyMatrix4(shift);
    lid.position.set(0, HINGE[0], HINGE[1]);
    /* inside: dark cloth, and behind it nothing */
    /* quilted: the pattern of the wall, pressed into velvet */
    const quilt = TEX.girih.normal.clone();
    quilt.repeat.set(2, 6);
    quilt.needsUpdate = true;
    const cloth = new THREE.MeshStandardMaterial({
      normalScale: new THREE.Vector2(2, 2),
      color: 0x35080e,
      roughness: 0.8,
      normalMap: quilt,
      side: THREE.DoubleSide,
      envMap: this.env,
      envMapIntensity: 0.35
    });
    const inner = new THREE.Mesh(
      join([
        new THREE.PlaneGeometry(W - 0.15, H).applyMatrix4(M(0, H / 2, -D / 2 + 0.085)),
        new THREE.PlaneGeometry(W - 0.15, H).applyMatrix4(M(0, H / 2, D / 2 - 0.085)),
        new THREE.PlaneGeometry(D - 0.15, H).applyMatrix4(M(-W / 2 + 0.085, H / 2, 0, 0, Math.PI / 2, 0)),
        new THREE.PlaneGeometry(D - 0.15, H).applyMatrix4(M(W / 2 - 0.085, H / 2, 0, 0, Math.PI / 2, 0))
      ]),
      cloth
    );
    const under = new THREE.Mesh(arch(W - 0.12, a - 0.045, b - 0.045, -0.002, 0.5).applyMatrix4(shift), cloth);
    const add = (to, list, mat) => {
      const m = new THREE.Mesh(join(list), mat);
      m.castShadow = m.receiveShadow = true;
      to.add(m);
      return m;
    };
    add(root, wood, this.wood);
    add(root, met, this.metal);
    this.studs = add(root, st, this.stone);
    add(lid, lw, this.wood);
    add(lid, lm, this.metal);
    this.studs2 = add(lid, ls, this.stone);
    lid.add(under);
    root.add(inner, lid);
    /* the lock */
    const lock = (this.lock = new THREE.Group()),
      lmat = (this.lockMetal = this.std('lock', { metalness: 1, roughness: 1 }));
    /* what glows in it is painted in the red channel of its third picture */
    lmat.emissive = new THREE.Color(0xffa63a);
    lmat.emissiveIntensity = 0;
    lmat.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance *= texture2D( roughnessMap, vRoughnessMapUv ).r;'
      );
    };
    const R = 0.3;
    this.rings = [
      new THREE.Mesh(ringOf(0.835 * R, R, 0.035, R), lmat),
      new THREE.Mesh(ringOf(0.55 * R, 0.805 * R, 0.05, R), lmat),
      new THREE.Mesh(ringOf(0.29 * R, 0.545 * R, 0.064, R), lmat),
      new THREE.Mesh(ringOf(0, 0.285 * R, 0.078, R), lmat)
    ];
    for (const m of this.rings) {
      m.castShadow = m.receiveShadow = true;
      lock.add(m);
    }
    const back = new THREE.Mesh(
      ringOf(0, 0.84 * R, 0.02, R),
      new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 0.8, metalness: 0.5 })
    );
    lock.add(back);
    lock.position.set(0, 0.43, D / 2 + 0.034);
    root.add(lock);
    this.scene.add(root);
  },
  /* which of the three chests this is */
  paint(i) {
    const q = LOOK[i];
    this.grade = i;
    this.wood.color.set(q.wood);
    this.metal.color.set(q.metal);
    this.metal.roughness = this.lockMetal.roughness = q.rough;
    this.lockMetal.color.set(q.metal).lerp(C.set(0xffffff), i ? 0.06 : 0.12);
    this.stone.color.set(q.stone || q.metal);
    this.stone.metalness = q.stone ? 0.1 : 1;
    this.stone.roughness = q.stone ? 0.1 : 0.35;
    this.stone.emissive.set(q.stone).multiplyScalar(0.25);
  },

  /* ---------------------------------------------------------------- light that can be seen */
  lights() {
    /* rays that stand up out of the open chest, wider at the top */
    const n = 11,
      pos = [],
      uv = [],
      seed = [],
      idx = [];
    for (let i = 0; i < n; i++) {
      const a = lerp(-0.95, 0.95, i / (n - 1)) + rand(-0.06, 0.06),
        w = rand(0.09, 0.2),
        len = rand(2.2, 3.4),
        z = rand(-0.2, 0.2),
        x = a * 0.62,
        dx = Math.sin(a * 0.75),
        dy = Math.cos(a * 0.75),
        k = i * 4;
      pos.push(
        x - w * 0.4,
        0,
        z,
        x + w * 0.4,
        0,
        z,
        x + dx * len + w * 2.6,
        dy * len,
        z + 0.35,
        x + dx * len - w * 2.6,
        dy * len,
        z + 0.35
      );
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      const s = Math.random();
      seed.push(s, s, s, s);
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aS', new THREE.Float32BufferAttribute(seed, 1));
    g.setIndex(idx);
    this.uRay = { uT: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Color(0xffb14a) } };
    this.rays = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: this.uRay,
        vertexShader:
          'attribute float aS; varying vec2 vU; varying float vS; void main(){ vU=uv; vS=aS; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader:
          'uniform float uT,uK; uniform vec3 uC; varying vec2 vU; varying float vS; void main(){ float x=vU.x*2.0-1.0; float a=exp(-x*x*4.0)*pow(1.0-vU.y,1.6)*smoothstep(0.0,0.08,vU.y+0.03); a*=0.55+0.45*sin(uT*(0.6+vS)+vS*31.0); gl_FragColor=vec4(uC*a*uK,1.0); }'
      })
    );
    this.rays.position.set(0, H - 0.12, 0);
    this.rays.frustumCulled = false;
    this.rays.renderOrder = 4;
    /* a soft glow that always faces the camera */
    const glow = (col) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          depthTest: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uK: { value: 0 }, uC: { value: new THREE.Color(col) } },
          vertexShader:
            'varying vec2 vU; void main(){ vU=position.xy; vec4 c=modelViewMatrix*vec4(0.0,0.0,0.0,1.0); c.xy+=position.xy*length(modelMatrix[0].xyz); gl_Position=projectionMatrix*c; }',
          fragmentShader:
            'uniform float uK; uniform vec3 uC; varying vec2 vU; void main(){ float r=length(vU); float a=0.5*max(0.0,exp(-r*r*6.0)-0.0025)+0.9*max(0.0,exp(-r*r*70.0)-0.001); gl_FragColor=vec4(uC*a*uK,1.0); }'
        })
      );
      m.frustumCulled = false;
      m.renderOrder = 6;
      return m;
    };
    this.halo = glow(0xffa83c);
    this.halo.scale.setScalar(1.5);
    this.flare = glow(0xff9a35);
    this.flare.scale.setScalar(1.2);
    /* sparks, dust and falling sand share one set of points */
    const N = SPARKS,
      pg = new THREE.BufferGeometry();
    this.sp = Array.from({ length: N }, () => ({ l: 0 }));
    this.spi = 0;
    this.spP = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.spC = new THREE.BufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.spS = new THREE.BufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage);
    pg.setAttribute('position', this.spP);
    pg.setAttribute('aC', this.spC);
    pg.setAttribute('aS', this.spS);
    this.uPt = { uH: { value: 800 } };
    this.dots = new THREE.Points(
      pg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: this.uPt,
        vertexShader:
          'attribute vec4 aC; attribute float aS; uniform float uH; varying vec4 vC; void main(){ vC=aC; vec4 m=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*m; gl_PointSize=min(90.0,aS*uH/-m.z); }',
        /* alpha 0 adds light, alpha 1 covers: sparks and sand in one draw */
        fragmentShader:
          'varying vec4 vC; void main(){ vec2 p=gl_PointCoord*2.0-1.0; float d=dot(p,p); if(d>1.0) discard; float a=(1.0-d); a*=a; gl_FragColor=vec4(vC.rgb*a,vC.a*a); }'
      })
    );
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 7;
    this.scene.add(this.rays, this.halo, this.flare, this.dots);
  },
  spark(x, y, z, vx, vy, vz, s, l, col, k = 1, g = -5, cover = 0) {
    const p = this.sp[(this.spi = (this.spi + 1) % SPARKS)];
    C.set(col);
    Object.assign(p, { x, y, z, vx, vy, vz, s, l, m: l, r: C.r * k, g: C.g * k, b: C.b * k, w: g, c: cover });
  },
  spray(at, n, speed, col, k, s = 0.02, life = 0.8, g = -5) {
    if (REDUCED) n = Math.ceil(n / 4);
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.283),
        u = rand(-1, 1),
        r = Math.sqrt(1 - u * u),
        v = speed * rand(0.3, 1);
      this.spark(
        at.x,
        at.y,
        at.z,
        Math.cos(a) * r * v,
        u * v + speed * 0.25,
        Math.sin(a) * r * v,
        s * rand(0.5, 1.4),
        life * rand(0.5, 1.2),
        col,
        k,
        g
      );
    }
  },

  /* ---------------------------------------------------------------- coins, diamonds and the seals of finished challenges */
  money() {
    const r = 0.082,
      h = 0.017;
    const face = ringOf(0, r, h / 2, r, 28),
      other = ringOf(0, r, h / 2, r, 28).rotateX(Math.PI),
      g = join([face, other]);
    this.gold = this.std('coin', {
      color: 0xffc552,
      metalness: 1,
      roughness: 0.95,
      envMapIntensity: 1.35,
      emissive: 0x5a3200,
      emissiveIntensity: 0.5
    });
    this.pile = new THREE.InstancedMesh(g, this.gold, COINS);
    this.pile.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.pile.castShadow = true;
    this.pile.receiveShadow = true;
    this.pile.frustumCulled = false;
    this.pile.count = 0;
    /* what the coins in the chest lie on */
    const mound = new THREE.Mesh(
      new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2).applyMatrix4(
        M(0, 0, 0, 0, 0, 0, (W - 0.2) / 2, 0.24, (D - 0.2) / 2)
      ),
      this.std('coin', { color: 0xc98a2c, metalness: 1, roughness: 1 })
    );
    wrapUV(mound.geometry, 5);
    mound.position.y = 0.34;
    this.mound = mound;
    this.box.add(mound);
    this.heap = Array.from({ length: HEAP }, () => {
      const a = rand(0, 6.283),
        q = Math.sqrt(Math.random()) * 0.93,
        x = Math.cos(a) * q * ((W - 0.24) / 2),
        z = Math.sin(a) * q * ((D - 0.24) / 2);
      return {
        x,
        z,
        y: 0.34 + 0.24 * Math.sqrt(1 - q * q) + rand(0.0, 0.02),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + rand(-0.6, 0.6), rand(-0.6, 0.6), rand(0, 6)))
      };
    });
    this.scene.add(this.pile);
    /* seals: copper, the size of the lock's middle */
    const sg = join([ringOf(0, 0.1, 0.012, 0.1, 30), ringOf(0, 0.1, 0.012, 0.1, 30).rotateX(Math.PI)]);
    this.sealMat = this.std('coin', { color: 0xe08a4e, metalness: 1, roughness: 0.9, emissive: 0xff7a20, emissiveIntensity: 0.35 });
    this.seals = Array.from({ length: 6 }, () => {
      const m = new THREE.Mesh(sg, this.sealMat);
      m.visible = false;
      m.castShadow = true;
      this.scene.add(m);
      return m;
    });
    /* diamonds */
    this.ice = new THREE.MeshStandardMaterial({
      color: 0x9fdcff,
      roughness: 0.03,
      metalness: 0.75,
      envMap: this.env,
      envMapIntensity: 1.9,
      emissive: 0x1a78b0,
      emissiveIntensity: 0.35,
      flatShading: true
    });
    const bg = brilliant();
    this.gems = Array.from({ length: 6 }, () => {
      const m = new THREE.Mesh(bg, this.ice);
      m.scale.setScalar(0.2);
      m.visible = false;
      this.scene.add(m);
      return m;
    });
  },

  /* ---------------------------------------------------------------- the medallion */
  medallion() {
    const R = 0.62,
      hang = (this.hang = new THREE.Group()), // swings from the ceiling
      disc = (this.disc = new THREE.Group()); // turns about its own chain
    this.medalMat = this.std('medal', { metalness: 1, roughness: 1, envMapIntensity: 1.2 });
    /* the change of metal: a glowing edge eats its way over the face */
    this.uMelt = { uM: { value: 0 }, uTo: { value: new THREE.Color() }, uNz: U.uNoise };
    this.medalMat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uMelt);
      s.fragmentShader =
        'uniform float uM; uniform vec3 uTo; uniform sampler2D uNz;\n' +
        s.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float mN=texture2D(uNz,vMapUv*0.9).r*0.55+texture2D(uNz,vMapUv*2.7+0.3).g*0.3+(1.0-vMapUv.y)*0.6;
            float mE=uM*1.9-0.15-mN; float mK=smoothstep(0.0,0.03,mE)*step(0.0001,uM);
            diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(map,vMapUv).rgb*uTo,mK);`
          )
          .replace(
            '#include <emissivemap_fragment>',
            'totalEmissiveRadiance+=vec3(5.0,1.5,0.22)*exp(-abs(mE)*(mE>0.0?22.0:70.0))*step(0.0001,uM)*step(uM,0.9999);'
          );
    };
    const body = new THREE.Mesh(join([ringOf(0, R, 0.045, R, 80), ringOf(0, R, 0.045, R, 80).rotateX(Math.PI)]), this.medalMat);
    body.castShadow = true;
    disc.add(body);
    /* the number, struck into a plate of its own; one on each side, so a new one can be struck on the side that is turned away */
    this.plates = [0, 1].map((i) => {
      const n = 256,
        c = canvasOf(n),
        tex = [0, 1, 2].map((k) => {
          const t = new THREE.DataTexture(new Uint8Array(n * n * 4), n, n);
          t.generateMipmaps = true;
          t.minFilter = THREE.LinearMipmapLinearFilter;
          t.magFilter = THREE.LinearFilter;
          t.flipY = true;
          if (!k) t.colorSpace = THREE.SRGBColorSpace;
          return t;
        }),
        m = new THREE.Mesh(
          ringOf(0, R * 0.4, 0.056, R * 0.4, 48),
          new THREE.MeshStandardMaterial({
            map: tex[0],
            normalMap: tex[1],
            roughnessMap: tex[2],
            metalnessMap: tex[2],
            metalness: 1,
            roughness: 1,
            envMap: this.env,
            envMapIntensity: 1.3,
            emissive: 0xffb040,
            emissiveMap: tex[2],
            emissiveIntensity: 0
          })
        );
      m.material.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          'totalEmissiveRadiance *= texture2D( emissiveMap, vEmissiveMapUv ).r;'
        );
      };
      if (i) m.rotation.y = Math.PI;
      disc.add(m);
      return { m, c, tex, n };
    });
    /* stones around the edge, one more for each title */
    this.crest = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8,
        g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.08, metalness: 0.05, envMap: this.env, envMapIntensity: 2 });
      for (const s of [1, -1]) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 8), mat);
        m.scale.z = 0.7;
        m.position.set(Math.cos(a) * R * 0.955 * s, Math.sin(a) * R * 0.955, 0.045 * s);
        g.add(m);
      }
      g.userData.mat = mat;
      disc.add(g);
      return g;
    });
    /* the eye it hangs by, and the chain */
    const link = (y, t) => new THREE.TorusGeometry(0.045, 0.012, 8, 16).applyMatrix4(M(0, y, 0, 0, t ? Math.PI / 2 : 0, 0, 0.8, 1.25, 1));
    const eye = new THREE.TorusGeometry(0.05, 0.016, 10, 20).applyMatrix4(M(0, R + 0.03, 0));
    const chain = [eye];
    for (let i = 0; i < 26; i++) chain.push(link(R + 0.115 + i * 0.085, i % 2 === 0));
    for (const g of chain) for (let i = 0, U = g.attributes.uv; i < U.count; i++) U.setXY(i, 0.5, 0.5);
    const cm = new THREE.Mesh(join(chain), this.std('strap', { color: 0xa98a5a, metalness: 1, roughness: 1 }));
    disc.add(cm);
    /* the channel around it that fills with molten gold: the experience of the player */
    const ro = R + 0.2,
      ri = R + 0.09,
      trough = new THREE.Mesh(
        join([ringOf(ri - 0.02, ri, 0.05, ro, 90), ringOf(ro, ro + 0.02, 0.05, ro, 90), ringOf(ri, ro, 0.012, ro, 90)]),
        this.std('strap', { color: 0x8d7a60, metalness: 1, roughness: 1 })
      );
    const fill = new THREE.RingGeometry(ri + 0.004, ro - 0.004, 128, 3),
      fu = fill.attributes.uv,
      fp = fill.attributes.position;
    for (let i = 0; i < fu.count; i++) {
      const x = fp.getX(i),
        y = fp.getY(i);
      fu.setXY(i, 0.5 + Math.atan2(-x, -y) / (Math.PI * 2), (Math.hypot(x, y) - ri) / (ro - ri));
    }
    this.uFill = { uK: { value: 0 }, uT: { value: 0 }, uHot: { value: 0 }, uN: { value: TEX.salt.orm } };
    const gold = new THREE.Mesh(
      fill,
      new THREE.ShaderMaterial({
        uniforms: this.uFill,
        transparent: true,
        /* the seam of the angle lies at the bottom, where the gold comes in */
        vertexShader:
          'varying vec2 vP; varying float vR; void main(){ vP=position.xy; vR=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform float uK,uT,uHot; uniform sampler2D uN; varying vec2 vP; varying float vR;
          void main(){ float a=fract(0.5+atan(-vP.x,vP.y)/6.28318+0.5); a=1.0-a; a=fract(a);
            float n=texture2D(uN,vP*0.9+vec2(uT*0.05,uT*0.03)).g+texture2D(uN,vP*2.1-vec2(uT*0.07,0.0)).g*0.5;
            float e=uK-a+(n-1.2)*0.006; float in0=smoothstep(-0.0015,0.0015,e); if(in0<0.01&&uK<0.9995) discard;
            float edge=exp(-max(0.0,e)*70.0)*step(uK,0.9995); float x=vR*2.0-1.0; float dome=sqrt(max(0.0,1.0-x*x*0.92));
            vec3 c=mix(vec3(0.5,0.075,0.003),vec3(1.25,0.6,0.1),clamp((n-0.95)*2.4+dome*0.15,0.0,1.0));
            c*=0.1+dome*0.4+edge*2.2+uHot*2.0; gl_FragColor=vec4(c,1.0); }`
      })
    );
    gold.position.z = 0.03;
    const yoke = new THREE.Mesh(join([bar(0.05, 0.2, 0.05, M(0, R + 0.17, -0.02))]), trough.material);
    this.orbit = new THREE.Group();
    this.orbit.add(trough, gold, yoke);
    /* everything hangs from a point high above */
    this.TOP = 3.1;
    hang.position.set(0, 0, 0);
    disc.position.y = this.orbit.position.y = -this.TOP;
    hang.add(disc, this.orbit);
    this.scene.add(hang);
    this.tier = 0;
  },
  /* strikes a number into one of the two plates */
  strike(i, num) {
    const plate = this.plates[i];
    if (plate.num === num) {
      plate.m.material.color.copy(this.medalMat.color).lerp(C.set(0xffffff), 0.12);
      return;
    }
    plate.num = num;
    const { c, n, tex, m } = plate,
      g = c.getContext('2d', { willReadFrequently: true }),
      text = String(num);
    g.fillStyle = '#000';
    g.fillRect(0, 0, n, n);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${text.length > 2 ? 104 : text.length > 1 ? 142 : 166}px "Nrsw Display", Georgia, serif`;
    const box = g.measureText(text);
    g.fillText(text, n / 2, n / 2 + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
    const px = g.getImageData(0, 0, n, n).data;
    /* blurred with a sliding window, along and across, twice: the slope of the strike */
    let a = new Float32Array(n * n),
      b = new Float32Array(n * n);
    for (let k = 0; k < a.length; k++) a[k] = px[k * 4] / 255;
    const ink = Float32Array.from(a);
    for (let r = 0; r < 4; r++) {
      const d = r % 2 ? n : 1,
        e = r % 2 ? 1 : n;
      for (let q = 0; q < n; q++) {
        const o = q * e;
        let t = 0;
        for (let k = 0; k < n; k++) {
          t += k + 3 < n ? a[o + (k + 3) * d] : 0;
          t -= k > 3 ? a[o + (k - 4) * d] : 0;
          if (!k) t += a[o] + a[o + d] + a[o + 2 * d];
          b[o + k * d] = t / 7;
        }
      }
      [a, b] = [b, a];
    }
    const [A0, N0, M0] = tex.map((t) => t.image.data);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const k = y * n + x,
          q = k * 4,
          r = Math.hypot(x - n / 2, y - n / 2) / (n / 2),
          h = a[k],
          rim = clamp((r - 0.86) * 12, 0, 1),
          dx =
            (a[y * n + Math.min(n - 1, x + 1)] - a[y * n + Math.max(0, x - 1)]) * 5 + (r > 0.86 && r < 0.95 ? ((x - n / 2) / n) * 2.2 : 0),
          dy =
            (a[Math.min(n - 1, y + 1) * n + x] - a[Math.max(0, y - 1) * n + x]) * 5 + (r > 0.86 && r < 0.95 ? ((y - n / 2) / n) * 2.2 : 0),
          l = 1 / Math.sqrt(dx * dx + dy * dy + 1),
          grain = ((x * 31 + y * 17) % 7) / 7,
          v = 90 + Math.max(h, rim) * 150 + grain * 10;
        A0[q] = v;
        A0[q + 1] = v * 0.97;
        A0[q + 2] = v * 0.9;
        N0[q] = (-dx * l * 0.5 + 0.5) * 255;
        N0[q + 1] = (dy * l * 0.5 + 0.5) * 255;
        N0[q + 2] = (l * 0.5 + 0.5) * 255;
        M0[q] = ink[k] * 255;
        M0[q + 1] = 150 - Math.max(h, rim) * 95;
        M0[q + 2] = 200 + Math.max(h, rim) * 55;
        A0[q + 3] = N0[q + 3] = M0[q + 3] = 255;
      }
    tex.forEach((t) => (t.needsUpdate = true));
    m.material.color.copy(this.medalMat.color).lerp(C.set(0xffffff), 0.12);
  },
  crown(tier) {
    this.tier = tier;
    this.crest.forEach((g, i) => {
      g.visible = i < tier;
      if (g.visible) {
        g.userData.mat.color.set(TITLES[tier].gem || 0xd9a35a);
        g.userData.mat.emissive.set(TITLES[tier].gem || 0x3a2008).multiplyScalar(0.35);
      }
    });
  },

  /* ---------------------------------------------------------------- everything back to its place */
  home() {
    this.turn = [2.2, -1.9, 2.75];
    this.goal = [...this.turn];
    this.steps = 0;
    this.spin = [0, 0, 0];
    this.angle = 0;
    this.av = 0;
    this.open = 0; // 0 shut, 1 stuck and leaking light, 2 thrown open
    this.shake = 0;
    this.tremble = 0;
    this.glowK = 0;
    this.fireK = 0;
    this.rayK = 0;
    this.flareK = 0;
    this.rock = 0;
    this.rockV = 0;
    this.coins = [];
    this.tokens = [];
    this.waits = [];
    this.fly = null;
    this.rate = 1;
    this.t = 0;
    this.medalOn = false;
    this.swing = [0.55, 0];
    this.drop = 1;
    this.yaw = 0;
    this.yawV = 0;
    this.yawTo = 0;
    this.level = 0;
    this.fillK = this.fillTo = 0;
    this.meltK = 0;
    this.front = 0;
    this.hot = 0;
    this.numK = 0;
    this.pile.count = 0;
    this.hang.visible = false;
    this.lid.rotation.x = 0;
    this.lockMetal.emissiveIntensity = 0;
    this.uMelt.uM.value = 0;
    this.gems.forEach((g) => (g.visible = false));
    this.seals.forEach((g) => (g.visible = false));
    this.sp.forEach((p) => (p.l = 0));
    this.mound.visible = false;
    this.pickup = null;
  },
  enter(grade, withChest) {
    this.home();
    this.paint(grade);
    this.withChest = withChest;
    this.on = true;
    this.frameUp(withChest ? 'wide' : 'medal', true);
  },
  leave() {
    this.on = false;
    this.waits = [];
  },
  /* camera places. The shot is as wide as the thing it shows on any screen shape */
  frameUp(shot, now) {
    const as = stage.camera.aspect,
      tan = Math.tan((this.camera.fov * Math.PI) / 360),
      dist = (halfW, halfH) => Math.max(halfW / (tan * as), halfH / tan);
    const tall = as < 0.8;
    this.shot = shot;
    /* the picture is moved up as a whole, like a lens that is shifted: words need the lower part */
    if (shot === 'wide') {
      const d = dist(1.1, 1.3);
      this.lens2 = tall ? 0.09 : 0;
      this.eye2.set(0, 1.45 + d * 0.06, d + 0.4);
      this.aim2.set(0, tall ? 0.72 : 0.66, 0);
    } else if (shot === 'lock') {
      const d = dist(0.78, 0.8);
      this.lens2 = tall ? 0.13 : 0;
      this.eye2.set(0.18, 0.95, d + 0.7);
      this.aim2.set(0, tall ? 0.6 : 0.52, 0.3);
    } else if (shot === 'open') {
      const d = dist(1.24, 1.45);
      this.lens2 = tall ? 0.03 : 0;
      this.eye2.set(0, 2.15 + d * 0.12, d + 0.2);
      this.aim2.set(0, tall ? 0.72 : 0.62, 0);
    } else {
      const d = dist(1.06, tall ? 1.35 : 1.12);
      this.lens2 = tall ? 0.115 : 0;
      this.eye2.set(0, 2.32, d + 0.65);
      /* room for the words underneath */
      this.aim2.set(0, tall ? 2.28 : 2.22, 0.65);
    }
    if (now) {
      this.lens = this.lens2;
      this.eye.copy(this.eye2);
      this.aim.copy(this.aim2);
    }
  },
  /* a moment, in seconds of the show */
  wait(s) {
    return new Promise((r) => this.waits.push([this.t + s, r]));
  },

  /* ---------------------------------------------------------------- what can happen */
  /* a seal flies from the bottom of the picture into the lock; the rings turn a step towards their place */
  seal(i, n, from) {
    const m = this.seals[i % this.seals.length],
      q = this.point(from ? from.x : 0, from ? from.y : -0.8, 3.2);
    m.visible = true;
    this.tokens.push({ m, t: 0, x0: q.x, y0: q.y, z0: q.z, spin: rand(9, 14), i, n });
  },
  hitLock(i, n) {
    this.steps = i + 1;
    const k = clamp((i + 1) / n, 0, 1);
    this.goal = [2.2 * (1 - k), -1.9 * (1 - k), 2.75 * (1 - k)];
    this.glowK = 0.35 + k * 0.9;
    this.shake = 0.3;
    this.rockV -= 0.25;
    this.flareK = 0.55;
    this.flare.position.set(0, 0.43, D / 2 + 0.14);
    this.spray(this.flare.position, 16, 1.6, 0xffa23a, 5, 0.014, 0.6, -4);
    if (this.onSeal) this.onSeal(i, n);
  },
  /* the star sinks in, light shows in the gap, the lid shivers */
  unlock() {
    this.open = 1;
    this.sink = 0;
    this.tremble = 1;
    this.glowK = 2.6;
    this.flareK = 1.1;
    this.flare.position.set(0, 0.43, D / 2 + 0.14);
    this.spray(this.flare.position, 34, 2.4, 0xffb84a, 6, 0.016, 0.8, -4);
    /* sand that has lain on the lid for years */
    for (let k = 0; k < (REDUCED ? 12 : 70); k++)
      this.spark(
        rand(-W / 2, W / 2),
        H + rand(0, L * 0.7),
        D / 2 + rand(-0.12, 0.08),
        rand(-0.1, 0.1),
        rand(-0.3, 0.1),
        rand(0, 0.35),
        rand(0.008, 0.024),
        rand(0.7, 1.5),
        0xb98a5c,
        0.5,
        -4.5,
        0.8
      );
  },
  lift(coins, gems) {
    this.open = 2;
    this.tremble = 0;
    this.av = REDUCED ? 0 : 7.5;
    this.shake = 1;
    this.rockV += 0.9;
    this.mound.visible = true;
    const n = coins ? Math.round(clamp(10 + coins * 0.55, 12, COINS - HEAP)) : 0;
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.283),
        s = Math.sqrt(Math.random());
      this.coins.push({
        wake: REDUCED ? 0 : 0.16 + Math.pow(i / n, 1.3) * 1.15,
        p: V(Math.cos(a) * s * 0.55, H - 0.12, Math.sin(a) * s * 0.3),
        v: V(rand(-1.15, 1.15), rand(3.3, 5.2), rand(0.1, 1.75) + (Math.random() < 0.18 ? -1.2 : 0)),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6))),
        w: V(rand(-16, 16), rand(-16, 16), rand(-16, 16)),
        s: 0,
        on: 0,
        tilt: 0,
        spin: rand(0, 6)
      });
    }
    this.gems.forEach((m, i) => {
      m.visible = i < gems;
      m.userData = { t: -0.35 - i * 0.22, i, n: gems };
      m.position.set(0, H - 0.2, 0);
      m.scale.setScalar(0.001);
    });
  },
  /* the coins rise and leave towards a place on the screen (-1..1), one after another */
  gather(x, y, each, done) {
    const list = this.coins.filter((c) => c.s > 0);
    list.sort((a, b) => b.p.z - a.p.z || a.p.x - b.p.x);
    const n = list.length;
    this.pickup = { x, y, n, got: 0, each, done };
    list.forEach((c, i) => {
      c.on = 3;
      c.t = -(i / Math.max(1, n)) * Math.min(1.5, 0.35 + n * 0.02);
      c.from = c.p.clone();
      c.side = rand(-0.5, 0.5);
    });
    if (!n && done) done();
  },
  takeGems(x, y) {
    this.gems.forEach((m) => {
      if (m.visible) Object.assign(m.userData, { away: 0, x, y, at: m.position.clone() });
    });
  },
  /* a place in the room that lies under a point of the screen, d metres from the eye */
  point(x, y, d) {
    const c = this.camera;
    return V(x, y, 0.5).unproject(c).sub(c.position).normalize().multiplyScalar(d).add(c.position);
  },
  medal(tier, level, k) {
    this.medalOn = true;
    this.hang.visible = true;
    this.front = 0;
    this.medalMat.color.set(TITLES[tier].metal);
    this.crown(tier);
    this.strike(0, level);
    this.level = level;
    this.fillK = this.fillTo = k;
    this.drop = REDUCED ? 0 : 1;
    this.dropV = 0;
    this.swing = REDUCED ? [0, 0] : [0.34, 0];
    this.sway = REDUCED ? [0, 0] : [0.2, 0];
  },
  /* the medallion whirls about its chain; the new number is struck on the side nobody sees */
  /* the next number, while nothing else is going on */
  ahead(level) {
    this.strike(this.front ^ 1, level);
  },
  levelUp(level) {
    this.level = level;
    this.front ^= 1;
    this.strike(this.front, level);
    const turns = REDUCED ? 0 : 5;
    this.yaw = ((this.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    this.yaw = this.front ? 0 : Math.PI;
    this.yawTo = this.yaw + Math.PI * (turns + (turns % 2 ? 0 : 1));
    this.yawT = 0;
    this.yaw0 = this.yaw;
    this.hot = 1;
    this.numK = 5;
    this.shake = 0.7;
    const at = V(0, 2.28, 0.72);
    this.flare.position.copy(at);
    this.flareK = 2.2;
    this.spray(at, 60, 3.2, 0xffb03c, 6, 0.018, 1, -3.2);
  },
  /* a new title: the old metal burns away and the next one lies underneath */
  titleUp(tier) {
    this.uMelt.uTo.value.set(TITLES[tier].metal);
    this.meltK = 0.0002;
    this.meltTo = tier;
  },

  /* ---------------------------------------------------------------- time passes */
  update(real) {
    const dt = Math.min(0.05, real) * this.rate;
    this.t += dt;
    for (const w of this.waits.filter((q) => q[0] <= this.t)) {
      this.waits.splice(this.waits.indexOf(w), 1);
      w[1]();
    }
    const T = this.t;
    /* rings of the lock: they overshoot and settle, like heavy brass */
    for (let i = 0; i < 3; i++) {
      this.spin[i] += ((this.goal[i] - this.turn[i]) * 130 - this.spin[i] * 13) * dt;
      this.turn[i] += this.spin[i] * dt;
      this.rings[i + 1].rotation.z = this.turn[i];
    }
    this.sink = damp(this.sink || 0, this.open ? 1 : 0, 9, dt);
    this.rings[3].position.z = -0.032 * this.sink;
    this.rings[3].rotation.z = this.turn[2] + (this.sink * Math.PI) / 4;
    this.lockMetal.emissiveIntensity = damp(
      this.lockMetal.emissiveIntensity,
      this.glowK * (this.open ? 2.2 : 1.6) * (0.85 + 0.15 * Math.sin(T * 5)),
      7,
      dt
    );
    /* the lid: a heavy door on a stiff hinge, caught by its chain */
    const OPEN = 1.92;
    if (this.open === 1) this.angle = damp(this.angle, 0.035 + 0.012 * Math.sin(T * 47) * this.tremble, 14, dt);
    if (this.open === 2) {
      if (REDUCED) this.angle = damp(this.angle, OPEN, 5, dt);
      else {
        this.av += (3.5 * Math.cos(this.angle) * (this.angle < 1.4 ? 1 : 0.2) - this.av * 0.9) * dt;
        this.angle += this.av * dt;
        if (this.angle > OPEN) {
          this.angle = OPEN;
          if (this.av > 0.5) {
            this.shake = Math.max(this.shake, 0.5);
            this.rockV += 0.35;
          }
          this.av *= -0.28;
        }
      }
    }
    this.lid.rotation.x = -this.angle;
    /* the whole chest rocks on its feet when something hits it */
    this.rockV += (-this.rock * 420 - this.rockV * 11) * dt;
    this.rock += this.rockV * dt;
    this.box.rotation.x = this.rock * 0.035 + (this.tremble ? Math.sin(T * 53) * 0.0022 * this.tremble : 0);
    /* light from inside */
    const gap = clamp(this.angle / 0.5, 0, 1);
    this.fireK = damp(this.fireK, this.open === 2 ? (this.medalOn ? 0.5 : 1) : this.open === 1 ? 0.16 : 0, 5, dt);
    this.fire.intensity = this.fireK * (16 + Math.sin(T * 9) * 1.2 + Math.sin(T * 23) * 0.8);
    this.fire.position.y = H + 0.1 + gap * 0.3;
    this.rayK = damp(this.rayK, this.open === 2 ? (this.medalOn ? 0.12 : 0.5) : this.open === 1 ? 0.25 : 0, 3.5, dt);
    this.uRay.uK.value = this.rayK * (REDUCED ? 0.6 : 1);
    this.uRay.uT.value = REDUCED ? 0 : T;
    this.rays.scale.set(1, 0.15 + gap * 0.85, 1);
    this.halo.position.set(0, H + 0.08, 0.1);
    this.halo.material.uniforms.uK.value = this.rayK * 0.9;
    this.flareK = damp(this.flareK, 0, 5.5, dt);
    this.flare.material.uniforms.uK.value = this.flareK * (REDUCED ? 0.35 : 1);
    this.moveSeals(dt);
    this.moveCoins(dt);
    this.moveGems(dt, real);
    this.moveMedal(dt);
    this.moveSparks(dt);
    if (this.open === 2 && !REDUCED && Math.random() < dt * 26)
      this.spark(
        rand(-0.7, 0.7),
        H + 0.05,
        rand(-0.3, 0.3),
        rand(-0.12, 0.12),
        rand(0.3, 0.9),
        rand(-0.1, 0.2),
        rand(0.006, 0.014),
        rand(1.2, 2.6),
        0xffb24a,
        3,
        0.05
      );
    /* camera: glides, breathes, and feels the heavy moments */
    const k = REDUCED ? 30 : this.shot === 'lock' ? 2.6 : 3.4;
    this.eye.x = damp(this.eye.x, this.eye2.x, k, dt);
    this.eye.y = damp(this.eye.y, this.eye2.y, k, dt);
    this.eye.z = damp(this.eye.z, this.eye2.z, k, dt);
    this.aim.lerp(this.aim2, 1 - Math.exp(-k * dt));
    this.shake = damp(this.shake, 0, 7, dt);
    const c = this.camera,
      q = REDUCED ? 0 : this.shake * 0.028,
      b = REDUCED ? 0 : 1;
    c.position.set(
      this.eye.x + Math.sin(T * 0.37) * 0.05 * b + Math.sin(T * 61) * q,
      this.eye.y + Math.sin(T * 0.51 + 1) * 0.03 * b + Math.sin(T * 73 + 2) * q,
      this.eye.z
    );
    c.lookAt(A.copy(this.aim).addScaledVector(UP, Math.sin(T * 67) * q * 0.4));
    this.lens = damp(this.lens, this.lens2, k, dt);
    /* on a screen held sideways the numbers stand on the right */
    this.side = damp(this.side || 0, c.aspect > 1.5 && this.shot === 'medal' ? 0.055 : 0, k, dt);
    if (c.aspect !== stage.camera.aspect) {
      c.aspect = stage.camera.aspect;
      this.frameUp(this.shot, false);
    }
    c.setViewOffset(c.aspect * 1000, 1000, this.side * c.aspect * 1000, this.lens * 1000, c.aspect * 1000, 1000);
    this.uPt.uH.value = (stage.renderer.domElement.height * 0.5) / Math.tan((c.fov * Math.PI) / 360);
  },
  moveSeals(dt) {
    for (const s of [...this.tokens]) {
      s.t += dt / 0.52;
      const k = clamp(s.t, 0, 1),
        e = k * k * (3 - 2 * k),
        m = s.m;
      m.position.set(lerp(s.x0, 0, e), lerp(s.y0, 0.43, e) + Math.sin(k * Math.PI) * 0.34, lerp(s.z0, D / 2 + 0.16, e * e));
      m.rotation.set(Math.sin(k * 3) * 0.7 * (1 - k), s.spin * (1 - k) * (1 - k) * 0.7, 0);
      m.scale.setScalar(lerp(1.25, 0.86, e));
      if (!REDUCED && k < 0.96 && Math.random() < 0.8)
        this.spark(m.position.x, m.position.y, m.position.z, rand(-0.1, 0.1), rand(-0.1, 0.1), 0, 0.012, 0.45, 0xff9a3c, 3.5, -0.3);
      if (k >= 1) {
        m.visible = false;
        this.tokens.splice(this.tokens.indexOf(s), 1);
        this.hitLock(s.i, s.n);
      }
    }
  },
  /* where the floor is */
  floor: (x, z) =>
    Math.abs(x) < 1.62 && Math.abs(z - 0.16) < 1.12
      ? 0.034
      : 0.05 + smooth(clamp((Math.max(Math.abs(x) - 1.75, Math.abs(z) - 1.4) + 0.1) / 1.6, 0, 1)) * 0.1,
  moveCoins(dt) {
    const pile = this.pile;
    let n = 0;
    const put = (p, q, s) => {
      pile.setMatrixAt(n++, T4.compose(p, q, B.setScalar(s)));
    };
    if (this.open) for (const h of this.heap) put(A.set(h.x, h.y, h.z), h.q, 1);
    const R = 0.082;
    for (const c of this.coins) {
      if (c.on === 4) continue;
      if (c.on === 3) {
        /* taken: up from the floor, a turn in the air, away to the purse */
        c.t += dt / 0.62;
        if (c.t >= 0) {
          const k = clamp(c.t, 0, 1),
            e = k * k * k,
            to = this.point(this.pickup.x, this.pickup.y, 2.2);
          c.p.set(
            lerp(c.from.x, to.x, e) + Math.sin(k * Math.PI) * c.side,
            lerp(c.from.y, to.y, e) + Math.sin(Math.min(1, k * 1.4) * Math.PI) * 0.32,
            lerp(c.from.z, to.z, e)
          );
          E.set(c.spin + k * 9, k * 7, c.spin);
          c.q.setFromEuler(E);
          c.s = lerp(1, 0.5, e);
          if (k >= 1) {
            c.on = 4;
            this.pickup.got++;
            if (this.pickup.each) this.pickup.each(this.pickup.got, this.pickup.n);
            if (this.pickup.got === this.pickup.n && this.pickup.done) this.pickup.done();
            continue;
          }
        }
        put(c.p, c.q, c.s);
        continue;
      }
      if (c.wake > 0) {
        c.wake -= dt;
        continue;
      }
      c.s = Math.min(1, c.s + dt * 9);
      if (c.on === 0) {
        const h = dt / 2;
        for (let i = 0; i < 2; i++) {
          c.v.y -= 9.8 * h;
          c.p.addScaledVector(c.v, h);
          Q.set(c.w.x * h * 0.5, c.w.y * h * 0.5, c.w.z * h * 0.5, 0).multiply(c.q);
          c.q.set(c.q.x + Q.x, c.q.y + Q.y, c.q.z + Q.z, c.q.w + Q.w).normalize();
          /* the axis of the coin is its z: the steeper it stands, the higher its middle */
          A.set(0, 0, 1).applyQuaternion(c.q);
          const rise = R * Math.sqrt(Math.max(0, 1 - A.y * A.y)) + 0.009,
            y0 = this.floor(c.p.x, c.p.z) + rise;
          /* the chest is solid from outside */
          const ox = W / 2 + 0.06 - Math.abs(c.p.x),
            oz = D / 2 + 0.06 - Math.abs(c.p.z);
          if (ox > 0 && oz > 0 && c.p.y < H + 0.02 && c.v.y < 0) {
            if (oz < ox) {
              c.p.z += Math.sign(c.p.z || 1) * oz;
              c.v.z = Math.sign(c.p.z || 1) * Math.max(0.35, Math.abs(c.v.z) * 0.6);
            } else {
              c.p.x += Math.sign(c.p.x) * ox;
              c.v.x = Math.sign(c.p.x) * Math.max(0.35, Math.abs(c.v.x) * 0.6);
            }
          }
          if (c.p.z < -2.6) {
            c.p.z = -2.6;
            c.v.z = Math.abs(c.v.z) * 0.4;
          }
          if (c.p.y < y0) {
            c.p.y = y0;
            const hit = -c.v.y;
            if (hit > 0.75) {
              c.v.y = hit * rand(0.26, 0.42);
              c.v.x = c.v.x * 0.62 + rand(-0.25, 0.25);
              c.v.z = c.v.z * 0.62 + rand(-0.25, 0.25);
              c.w.multiplyScalar(0.55).add(B.set(rand(-6, 6), rand(-3, 3), rand(-6, 6)));
              if (this.onCoin) this.onCoin(hit);
            } else {
              /* too slow to bounce: it rolls round on its edge, faster and flatter, and lies still */
              c.on = 1;
              c.tilt = Math.acos(clamp(Math.abs(A.y), 0, 1));
              c.face = A.y < 0 ? Math.PI : 0;
              c.dir = Math.atan2(A.x, A.z);
              break;
            }
          }
        }
      } else if (c.on === 1) {
        c.tilt = Math.max(0, c.tilt - dt * (0.55 + c.tilt * 1.5));
        c.dir += (dt * 6.5) / Math.sqrt(Math.max(0.02, c.tilt));
        c.p.x += c.v.x * dt;
        c.p.z += c.v.z * dt;
        c.v.x = damp(c.v.x, 0, 5, dt);
        c.v.z = damp(c.v.z, 0, 5, dt);
        c.p.y = this.floor(c.p.x, c.p.z) + Math.sin(c.tilt) * R + 0.009;
        Q.setFromAxisAngle(A.set(Math.cos(c.dir), 0, -Math.sin(c.dir)), c.tilt);
        Q2.setFromEuler(E.set(-Math.PI / 2 + c.face, 0, c.spin));
        c.q.copy(Q).multiply(Q2);
        if (c.tilt < 0.004) c.on = 2;
      }
      put(c.p, c.q, c.s);
    }
    pile.count = n;
    pile.instanceMatrix.needsUpdate = true;
  },
  moveGems(dt) {
    for (const m of this.gems) {
      if (!m.visible) continue;
      const u = m.userData;
      u.t += dt;
      m.rotation.set(0.25, u.t * 1.7 + u.i, 0.12);
      if (u.away !== undefined) {
        u.away += dt / 0.6;
        const k = clamp(u.away, 0, 1),
          e = k * k,
          to = this.point(u.x, u.y, 2.2);
        m.position.lerpVectors(u.at, to, e);
        m.scale.setScalar(0.2 * lerp(1, 0.4, e));
        if (k >= 1) m.visible = false;
        continue;
      }
      if (u.t < 0) continue;
      const k = clamp(u.t / 1.1, 0, 1),
        e = 1 - Math.pow(1 - k, 3),
        side = (u.i - (u.n - 1) / 2) * 0.5;
      const y0 = u.base === undefined ? H - 0.1 : u.base,
        y1 = u.top === undefined ? 1.62 : u.top;
      m.position.set(side * e, lerp(y0, y1, e) + Math.sin(u.t * 1.6 + u.i) * 0.03, lerp(u.z0 || 0, u.z1 || 0.45, e));
      m.scale.setScalar(0.2 * Math.min(1, e * 1.6));
      if (!REDUCED && Math.random() < dt * 14)
        this.spark(
          m.position.x + rand(-0.1, 0.1),
          m.position.y + rand(-0.1, 0.1),
          m.position.z + 0.08,
          0,
          rand(-0.05, 0.1),
          0,
          rand(0.01, 0.022),
          0.4,
          0xbfeaff,
          5,
          0
        );
    }
  },
  /* diamonds that come with a title: out of the light of the medallion */
  gift(n) {
    this.gems.forEach((m, i) => {
      m.visible = i < n;
      m.userData = { t: -i * 0.18, i, n, base: 2.28, top: 2.28 - 1.0, z0: 0.9, z1: 1.25 };
      m.position.set(0, 2.28, 0.9);
      m.scale.setScalar(0.001);
    });
  },
  moveMedal(dt) {
    if (!this.medalOn) return;
    /* let down on its chain, it swings until it hangs still */
    if (this.drop > 0.0005) {
      this.dropV = (this.dropV || 0) + (-this.drop * 60 - (this.dropV || 0) * 11) * dt;
      this.drop = Math.max(-0.2, this.drop + this.dropV * dt);
    }
    for (const s of [this.swing, this.sway]) {
      s[1] += (-s[0] * 11 - s[1] * 0.95) * dt;
      s[0] += s[1] * dt;
    }
    this.hang.position.set(0, 2.28 + this.TOP + this.drop * 2.4, 0.65);
    this.hang.rotation.set(this.sway[0] * 0.5, 0, this.swing[0] * 0.55);
    if (this.yawT !== undefined && this.yawT < 1) {
      this.yawT = Math.min(1, this.yawT + dt / 1.5);
      /* quick to start, slow to stop, a little past and back */
      const k = this.yawT,
        e = 1 - Math.pow(1 - k, 3.4),
        over = Math.sin(k * Math.PI * 3) * (1 - k) * k * 0.35;
      this.yaw = lerp(this.yaw0, this.yawTo, e) + over;
    } else this.yaw = damp(this.yaw, Math.round(this.yaw / Math.PI) * Math.PI, 6, dt);
    this.disc.rotation.y = this.yaw + (REDUCED ? 0 : Math.sin(this.t * 0.8) * 0.13);
    this.orbit.rotation.y = REDUCED ? 0 : Math.sin(this.t * 0.55 + 1) * 0.05;
    this.fillK = REDUCED ? this.fillTo : damp(this.fillK, this.fillTo, 5, dt);
    this.uFill.uK.value = clamp(this.fillK, 0, 1);
    this.uFill.uT.value = this.t;
    this.hot = damp(this.hot, 0, 2.2, dt);
    this.uFill.uHot.value = this.hot;
    this.numK = damp(this.numK, 0, 1.6, dt);
    for (const q of this.plates) q.m.material.emissiveIntensity = this.numK;
    this.bulb.position.set(0, 2.3, 1.9);
    this.bulb.intensity = damp(this.bulb.intensity, 2.6 + this.hot * 14, 6, dt);
    if (this.meltK > 0) {
      this.meltK = Math.min(1, this.meltK + dt / (REDUCED ? 0.4 : 1.7));
      this.uMelt.uM.value = this.meltK;
      if (!REDUCED && Math.random() < dt * 90) {
        const a = rand(0, 6.283),
          r = rand(0.2, 0.6);
        this.spark(
          Math.cos(a) * r,
          2.28 + 0.62 - this.meltK * 1.24 + rand(-0.12, 0.12),
          0.74,
          rand(-0.3, 0.3),
          rand(-0.2, 0.6),
          rand(0.1, 0.5),
          rand(0.008, 0.018),
          rand(0.5, 1.1),
          0xff8a2c,
          6,
          -3
        );
      }
      if (this.meltK >= 1) {
        this.medalMat.color.set(TITLES[this.meltTo].metal);
        this.plates.forEach((q) => q.m.material.color.copy(this.medalMat.color).lerp(C.set(0xffffff), 0.12));
        this.uMelt.uM.value = 0;
        this.meltK = 0;
        this.crown(this.meltTo);
        this.flare.position.set(0, 2.28, 0.72);
        this.flareK = 1.5;
      }
    }
  },
  moveSparks(dt) {
    const P = this.spP.array,
      K = this.spC.array,
      S = this.spS.array;
    this.sp.forEach((p, i) => {
      if (p.l <= 0) {
        S[i] = 0;
        return;
      }
      p.l -= dt;
      p.vy += p.w * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.04 && p.vy < 0) {
        p.y = 0.04;
        p.vy *= -0.25;
        p.vx *= 0.5;
        p.vz *= 0.5;
      }
      const k = clamp(p.l / p.m, 0, 1);
      P[i * 3] = p.x;
      P[i * 3 + 1] = p.y;
      P[i * 3 + 2] = p.z;
      K[i * 4] = p.r * k;
      K[i * 4 + 1] = p.g * k;
      K[i * 4 + 2] = p.b * k;
      K[i * 4 + 3] = p.c * k;
      S[i] = p.s * 2;
    });
    this.spP.needsUpdate = this.spC.needsUpdate = this.spS.needsUpdate = true;
  }
};
