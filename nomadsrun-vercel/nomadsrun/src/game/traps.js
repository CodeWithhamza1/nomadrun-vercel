import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { LANE, SETTLE } from '../core/constants.js';
import { clamp, damp, lerp, rand, smooth } from '../core/helpers.js';
import { BIOMES, SEA } from '../data/biomes.js';
import { debris } from './debris.js';
import { GEO, OBMAT } from './obstacles.js';
import { SEA_TRAPS } from './sea-traps.js';
import { p } from './state.js';
import { M4, cone, cyl, merge, part, rock } from '../render/geometry.js';
import { stdMat } from '../render/shaders.js';
import { stage } from '../render/stage.js';
import { canvasOf } from '../render/textures.js';

/* The second set of hazards. Each one is a small machine with three parts:
   hit    [half depth, lowest and highest height that hits]    hw  half width
   build  its meshes, made once and then reused
   move   what it does each frame; z is metres past the runner (negative = ahead), eta the seconds until it arrives
   The rule for all of them: a clear sign from far away, and everything decided SETTLE seconds before arrival.
   Things that come towards the runner only look nearer sooner; their place in the pattern never moves. */
const STONE = [0xc98556, 0x8f7a9e, 0xbfdcf0, 0x8a7a76, 0xb9a06c, 0xb79ae0, 0x9aa6b2, 0xd8bf92, 0x9a968a, 0xcab48a, 0xb0aaa0, 0xc4d0dc];
const MIRE = [0x7a4a1e, 0x3f4a2a, 0x9cc4dc, 0x55413c, 0x6a5a34, 0x8a5fc0, 0x5a6a78, 0x9a8a5a, 0x3a3222, 0x6a5430, 0x5a5650, 0xa8bccc];
const IRON = 0x3a3f4e;
const EMBER = 0xff5a24;
const SEG = 20;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _d = new THREE.Vector3();
const geo = (k, f) => GEO[k] || (GEO[k] = f());
const shared = {};
const mat = (k, f) => shared[k] || (shared[k] = f());
const here = (o, z) => ({ at: [o.x, z] });

export const TRAPS = {
  /* a plate with holes; the spikes shoot up just before he gets there */
  spike: {
    hit: [0.45, 0, 0.8],
    hw: 0.95,
    build(g, sub, b) {
      const plate = geo(b + 'spikeplate', () =>
        merge([
          part(new THREE.BoxGeometry(2.15, 0.1, 1.5), STONE[b], M4(0, 0.03, 0), 0, 1, true),
          part(new THREE.BoxGeometry(2.3, 0.06, 0.1), EMBER, M4(0, 0.07, 0.78), 1.3),
          part(new THREE.BoxGeometry(2.3, 0.06, 0.1), EMBER, M4(0, 0.07, -0.78), 1.3)
        ])
      );
      sub(plate, OBMAT[b], 0);
      g.userData.teeth = sub(
        geo('spiketeeth', () =>
          merge(
            [-0.45, 0, 0.45].flatMap((z, r) =>
              Array.from({ length: r % 2 ? 4 : 5 }, (_, i, n = r % 2 ? 4 : 5) => {
                const x = (i - (n - 1) / 2) * 0.44,
                  h = 0.92 + ((i * 7 + r * 3) % 5) * 0.045;
                return [part(cone(0.1, h, 6), 0x2b2f3d, M4(x, h / 2, z)), part(cone(0.045, h * 0.42, 6), EMBER, M4(x, h * 0.81, z), 1.5)];
              }).flat()
            )
          )
        ),
        mat('steel', () => stdMat(null, { rough: 0.32, metal: 0.75, mark: 0xff4a1f })),
        0
      );
      g.userData.teeth.castShadow = true;
    },
    move(o, dt, z, eta, D) {
      if (!o.go && eta < SETTLE - 0.12) {
        o.go = 1;
        if (z < 4) audio.play('spike', 0, here(o, z));
        if (z > -45) stage.fx.burst(o.x, 0.3, z, 6, BIOMES[o.b].dust, 2.6, 0.16, 0.5, -3);
      }
      /* a spring release: shoots past its full height, then rests on it */
      o.w += ((o.go ? 0 : -1.05) - o.y) * 900 * dt;
      o.w *= Math.exp(-24 * dt);
      o.y += o.w * dt;
      D.teeth.position.y = o.y;
      D.teeth.visible = o.y > -1;
      return 0;
    },
    reset(o) {
      o.y = -1.05;
    }
  },

  /* a felled trunk rolling down the road at him */
  log: {
    hit: [0.42, 0, 0.84],
    hw: 3.9,
    build(g, sub, b) {
      g.userData.log = sub(
        geo('log', () =>
          merge([
            part(new THREE.CylinderGeometry(0.5, 0.5, 8.2, 18, 6).rotateZ(Math.PI / 2), 0x7a4a2c, null, 0, 2),
            ...[-1, 1].flatMap((k) => [
              part(cyl(0.45, 0.45, 0.06, 18), 0xd9b27c, M4(k * 4.12, 0, 0, 0, 0, Math.PI / 2)),
              part(cyl(0.22, 0.22, 0.08, 14), 0xb98a54, M4(k * 4.13, 0, 0, 0, 0, Math.PI / 2)),
              part(new THREE.TorusGeometry(0.53, 0.055, 6, 20).rotateY(Math.PI / 2), 0xffb02e, M4(k * 2.7, 0, 0), 0.9)
            ]),
            ...Array.from({ length: 7 }, (_, i) =>
              part(cyl(0.07, 0.11, 0.3, 6), 0x5d361f, M4((i - 3) * 1.05, Math.cos(i * 2.1) * 0.55, Math.sin(i * 2.1) * 0.55, i * 2.1))
            )
          ])
        ),
        OBMAT[1],
        0
      );
      g.userData.log.castShadow = true;
      g.userData.b = b;
    },
    move(o, dt, z, eta, D) {
      const far = eta * 7.5; // how much further away it still looks
      o.shift = z - far > -170 ? -far : o.shift || 0;
      o.roll += (7.5 * dt) / 0.5;
      /* bounces over the stones in the road, lower and lower */
      o.vy -= 20 * dt;
      o.y += o.vy * dt;
      if (o.y < 0.5) {
        o.y = 0.5;
        const hit = o.vy;
        o.vy = eta > SETTLE && Math.random() < dt * 5 ? rand(1.6, 2.8) : -o.vy * 0.25;
        if (hit < -1.5 && z > -60) {
          audio.play('thud', 0, { at: [0, z], vol: 0.5, rate: 0.8 });
          stage.shake = Math.max(stage.shake, 0.12);
        }
      }
      D.log.position.y = o.y;
      D.log.rotation.x = o.roll;
      if (z > -45 && z < 6 && (o.snd = (o.snd || 0) - dt) <= 0) {
        o.snd = 0.75;
        audio.play('log', 0, { at: [0, z] });
      }
      if (z > -70 && Math.random() < dt * 50)
        stage.fx.add(rand(-3.8, 3.8), 0.15, z + o.shift - 0.4, 0, 0.9, -1, 0.28, 0.6, BIOMES[o.b].dust, 0, 0.5, 2);
      return 0;
    },
    reset(o) {
      o.y = 0.5;
    }
  },

  /* a hawk that picks his lane, folds its wings and drops */
  hawk: {
    hit: [0.5, 1.12, 2.5],
    hw: 0.8,
    stagger: true,
    build(g, sub) {
      const m = mat('hawk', () => stdMat(null, { rough: 0.85, ao: 0, mark: 0xff4a1f, side: THREE.DoubleSide }));
      const bird = new THREE.Group();
      const add = (k, f, to = bird) => {
        const o = new THREE.Mesh(geo(k, f), m);
        o.frustumCulled = false;
        o.castShadow = true;
        to.add(o);
        return o;
      };
      /* he faces the runner: beak towards +z */
      add('hawkbody', () =>
        merge([
          part(new THREE.SphereGeometry(0.5, 14, 10), 0x7a4528, M4(0, 0, 0, 0, 0, 0, 0.56, 0.5, 1.35)),
          part(new THREE.SphereGeometry(0.5, 12, 8), 0xf0dcb8, M4(0, -0.05, 0.12, 0, 0, 0, 0.46, 0.44, 1)),
          part(new THREE.SphereGeometry(0.19, 12, 9), 0x8f5230, M4(0, 0.1, 0.72)),
          part(cone(0.075, 0.26, 6), 0xffc23a, M4(0, 0.06, 0.93, 1.9), 0.3),
          ...[-1, 1].flatMap((k) => [
            part(new THREE.SphereGeometry(0.042, 8, 6), 0xffe14a, M4(k * 0.1, 0.16, 0.85), 2),
            part(cone(0.05, 0.3, 5), 0xffc23a, M4(k * 0.13, -0.32, 0.35, 0.5), 0.3)
          ]),
          ...[-1, 0, 1].map((i) =>
            part(new THREE.BoxGeometry(0.17, 0.03, 0.75), i ? 0x6a3a20 : 0x9c5c34, M4(i * 0.13, 0.02, -0.9, 0, i * 0.24))
          )
        ])
      );
      g.userData.wings = [-1, 1].map((k) => {
        const w = new THREE.Group();
        w.position.set(k * 0.16, 0.08, 0.1);
        bird.add(w);
        add(
          'hawkwing' + k,
          () =>
            merge([
              part(new THREE.SphereGeometry(0.5, 10, 6), 0x7a4528, M4(k * 0.62, 0, 0.08, 0, 0, 0, 1.35, 0.1, 0.36)),
              ...Array.from({ length: 9 }, (_, i) => {
                const u = i / 8;
                return part(
                  new THREE.BoxGeometry(0.16, 0.022, 0.5 + u * 0.42),
                  i % 2 ? 0x5d3219 : 0xb9774a,
                  M4(k * (0.22 + u * 1.12), -0.01, -0.2 - u * 0.1, 0, k * -u * 0.75)
                );
              })
            ]),
          w
        );
        return w;
      });
      g.add(bird);
      g.userData.bird = bird;
      const ring = sub(GEO.ring, OBMAT.ring, 0);
      ring.renderOrder = 3;
      g.userData.ring = ring;
    },
    move(o, dt, z, eta, D) {
      const lock = SETTLE - 0.2;
      if (eta > lock) o.x = damp(o.x, clamp(p.x, -LANE, LANE), 5, dt);
      else {
        if (!o.go) {
          o.go = 1;
          o.goal = Math.round(o.x / LANE) * LANE;
          if (z < 0) audio.play('hawk', 0, here(o, z));
        }
        o.x = damp(o.x, o.goal, 12, dt);
      }
      /* the stoop: high and circling, a steep fall, then out along the ground and up again */
      const u = clamp(1 - eta / 1.9, 0, 1),
        y = eta > 0 ? lerp(7.5, 1.72, smooth(clamp((u - 0.12) / 0.7, 0, 1))) : 1.72 + eta * eta * 9,
        far = clamp(eta, -1, 4) * 9,
        flap = u > 0.25 && eta > 0 ? 0.12 : Math.sin(o.t * 13) * 0.6;
      o.shift = -far;
      D.bird.position.set(eta > 1.9 ? Math.sin(o.t * 1.4) * 2.4 : 0, y, 0);
      D.bird.scale.setScalar(1.25);
      D.bird.rotation.set(
        eta > 0.2 ? smooth(clamp(u * 2 - 0.4, 0, 1)) * 0.75 * smooth(clamp(eta * 2.2, 0, 1)) : -0.4,
        0,
        clamp((p.x - o.x) * -0.2, -0.5, 0.5)
      );
      D.wings[0].rotation.z = -flap - (u > 0.25 && eta > 0 ? 0.35 : 0);
      D.wings[1].rotation.z = flap + (u > 0.25 && eta > 0 ? 0.35 : 0);
      D.ring.visible = eta < 2.2 && eta > -0.1;
      D.ring.position.z = far;
      D.ring.scale.setScalar(o.go ? 0.95 : 0.8 + 0.15 * Math.sin(o.t * 14));
      return 0;
    }
  },

  /* a wall that slides in from the side and leaves one lane */
  press: {
    hit: [0.55, 0, 9],
    hw: 2.3,
    build(g, sub, b) {
      const w = sub(
        geo(b + 'press', () =>
          merge([
            /* a course of cut blocks on a sledge */
            ...[-1.72, -0.58, 0.58, 1.72].flatMap((x, i) => [
              part(new THREE.BoxGeometry(1.12, 1.35, 0.92), STONE[b], M4(x, 1.02, 0, 0, (i % 2 ? 1 : -1) * 0.03), 0, 1, true),
              part(
                new THREE.BoxGeometry(1.06, 0.8 + (i % 2) * 0.24, 0.84),
                STONE[b],
                M4(x, 2.15 + (i % 2) * 0.12, 0, 0, i * 0.04),
                0,
                1,
                true
              )
            ]),
            part(new THREE.BoxGeometry(4.75, 0.34, 1.2), IRON, M4(0, 0.2, 0), 0, 1, true),
            ...[-1.5, -0.5, 0.5, 1.5].map((x) => part(cone(0.16, 0.72, 6), IRON, M4(x, 1.25, 0.76, 1.57))),
            part(new THREE.BoxGeometry(4.6, 0.11, 0.06), EMBER, M4(0, 1.72, 0.5), 1.4)
          ])
        ),
        OBMAT[b],
        0
      );
      w.castShadow = true;
      const rail = sub(
        geo('pressrail', () => new THREE.PlaneGeometry(9.2, 0.9).applyMatrix4(M4(0, 0.06, 0, -Math.PI / 2))),
        mat('pressrail', () => OBMAT.soft(0xff7a3a, 0.5, true, null)),
        0
      );
      rail.renderOrder = 3;
      Object.assign(g.userData, { w, rail });
    },
    move(o, dt, z, eta, D) {
      /* pushed by a constant force until it slams into the stop, then a small rebound */
      const shut = (o.dir * LANE) / 2,
        open = o.dir * 7.4;
      if (!o.go && eta < SETTLE + 0.75) {
        o.go = 1;
        if (z < 0) audio.play('press', 0, here(o, z));
      }
      if (o.go && !o.down) {
        o.w += 34 * dt;
        o.a += o.w * dt;
        const run = Math.abs(open - shut);
        if (o.a >= run) {
          o.a = run;
          if (o.w > 3) {
            audio.play('thud', 0, here(o, z));
            stage.shake = Math.max(stage.shake, 0.35);
            stage.fx.burst(shut - o.dir * 2.3, 0.4, z, 10, BIOMES[o.b].dust, 3.4, 0.28, 0.8, -2);
          }
          o.w *= -0.22;
          if (Math.abs(o.w) < 0.5) o.down = true;
        }
        if (Math.random() < dt * 40) stage.fx.add(open - o.dir * o.a, 0.15, z, rand(-1, 1), 1, 0, 0.3, 0.6, BIOMES[o.b].dust, -1, 0.5, 2);
      }
      o.x = open - o.dir * o.a;
      D.rail.position.x = -o.x;
      D.rail.visible = eta > -0.3;
      return 0;
    },
    reset(o) {
      o.dir = o.lane === 0 ? -1 : 1;
      o.x = o.dir * 7.4;
      o.a = 0;
    }
  },

  /* blades turning low round a post: leave the middle and jump */
  rotor: {
    hit: [1, 0, 0.66],
    hw: 3.9,
    build(g, sub, b) {
      sub(
        geo(b + 'rotorpost', () =>
          merge([
            part(cyl(0.34, 0.6, 2.1, 9), STONE[b], M4(0, 1.05, 0), 0, 1, true),
            part(rock(0.55, 0.2, 420 + b), STONE[b], M4(0, 0.1, 0, 0, 0, 0, 1.4, 0.6, 1.4)),
            part(new THREE.OctahedronGeometry(0.34, 0), EMBER, M4(0, 2.45, 0), 1.6),
            part(new THREE.TorusGeometry(0.46, 0.07, 6, 20).rotateX(Math.PI / 2), 0xffcf5e, M4(0, 1.95, 0), 0.7)
          ])
        ),
        OBMAT[b],
        0
      ).castShadow = true;
      const arms = sub(
        geo('rotorarms', () =>
          merge(
            [0, 1, 2, 3].flatMap((i) => {
              const at = M4(0, 0, 0, 0, (i * Math.PI) / 2);
              return [
                part(new THREE.BoxGeometry(3.4, 0.09, 0.14), IRON, at.clone().multiply(M4(1.9, 0, 0))),
                part(
                  cone(0.24, 2.5, 4)
                    .rotateZ(-Math.PI / 2)
                    .scale(1, 0.18, 1),
                  0xe6ecf4,
                  at.clone().multiply(M4(2.6, 0, 0.18))
                ),
                part(new THREE.BoxGeometry(2.2, 0.04, 0.05), EMBER, at.clone().multiply(M4(2.5, 0.06, 0.34)), 1.3)
              ];
            })
          )
        ),
        mat('steel', () => stdMat(null, { rough: 0.32, metal: 0.75, mark: 0xff4a1f })),
        0.46
      );
      arms.castShadow = true;
      const disc = sub(
        geo('rotordisc', () => new THREE.RingGeometry(0.9, 3.75, 40).applyMatrix4(M4(0, 0, 0, -Math.PI / 2))),
        mat('rotordisc', () => OBMAT.soft(0xff9a5a, 0.16, true, null)),
        0.45
      );
      disc.renderOrder = 4;
      g.userData.arms = arms;
    },
    move(o, dt, z, eta, D) {
      o.w = damp(o.w, 9.5, 1.2, dt);
      D.arms.rotation.y = o.a += o.w * dt * o.dir;
      if (z > -40 && z < 3 && (o.snd = (o.snd || 0) - dt) <= 0) {
        o.snd = 0.34;
        audio.play('rotor', 0, { at: [0, z], rate: 1 + clamp(1 - eta, 0, 1) * 0.25 });
      }
      return 0;
    }
  },

  /* a serpent leaps across the road: under the arch of its back is the only way */
  serpent: {
    hit: [0.55, 0, 9],
    hw: 3.9,
    build(g, sub) {
      const m = mat('serpent', () => stdMat(null, { rough: 0.55, ao: 0, mark: 0xffb02e }));
      const ring = geo('serpentring', () =>
        merge([
          part(new THREE.SphereGeometry(0.5, 12, 8), 0x2f7a6a, M4(0, 0, 0, 0, 0, 0, 1.25, 1, 1)),
          part(new THREE.SphereGeometry(0.5, 10, 6), 0xe8d49a, M4(0, -0.09, 0, 0, 0, 0, 1.2, 0.92, 0.8)),
          part(cone(0.12, 0.42, 4), 0xffb02e, M4(0, 0.6, 0, 0, 0, 0.5), 0.7)
        ])
      );
      const body = new THREE.InstancedMesh(ring, m, SEG);
      body.frustumCulled = false;
      body.castShadow = true;
      g.add(body);
      const head = sub(
        geo('serpenthead', () =>
          merge([
            part(new THREE.SphereGeometry(0.5, 14, 10), 0x2f7a6a, M4(0.2, 0.06, 0, 0, 0, 0, 1.7, 0.86, 1.15)),
            part(new THREE.SphereGeometry(0.5, 12, 8), 0xe8d49a, M4(0.24, -0.22, 0, 0, 0, -0.16, 1.45, 0.42, 0.95)),
            ...[-1, 1].flatMap((k) => [
              part(new THREE.SphereGeometry(0.11, 10, 8), 0xffe14a, M4(0.42, 0.28, k * 0.36), 2),
              part(cone(0.055, 0.34, 6), 0xffffff, M4(0.82, -0.26, k * 0.2, Math.PI)),
              part(cone(0.1, 0.62, 5), 0xffb02e, M4(-0.35, 0.5, k * 0.3, k * 0.35, 0, 1), 0.7)
            ])
          ])
        ),
        m,
        0
      );
      head.castShadow = true;
      const ring2 = sub(
        geo('serpentholes', () =>
          merge([-1, 1].map((k) => part(new THREE.RingGeometry(0.62, 1.05, 24), BIOMES[0].dust, M4(k * 3.55, 0.07, 0, -Math.PI / 2), 0.35)))
        ),
        OBMAT.ring,
        0
      );
      ring2.renderOrder = 3;
      Object.assign(g.userData, { body, head, holes: ring2 });
    },
    /* in the sea he is the Tinnin, blue as deep water */
    dress(o) {
      const D = o.mesh.userData;
      D.body.material = D.head.material =
        o.b === SEA ? mat('tinnin', () => stdMat(null, { rough: 0.4, ao: 0, tint: 0x6fc8ff, mark: 0xffb02e })) : mat('serpent');
    },
    /* the path: up out of one hole, over the road, down the other */
    at(u, out) {
      const x = lerp(-3.75, 3.75, u),
        k = x / 3.6;
      return out.set(x, 2.2 * (1 - k * k) - 0.12, 0);
    },
    move(o, dt, z, eta, D) {
      if (!o.go && eta < SETTLE + 0.6) {
        o.go = 1;
        if (z < 0) audio.play('serpent', 0, { at: [o.dir * -3.6, z] });
        stage.shake = Math.max(stage.shake, 0.25);
        stage.fx.burst(o.dir * -3.6, 0.3, z, 18, BIOMES[o.b].dust, 5, 0.3, 1, -3);
        debris.spray(o.dir * -3.6, 0.4, z, 6, BIOMES[o.b].strata, o.dir * 2, 4, 0, 0.6);
      }
      if (o.go) o.a = Math.min(1.25, o.a + dt * 1.75);
      D.body.visible = D.head.visible = o.a > 0.01;
      D.holes.visible = eta > -0.2;
      if (o.a > 0 && !o.down && o.a >= 1) {
        o.down = true;
        if (z < 4) audio.play('thud', 0, { at: [o.dir * 3.6, z], vol: 0.8 });
        stage.fx.burst(o.dir * 3.6, 0.3, z, 12, BIOMES[o.b].dust, 4, 0.28, 0.8, -3);
      }
      /* every ring follows the head along the same path, so the back seems to pour over the road */
      const flow = (o.t * 1.6) % (1 / SEG);
      for (let i = 0; i < SEG; i++) {
        let u = o.a >= 1 ? i / SEG + flow : o.a - (SEG - 1 - i) / SEG;
        const on = u > 0 && u < 1.001;
        this.at(clamp(u, 0, 1), _v);
        this.at(clamp(u + 0.03, 0, 1.03), _d)
          .sub(_v)
          .normalize();
        _v.x *= o.dir;
        _v.z = Math.sin(u * 9 + o.t * 5) * 0.09;
        _q.setFromEuler(_e.set(0, o.dir < 0 ? Math.PI : 0, Math.atan2(_d.y, Math.abs(_d.x)), 'YXZ'));
        _s.setScalar(on ? 0.94 + 0.1 * Math.sin(u * 3.14) : 0.0001);
        D.body.setMatrixAt(i, _m.compose(_v, _q, _s));
      }
      D.body.instanceMatrix.needsUpdate = true;
      const h = Math.min(1, o.a);
      this.at(h, D.head.position);
      this.at(Math.min(1.03, h + 0.03), _d)
        .sub(D.head.position)
        .normalize();
      D.head.position.x *= o.dir;
      D.head.rotation.set(0, o.dir < 0 ? Math.PI : 0, Math.atan2(_d.y, Math.abs(_d.x)), 'YXZ');
      D.head.visible = o.a > 0.01 && o.a < 1.06;
      return 0;
    }
  },

  /* a stone guard that keeps stepping into the runner's lane, until he is one second away. Wait, then go round it */
  guard: {
    hit: [0.5, 0, 9],
    hw: 0.95,
    build(g, sub, b) {
      const c = STONE[b];
      g.userData.man = sub(
        geo(b + 'guard', () =>
          merge([
            part(rock(0.62, 0.12, 401, 1), c, M4(0, 1.45, 0, 0, 0, 0, 1.15, 1.2, 0.72)),
            part(rock(0.34, 0.1, 402, 1), c, M4(0, 2.52, 0.04, 0, 0, 0, 0.9, 1.1, 0.95)),
            part(cone(0.3, 0.55, 10), IRON, M4(0, 2.98, 0)),
            part(new THREE.TorusGeometry(0.31, 0.05, 6, 18).rotateX(Math.PI / 2), 0xc9973a, M4(0, 2.72, 0.02), 0.2),
            ...[-1, 1].flatMap((k) => [
              part(cyl(0.2, 0.26, 1, 9), c, M4(k * 0.3, 0.5, 0)),
              part(rock(0.3, 0.12, 405 + k, 0), c, M4(k * 0.72, 2, 0)),
              part(cyl(0.13, 0.17, 0.9, 8), c, M4(k * 0.78, 1.5, 0.2, -0.5)),
              part(new THREE.SphereGeometry(0.045, 8, 6), EMBER, M4(k * 0.11, 2.56, 0.33), 2)
            ]),
            part(cyl(0.72, 0.72, 0.1, 24).rotateX(Math.PI / 2), IRON, M4(0, 1.35, 0.62)),
            part(new THREE.TorusGeometry(0.72, 0.06, 8, 28), 0xc9973a, M4(0, 1.35, 0.64), 0.2),
            part(new THREE.SphereGeometry(0.18, 12, 8), 0xc9973a, M4(0, 1.35, 0.68, 0, 0, 0, 1, 1, 0.6), 0.3)
          ])
        ),
        OBMAT[b],
        0
      );
      g.userData.man.castShadow = true;
    },
    move(o, dt, z, eta, D) {
      if (o.tx === undefined) o.tx = o.x;
      if (eta > SETTLE) {
        if (z > -110) o.tx = p.x;
      } else if (!o.go) {
        o.go = 1;
        o.tx = Math.round(clamp(o.x, -LANE, LANE) / LANE) * LANE;
        if (z < 4) audio.play('thud', 0, here(o, z));
        stage.fx.burst(o.x, 0.2, z, 8, BIOMES[o.b].dust, 2.6, 0.2, 0.6, -2);
      }
      const go = clamp(o.tx - o.x, -1, 1) * Math.min(1, dt * (o.go ? 12 : 3.4));
      o.x += go;
      o.roll += Math.abs(go) * 3.2;
      D.man.rotation.z = Math.sin(o.roll) * 0.07;
      D.man.position.y = Math.abs(Math.sin(o.roll)) * 0.09;
      return 0;
    },
    reset(o) {
      o.tx = undefined;
    }
  },

  /* quicksand, bog, slush, ash: not deadly, but it holds his feet while the storm keeps walking */
  mire: {
    hit: [0, 0, 0],
    hw: 1.1,
    build(g, sub) {
      g.userData.pool = sub(
        geo('mirepool', () => {
          const pool = (size, shade, y) => {
            const f = new THREE.CircleGeometry(size, 64),
              q = f.attributes.position;
            for (let i = 1; i < q.count; i++) {
              const a = ((i - 1) / 64) * 6.283,
                k = 1 + 0.06 * Math.sin(a * 3) + 0.035 * Math.sin(a * 7 + 1);
              q.setXY(i, q.getX(i) * k, q.getY(i) * k);
            }
            return part(f.rotateX(-Math.PI / 2), shade, M4(0, y, 0));
          };
          return merge([pool(1, 0x6a5a50, 0.035), pool(0.88, 0xffffff, 0.05)]);
        }),
        null,
        0
      );
      g.userData.rings = [0, 1, 2].map((i) => {
        const r = sub(
          geo('mirering', () => new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2)),
          mat('mirering' + i, () => OBMAT.soft(0x000000, 0.3, false, null)),
          0.06
        );
        r.renderOrder = 3;
        return r;
      });
      g.userData.pool.receiveShadow = true;
    },
    dress(o) {
      o.mesh.userData.pool.material = mat('mire' + o.b, () => stdMat(null, { rough: 0.28, ao: 0, tint: MIRE[o.b] }));
      o.mesh.userData.pool.scale.set(1.16, 1, o.hd);
    },
    move(o, dt, z, eta, D) {
      /* rings drawn slowly to the middle: the sign for "this pulls" */
      D.rings.forEach((r, i) => {
        const u = 1 - ((o.t * 0.35 + i / 3) % 1);
        r.scale.set(1.12 * u, 1, o.hd * u);
        r.material.opacity = 0.4 * Math.sin(Math.PI * u);
      });
      if (z > -50 && Math.random() < dt * 5)
        stage.fx.add(o.x + rand(-0.8, 0.8), 0.1, z + rand(-o.hd, o.hd) * 0.7, 0, 0.5, 0, 0.12, 0.6, MIRE[o.b], 0, 0.8, 1.6);
      return 0;
    }
  }
};
/* the slab over a crumbling stretch: cracks drawn once on a canvas */
export function crackMesh() {
  const tex = mat('cracktex', () => {
    const c = canvasOf(256, 128),
      g = c.getContext('2d');
    g.strokeStyle = 'rgba(20,10,6,.95)';
    g.lineCap = 'round';
    const branch = (x, y, a, n, w) => {
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, y);
      for (let i = 0; i < n; i++) {
        a += Math.sin(i * 12.9 + x * 3.1 + y) * 0.7;
        x += Math.cos(a) * 11;
        y += Math.sin(a) * 9;
        g.lineTo(x, y);
        if (w > 1.6 && i % 3 === 1) {
          g.stroke();
          branch(x, y, a + (i % 2 ? 1.1 : -1.1), n - i, w * 0.6);
          g.lineWidth = w;
          g.beginPath();
          g.moveTo(x, y);
        }
      }
      g.stroke();
    };
    for (let i = 0; i < 9; i++) branch(18 + i * 28, 64 + Math.sin(i * 5) * 18, i * 2.4, 9, 4.2);
    return new THREE.CanvasTexture(c);
  });
  const m = new THREE.Mesh(
    geo('crackslab', () => new THREE.PlaneGeometry(2, 2, 1, 4).rotateX(-Math.PI / 2).translate(0, 0.05, 0)),
    mat('crackmat', () => OBMAT.soft(0xffffff, 0.95, false, tex))
  );
  m.frustumCulled = false;
  m.renderOrder = 2;
  return m;
}
/* a crumbling stretch gives way while he is still a second away */
export function crumble(o, dt, z, eta) {
  const D = o.mesh.userData,
    edge = eta - o.hd / Math.max(8, 14);
  if (!o.go && eta < SETTLE + 0.22) {
    o.go = 1;
    audio.play('crack', 0, here(o, z));
    audio.play('thud', 0, { at: [o.x, z], delay: 0.16 });
    stage.shake = Math.max(stage.shake, 0.3);
    for (let i = 0; i < 4; i++)
      stage.fx.burst(o.x + rand(-o.w, o.w) * 0.8, 0.2, z + rand(-o.hd, o.hd), 5, BIOMES[o.b].dust, 3, 0.3, 0.9, -2);
    debris.spray(o.x, 0.1, z, 9, BIOMES[o.b].strata, 0, 1.5, 0, 0.8);
  }
  if (o.go) o.open = Math.min(1, o.open + dt * 4.5);
  else if (edge < 1.6 && z > -90 && Math.random() < dt * 16)
    stage.fx.add(o.x + rand(-o.w, o.w), 0.1, z + rand(-o.hd, o.hd), 0, 0.8, 0, 0.16, 0.5, BIOMES[o.b].dust, 0, 0.6, 1.8);
  D.crack.visible = o.open < 0.6;
  D.crack.position.y = -o.open * 0.4;
  D.shaft.visible = o.open > 0;
}
Object.assign(TRAPS, SEA_TRAPS);
export const trapNames = Object.keys(TRAPS);
