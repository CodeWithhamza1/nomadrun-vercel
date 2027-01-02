import * as THREE from 'three';
import { LANE } from '../core/constants.js';
import { clamp, damp, lerp, rand, smooth } from '../core/helpers.js';
import { titanOf } from '../data/titans.js';
import { debris } from './debris.js';
import { G, p } from './self.js';
import { track } from './track.js';
import { U, stage } from '../render/stage.js';
import { Hide, bodyLine, point, rearing } from '../world/serpent.js';
import { walker } from '../world/titans/cat.js';
import { eagle } from '../world/titans/eagle.js';
import { guardian } from '../world/titans/guardian.js';
import { leviathan, swell } from '../world/titans/leviathan.js';

/* How each of the five moves. A way knows nothing of blows, hearts or rewards: it is told by the fight (titans.js) what the
   monster is doing and when something lands (w.st, w.t, w.shots[].eta) and puts the body where it belongs.

   make()       builds the body, once                     show(), hide()
   enter(w)     where it comes from                       entry   seconds until it is ready
   frame(w, dt, playing)                                  round   seconds from a blow until it is back in its place
   heart(v, w)  the place a blade flies to                twice, sweeps   the whole body goes along with that attack */
const tall = () => stage.camera.aspect < 0.8;
const shot = (w, ...k) => w.shots.find((a) => k.includes(a.k) && !a.done);
/* a critically damped spring: no jerks however late a frame is */
function spring(w, g, k, dt) {
  const h = Math.min(dt, 0.05);
  for (const c of ['x', 'y', 'z']) {
    w.vel[c] += ((g[c] - w.pos[c]) * k * k - 2 * k * w.vel[c]) * h;
    w.pos[c] += w.vel[c] * h;
  }
}
const still = (w) => w.vel.set(0, 0, 0);
const shiver = (w) => (w.flinch > 0 ? Math.sin(U.uTime.value * 46) * 0.09 * w.flinch : 0);

/* ---- on four legs: the frost beast and the panther ---- */
function beast(id) {
  const K = titanOf(id);
  return {
    entry: 2.5,
    round: 1.35,
    twice: id === 'panther',
    sweeps: id === 'panther',
    make() {
      if (!this.a) {
        this.a = walker(id, K.scale);
        if (id === 'panther') this.b = walker(id, K.scale);
        this.hide();
      }
      return this;
    },
    show() {
      this.a.root.visible = true;
    },
    hide() {
      if (!this.a) return;
      this.a.root.visible = false;
      if (this.b) this.b.root.visible = false;
    },
    enter(w) {
      /* it stands in the road a long way ahead and looks at him */
      w.pos.set(w.side * 1.2, 0, -Math.max(34, G.speed * 2.2));
      still(w);
      this.o = { turn: Math.PI, run: 0 };
      this.roared = false;
      this.hop = 0;
    },
    frame(w, dt, playing) {
      const P = w.pos,
        v = playing ? G.speed : 0,
        T = w.t,
        t = U.uTime.value,
        rest = tall() ? 2.3 : 4.4,
        o = { t, dt, turn: this.o.turn, run: v, crouch: 0, leap: 0, rise: 0, head: 0, roll: 0 };
      let twin = null;
      const c = shot(w, 'claw', 'two', 'low');
      switch (w.st) {
        case 'enter': {
          /* rooted to the spot until he is close, then it turns and runs ahead of him */
          if (T < 1.55 && P.z < -14) {
            P.z += v * dt;
            o.run = 0;
            o.turn = Math.PI + w.side * 0.15;
            o.crouch = smooth(clamp((T - 0.3) / 0.5, 0, 1)) * 0.5;
            if (T > 0.55 && !this.roared) {
              this.roared = true;
              w.say('roar');
              stage.shake = Math.max(stage.shake, 0.6);
            }
            still(w);
          } else {
            w.goal.set(w.side * rest, 0, -13.5);
            spring(w, w.goal, 2.6, dt);
            o.turn = damp(this.o.turn, 0, 7, dt);
          }
          break;
        }
        case 'strike': {
          if (c && c.k === 'low') {
            /* across the road, flat to the ground */
            const at = clamp(0.5 - c.eta * 1.15, -0.1, 1.2);
            if (c.eta > 0.72) {
              w.goal.set(c.side * 7.6, 0, -v * Math.max(0.72, c.eta) * 0.92);
              spring(w, w.goal, 5, dt);
              o.turn = damp(this.o.turn, c.side * 1.57, 8, dt);
            } else {
              P.set(c.side * lerp(7.6, -7.6, at), 0, -v * c.eta);
              still(w);
              o.turn = c.side * 1.57;
              o.run = 21;
              o.crouch = 0.9;
              o.head = 0.3;
            }
            break;
          }
          const list = w.shots.filter((a) => !a.done && (a.k === 'claw' || a.k === 'two'));
          if (!list.length) break;
          const a = list[0],
            L = 0.6;
          if (a.eta > L) {
            /* ahead of him it swings round on to his lane and gathers itself */
            const k = clamp(1 - (a.eta - L) / Math.max(0.35, a.T - L), 0, 1);
            w.goal.set(a.x, 0, -lerp(15, v * L + 3.5, smooth(k)));
            spring(w, w.goal, 5.5, dt);
            o.turn = damp(this.o.turn, Math.PI, k > 0.3 ? 9 : 2, dt);
            o.run = k > 0.55 ? 0 : v;
            o.crouch = smooth(clamp((k - 0.45) / 0.45, 0, 1));
            this.from = null;
          } else {
            this.from ||= P.clone();
            const u = clamp(1 - a.eta / L, 0, 1);
            P.set(lerp(this.from.x, a.x, smooth(u)), Math.sin(u * Math.PI * 0.94) * 1.45 + u * 0.15, lerp(this.from.z, -0.6, u));
            still(w);
            o.turn = Math.PI;
            o.leap = 1;
            o.rise = u;
          }
          if (list.length > 1 && this.b) twin = { x: list[1].x - a.x };
          break;
        }
        case 'past': {
          /* it lands behind him, turns, and comes past along the edge of the road */
          if (T < 0.34) {
            P.y = Math.max(0, P.y - 5 * dt);
            P.z += 15 * dt;
            o.leap = P.y > 0.05 ? 1 : 0;
            o.rise = 1;
            o.turn = Math.abs(this.o.turn) > 2 ? Math.PI : this.o.turn;
            this.come = false;
          } else {
            if (!this.come) {
              this.come = true;
              w.side = Math.random() < 0.5 ? -1 : 1;
              P.set(w.side * 5, 0, 9);
            }
            const k = smooth(clamp((T - 0.34) / (this.round - 0.34), 0, 1));
            P.set(w.side * lerp(5, rest, k), 0, lerp(9, -13, k));
            o.turn = 0;
            o.run = v + 15;
          }
          still(w);
          break;
        }
        case 'open':
          w.goal.set((w.lane - 1) * LANE + Math.sin(t * 2.4) * 0.35, 0, p.dash > 0 && Math.abs(P.x - p.x) < 2.8 ? 3 : -7.4);
          spring(w, w.goal, p.dash > 0 ? 8 : 3.6, dt);
          o.turn = damp(this.o.turn, Math.sin(t * 1.9) * 0.3, 5, dt);
          o.head = 0.55;
          o.roll = Math.sin(t * 2.4) * 0.14;
          o.run = v * 0.8;
          break;
        case 'reel':
          w.goal.set(w.side * rest, 0, -14);
          spring(w, w.goal, 3.4, dt);
          o.roll = Math.sin(clamp(T / 0.7, 0, 1) * Math.PI) * 0.6 * w.side;
          o.turn = damp(this.o.turn, 0, 4, dt);
          break;
        case 'die':
          /* it goes down on its side and the road takes it back */
          o.run = 0;
          o.roll = smooth(clamp(T / 0.45, 0, 1)) * w.side;
          P.y = Math.max(0, P.y - 4 * dt);
          P.z += v * dt * smooth(clamp(T / 0.5, 0, 1));
          P.x = damp(P.x, w.side * 3.4, 2, dt);
          break;
        case 'leave':
          w.goal.set(w.side * 15, 0, -30);
          spring(w, w.goal, 2.4, dt);
          o.turn = damp(this.o.turn, -w.side * 0.7, 4, dt);
          o.run = v + 8;
          break;
        default: {
          /* stalking: ahead of him, changing sides, over whatever lies in its way */
          const prowl = id === 'panther' ? 1.4 * Math.max(0, Math.sin(t * 0.7)) : 0.3 * Math.sin(t * 0.6);
          w.goal.set(w.side * (rest + prowl), 0, -13.2 + Math.sin(t * 0.5) * 0.9);
          spring(w, w.goal, 3, dt);
          o.turn = damp(this.o.turn, clamp(-w.vel.x * 0.07, -0.4, 0.4), 6, dt);
          o.head = w.cast > 0 ? 0.25 : 0.05 + 0.08 * Math.sin(t * 1.3);
          if (w.cast > 0 && Math.random() < dt * 34) this.breathe(w);
          if (!playing) {
            o.run = 0;
            o.turn = damp(this.o.turn, Math.PI, 3, dt);
            w.goal.set(p.x + w.side * 0.8, 0, -5);
          }
          if (
            this.hop <= 0 &&
            track.obs.some((q) => !q.gone && Math.abs(q.x - P.x) < q.hw + 0.8 && q.s - G.dist + P.z > 0 && q.s - G.dist + P.z < 5)
          )
            this.hop = 0.55;
          if (this.hop > 0) {
            this.hop -= dt;
            const u = clamp(1 - this.hop / 0.55, 0, 1);
            P.y = Math.sin(u * Math.PI) * 1.3;
            o.leap = 1;
            o.rise = u;
          } else P.y = damp(P.y, 0, 12, dt);
        }
      }
      this.o.turn = o.turn;
      P.x += shiver(w);
      this.a.root.position.copy(P);
      this.a.pose(o);
      if (this.b) {
        this.b.root.visible = !!twin || (w.st === 'strike' && this.b.root.visible && w.t < 0.1);
        if (twin) {
          this.b.root.position.set(P.x + twin.x, P.y, P.z - 0.3);
          this.b.pose({ ...o, t: t + 0.3 });
        }
      }
      if (v && o.run && P.y < 0.1 && Math.random() < dt * 14)
        stage.fx.add(
          P.x + rand(-0.6, 0.6),
          0.12,
          P.z + rand(0, 1.4),
          rand(-1, 1),
          rand(0.6, 2),
          5,
          0.22,
          0.6,
          id === 'frost' ? 0xf2f8ff : 0x8c8a68,
          -3,
          0.5,
          1.6
        );
    },
    breathe(w) {
      const a = w.shots.find((q) => !q.done && q.k !== 'claw');
      if (id !== 'frost' || !a) return;
      const y = 1.5;
      stage.fx.add(
        w.pos.x,
        y,
        w.pos.z + 1,
        (a.x - w.pos.x) * 1.1 + rand(-2, 2),
        rand(-1, 0.6),
        rand(4, 9),
        0.13,
        0.55,
        0xe4f6ff,
        -1,
        0.4,
        2
      );
    },
    heart(v, w) {
      v.copy(w.pos);
      v.y += 0.62 * K.scale;
    }
  };
}

/* ---- on wings ---- */
const roc = {
  entry: 2.6,
  round: 1.5,
  sweeps: true,
  make() {
    if (!this.a) {
      this.a = eagle(titanOf('roc').scale, true);
      this.hide();
    }
    return this;
  },
  show() {
    this.a.root.visible = true;
  },
  hide() {
    if (this.a) this.a.root.visible = false;
  },
  enter(w) {
    /* out of the sky behind him, over his head */
    w.pos.set(w.side * 2, 9.5, 11);
    still(w);
    this.turn = 0;
    this.roared = false;
  },
  frame(w, dt, playing) {
    const P = w.pos,
      T = w.t,
      t = U.uTime.value,
      v = playing ? G.speed : 0,
      up = tall() ? 5.6 : 4.5,
      o = { t, dt, flap: 0.6, dive: 0, turn: this.turn, jaw: 0, claw: 0, bank: 0, pitch: 0.06 };
    const c = shot(w, 'claw', 'high');
    switch (w.st) {
      case 'enter':
        w.goal.set(w.side * 1.4, up + 0.8, -17);
        spring(w, w.goal, 1.9, dt);
        o.flap = 0.35 + 0.4 * smooth(clamp(T - 1, 0, 1));
        o.jaw = T > 0.5 && T < 1.8 ? 1 : 0;
        if (T > 0.5 && !this.roared) {
          this.roared = true;
          w.say('roar');
          stage.shake = Math.max(stage.shake, 0.6);
        }
        break;
      case 'strike': {
        if (!c) break;
        if (c.k === 'high') {
          /* wing down across the road, from one side to the other */
          const L = 0.85;
          if (c.eta > L) {
            w.goal.set(c.side * 15, 4.6, -v * c.eta * 0.9);
            spring(w, w.goal, 4, dt);
            o.turn = damp(this.turn, c.side * 1.57, 5, dt);
            o.bank = -c.side * 0.5;
          } else {
            const u = clamp(1 - (c.eta + L) / (2 * L), -0.1, 1.1);
            P.set(c.side * lerp(15, -15, u), 2.35 + Math.abs(u - 0.5) * 3.4, -v * c.eta);
            still(w);
            o.turn = c.side * 1.57;
            o.flap = 0.12;
            o.jaw = 1;
          }
          break;
        }
        const L = 0.72;
        if (c.eta > L) {
          /* it climbs, turns on one wing and looks down at him */
          const k = smooth(clamp(1 - (c.eta - L) / Math.max(0.4, c.T - L), 0, 1));
          w.goal.set(lerp(P.x, c.x, 0.7), up + 2.4 * k, -16.5 - 3 * k);
          spring(w, w.goal, 4.4, dt);
          o.turn = damp(this.turn, Math.PI, 7, dt);
          o.bank = Math.sin(k * Math.PI) * 0.8 * w.side;
          o.flap = 1;
          o.claw = k;
          o.jaw = k > 0.6 ? 1 : 0;
          this.from = null;
        } else {
          if (!this.from) this.from = P.clone();
          const u = clamp(1 - c.eta / L, 0, 1),
            k = u ** 1.35;
          P.set(lerp(this.from.x, c.x, smooth(u)), lerp(this.from.y, 1.9, 1 - (1 - u) ** 1.7), lerp(this.from.z, -0.9, k));
          still(w);
          o.turn = Math.PI;
          o.dive = Math.sin(clamp(u * 1.25, 0, 1) * Math.PI) * 0.9;
          o.flap = u > 0.8 ? 1 : 0.1;
          o.claw = smooth(clamp((u - 0.35) / 0.4, 0, 1));
          o.pitch = -0.35 * o.claw;
          o.jaw = 1;
        }
        break;
      }
      case 'past':
        /* on over his head, and from behind once more */
        if (T < 0.45) {
          P.z += 20 * dt * (Math.abs(this.turn) > 2 ? 1 : 0);
          P.y += 9 * dt;
          P.x += Math.abs(this.turn) > 2 ? 0 : -Math.sign(this.turn) * 20 * dt;
          o.flap = 1;
          this.come = false;
        } else {
          if (!this.come) {
            this.come = true;
            w.side = Math.random() < 0.5 ? -1 : 1;
            P.set(w.side * 3, 9, 10);
            this.turn = 0;
          }
          const k = smooth(clamp((T - 0.45) / (this.round - 0.45), 0, 1));
          P.set(w.side * lerp(3, 1.6, k), lerp(9, up, k), lerp(10, -15.5, k));
          o.turn = 0;
          o.flap = 0.3;
        }
        still(w);
        break;
      case 'open':
        /* one wing will not do as it is told */
        w.goal.set(
          (w.lane - 1) * LANE + Math.sin(t * 2.6) * 0.4,
          1.75 + Math.sin(t * 5) * 0.25,
          p.dash > 0 && Math.abs(P.x - p.x) < 2.8 ? 3 : -7.6
        );
        spring(w, w.goal, p.dash > 0 ? 8 : 3.4, dt);
        o.turn = damp(this.turn, Math.PI + Math.sin(t * 2) * 0.35, 5, dt);
        o.bank = Math.sin(t * 2.6) * 0.45;
        o.flap = 1;
        o.claw = 0.5;
        o.jaw = 0.4;
        break;
      case 'reel':
        w.goal.set(w.side * 2.4, up + 1, -16);
        spring(w, w.goal, 3, dt);
        o.bank = Math.sin(clamp(T / 0.8, 0, 1) * Math.PI) * 1.2;
        o.turn = damp(this.turn, 0, 3, dt);
        o.flap = 1;
        break;
      case 'die':
        w.vel.y -= 11 * dt;
        P.y = Math.max(0.5, P.y + w.vel.y * dt);
        P.z += v * dt * (P.y < 0.6 ? 1 : 0.25);
        P.x = damp(P.x, w.side * 4, 1.5, dt);
        o.bank = Math.min(2.2, T * 1.9) * w.side;
        o.flap = P.y < 0.6 ? 0 : 0.5;
        break;
      case 'leave':
        w.goal.set(w.side * 9, 17, -46);
        spring(w, w.goal, 1.3, dt);
        o.turn = damp(this.turn, 0, 3, dt);
        o.flap = 1;
        break;
      default:
        w.goal.set(w.side * (tall() ? 1.5 : 3) + Math.sin(t * 0.62) * 1.1, up + Math.sin(t * 0.9) * 0.45, -15.6 + Math.sin(t * 0.41));
        spring(w, w.goal, 2.4, dt);
        o.turn = damp(this.turn, w.cast > 0 || !playing ? Math.PI : clamp(-w.vel.x * 0.08, -0.35, 0.35), 5, dt);
        o.bank = clamp(-w.vel.x * 0.16, -0.55, 0.55);
        o.jaw = w.cast > 0 ? 0.9 : 0;
        o.flap = w.cast > 0 ? 1 : 0.55 + 0.25 * Math.sin(t * 0.8);
    }
    this.turn = o.turn;
    P.x += shiver(w);
    this.a.root.position.copy(P);
    this.a.pose(o);
    if (Math.random() < dt * 5) stage.fx.add(P.x + rand(-2, 2), P.y, P.z, rand(-1, 1), -0.6, 3, 0.09, 1.6, 0x6a5a70, -0.6, 0.9, 0.2);
  },
  heart(v, w) {
    v.copy(w.pos);
    v.y += 0.2;
  }
};

/* ---- out of the sea ---- */
const deep = {
  entry: 2.6,
  round: 1,
  make() {
    if (!this.a) {
      const a = (this.a = leviathan());
      this.root = new THREE.Group();
      a.head.scale.setScalar(titanOf('leviathan').scale);
      this.root.add(a.mesh, a.head, a.fins);
      /* the tail, when it comes over the road */
      this.loop = new Hide(46, { girth: (d, len) => 0.72 * smooth(clamp((len - d) / 6, 0.1, 1)) * smooth(clamp(d / 1.5 + 0.55, 0, 1)) });
      const from = a.mesh.geometry.attributes.color.array,
        to = this.loop.geo.attributes.color.array;
      to.set(from.subarray(0, to.length));
      this.tail = new THREE.Mesh(this.loop.geo, a.hide);
      this.tail.castShadow = true;
      this.tail.frustumCulled = false;
      this.tail.visible = false;
      this.L = bodyLine();
      this.C = Array.from({ length: 9 }, () => [0, 0, 0, 0, 1, 0]);
      this.base = new THREE.Vector3();
      stage.scene.add(this.root, this.tail);
      this.hide();
    }
    return this;
  },
  show() {
    this.root.visible = true;
  },
  hide() {
    if (this.a) this.root.visible = this.tail.visible = false;
  },
  enter(w) {
    w.pos.set(w.side * 6.4, -4.5, -15);
    this.base.set(w.side * 6.6, 0, -17.6);
    still(w);
    this.look = this.jaw = 0;
    this.roared = false;
    this.wash(w.side * 6, -15, 50);
    debris.spray(w.side * 5.4, 1, -14, 10, 0x9aa88c, -w.side * 2, 7, 3, 0.7);
  },
  wash(x, z, n) {
    for (let i = 0; i < n; i++)
      stage.fx.add(
        x + rand(-1.8, 1.8),
        rand(-0.6, 0.6),
        z + rand(-1.6, 1.6),
        rand(-3.4, 3.4),
        rand(3, 10),
        rand(-2, 3),
        rand(0.1, 0.32),
        rand(0.6, 1.2),
        0xdffaf2,
        -13,
        0.7,
        1.6
      );
  },
  frame(w, dt, playing) {
    const P = w.pos,
      T = w.t,
      t = U.uTime.value,
      high = tall() ? 1 : 0.8,
      rest = tall() ? 2.2 : 3.3,
      a = this.a,
      g = w.goal;
    let k = 3,
      jaw = 0.08,
      bz = -17,
      look = clamp(Math.atan2(p.x - P.x, -P.z + 3), -0.7, 0.7);
    const c = shot(w, 'claw');
    switch (w.st) {
      case 'enter':
        g.set(w.side * 1.4, 5.6 * high, -13.4);
        k = 2.6;
        jaw = T > 0.75 && T < 2.1 ? 1 : 0.1;
        if (T > 0.65 && !this.roared) {
          this.roared = true;
          w.say('roar');
          stage.shake = 0.8;
        }
        break;
      case 'strike': {
        if (!c) break;
        const L = 0.38;
        if (c.eta > L) {
          const q = smooth(clamp(1 - (c.eta - L) / Math.max(0.3, c.T - L), 0, 1));
          g.set(lerp(P.x, c.x, 0.7), (4 + q * 1.4) * high, -13.4 - q * 2.2);
          k = 5;
          jaw = 0.25 + q * 0.75;
          this.from = null;
        } else {
          this.from ||= P.clone();
          const u = clamp(1 - c.eta / L, 0, 1);
          P.set(
            lerp(this.from.x, c.x, smooth(u)),
            lerp(this.from.y, 1.05, u ** 1.6) + Math.sin(u * Math.PI) * 0.35,
            lerp(this.from.z, -1, u ** 1.6)
          );
          still(w);
          k = 0;
          jaw = 1 - 0.95 * smooth(clamp((u - 0.86) / 0.14, 0, 1));
          look *= 0.4;
          this.at = c.x;
        }
        break;
      }
      case 'past':
        g.set(this.at, 1, -3.1 - T * 2.2);
        k = 8;
        jaw = 0.1;
        break;
      case 'open':
        g.set(
          (w.lane - 1) * LANE + Math.sin(t * 2.6) * 0.35,
          1.5 + Math.sin(t * 3.1) * 0.18,
          p.dash > 0 && Math.abs(P.x - p.x) < 2.8 ? 3 : -7.6
        );
        k = p.dash > 0 ? 8 : 3.6;
        jaw = 0.4 + Math.sin(t * 5) * 0.12;
        bz = -13;
        break;
      case 'reel':
        g.set(w.side * 2, 5.6 * high, -14);
        k = 4;
        jaw = 1;
        break;
      case 'die':
      case 'leave':
        g.set(w.side * 7.5, T < 0.7 && w.st === 'die' ? 4.5 : -6, -15);
        k = 2.6;
        jaw = w.st === 'die' ? 1 : 0.1;
        if (T > 1.1 && !this.sunk) {
          this.sunk = true;
          this.wash(w.side * 7, -15, 40);
        }
        break;
      default:
        g.set(w.side * rest + Math.sin(t * 0.8) * 0.7, 4 * high + Math.sin(t * 1.25) * 0.4, -13 + Math.sin(t * 0.6) * 1.1);
        if (w.cast > 0) jaw = 0.85;
        if (!playing) g.set(p.x + w.side * 1.2, 3.2, -6.4);
    }
    if (w.st === 'enter') this.sunk = false;
    if (k) spring(w, g, k, dt);
    const B = this.base;
    B.x = damp(B.x, w.side * 6.6, 3, dt);
    B.z = damp(B.z, Math.min(bz, P.z - 2.4), 4, dt);
    this.jaw = damp(this.jaw, jaw, 14, dt);
    this.look = damp(this.look, look, 7, dt);
    const h = a.head,
      down = clamp(Math.atan2(P.y - 1.3, Math.max(2, -P.z)), -0.2, 0.75),
      reach = clamp((P.z - B.z - 4.2) / 7, 0, 1);
    h.position.copy(P);
    h.rotation.set(
      down - this.jaw * 0.28 + Math.sin(t * 1.1) * 0.03,
      this.look + shiver(w) * 2,
      clamp(-w.vel.x * 0.05, -0.4, 0.4) + Math.sin(t * 0.7) * 0.05 + (w.st === 'open' ? Math.sin(t * 2.6) * 0.24 : 0)
    );
    a.jaw.rotation.x = this.jaw * 0.72;
    rearing(this.L, h.rotation, P, B, reach, w.side, 1, G.dist);
    a.body.shape(this.L, 0, 0, 1);
    a.dress(t);
    if (dt && P.y > 0 && Math.random() < dt * 30) {
      stage.fx.add(P.x + rand(-0.7, 0.7), P.y - 0.4, P.z + rand(-0.4, 1), 0, -1, 2, 0.05, 0.9, 0xdffaf2, -11, 0.7, 0.2);
      stage.fx.add(B.x + rand(-1.4, 1.4), -0.3, B.z + rand(-1, 1), rand(-2, 2), rand(1.5, 4), 3, 0.2, 0.7, 0xdffaf2, -9, 0.55, 1.8);
    }
    /* the tail over the road */
    const s = w.shots.find((q) => q.k === 'high');
    this.tail.visible = !!s;
    if (s) this.throwTail(s, G.dist - s.s, dt, t);
  },
  throwTail(s, z, dt, t) {
    const k = clamp((s.T - 0.3 - Math.max(s.eta, 0.95)) / Math.max(0.35, s.T - 1.25), 0, 1),
      y = lerp(-2.8, 2, smooth(k) + Math.sin(k * Math.PI) * 0.18),
      d = -s.side;
    s.slide = (s.slide || 0) + dt * 3;
    for (let i = 0; i < 9; i++) {
      const u = i / 8,
        x = d * lerp(12, -11.5, u),
        off = smooth(clamp((Math.abs(x) - 4.9) / 4.6, 0, 1));
      point(
        this.C[i],
        x,
        lerp(y + Math.sin(t * 5) * 0.04 * Math.sin(u * 9), -1.7, off) - 0.12 * (x / 4) ** 2 * (1 - off),
        z + Math.sin(u * 6 + s.s) * 0.18,
        0,
        1,
        0
      );
    }
    this.loop.shape(this.C, 0, s.slide * d, 1);
    if (!s.down && k > 0.92) {
      s.down = 1;
      stage.shake = Math.max(stage.shake, 0.35);
      this.wash(d * 7, z, 14);
      this.wash(-d * 7, z, 14);
    }
  },
  heart(v, w) {
    v.copy(w.pos);
    v.y += 0.35;
    v.z += 0.5;
  },
  swell
};

/* ---- made of stone ---- */
const stone = {
  entry: 2.7,
  round: 1.1,
  sweeps: true,
  make() {
    if (!this.a) {
      this.a = guardian();
      stage.scene.add(this.a.root);
      this.hide();
    }
    return this;
  },
  show() {
    this.a.root.visible = true;
  },
  hide() {
    if (this.a) this.a.root.visible = false;
  },
  enter(w) {
    /* it gets down from the row of kings beside the road */
    w.pos.set(w.side * 7.4, 1.4, -26);
    still(w);
    this.q = { lift: 0, swing: 0, yaw: -w.side * 0.9, lean: 0, left: 0 };
    this.roared = false;
  },
  frame(w, dt, playing) {
    const P = w.pos,
      T = w.t,
      t = U.uTime.value,
      g = w.goal,
      a = this.a,
      q = this.q,
      /* lift: sword arm up (1) or down in front (-1); swing: across, -1..1; yaw, lean: the whole body */
      n = { lift: 0.1 + 0.05 * Math.sin(t * 1.4), swing: 0, yaw: clamp(Math.atan2(p.x - P.x, 14), -0.4, 0.4), lean: 0, left: 0.1 },
      far = -11.4;
    let k = 2.6,
      fast = 6;
    const c = shot(w, 'claw', 'low', 'high');
    switch (w.st) {
      case 'enter':
        g.set(0, 0, -14);
        k = T < 0.5 ? 0.6 : 2.2;
        n.lift = T > 1 && T < 2.2 ? 1 : 0;
        n.lean = T > 1 && T < 2.2 ? -0.15 : 0;
        if (T > 1 && !this.roared) {
          this.roared = true;
          w.say('roar');
          stage.shake = 0.9;
          debris.spray(P.x, 2, P.z, 14, 0xa89f80, 0, 5, 3, 0.5);
        }
        break;
      case 'strike': {
        if (!c) break;
        const L = 0.34,
          u = clamp(1 - c.eta / L, 0, 1),
          wind = smooth(clamp(1 - (c.eta - L) / Math.max(0.35, c.T - L), 0, 1));
        if (c.k === 'claw') {
          g.set(c.x + 1.25, 0, lerp(far, -6.9, wind));
          k = 5;
          n.lift = c.eta > L ? 1 : lerp(1, -1, u * u);
          n.lean = c.eta > L ? -0.16 * wind : lerp(-0.16, 0.3, u);
          n.yaw = 0;
          fast = c.eta > L ? 7 : 40;
        } else {
          g.set(0, c.k === 'low' ? -0.35 : 0, lerp(far, -6.4, wind));
          k = 5;
          n.lift = c.k === 'low' ? -0.74 : -0.34;
          n.swing = c.side * (c.eta > L ? 1 : lerp(1, -1, u));
          n.yaw = n.swing * 0.75;
          n.lean = 0.16;
          fast = c.eta > L ? 7 : 40;
        }
        break;
      }
      case 'past':
        /* the sword is stuck for a moment, then it pulls itself free */
        g.set(P.x, 0, T < 0.3 ? -6.6 : far);
        k = 3.4;
        n.lift = T < 0.3 ? -0.9 : 0;
        n.lean = T < 0.3 ? 0.3 : 0;
        break;
      case 'open':
        g.set((w.lane - 1) * LANE + Math.sin(t * 2.2) * 0.3, -0.9, p.dash > 0 && Math.abs(P.x - p.x) < 2.8 ? 3 : -7.8);
        k = p.dash > 0 ? 8 : 3.2;
        n.lean = 0.42 + 0.06 * Math.sin(t * 4);
        n.lift = -0.5;
        n.left = -0.4;
        break;
      case 'reel':
        g.set(w.side, 0, -13);
        k = 4;
        n.lean = -0.45 * Math.sin(clamp(T / 0.8, 0, 1) * Math.PI);
        n.left = 0.8;
        break;
      case 'die': {
        /* it comes apart */
        const d = smooth(clamp(T / 1.4, 0, 1));
        P.y = -4.6 * d;
        P.z += playing ? G.speed * dt * d * 0.5 : 0;
        n.lean = 0.9 * d;
        n.lift = -1;
        k = 0;
        if (Math.random() < dt * 26)
          debris.spray(P.x + rand(-1, 1), rand(0.5, 3.4) * (1 - d) + 0.3, P.z, 2, 0xa89f80, rand(-2, 2), rand(2, 5), 2, rand(0.2, 0.55));
        break;
      }
      case 'leave':
        g.set(w.side * 7.6, 0.6, -34);
        k = 1.8;
        break;
      default:
        g.set(w.side * (tall() ? 1.1 : 2.6) + Math.sin(t * 0.7) * 0.7, 0.1 + Math.sin(t * 1.1) * 0.12, far + Math.sin(t * 0.5) * 0.8);
        if (w.cast > 0) {
          n.left = 1;
          n.lean = -0.1;
        }
        if (!playing) g.set(p.x + 0.6, 0, -7);
    }
    if (k) spring(w, g, k, dt);
    for (const c of Object.keys(q)) q[c] = damp(q[c], n[c], fast, dt);
    a.root.position.set(P.x + shiver(w), P.y, P.z);
    a.hips.rotation.set(q.lean, q.yaw, clamp(-w.vel.x * 0.02, -0.12, 0.12));
    a.hips.position.y = 1.15 + Math.sin(t * 2.2) * 0.05;
    a.skull.rotation.set(-q.lean * 0.6 + 0.08, -q.yaw * 0.6, Math.sin(t * 0.9) * 0.05);
    /* the right arm: over the head, or stretched out in front; the sword goes on from the hand */
    const [s0, s1] = a.arm[0],
      [l0, l1] = a.arm[1],
      lift = q.lift;
    s0.rotation.set(lift > 0 ? lerp(-0.35, -2.7, lift) : lerp(-0.35, -1.35, -lift), q.swing * 0.5, -0.16);
    s1.rotation.set(lift > 0 ? lerp(-0.7, -0.5, lift) : lerp(-0.7, -0.12, -lift), 0, 0);
    a.sword.rotation.x = lift > 0 ? lerp(0.9, 1.9, lift) : lerp(0.9, 1.62, -lift);
    l0.rotation.set(lerp(-0.3, -2.5, clamp(q.left, 0, 1)) + clamp(-q.left, 0, 1) * 0.2, 0, 0.18 + 0.1 * Math.sin(t * 1.2));
    l1.rotation.set(-0.5 - 0.4 * clamp(q.left, 0, 1), 0, 0);
    a.stir(t);
    if (Math.random() < dt * 20)
      stage.fx.add(P.x + rand(-1.3, 1.3), 0.2, P.z + rand(-0.6, 1), rand(-1, 1), rand(0.3, 1.4), 5, 0.26, 0.8, 0xc0b490, -1, 0.4, 2);
  },
  heart(v, w) {
    v.copy(w.pos);
    v.y += w.st === 'open' ? 2.6 : 4;
    v.z += 0.6;
  }
};

export const WAYS = { frost: beast('frost'), panther: beast('panther'), roc, leviathan: deep, guardian: stone };
