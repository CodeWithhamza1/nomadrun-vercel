import * as THREE from 'three';
import { clamp, damp, pick, rand, seeded } from '../core/helpers.js';
import { powers } from './powerups.js';
import { p, state } from './state.js';
import { M4, cone, merge, part } from '../render/geometry.js';
import { patch, stdMat } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';
import { canvasOf } from '../render/textures.js';

/* The Simurgh of the Shahnameh: a great bird with a crest and a long, eyed tail. She carries the runner while the rush lasts.
   Every feather is a card that bends along its quill, cut from one drawn sheet: a flight feather, a plume, an eye. */
const FIRE = [0xb8281a, 0xd9501c, 0xf08a22, 0xffc04a];
const SHEET = { quill: [0, 0, 0.36, 1], plume: [0.36, 0, 0.74, 1], eye: [0.75, 0.5, 1, 1] };
let drawn = null;
export function sheet() {
  return (drawn ||= draw());
}
function draw() {
  const c = canvasOf(512),
    g = c.getContext('2d'),
    q = seeded(77),
    grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;
  /* barbs leave the quill at a slant and lie close together; here and there they part */
  const feather = (x, w, wide, open) => {
    for (let i = 0; i < 520; i++) {
      const t = i / 520,
        y = 506 - t * 470,
        l = wide(t) * w,
        gap = open + 0.16 * Math.sin(t * 23) + 0.12 * Math.sin(t * 61);
      for (const s of [-1, 1]) {
        const k = 0.86 + q() * 0.18 - (q() < gap ? 0.3 * q() : 0),
          v = Math.round(130 + q() * 95 - 40 * t);
        g.strokeStyle = grey(v);
        g.lineWidth = open > 0.3 ? 1.5 : 2.3;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + s * l * 0.55 * k, y - 10 - l * 0.12, x + s * l * k, y - 22 - l * 0.55);
        g.stroke();
      }
    }
    g.strokeStyle = grey(236);
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(x, 511);
    g.lineTo(x, 60);
    g.stroke();
  };
  feather(92, 78, (t) => Math.pow(Math.sin(Math.min(1, t * 0.86 + 0.13) * Math.PI), 0.42), 0.12);
  feather(281, 88, (t) => 0.3 + 0.62 * Math.sin(Math.min(1, t * 0.98 + 0.02) * Math.PI), 0.55);
  /* the eye at the end of a tail plume keeps its own colours */
  const ring = (r, col) => {
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(448, 134, r * 0.72, r, 0, 0, 7);
    g.fill();
  };
  for (let i = 0; i < 150; i++) {
    const t = (i / 150) * 6.283,
      r = 104 + q() * 18;
    g.strokeStyle = `rgba(${210 + q() * 45},${120 + q() * 60},${30 + q() * 30},1)`;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(448 + Math.cos(t) * 40, 134 + Math.sin(t) * 60);
    g.lineTo(448 + Math.cos(t) * r * 0.58, 134 + Math.sin(t) * r);
    g.stroke();
  }
  ring(78, '#c8761e');
  ring(66, '#e9c25a');
  ring(56, '#0f7a80');
  ring(42, '#2fb3ac');
  ring(27, '#e8f4dc');
  ring(19, '#123a5c');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = stage.maxAniso;
  return t;
}
/* a feather of length L and width W lying along +z from the origin, its tip bending by `droop`; n = pieces it is cut into */
export function card(L, W, kind, col, m, o = {}) {
  const n = o.n || 2,
    U0 = SHEET[kind],
    pos = [],
    uv = [],
    idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      y = -(o.droop || 0) * t * t,
      z = L * t,
      x = (o.bend || 0) * t * t;
    /* a shallow roof along the quill, so that it catches light like a feather */
    pos.push(x - W / 2, y - W * 0.12, z, x, y, z, x + W / 2, y - W * 0.12, z);
    for (const u of [U0[0], (U0[0] + U0[2]) / 2, U0[2]]) uv.push(u, U0[1] + (U0[3] - U0[1]) * t);
  }
  for (let i = 0; i < n; i++)
    for (const k of [0, 1]) {
      const a = i * 3 + k;
      idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return part(g, col, m, o.glow || 0);
}

export const simurgh = {
  k: 0,
  build() {
    const map = sheet(),
      mat = patch(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.62, side: THREE.DoubleSide, alphaTest: 0.45 }), {
        ao: 0,
        glowK: 0.5
      }),
      skin = stdMat(null, { rough: 0.6, ao: 0, glowK: 0.9 }),
      q = seeded(5),
      tone = (row, k = 1) => new THREE.Color(FIRE[row]).multiplyScalar(k * (0.85 + q() * 0.3));
    const mesh = (parts, m = mat, turn = false) => {
      const g = merge(parts),
        P = g.attributes.position;
      /* the neck reaches past the rider's left side, so that the head can be seen from behind */
      if (turn) for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) - 0.62 * Math.max(0, -0.6 - P.getZ(i)));
      const o = new THREE.Mesh(g, m);
      o.frustumCulled = false;
      o.castShadow = true;
      return o;
    };
    /* flight feathers, then coverts in three rows, each shorter and lighter than the one it lies on */
    const wing = (s) => {
      const a = [];
      for (const [row, n, L, W, lift, z] of [
        [0, 24, 1.35, 0.2, 0, 0.02],
        [1, 24, 0.92, 0.16, 0.025, -0.01],
        [2, 24, 0.62, 0.14, 0.05, -0.04],
        [3, 22, 0.4, 0.13, 0.07, -0.08],
        [3, 20, 0.22, 0.12, 0.085, -0.12]
      ])
        for (let i = 0; i < n; i++) {
          const u = i / (n - 1),
            x = 0.16 + u * 2.05,
            /* the wrist: the wing reaches forward, then sweeps back */
            zz = z - 0.34 * Math.sin(Math.min(1, u * 1.35) * 2.2) + 0.18 * u * u,
            len = L * (0.62 + 0.5 * Math.sin(Math.min(1, u * 0.9 + 0.16) * 2.6)) * (0.92 + q() * 0.16);
          a.push(
            card(
              len,
              W * (1 - u * 0.12),
              'quill',
              tone(row === 0 && i % 3 === 1 ? 1 : row),
              M4(s * x, lift + 0.16 * Math.sin(u * 2.4), zz, 0.04 + q() * 0.05, s * (u * 1.02 + (q() - 0.5) * 0.06), s * 0.1),
              { droop: len * 0.1, glow: 0.05 + row * 0.03 }
            )
          );
        }
      return mesh(a);
    };
    this.root = new THREE.Group();
    this.l = wing(-1);
    this.r = wing(1);
    /* the body is covered from the rump forward, like tiles on a roof */
    const coat = [];
    for (let r = 10; r >= 0; r--) {
      const t = r / 10,
        z = 0.85 - (1 - t) * 0 - (10 - r) * 0.2,
        R = 0.13 + 0.2 * Math.pow(Math.sin(Math.min(1, (z + 1.3) / 2.3) * Math.PI), 0.8),
        y = z < -0.6 ? (-0.6 - z) * 1.3 : 0,
        n = 15;
      for (let i = 0; i < n; i++) {
        const a = ((i + (r % 2) * 0.5) / n) * 6.283;
        coat.push(
          card(
            0.34 + q() * 0.06,
            0.17,
            'quill',
            tone(z < -0.7 ? 2 + (i % 2) : 1 + (i % 2)),
            M4(Math.sin(a) * R, y + Math.cos(a) * R * 0.86, z, 0.16 * Math.cos(a) + (z < -0.6 ? 0.8 : 0), 0, -a),
            { n: 1, droop: 0.03, glow: 0.05 }
          )
        );
      }
    }
    this.root.add(
      mesh(
        [
          part(new THREE.SphereGeometry(0.5, 14, 10), FIRE[1], M4(0, 0, 0, 0, 0, 0, 0.6, 0.5, 1.8)),
          part(new THREE.SphereGeometry(0.5, 12, 8), FIRE[1], M4(0, 0.4, -1.12, -0.95, 0, 0, 0.17, 0.17, 1.2)),
          part(new THREE.SphereGeometry(0.13, 14, 10), FIRE[1], M4(0, 0.96, -1.52, 0, 0, 0, 0.9, 0.95, 1.2)),
          part(cone(0.055, 0.3, 7), 0xd9a441, M4(0, 0.93, -1.74, -1.7)),
          ...[-1, 1].map((k) => part(new THREE.SphereGeometry(0.03, 8, 6), 0xffffff, M4(k * 0.1, 1.0, -1.61), 1.6))
        ],
        skin,
        true
      ),
      mesh(coat, mat, true),
      mesh([
        /* crest */
        ...[-3, -2, -1, 0, 1, 2, 3].map((i) =>
          card(
            0.62 - Math.abs(i) * 0.06,
            0.075,
            'quill',
            tone(2 + (Math.abs(i) % 2)),
            M4(-0.57 + i * 0.02, 1.06, -1.5, -0.55, i * 0.13, 0),
            {
              droop: 0.16,
              glow: 0.15
            }
          )
        ),
        /* small feathers over the head, lying backwards */
        ...Array.from({ length: 26 }, (_, i) => {
          const a = (i % 9) * 0.698,
            r = Math.floor(i / 9);
          return card(
            0.2,
            0.1,
            'quill',
            tone(1 + ((i + r) % 2)),
            M4(-0.57 + Math.sin(a) * 0.11, 0.96 + Math.cos(a) * 0.11, -1.62 + r * 0.08, 0.35 * Math.cos(a), 0, -a),
            { n: 1, droop: 0.04, glow: 0.06 }
          );
        }),
        /* tail: seven long plumes, each ending in an eye, over a fan of shorter ones */
        ...Array.from({ length: 9 }, (_, i) =>
          card(1.1, 0.26, 'quill', tone(i % 2), M4((i - 4) * 0.05, -0.02, 0.62, 0.05, (i - 4) * 0.1), { droop: 0.05, glow: 0.05 })
        ),
        ...[-3, -2, -1, 0, 1, 2, 3].flatMap((i) => {
          const L = 2.9 - Math.abs(i) * 0.22,
            m = M4(i * 0.05, 0.03 - Math.abs(i) * 0.01, 0.6, 0.05, i * 0.15);
          return [
            card(L, 0.36, 'plume', tone(Math.abs(i) % 2 ? 2 : 0, 1.1), m, { n: 6, droop: 0.32, bend: i * 0.06, glow: 0.08 }),
            card(0.52, 0.3, 'eye', 0xffffff, m.clone().multiply(M4(i * 0.055, -0.235, L * 0.87, 0.2, i * 0.04)), { n: 1, glow: 0.2 })
          ];
        })
      ]),
      this.l,
      this.r
    );
    this.root.visible = false;
    stage.scene.add(this.root);
  },
  update(dt) {
    const on = state === 'playing' && powers.on('rush'),
      t = U.uTime.value;
    this.k = damp(this.k, on ? 1 : 0, on ? 7 : 5, dt);
    this.root.visible = this.k > 0.02;
    if (!this.root.visible) return;
    this.root.scale.setScalar(1.12);
    /* swoops in from behind and leaves upwards */
    this.root.position.set(p.x, p.y - 0.34 + (on ? 0 : (1 - this.k) * 7), on ? (1 - this.k) * 8 : -(1 - this.k) * 14);
    this.root.rotation.set(0.04, 0, -clamp(p.vx * 0.05, -0.45, 0.45));
    const f = Math.sin(t * 7.5) * 0.42 + 0.08;
    this.l.rotation.z = -f;
    this.r.rotation.z = f;
    if (on && Math.random() < dt * 26)
      stage.fx.add(
        p.x + rand(-1.8, 1.8),
        p.y - 0.2,
        rand(0.5, 2.5),
        0,
        rand(-0.2, 0.4),
        6,
        0.06,
        0.6,
        pick([0xffc23a, 0xff8a3a]),
        0,
        1,
        0.3
      );
  }
};
