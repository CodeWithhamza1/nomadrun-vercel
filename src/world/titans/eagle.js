import * as THREE from 'three';
import { seeded } from '../../core/helpers.js';
import { card, sheet } from '../../game/simurgh.js';
import { M4, cone, cyl, lathe, merge, part } from '../../render/geometry.js';
import { patch, stdMat } from '../../render/shaders.js';
import { stage } from '../../render/stage.js';

/* The Thunder Roc and its young. Feathers are the cards of the Simurgh (game/simurgh.js) in the colours of a storm; each wing is
   an arm and a hand, so that it folds where a wing folds. It faces -z, the way he runs.
   pose({ t, dt, flap, dive, turn, jaw, claw, spark })   flap 0..1 beating or gliding, dive 0..1 wings half closed */
const DARK = [0x1c1a30, 0x34304e, 0x5c4a60, 0xa8764a],
  GOLD = 0xd8a04a,
  SPARK = 0x9fdcff;
let mats = null;
const made = {};
function parts(big) {
  if (made[big]) return made[big];
  const q = seeded(big ? 61 : 67),
    tone = (row, k = 1) => new THREE.Color(DARK[row]).multiplyScalar(k * (0.85 + q() * 0.35)),
    /* rows of feathers on a piece of wing from x0 to x1; tips of the outermost carry a little lightning */
    wing = (s, x0, x1, n, hand) => {
      const a = [];
      for (const [row, L, W, lift, z] of [
        [0, 1.35, 0.24, 0, 0.02],
        [1, 0.9, 0.2, 0.03, -0.02],
        [2, 0.56, 0.17, 0.055, -0.07],
        [3, 0.32, 0.15, 0.08, -0.12]
      ])
        for (let i = 0; i < n; i++) {
          const u = i / (n - 1),
            x = x0 + (x1 - x0) * u,
            sweep = hand ? 0.15 + u * 1.15 : u * 0.1,
            len = L * (hand ? 1.12 - 0.25 * u : 0.86 + 0.2 * u) * (0.93 + q() * 0.14);
          a.push(
            card(
              len,
              W,
              'quill',
              tone(row),
              M4(s * (x - x0), lift, z - (hand ? 0.1 * Math.sin(u * 3) : 0.2 * Math.sin(u * 1.6)), 0.05, s * sweep, s * 0.06),
              {
                droop: len * 0.09,
                glow: 0.02,
                n: 3
              }
            )
          );
          if (hand && !row && i % 2)
            a.push(
              card(
                len * 0.3,
                0.05,
                'quill',
                SPARK,
                M4(
                  s * (x - x0) + s * Math.sin(sweep) * len * 0.72,
                  lift + 0.02 - len * 0.05,
                  z + Math.cos(sweep) * len * 0.72,
                  0.05,
                  s * sweep
                ),
                { glow: 1.6, n: 1 }
              )
            );
        }
      /* the bone along the front edge */
      a.push(card(0.01, 0.01, 'quill', 0, M4(), { n: 1 }));
      return merge(a);
    },
    coat = [];
  for (let r = 11; r >= 0; r--) {
    const t = r / 11,
      z = 1.0 - (11 - r) * 0.2,
      R = 0.15 + 0.27 * Math.pow(Math.sin(Math.min(1, (z + 1.35) / 2.45) * Math.PI), 0.8),
      y = z < -0.7 ? (-0.7 - z) * 0.7 : 0;
    for (let i = 0; i < 15; i++) {
      const a = ((i + (r % 2) * 0.5) / 15) * 6.283,
        under = Math.cos(a) < -0.2;
      coat.push(
        card(
          0.38 + q() * 0.07,
          0.2,
          'quill',
          tone(under ? 3 : z < -0.8 ? 2 : 1 + (i % 3 === 0)),
          M4(Math.sin(a) * R, y + Math.cos(a) * R * 0.9, z, 0.16 * Math.cos(a) + (z < -0.7 ? 0.45 : 0), 0, -a),
          {
            n: 1,
            droop: 0.03,
            glow: 0.02
          }
        )
      );
    }
    if (!t) break;
  }
  const head = [],
    hy = 0.42,
    hz = -1.48;
  for (let i = 0; i < 30; i++) {
    const a = (i % 10) * 0.628,
      r = Math.floor(i / 10);
    head.push(
      card(
        0.28,
        0.14,
        'quill',
        tone(r === 0 ? 3 : 2),
        M4(Math.sin(a) * 0.17, hy + Math.cos(a) * 0.16, hz - 0.12 + r * 0.12, 0.4 * Math.cos(a), 0, -a),
        { n: 1, droop: 0.05, glow: 0.03 }
      )
    );
  }
  for (let i = -3; i <= 3; i++)
    head.push(
      card(0.62 - Math.abs(i) * 0.05, 0.1, 'quill', i % 2 ? 0x34304e : SPARK, M4(i * 0.03, hy + 0.15, hz + 0.06, -0.5, i * 0.16), {
        droop: 0.14,
        glow: i % 2 ? 0.05 : 0.9,
        n: 3
      })
    );
  const tail = [];
  for (let i = 0; i < 11; i++)
    tail.push(
      card(
        1.25 - Math.abs(i - 5) * 0.05,
        0.26,
        'quill',
        tone(i % 3 === 1 ? 3 : 0),
        M4((i - 5) * 0.05, -0.02 - Math.abs(i - 5) * 0.008, 0.85, 0.05, (i - 5) * 0.13),
        { droop: 0.07, glow: 0.03, n: 3 }
      )
    );
  const k = (x, y, z, sx, sy, sz) => M4(x, y, z, 0, 0, 0, sx, sy, sz),
    hard = merge([
      part(new THREE.SphereGeometry(0.5, 16, 12), 0x2c2844, k(0, 0, -0.1, 0.78, 0.72, 2.05)),
      part(new THREE.SphereGeometry(0.5, 12, 9), 0x3a3452, M4(0, 0.22, -1.1, -0.5, 0, 0, 0.42, 0.42, 0.95)),
      part(new THREE.SphereGeometry(0.19, 16, 12), 0x6a5468, k(0, hy, hz, 0.95, 0.95, 1.2)),
      /* beak: a hooked upper half */
      part(
        lathe(
          [
            [0.115, 0],
            [0.1, 0.12],
            [0.07, 0.26],
            [0.03, 0.38],
            [0.002, 0.43]
          ],
          10
        ),
        GOLD,
        M4(0, hy - 0.02, hz - 0.17, -1.78),
        0.04
      ),
      part(cone(0.045, 0.16, 7), 0x3a2c20, M4(0, hy - 0.13, hz - 0.55, Math.PI + 0.2)),
      ...[-1, 1].map((s) => part(new THREE.SphereGeometry(0.042, 10, 8), 0xffe06a, M4(s * 0.145, hy + 0.055, hz - 0.12), 2.4)),
      ...[-1, 1].map((s) => part(new THREE.BoxGeometry(0.05, 0.03, 0.2), 0x1c1a30, M4(s * 0.155, hy + 0.1, hz - 0.12, 0.25, 0, s * 0.3)))
    ]),
    jaw = part(cone(0.06, 0.26, 8).rotateX(-Math.PI / 2), 0xb8823a, M4(0, 0, -0.12)),
    leg = merge([
      part(cyl(0.16, 0.08, 0.5, 9), 0x4a3c50, M4(0, -0.22, 0)),
      part(cyl(0.045, 0.05, 0.34, 7), GOLD, M4(0, -0.6, 0)),
      ...[-0.55, 0, 0.55, Math.PI].flatMap((t) => [
        part(cyl(0.035, 0.045, 0.24, 6).rotateX(Math.PI / 2), GOLD, M4(Math.sin(t) * 0.12, -0.78, -Math.cos(t) * 0.12, 0, -t)),
        part(cone(0.035, 0.2, 6).rotateX(-Math.PI / 2 - 0.9), 0x1a1620, M4(Math.sin(t) * 0.27, -0.86, -Math.cos(t) * 0.27, 0, -t))
      ])
    ]);
  const X = 1.02;
  return (made[big] = {
    X,
    inner: [wing(-1, 0.16, X + 0.16, 13, false), wing(1, 0.16, X + 0.16, 13, false)],
    outer: [wing(-1, 0, 1.15, 13, true), wing(1, 0, 1.15, 13, true)],
    down: merge([...coat, ...head, ...tail]),
    hard,
    jaw,
    leg,
    hy,
    hz
  });
}
export function eagle(size, big = false) {
  if (!mats)
    mats = {
      plume: patch(
        new THREE.MeshStandardMaterial({ map: sheet(), vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, alphaTest: 0.45 }),
        { ao: 0, glowK: 1, mark: 0x000000 }
      ),
      skin: stdMat(null, { rough: 0.55, ao: 0, glowK: 1.1 })
    };
  const P = parts(big),
    root = new THREE.Group(),
    body = new THREE.Group(),
    mk = (g, m, to, shade = true) => {
      const o = new THREE.Mesh(g, m);
      o.frustumCulled = false;
      o.castShadow = shade;
      to.add(o);
      return o;
    };
  root.add(body);
  mk(P.down, mats.plume, body);
  mk(P.hard, mats.skin, body);
  const jaw = mk(P.jaw, mats.skin, body, false);
  jaw.position.set(0, P.hy - 0.07, P.hz - 0.14);
  const arm = [0, 1].map((i) => {
      const s = i ? 1 : -1,
        a = new THREE.Group(),
        h = new THREE.Group();
      a.position.set(s * 0.2, 0.14, -0.42);
      h.position.set(s * P.X, 0, -0.18);
      mk(P.inner[i], mats.plume, a);
      mk(P.outer[i], mats.plume, h);
      a.add(h);
      body.add(a);
      return [a, h];
    }),
    legs = [-1, 1].map((s) => {
      const l = mk(P.leg, mats.skin, body, false);
      l.position.set(s * 0.2, -0.24, 0.15);
      return l;
    });
  root.scale.setScalar(size);
  stage.scene.add(root);
  let beat = 0;
  return {
    root,
    body,
    pose(o) {
      const f = o.flap === undefined ? 1 : o.flap,
        d = o.dive || 0;
      beat += (o.dt || 0) * (big ? 4.6 : 8.5) * (0.35 + 0.65 * f);
      const up = Math.sin(beat) * (0.12 + 0.52 * f) + 0.1,
        /* the hand follows the arm a moment later */
        tip = Math.sin(beat - 0.9) * (0.1 + 0.6 * f);
      arm.forEach(([a, h], i) => {
        const s = i ? 1 : -1;
        a.rotation.set(0, -s * d * 0.45, s * (up + d * 0.35));
        h.rotation.set(0, -s * (d * 0.95 + 0.1 * (1 - f)), s * (tip * 0.8 - d * 0.2));
      });
      body.position.y = -Math.sin(beat - 0.3) * 0.16 * f;
      body.rotation.x = (o.pitch || 0) - 0.06 * f + d * 0.12;
      body.rotation.z = o.bank || 0;
      root.rotation.y = o.turn || 0;
      jaw.rotation.x = 0.55 * (o.jaw || 0) + 0.04;
      legs.forEach((l, i) => l.rotation.set(0.95 - 1.75 * (o.claw || 0), 0, (i ? 1 : -1) * 0.14 * (o.claw || 0)));
    }
  };
}
