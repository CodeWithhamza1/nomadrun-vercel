import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { buzz, rand } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { hero } from '../data/heroes.js';
import { cobra } from './cobra.js';
import { warden } from './jinn.js';
import { fighting, foe } from './foes.js';
import { OBMAT, shatter } from './obstacles.js';
import { powers } from './powerups.js';
import { G, p, state } from './state.js';
import { track } from './track.js';
import { profile } from '../player/profile.js';
import { M4, cone, cyl, merge, part } from '../render/geometry.js';
import { stdMat } from '../render/shaders.js';
import { stage } from '../render/stage.js';
import { _v } from '../world/scenery.js';

/* a crescent, open towards where it came from */
let moon = null;
const crescent = () =>
  (moon ||= merge(
    [0, 1, 2].map((i) => part(new THREE.RingGeometry(0.8 - i * 0.06, 1.0 + i * 0.05, 26, 1, 0.45, 2.24), 0xffffff, M4(0, -0.9, i * 0.012)))
  ));
/* Seeks the jinn, or the King Cobra. With no jinn about it breaks one obstacle in the runner's lane, on a longer recharge. */
export const blade = {
  list: [],
  cool: 0,
  max: 1,
  swing: 0,
  build() {
    const s = [
        [0, -0.05],
        [0.16, -0.075],
        [0.34, -0.05],
        [0.52, 0.02],
        [0.66, 0.16],
        [0.5, 0.1],
        [0.32, 0.06],
        [0.14, 0.055],
        [0, 0.05]
      ],
      n = s.length,
      pos = [];
    const q = (i, z) => [s[i][0], s[i][1], z * (1 - s[i][0] * 0.9)]; // curved double-edged blade
    for (let i = 1; i < 4; i++) {
      const j = n - i;
      for (const z of [0.022, -0.022]) {
        const a = q(i - 1, 0),
          b = q(i, 0),
          c = q(j - 1 + 0, 0),
          d = q(j === n ? 0 : j, 0),
          m1 = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2, z],
          m2 = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2, z * 0.8];
        pos.push(...a, ...b, ...m1, ...b, ...m2, ...m1, ...d, ...m1, ...c, ...m1, ...m2, ...c);
      }
    }
    {
      const a = q(3, 0),
        c = q(5, 0),
        t = q(4, 0),
        m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, 0.016],
        m2 = [m[0], m[1], -0.016];
      pos.push(...a, ...t, ...m, ...m, ...t, ...c, ...a, ...t, ...m2, ...m2, ...t, ...c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.computeVertexNormals();
    const geo = merge([
        part(g, 0xf2f6ff, null, 0.5),
        part(cyl(0.035, 0.03, 0.24, 8), 0x5a3320, M4(-0.15, 0, 0, 0, 0, Math.PI / 2)),
        part(new THREE.SphereGeometry(0.05, 10, 8), 0xffc64a, M4(-0.29, 0, 0), 0.5),
        part(new THREE.BoxGeometry(0.04, 0.2, 0.06), 0xffc64a, M4(-0.02, 0, 0), 0.5)
      ]),
      /* Alee's arrow, pointing down the road */
      shaft = merge([
        part(cyl(0.014, 0.014, 0.95, 6), 0x8a5a30, M4(0, 0, 0, Math.PI / 2)),
        part(cone(0.045, 0.16, 6), 0xf2f6ff, M4(0, 0, -0.55, -Math.PI / 2), 0.5),
        ...[0, 1, 2].map((i) => part(new THREE.BoxGeometry(0.1, 0.004, 0.2), 0xe8c25a, M4(0, 0, 0.38, 0, 0, (i * Math.PI) / 3), 0.4))
      ]),
      m = stdMat(null, { rough: 0.2, metal: 0.6, glowK: 1, ao: 0, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const o = new THREE.Group(),
        k = new THREE.Mesh(geo, m),
        h = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), OBMAT.soft(0xffd98a, 0.55, true));
      const a = new THREE.Mesh(shaft, m);
      k.frustumCulled = h.frustumCulled = a.frustumCulled = false;
      k.scale.setScalar(1.5);
      a.scale.setScalar(1.35);
      /* the light the talwar throws (game/cobra.js) */
      const c = new THREE.Mesh(crescent(), OBMAT.soft(0x7ff0e6, 0.95, true, null));
      c.frustumCulled = false;
      c.visible = false;
      o.add(k, a, h, c);
      o.visible = false;
      stage.scene.add(o);
      this.list.push({ o, k, a, c, on: false, p: new THREE.Vector3() });
    }
  },
  reset() {
    this.cool = 0;
    this.list.forEach((b) => {
      b.on = false;
      b.o.visible = false;
    });
  },
  fighting() {
    return fighting();
  },
  target() {
    if (this.fighting()) return { jinn: true };
    const reach = hero().bow ? 66 : 34;
    let best = null;
    for (const o of track.obs) {
      const d = o.s - G.dist;
      if (
        o.passed ||
        o.gone ||
        d < 3 ||
        d > reach ||
        o.hw > 2 ||
        !['low', 'over', 'block', 'slider', 'tumble', 'shard'].includes(o.type) ||
        Math.abs(o.x - p.x) > 1.1
      )
        continue;
      if (!best || o.s < best.s) best = o;
    }
    return best && { ob: best };
  },
  toss() {
    if (state !== 'playing' || this.cool > 0) return;
    const b = this.list.find((q) => !q.on);
    if (!b) return;
    profile.add('khanjar');
    const T = this.target(),
      F = foe(),
      /* against the King Cobra the talwar of light takes the dagger's place */
      light = T && T.jinn && F === cobra && cobra.kit.talwar > 0;
    this.max = this.cool = (T && T.ob ? 5 : 0.85) * (hero().haste || 1) * (powers.still > 0 ? 0.12 : powers.on('fire') ? 0.4 : 1);
    b.on = true;
    b.t = b.told = 0;
    b.T = T;
    b.p.set(p.x + 0.3, p.y + 1.35, -0.3);
    b.more = hero().bow ? 1 : 0;
    b.a.visible = !!b.more && !light;
    b.k.visible = !b.more && !light;
    b.c.visible = b.light = light;
    b.o.visible = true;
    this.swing = 1;
    audio.play(light ? 'cb_slash' : b.more ? 'arrow' : 'toss', 0, { pan: 0.15 });
    buzz(12);
    /* a jinn that is not busy casting may slip aside, more often on Hard */
    if (T && T.jinn) b.miss = F === warden && F.st === 'stalk' && !(F.cast > 0) && Math.random() < [0, 0, 0.1, 0.26][SAVE.jinn];
  },
  update(dt) {
    this.cool = Math.max(0, this.cool - dt);
    this.swing = Math.max(0, this.swing - dt * 3.4);
    const F = foe();
    if (SAVE.autoThrow && this.cool <= 0 && state === 'playing' && this.fighting() && foe().st !== 'enter') this.toss();
    for (const b of this.list) {
      if (!b.on) continue;
      b.t += dt;
      if (state !== 'playing' || b.t > 1.6) {
        b.on = false;
        b.o.visible = false;
        continue;
      }
      const g = _v;
      let r = 0.7;
      if (b.T && b.T.jinn && this.fighting()) {
        if (F.aim) F.aim(g);
        else {
          g.copy(F.pos);
          g.y += 1.7 * F.kind.scale;
        }
        if (b.miss) {
          g.x += F.side * 2.2;
          if (b.t > 0.12 && !b.told) {
            b.told = 1;
            F.vel.x -= F.side * 9;
          }
        }
        r = 1.1;
      } else if (b.T && b.T.ob && !b.T.ob.gone) g.set(b.T.ob.x, 1, G.dist - b.T.ob.s);
      else g.set(b.p.x, 1.4, b.p.z - 12);
      const dx = g.x - b.p.x,
        dy = g.y - b.p.y,
        dz = g.z - b.p.z,
        d = Math.hypot(dx, dy, dz),
        v = 40 + b.t * 40,
        st = Math.min(1, (v * dt) / (d || 1));
      b.p.x += dx * st;
      b.p.y += dy * st;
      b.p.z += dz * st;
      b.o.position.copy(b.p);
      b.k.rotation.set(Math.PI / 2, 0, b.t * -34);
      if (b.light) {
        /* it leaves the blade as a crescent, turning flat as it flies */
        b.c.rotation.set(-0.25, 0, 0.9 - b.t * 7);
        b.c.scale.setScalar(0.7 + b.t * 2.4);
      }
      b.a.rotation.set(Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(-dx, -dz), 0, 'YXZ');
      if (Math.random() < dt * 90)
        stage.fx.add(
          b.p.x,
          b.p.y,
          b.p.z,
          rand(-0.4, 0.4),
          rand(-0.4, 0.4),
          3,
          powers.on('fire') ? 0.14 : 0.05,
          0.35,
          b.light ? 0x7ff0e6 : powers.on('fire') ? 0xff7a1f : 0xffd98a,
          0,
          0.8,
          0.3
        );
      if (d < r + v * dt) {
        if (b.T && b.T.jinn && this.fighting()) {
          if (!b.miss) F.struck(b.p);
          else audio.play('swish');
        } else if (b.T && b.T.ob && !b.T.ob.gone) {
          shatter(b.T.ob);
          G.score += 30 * G.combo;
          stage.shake = Math.max(stage.shake, 0.3);
          /* an arrow goes on to the next thing in the lane */
          if (b.more && b.more--) {
            const next = this.target();
            if (next && next.ob) {
              b.T = next;
              b.t = 0;
              continue;
            }
          }
        } else if (!(b.t > 0.5)) continue;
        b.on = false;
        b.told = 0;
        b.o.visible = false;
      }
    }
  }
};
