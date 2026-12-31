import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { BIOME_LEN, LANE } from '../core/constants.js';
import { buzz, clamp, damp, lerp, pick, rand, smooth } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { JUNGLE, beforeJungle, biomeAt } from '../data/biomes.js';
import { ARMS, BITES, COBRA, HEART, PRIZE, armOf } from '../data/cobra.js';
import { hero } from '../data/heroes.js';
import { tune } from '../data/levels.js';
import { debris } from './debris.js';
import { events } from './events.js';
import { forks } from './forks.js';
import { hoard } from './hoard.js';
import { mind } from './jinn-mind.js';
import { warden } from './jinn.js';
import { GEO, OBMAT, give, take } from './obstacles.js';
import { coins, powers } from './powerups.js';
import { riddle } from './riddle.js';
import { comboUp, secondWind, slip } from './rules.js';
import { G, go, p, state } from './state.js';
import { track } from './track.js';
import { profile } from '../player/profile.js';
import { M4, cone, cyl, merge, part } from '../render/geometry.js';
import { stdMat } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';
import { guide } from '../ui/guide.js';
import { ui } from '../ui/ui.js';
import { BEND_GLSL, bend } from '../world/path.js';
import { Hide, buildHead, looseCrown, serpentSkin } from '../world/serpent.js';

/* The King Cobra.

   In the land before the jungle its three weaknesses lie on the road (arms). In the jungle it rises at once and fights, in
   every run, until it has been beaten one time. From then on it only lies far away; what the runner does is loud or quiet
   (hear), and too much noise wakes it.

   st   away                                 nothing to see
        far, wake                            asleep in the distance; coming closer
        enter, stalk, strike, down, open,    the fight: `shots` holds what is on its way to the runner, each with `eta`, the
        reel, rage                           seconds until it arrives
        die, leave                           the end of it */
const BIG = 1.28, // the model against the metres it was drawn in
  FAR = 3.1, // how much larger it is drawn in the distance
  FARZ = -80,
  LONG = 2 * BIOME_LEN; // the jungle is two lands long
const FX = { teal: 0x7ff0e6, gold: 0xffc65a, venom: 0x9be03a, water: 0xdff4f0 };
const _v = new THREE.Vector3(),
  _f = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler();
const beatenBefore = () => (profile.data.maps.beaten.cobra || 0) + ((profile.run && profile.run.m.beaten.cobra) || 0) > 0;
const line = Array.from({ length: 15 }, () => [0, 0, 0, 0, 1, 0]);
const set = (a, x, y, z, ux, uy, uz) => {
  a[0] = x;
  a[1] = y;
  a[2] = z;
  a[3] = ux;
  a[4] = uy;
  a[5] = uz;
};
/* where the jungle that holds `run` begins, or -1 */
export function jungleStart(run) {
  const n = Math.floor(run / BIOME_LEN);
  if (run < 0 || biomeAt((n + 0.5) * BIOME_LEN) !== JUNGLE) return -1;
  return (n > 0 && biomeAt((n - 0.5) * BIOME_LEN) === JUNGLE ? n - 1 : n) * BIOME_LEN;
}

export const cobra = {
  on: false,
  st: 'away',
  t: 0,
  kind: COBRA,
  pos: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  goal: new THREE.Vector3(),
  base: new THREE.Vector3(),
  shots: [],
  kit: { talwar: 0, aegis: 0, wind: 0 },
  hunt: null, // the search for the three powers in the land before
  noise: 0,
  size: 1,
  side: 1,
  hp: 1,
  hpMax: 1,
  met: 0,
  bites: 0,
  storm: 0,

  /* ---- made once ---- */
  build() {
    const S = serpentSkin(),
      root = (this.root = new THREE.Group());
    this.hide = new Hide(104, {
      /* rings stand close where the neck spreads, further apart along the body */
      dist: (u, len) => (u < 0.36 ? (u / 0.36) * 5.6 : 5.6 + ((u - 0.36) / 0.64) ** 1.25 * Math.max(1, len - 5.6)),
      girth: undefined
    });
    this.body = new THREE.Mesh(this.hide.geo, S.hide);
    this.head = buildHead();
    this.head.rotation.order = 'YXZ';
    this.head.scale.setScalar(BIG);
    for (const o of [this.body, this.head]) {
      o.frustumCulled = false;
      root.add(o);
    }
    this.body.castShadow = true;
    this.shine = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), OBMAT.soft(FX.teal, 0.5, true));
    this.shine.frustumCulled = false;
    this.shine.renderOrder = 5;
    this.head.add(this.shine);
    this.shine.position.copy(this.head.userData.gemAt).add(new THREE.Vector3(0, 0, 0.12));
    root.visible = false;
    stage.scene.add(root);
    /* a second length of it, for what it throws across the road */
    this.loop = new Hide(58, { girth: (d, len) => 0.86 * smooth(clamp((len - d) / 5, 0.12, 1)) * smooth(clamp(d / 1.5 + 0.55, 0, 1)) });
    this.coil = new THREE.Mesh(this.loop.geo, S.hide);
    this.coil.frustumCulled = false;
    this.coil.castShadow = true;
    this.coil.visible = false;
    stage.scene.add(this.coil);
    /* marks on the road: the lane it will strike, the line it will sweep */
    const strip = new THREE.PlaneGeometry(2.2, 8).applyMatrix4(M4(0, 0.05, 0, -Math.PI / 2)),
      chevron = new THREE.PlaneGeometry(1.1, 0.24),
      arrows = merge(
        [0, 1, 2, 3].flatMap((i) =>
          [-1, 1].map((k) => part(chevron.clone(), 0xffffff, M4(k * 0.36, 0.075, -2.6 + i * 1.5, -Math.PI / 2, 0, k * 0.65)))
        )
      ),
      mark = () => {
        const g = new THREE.Group(),
          mk = (geo, m) => {
            const o = new THREE.Mesh(geo, m);
            o.frustumCulled = false;
            o.renderOrder = 4;
            g.add(o);
            return o;
          };
        g.userData = {
          fill: mk(strip, OBMAT.soft(0xff5a24, 0.5, true)),
          ring: mk(GEO.ring, OBMAT.soft(0xffc04a, 0.95, true, null)),
          arrows: mk(arrows, OBMAT.soft(0xffd070, 0.9, true, null))
        };
        g.visible = false;
        stage.scene.add(g);
        return g;
      };
    this.marks = [mark(), mark()];
    const across = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 1.7).applyMatrix4(M4(0, 0.06, 0, -Math.PI / 2)),
      OBMAT.soft(0xff7a24, 0.55, true)
    );
    across.frustumCulled = false;
    across.renderOrder = 4;
    across.visible = false;
    stage.scene.add((this.across = across));
    /* venom: what flies, and what it leaves on the road */
    const wet = stdMat(null, { rough: 0.15, ao: 0, glowK: 1 }),
      /* a puddle runs out unevenly: dark and deep in the middle, a bright skin at its edge */
      spill = () => {
        const N = 56,
          R = [0.02, 0.4, 0.72, 0.9, 0.97, 1],
          H = [0.085, 0.085, 0.08, 0.065, 0.045, 0.015],
          C = [0x4c7210, 0x527a11, 0x6b9a1a, 0x9fd238, 0x8dc030, 0x6f9c22].map((c) => new THREE.Color(c)),
          L = [0.2, 0.2, 0.26, 0.5, 0.4, 0.3],
          edge = (t) => 1.14 * (1 + 0.13 * Math.sin(3 * t + 1) + 0.08 * Math.sin(5 * t + 2) + 0.05 * Math.sin(11 * t)),
          a = [],
          col = [],
          glow = [],
          idx = [];
        for (let r = 0; r < R.length; r++)
          for (let i = 0; i <= N; i++) {
            const t = (i / N) * Math.PI * 2,
              q = edge(t) * R[r];
            a.push(Math.cos(t) * q, H[r], -Math.sin(t) * q * 1.3);
            C[r].toArray(col, col.length);
            glow.push(L[r]);
            if (r && i < N) {
              const k = r * (N + 1) + i,
                b = k - N - 1;
              idx.push(b, k, k + 1, b, k + 1, b + 1);
            }
          }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((a.length / 3) * 2), 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g.toNonIndexed();
      },
      pool = merge([
        spill(),
        ...Array.from({ length: 9 }, (_, i) =>
          part(
            new THREE.SphereGeometry(0.1 + (i % 3) * 0.06, 9, 6),
            0x8fc72c,
            M4(Math.cos(i * 2.4) * (0.25 + (i % 4) * 0.2), 0.06, Math.sin(i * 2.4) * (0.35 + (i % 4) * 0.26), 0, 0, 0, 1, 0.55, 1),
            0.3
          )
        )
      ]),
      blob = part(new THREE.IcosahedronGeometry(0.27, 2), 0xa8ea3c, null, 0.8);
    this.venom = [0, 1].map(() => {
      const g = new THREE.Group(),
        a = new THREE.Mesh(blob, wet),
        b = new THREE.Mesh(pool, wet),
        c = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.4).applyMatrix4(M4(0, 0.09, 0, -Math.PI / 2)), OBMAT.soft(FX.venom, 0.55, true));
      for (const o of [a, b, c]) {
        o.frustumCulled = false;
        g.add(o);
      }
      c.renderOrder = 4;
      g.userData = { a, b, c };
      g.visible = false;
      stage.scene.add(g);
      return g;
    });
    this.fallen = looseCrown();
    this.fallen.visible = false;
    stage.scene.add(this.fallen);
    this.buildArms();
  },
  /* the three powers: as they lie on the road, and as he carries them */
  buildArms() {
    const steel = stdMat(null, { rough: 0.16, metal: 0.55, ao: 0, glowK: 1.25, side: THREE.DoubleSide }),
      gold = stdMat(null, { rough: 0.3, metal: 0.55, ao: 0, glowK: 1.2, side: THREE.DoubleSide });
    /* a talwar: a curved blade, a disc under the hand */
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.1, 0.55, 0.42, 1.06);
    s.quadraticCurveTo(0.2, 0.62, 0.13, -0.01);
    const blade = new THREE.ExtrudeGeometry(s, {
        depth: 0.02,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 1,
        curveSegments: 14
      }).translate(0, 0, -0.01),
      edge = new THREE.TubeGeometry(
        new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.1, 0.55, 0), new THREE.Vector3(0.42, 1.06, 0)),
        18,
        0.017,
        5
      ),
      sword = merge([
        part(blade, 0xdaf6f6, null, 0.16),
        part(edge, 0x45f0e2, null, 1),
        part(cyl(0.028, 0.032, 0.17, 9), 0x6a2a20, M4(0.062, -0.12, 0)),
        part(new THREE.BoxGeometry(0.27, 0.035, 0.05), 0xffc64a, M4(0.062, -0.025, 0), 0.25),
        part(cyl(0.085, 0.085, 0.022, 16), 0xffc64a, M4(0.062, -0.215, 0), 0.25),
        part(cone(0.02, 0.06, 7), 0xffc64a, M4(0.062, -0.25, 0, Math.PI), 0.25)
      ]);
    this.sword = new THREE.Mesh(sword, steel);
    this.sword.frustumCulled = false;
    this.sword.castShadow = true;
    /* a round shield: rims, and a star of sixteen points between them */
    const star = [];
    for (let i = 0; i < 16; i++)
      star.push(
        part(
          new THREE.BoxGeometry(0.035, 0.52, 0.03),
          0xffe29a,
          M4(0, 0, 0.05)
            .multiply(M4(0, 0, 0, 0, 0, i * 0.3927))
            .multiply(M4(0.12, 0.28, 0, 0, 0, 0.42)),
          0.6
        )
      );
    const shield = merge([
        part(new THREE.SphereGeometry(1.1, 32, 8, 0, 6.2832, 0, 0.56).rotateX(Math.PI / 2).translate(0, 0, -0.93), 0xc8862a, null, 0.12),
        ...[0.55, 0.42, 0.24].map((r, i) => part(new THREE.TorusGeometry(r, 0.03 - i * 0.004, 7, 36), 0xffd070, M4(0, 0, i * 0.055), 0.5)),
        part(new THREE.SphereGeometry(0.1, 14, 10), 0xfff0b8, M4(0, 0, 0.16), 0.9),
        ...star
      ]),
      /* wind: three ribbons round one another */
      wind = merge(
        [0, 1, 2].map((i) => {
          const pts = Array.from({ length: 26 }, (_, j) => {
            const u = j / 25,
              a = u * 8 + i * 2.09,
              r = 0.12 + 0.42 * Math.sin(u * Math.PI);
            return new THREE.Vector3(Math.cos(a) * r, (u - 0.5) * 1.15, Math.sin(a) * r);
          });
          return part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.035, 5), i ? 0x6fe6ff : 0xe8ffff, null, 0.9);
        })
      );
    const show = { talwar: [sword, steel, 1.75], aegis: [shield, gold, 1.55], wind: [wind, steel, 1.45] };
    this.armMesh = (k) =>
      take('arm_' + k, () => {
        const [geo, mat, size] = show[k],
          g = new THREE.Group(),
          m = new THREE.Mesh(geo, mat),
          b = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 11).translate(0, 5, 0), OBMAT.soft(armOf(k).col, 0.75, true)),
          r = new THREE.Mesh(GEO.ring, OBMAT.soft(armOf(k).col, 0.9, true, null));
        m.scale.setScalar(size);
        m.position.y = 1.25;
        m.castShadow = true;
        for (const o of [m, b, r]) {
          o.frustumCulled = false;
          g.add(o);
        }
        r.renderOrder = 4;
        g.userData = { m, b, r, size };
        stage.scene.add(g);
        return g;
      });
    for (const q of ARMS) give(this.armMesh(q.k));
    /* the shield when it meets the fangs: a disc of light with the same star drawn on it */
    this.disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.5, 56),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { ...bend, uTime: U.uTime, uA: { value: 0 } },
        vertexShader: `${BEND_GLSL} varying vec2 vP; void main(){ vP=position.xy/1.5; gl_Position=projectionMatrix*bendView(modelViewMatrix*vec4(position,1.0)); }`,
        fragmentShader: `uniform float uTime,uA; varying vec2 vP;
        /* a line where l equals r; w its width */
        float at(float l,float r,float w){ return smoothstep(w,w*0.25,abs(l-r)); }
        /* two rows of n petals between two rings, one behind the other */
        float petals(float l,float a,float n,float r,float h,float w){ float s=abs(sin(a*n*0.5)), c=abs(cos(a*n*0.5)); return max(at(l,r+h*pow(s,0.7),w*(1.0+1.2*(1.0-s))),0.55*at(l,r+h*0.82*pow(c,0.7),w*(1.0+1.2*(1.0-c)))); }
        void main(){ float l=length(vP); if(l>1.0) discard; float a=atan(vP.y,vP.x), t=uTime*0.4;
          float k=at(l,0.965,0.028)+at(l,0.875,0.012)*0.8+at(l,0.6,0.013)*0.8+at(l,0.325,0.012)*0.8+at(l,0.09,0.03);
          k+=petals(l,a+t,12.0,0.61,0.25,0.012)+petals(l,a-t*1.3,8.0,0.335,0.25,0.012)+petals(l,a+t*1.7,6.0,0.1,0.21,0.013);
          vec2 d=vec2(mod(a*36.0/6.28318-t*2.0,1.0)-0.5,(l-0.92)*6.4); k+=smoothstep(0.2,0.1,length(d))*0.9;
          float glow=pow(1.0-l,2.0)*0.5+0.09+smoothstep(0.74,1.0,l)*0.28;
          gl_FragColor=vec4(mix(vec3(1.0,0.5,0.1),vec3(1.0,0.9,0.6),clamp(k,0.0,1.0))*(0.75+min(k,1.0)*0.75),clamp(k*0.9+glow,0.0,1.0)*uA);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
      })
    );
    this.disc.frustumCulled = false;
    this.disc.renderOrder = 6;
    this.disc.visible = false;
    stage.scene.add(this.disc);
    /* what the talwar throws: a crescent of the same light */
    const c = [];
    for (let i = 0; i < 3; i++)
      c.push(new THREE.RingGeometry(0.78 - i * 0.05, 1.02 + i * 0.05, 26, 1, 0.45, 2.24).applyMatrix4(M4(0, -0.9, i * 0.01 - 0.01)));
    this.crescent = merge(c.map((g) => part(g, 0xffffff)));
  },

  /* ---- every run ---- */
  reset() {
    this.stop();
    this.st = 'away';
    this.met = 0;
    this.done = -1; // start of a jungle it has finished with
    this.noise = 0;
    this.kit = { talwar: 0, aegis: 0, wind: 0 };
    this.dropHunt();
    this.size = 1;
    if (this.root) this.root.visible = this.fallen.visible = this.disc.visible = false;
    if (this.sword) this.sword.visible = false;
    guide.reset();
  },
  stop() {
    this.on = false;
    this.storm = 0;
    this.clearShots();
    if (track.duel && !warden.on) track.duel = false;
    if (audio.foe === 'cobra' && audio.duel) {
      audio.duel = false;
      audio.part();
    }
    ui.foe(null);
  },
  /* will it fight in the jungle that comes, or is it only seen from far away? */
  get tame() {
    return !SAVE.jinn || beatenBefore();
  },
  /* nothing else may have the road where it is about to rise, or is fighting */
  holds(run) {
    if (this.on) return true;
    const s = jungleStart(run + 40);
    return s >= 0 && s !== this.done && !this.tame && run < s + LONG - 260;
  },
  say(n, o) {
    audio.play(n, 0, { at: [this.pos.x * this.size, this.pos.z * this.size], still: 1, close: 1, ...o });
  },
  set(st) {
    this.st = st;
    this.t = 0;
  },

  /* ---- the land before: three powers to find ---- */
  dropHunt() {
    if (this.hunt) for (const a of this.hunt.list) if (a.o) give(a.o);
    this.hunt = null;
  },
  seek() {
    const n = Math.floor(G.run / BIOME_LEN),
      into = G.run - n * BIOME_LEN;
    if (beforeJungle(G.run)) {
      if (!this.hunt || this.hunt.n !== n) {
        if (into > BIOME_LEN - 200) return;
        this.dropHunt();
        this.kit = { talwar: 0, aegis: 0, wind: 0 };
        const order = ['talwar', 'aegis', 'wind'].sort(() => Math.random() - 0.5);
        this.hunt = { n, told: false, again: false, list: order.map((k, i) => ({ k, at: n * BIOME_LEN + 175 + i * 165 })) };
        audio.want('hunt', ['pw_talwar', 'pw_aegis', 'pw_wind', 'cb_omen']);
      }
      const h = this.hunt;
      if (!h.told && into > 34 && !p.ride && p.y < 0.1 && !(p.dash > 0)) {
        h.told = true;
        guide.tell(this.tame && SAVE.jinn ? 'asleep' : SAVE.jinn ? 'hunt' : '');
      }
      /* one of those he ran past turns up once more */
      if (!h.again && into > 560) {
        h.again = true;
        const miss = h.list.find((a) => a.gone && !a.got);
        if (miss) h.list.push({ k: miss.k, at: n * BIOME_LEN + 655 });
      }
      if (!h.near && into > BIOME_LEN - 150) {
        h.near = true;
        if (SAVE.jinn) guide.tell(this.tame ? 'near' : 'last');
      }
    }
    if (!this.hunt) return;
    const t = U.uTime.value;
    for (const a of this.hunt.list) {
      if (a.gone) continue;
      if (!a.o) {
        if (G.run + 140 < a.at) continue;
        if (!this.place(a)) {
          a.at += 6;
          if (a.at > (this.hunt.n + 1) * BIOME_LEN - 30) a.gone = true;
          continue;
        }
      }
      const z = G.dist - a.s,
        { m, b, r, size } = a.o.userData,
        k = a.got ? (t - a.when) / 0.3 : 0;
      if (z > 8 || k >= 1) {
        give(a.o);
        a.o = null;
        a.gone = true;
        continue;
      }
      a.o.position.set(lerp(a.x, p.x, clamp(k, 0, 1)), 0, a.got ? 0 : z);
      m.position.y = (a.k === 'talwar' ? 1.05 : 1.35) + Math.sin(t * 2.4 + a.s) * 0.12;
      /* the blade and the shield keep their face towards him */
      m.rotation.y = a.k === 'wind' ? t * 1.7 : Math.sin(t * 1.5) * 0.7;
      m.rotation.z = a.k === 'talwar' ? -0.35 : 0;
      m.scale.setScalar(size * Math.max(0.001, 1 - k * k));
      b.scale.x = Math.max(0.001, 1 - k);
      r.scale.setScalar(1 + 0.12 * Math.sin(t * 5));
      if (z > -40 && Math.random() < 0.25)
        stage.fx.add(a.x + rand(-0.7, 0.7), rand(0.2, 1.8), z, 0, rand(0.4, 1.4), 0, 0.05, 0.7, armOf(a.k).col, 0, 0.9, 0.3);
      if (!a.got && Math.abs(z) < 1.3 && Math.abs(a.x - p.x) < 1.3 && p.y < 2.6 && state === 'playing') this.collect(a);
    }
  },
  /* a free spot in a side lane, beside the road's dangers but never inside one */
  place(a) {
    const s = G.start + a.at;
    if (track.zone && s > track.zone.s0 - 12 && s < track.zone.s1 + 12) return false;
    if (track.ride && s > track.ride.s0 - 22 && s < track.ride.s1 + 22) return false;
    if (forks.cur || riddle.now || this.hunt.list.some((b) => b.o && Math.abs(b.s - s) < 45)) return false;
    const free = [0, 2, 1].filter(
      (l) => !track.obs.some((o) => !o.gone && Math.abs(o.s - s) < 7.5 + (o.hd || 0) && Math.abs(o.x - (l - 1) * LANE) < o.hw + 0.9)
    );
    if (!free.length) return false;
    const l = free.includes(0) && free.includes(2) ? pick([0, 2]) : free[0];
    a.s = s;
    a.x = (l - 1) * LANE;
    a.o = this.armMesh(a.k);
    return true;
  },
  collect(a) {
    const q = armOf(a.k);
    a.got = true;
    a.when = U.uTime.value;
    this.kit[a.k] = a.k === 'aegis' ? 2 : 1;
    audio.play('pw_' + a.k);
    buzz(35);
    stage.flash = Math.max(stage.flash, 0.35);
    stage.fx.burst(p.x, 1.2, 0, 30, q.col, 4.5, 0.1, 0.9, -1);
    const n = ARMS.filter((r) => this.kit[r.k]).length;
    ui.toast(`${q.name}  ${n} of 3\n${q.tip}`, 'power');
    G.score += 300;
    comboUp(0.5);
  },

  /* ---- asleep, far away ---- */
  sleep() {
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.size = FAR;
    this.noise = 0;
    this.calm = 0;
    this.warned = false;
    this.seen = 0;
    this.pos.set((this.side * 3.4) / FAR, 1, FARZ / FAR);
    this.vel.set(0, 0, 0);
    this.base.set((this.side * 8) / FAR, 0, FARZ / FAR - 2.6);
    this.root.visible = true;
    this.hood = this.jaw = 0;
    this.look = this.side * -1.15;
    this.set('far');
    this.hear2 = performance.now() + 5200;
    if (SAVE.jinn) {
      audio.meet('cobra', true);
      guide.tell('quiet');
    }
  },
  /* something loud happened. Only what carries that far reaches it */
  hear(n) {
    if (this.st !== 'far' || !SAVE.jinn || state !== 'playing') return;
    this.noise = Math.min(100, this.noise + n);
    this.calm = 1.1;
    if (this.noise > 55 && !this.warned) {
      this.warned = true;
      this.say('cb_hiss', { vol: 0.5 });
      guide.hush();
      ui.toast('It hears you\nquiet now', 'warn');
    }
    if (this.noise >= 100) this.wake();
  },
  wake() {
    this.noise = 100;
    guide.hush();
    audio.meet('cobra');
    this.set('wake');
    this.say('cb_hiss');
    stage.shake = Math.max(stage.shake, 0.4);
    ui.toast('You woke the King Cobra', 'warn');
    track.duel = true;
  },

  /* ---- the fight ---- */
  begin(awake) {
    const J = SAVE.jinn;
    this.on = true;
    this.met++;
    this.start = jungleStart(G.run);
    audio.meet('cobra');
    profile.tally('met', 'cobra');
    this.lack = ARMS.filter((q) => !this.kit[q.k]).length;
    this.hpMax = this.hp = Math.round(HEART[J] * (1 + 0.12 * Math.min(4, (profile.data.maps.beaten.cobra || 0) + this.met - 1)));
    this.need = this.lack === 3 && J > 1 ? 3 : 2;
    this.limit = BITES[J];
    Object.assign(this, {
      bites: 0,
      guard: 0,
      hits: 0,
      heat: 0,
      dur: 0,
      wait: 1.5,
      cast: 0,
      flinch: 0,
      raged: false,
      last: '',
      beaten: false,
      hood: 0,
      jaw: 0
    });
    this.clearShots();
    track.duel = true;
    audio.duel = true;
    if (!awake) {
      this.size = 1;
      this.side = Math.random() < 0.5 ? -1 : 1;
      this.pos.set(this.side * 6.2, -4.5, -15);
      this.base.set(this.side * 6.4, 0, -17.6);
      this.vel.set(0, 0, 0);
      this.look = 0;
    }
    this.root.visible = true;
    this.set('enter');
    this.roared = false;
    ui.cine(2.6);
    ui.foe(this);
    ui.levelCard2('King Cobra', this.lack ? 'It rules this jungle' : 'You are armed. Strike the crown');
    if (!awake) {
      this.say('cb_arch', { vol: 0.9 });
      this.splash(this.side * 6, -15, 60);
      debris.spray(this.side * 5.4, 1, -14, 14, 0x9a927c, -this.side * 2, 7, 3, 0.8);
      stage.shake = 1;
      stage.flash = Math.max(stage.flash, 0.7);
      buzz(120);
    }
  },
  splash(x, z, n) {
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
        FX.water,
        -13,
        0.7,
        1.6
      );
  },
  clearShots() {
    for (const a of this.shots) if (a.m) a.m.visible = false;
    this.shots.length = 0;
    if (this.coil) this.coil.visible = this.across.visible = false;
  },
  get warn() {
    return (
      lerp(1.75, 1.2, clamp(this.heat * 0.6 + (G.level + tune.lift) * 0.012, 0, 1)) *
      [1, 1.14, 0.96, 0.8][SAVE.jinn] *
      (1 - 0.055 * this.lack)
    );
  },
  window(T0, pad) {
    return warden.window.call(this, T0, pad);
  },
  choose() {
    const c = [
        ['bite', 1.5],
        ['low', 1],
        ['high', 1],
        ['spit', this.hp < this.hpMax * 0.75 || this.met > 1 ? 1 : 0]
      ]
        .filter((q) => q[1])
        .map(([k, w]) => [k, w * (k === this.last ? 0.25 : 1)]),
      all = c.reduce((a, q) => a + q[1], 0);
    let r = rand(all);
    for (const q of c) if ((r -= q[1]) <= 0) return q[0];
    return 'bite';
  },
  attack(k, quick) {
    const W = quick || this.warn,
      T = this.window(k === 'bite' ? W : W + 0.35, { bite: 0.55, low: 0.7, high: 0.7, spit: 0.55 }[k]);
    if (!T) return false;
    const v = G.speed,
      s = G.dist + v * T;
    if (k === 'bite') {
      const m = this.marks.find((q) => !q.visible);
      if (!m) return false;
      const lane = Math.random() < 0.62 + this.heat * 0.2 ? p.lane : mind.likely(mind.predict(T));
      m.visible = true;
      this.shots.push({ k, m, lane, x: (lane - 1) * LANE, s, T, eta: T });
      this.set('strike');
      this.say('cb_hiss', { vol: 0.75, rate: 1.12 });
      ui.teach('cobraBite');
    }
    if (k === 'low' || k === 'high') {
      if (this.coil.visible) return false;
      this.shots.push({ k, s, T, eta: T, side: -this.side, down: 0 });
      this.coil.visible = this.across.visible = true;
      audio.play('cb_body', 0, { at: [0, -v * T], still: 1, close: 1 });
      ui.teach(k === 'low' ? 'cobraLow' : 'cobraHigh');
    }
    if (k === 'spit') {
      const q = mind.likely(mind.predict(T)),
        open = pick([0, 1, 2].filter((l) => l !== p.lane && l !== q).concat(q === p.lane ? [] : [q]));
      [0, 1, 2]
        .filter((l) => l !== open)
        .forEach((l, i) => {
          const m = this.venom[i];
          if (m.visible) return;
          m.visible = true;
          this.shots.push({ k, m, first: !i, x: (l - 1) * LANE, s, T, eta: T, air: 0, fly: Math.min(0.75, T - 0.75), y0: 0, x0: 0, z0: 0 });
        });
      this.cast = 0.8;
      this.say('cb_spit');
      ui.teach('cobraSpit');
    }
    this.last = k;
    return true;
  },
  /* it has got him */
  hurt() {
    if (p.dash > 0 || p.safe > 0 || p.fly > 0 || p.ride || powers.on('veil')) return false;
    if (this.kit.aegis > 0) {
      this.kit.aegis--;
      this.discT = 0.9;
      p.safe = Math.max(p.safe, 1);
      stage.shake = Math.max(stage.shake, 0.7);
      stage.flash = Math.max(stage.flash, 0.5);
      audio.play('cb_block');
      buzz(70);
      for (let i = 0; i < 34; i++)
        stage.fx.add(
          p.x + rand(-0.3, 0.3),
          1.2 + rand(-0.4, 0.4),
          -1.1,
          rand(-7, 7),
          rand(-3, 7),
          rand(-4, 3),
          rand(0.03, 0.1),
          rand(0.4, 0.9),
          FX.gold,
          -9,
          1,
          0.3
        );
      ui.toast(this.kit.aegis ? 'The shield holds\none more bite' : 'The shield holds\nthat was its last', 'power');
      this.open();
      return false;
    }
    if (powers.absorb()) return false;
    this.bites++;
    this.hits++;
    slip();
    stage.shake = 1;
    audio.play('foeHit');
    buzz(90);
    stage.fx.burst(p.x, 1, 0, 22, FX.venom, 4.5, 0.16, 0.9, -2);
    if (this.bites >= this.limit && !secondWind()) {
      go('gameover', 'cobra');
      return true;
    }
    p.stumble = 0.5;
    p.safe = 1.4;
    p.chill = 1.6;
    G.gap = Math.max(8, G.gap - [0, 5, 9, 13][SAVE.jinn]);
    G.chain *= 0.5;
    G.combo = 1 + Math.floor(G.chain);
    this.heat = Math.max(0, this.heat - 0.3);
    this.wait += 0.9;
    const left = this.limit - this.bites;
    ui.toast(left === 1 ? 'Venom\none more bite ends the run' : `Venom\n${left} more bites end the run`, 'warn');
    return true;
  },
  resolve(k, hit) {
    if (this.st === 'open') return;
    if (hit) {
      this.guard = 0;
      return;
    }
    this.guard++;
    this.heat = Math.min([0, 0.4, 0.75, 1][SAVE.jinn], this.heat + 0.05);
    G.score += 50 * G.combo;
    comboUp(0.3);
    audio.play('foeMiss');
    if (this.guard >= this.need && k !== 'bite') this.open();
  },
  /* it has overreached itself: head low, crown within reach */
  open() {
    if (!this.on || ['open', 'die', 'leave'].includes(this.st)) return;
    /* what has gone past him goes on its way; what has not yet arrived is called off */
    for (const a of this.shots)
      if (!a.done) {
        a.off = true;
        if (a.m) a.m.visible = false;
        else this.coil.visible = this.across.visible = false;
      }
    this.set('open');
    this.guard = 0;
    this.lane = p.lane;
    p.cool = 0;
    ui.toast('It is dazed  DASH', 'relic');
    audio.play('foeOpen');
  },
  /* a blade reaches it */
  struck(at, extra) {
    /* a blade that was still in the air when it fell */
    if (!this.on || ['die', 'leave'].includes(this.st)) return;
    const wide = ['open', 'down'].includes(this.st) || this.cast > 0,
      cut = this.kit.talwar > 0,
      n = (extra ? extra * 1.6 : cut ? (wide ? 4 : 2) : wide ? 1.7 : 0.6) * (hero().dmg || 1) * (powers.on('fire') ? 1.7 : 1);
    this.hp = Math.max(0, this.hp - n);
    this.flinch = Math.max(this.flinch, wide || cut ? 1 : 0.4);
    G.score += 40 * n * G.combo;
    comboUp(0.2);
    buzz(25);
    if (cut || extra) {
      stage.shake = Math.max(stage.shake, 0.26);
      audio.play('cb_gem', 0, { vol: wide ? 1 : 0.7, rate: rand(0.92, 1.1) });
      stage.fx.burst(at.x, at.y, at.z, wide ? 22 : 12, FX.teal, 6, 0.09, 0.7, -6);
      if (wide) ui.toast('Crown hit', 'near');
    } else {
      /* a plain dagger glances off */
      audio.play('blade', 0, { rate: 0.85, vol: 0.7 });
      stage.fx.burst(at.x, at.y, at.z, 6, 0xffe0a0, 4, 0.05, 0.4, -5);
      if (!wide && !this.told) {
        this.told = true;
        ui.toast('Its scales are too hard\nwait until it is dazed', 'warn');
      }
    }
    if (this.hp <= 0) return this.die();
    const now = performance.now();
    if (n > 1.5 && now - (this.cried || 0) > 1000) {
      this.cried = now;
      this.say('cb_hurt', { vol: 0.7 });
    }
  },
  /* he goes right through it */
  wound() {
    const n = this.kit.wind ? 10 : 6.5;
    this.hp = Math.max(0, this.hp - n);
    this.flinch = 1.6;
    stage.shake = 1;
    stage.flash = 0.8;
    G.score += 400 * G.combo;
    comboUp(1);
    this.say('cb_hurt');
    audio.play('cb_gem');
    audio.play('smash');
    buzz(70);
    const c = this.crownAt(_v);
    stage.fx.burst(c.x, c.y, c.z, 34, FX.teal, 7, 0.14, 1, -5);
    debris.spray(c.x, c.y, c.z, 9, 0xe0a83e, 0, 4, -5, 0.13);
    if (this.hp <= 0) return this.die();
    this.set('reel');
  },
  dread() {},
  crownAt(v) {
    v.copy(this.head.userData.gemAt).multiplyScalar(BIG).applyQuaternion(this.head.quaternion);
    return v.multiplyScalar(this.size).add(this.root.position).addScaledVector(this.pos, this.size);
  },
  aim(v) {
    this.crownAt(v);
  },
  die() {
    if (this.st === 'die') return;
    this.clearShots();
    this.beaten = true;
    this.done = this.start;
    this.on = true;
    track.duel = false;
    this.storm = 0;
    this.set('die');
    audio.duel = false;
    audio.part();
    this.say('cb_die');
    ui.foe(null);
    const first = !beatenBefore();
    profile.tally('beaten', 'cobra');
    G.score += 2500 + 500 * this.met;
    G.gap = 100;
    G.stamina = 100;
    p.cool = 0;
    comboUp(2.5);
    coins.add(first ? PRIZE.first : PRIZE.again);
    if (first) profile.add('gem_got');
    persist();
    this.first = first;
    stage.flash = 1;
    stage.shake = 1;
    const c = this.crownAt(_v);
    stage.fx.burst(c.x, c.y, c.z, 60, FX.teal, 9, 0.16, 1.4, -5);
    ui.toast(`King Cobra defeated\n+${first ? PRIZE.first : PRIZE.again} coins${first ? ', +1 diamond' : ''}`, 'relic');
    /* the crown comes off and falls towards him */
    const f = this.fallen;
    f.visible = true;
    f.position.copy(c);
    f.userData.v = new THREE.Vector3((p.x - c.x) * 0.55, 6.5, -c.z * 0.52);
    f.userData.t = 0;
    f.userData.hit = 0;
    this.head.userData.crown.visible = false;
    this.shine.visible = false;
  },
  leave() {
    this.clearShots();
    track.duel = false;
    this.storm = 0;
    this.done = this.start;
    this.set('leave');
    audio.duel = false;
    audio.part();
    this.say('cb_hiss');
    ui.foe(null);
    ui.toast(beatenBefore() ? 'The King Cobra lets you go' : 'The King Cobra slips away\nit will be waiting next run', 'warn');
  },

  /* ---- each frame ---- */
  update(dt) {
    const playing = state === 'playing';
    stage.gloom = damp(stage.gloom || 0, this.storm, 1.1, dt);
    if (!playing && state !== 'gameover') {
      if (this.st !== 'away' && (state === 'menu' || state === 'calibrating')) this.reset();
      this.wear();
      return;
    }
    if (playing) {
      this.seek();
      this.watch(dt);
    }
    this.wear(dt);
    this.crownFalls(dt);
    if (this.discT > 0) {
      this.discT -= dt;
      const k = clamp(this.discT / 0.9, 0, 1);
      this.disc.visible = k > 0;
      this.disc.position.set(p.x, p.y + 1.25, -1.25);
      this.disc.scale.setScalar(1.05 + (1 - k) * 0.35);
      this.disc.material.uniforms.uA.value = smooth(clamp(k * 3, 0, 1)) * 0.95;
    } else this.disc.visible = false;
    if (this.st === 'away') return;
    this.t += dt;
    this.cast = Math.max(0, (this.cast || 0) - dt);
    this.flinch = Math.max(0, (this.flinch || 0) - dt * 2.4);
    if (this.st === 'far' || this.st === 'wake') this.drowse(dt, playing);
    else this.fight(dt, playing);
    if (this.st !== 'away') this.pose(dt);
    this.runShots(dt, playing);
  },
  /* does something have to begin or end here? */
  watch() {
    const s = jungleStart(G.run),
      into = G.run - s;
    if (this.st === 'away') {
      if (s < 0) {
        const next = jungleStart(G.run + 160);
        if (next >= 0 && next !== this.done && this.heard !== next + G.start) {
          /* its voice is fetched while it is still on its way */
          this.heard = next + G.start;
          audio.meet('cobra', this.tame);
        }
        return;
      }
      if (s === this.done || into > LONG - 320 || into < 24) return;
      /* this is its land: a jinn that has followed him gives up at the border */
      if (warden.on && warden.st !== 'leave' && !warden.shots.length && warden.st !== 'enter') warden.end(false);
      if (warden.st !== 'away') return;
      if (this.tame) return this.sleep();
      if (p.dash > 0 || p.fly > 0 || track.ride || track.zone || forks.cur || riddle.now) return;
      this.begin();
    } else if ((this.st === 'far' || this.st === 'wake') && (s < 0 || into > LONG - 170)) {
      this.done = s < 0 ? this.done : s;
      this.set('leave');
      this.gone = true;
      if (!this.on) track.duel = false;
      ui.foe(null);
      audio.part();
    } else if (this.on && !['leave', 'die'].includes(this.st) && (s < 0 || into > LONG - 130 || this.dur > 85) && !this.shots.length)
      this.leave();
  },
  drowse(dt, playing) {
    const g = this.goal,
      t = U.uTime.value;
    if (this.st === 'far') {
      if (playing) {
        if (G.sprinting) this.hear(18 * dt);
        if ((this.calm -= dt) < 0) this.noise = Math.max(0, this.noise - 9 * dt);
        if (this.noise < 30) this.warned = false;
      }
      const k = smooth(clamp(this.noise / 90, 0, 1));
      g.set(
        (this.side * (3.4 - 1.6 * k)) / FAR + Math.sin(t * 0.23) * 0.3,
        (4.3 + 0.9 * k) * (stage.camera.aspect < 0.8 ? 1 : 0.7) + Math.sin(t * 0.55) * 0.14,
        FARZ / FAR
      );
      this.spring(g, 1.6, dt);
      this.base.set((this.side * 8) / FAR, 0, this.pos.z - 2.6);
      this.look = damp(this.look, lerp(this.side * -1.2 + Math.sin(t * 0.19) * 0.5, 0, k), 2.2, dt);
      this.hood = damp(this.hood, k * 0.9, 3, dt);
      this.jaw = damp(this.jaw, this.noise > 55 ? 0.25 + 0.15 * Math.sin(t * 3) : 0.02, 4, dt);
      this.awake = damp(this.awake || 0, clamp(this.noise / 40, 0.12, 1), 5, dt);
      this.seen += dt;
      if (SAVE.jinn) ui.foe(this);
      return;
    }
    /* wake: it comes through the trees, and is as large as it is when it gets here */
    ui.foe(this);
    const k = smooth(clamp(this.t / 1.7, 0, 1));
    this.size = lerp(FAR, 1, k);
    this.awake = 1;
    this.pos.set(lerp((this.side * 1.8) / FAR, this.side * 1.4, k), lerp(5.2, 5.3, k), lerp(FARZ, -14.5, k ** 0.8) / this.size);
    this.base.set(lerp((this.side * 8) / FAR, this.side * 6.2, k), 0, this.pos.z - 2.6);
    this.vel.set(0, 0, 0);
    this.look = damp(this.look, 0, 6, dt);
    this.hood = damp(this.hood, 1, 5, dt);
    this.jaw = damp(this.jaw, 0.7, 5, dt);
    if (Math.random() < dt * 40) this.splash(this.side * 8, this.pos.z * this.size, 1);
    stage.shake = Math.max(stage.shake, 0.25 * k);
    if (this.t > 1.7 && playing) {
      this.size = 1;
      this.begin(true);
    }
  },
  spring(g, w, dt) {
    const v = this.vel,
      P = this.pos;
    for (const k of ['x', 'y', 'z']) {
      v[k] += ((g[k] - P[k]) * w * w - 2 * w * v[k]) * dt;
      P[k] += v[k] * dt;
    }
  },
  fight(dt, playing) {
    const g = this.goal,
      T = this.t,
      t = U.uTime.value,
      tall = stage.camera.aspect < 0.8,
      rest = tall ? 2 : 3.1,
      /* on a wide screen there is less room above the road */
      high = tall ? 1 : 0.8;
    let w = 3.2,
      jaw = 0.06,
      hood = 0.8,
      bz = -17,
      look = clamp(Math.atan2(p.x - this.pos.x, -this.pos.z + 3), -0.7, 0.7);
    this.awake = 1;
    if (this.kit.wind && p.cool > 0 && this.st !== 'die' && this.st !== 'leave') p.cool = Math.max(0, p.cool - dt * 2);
    if (!playing && !['leave', 'die'].includes(this.st)) {
      /* he lies there; it looks down at him */
      g.set(p.x + this.side * 1.2, 3.4, -6);
      w = 1.6;
      jaw = 0.25;
      hood = 1;
      bz = -10;
    } else
      switch (this.st) {
        case 'enter': {
          g.set(this.side * 1.3, 6.1 * high, -13);
          w = 2.7;
          hood = smooth(clamp((T - 0.5) / 0.7, 0, 1));
          jaw = T > 0.75 && T < 2.3 ? 1 : 0.1;
          if (T > 0.65 && !this.roared) {
            this.roared = true;
            this.say('cb_rise');
            stage.shake = 0.8;
          }
          if (T > 0.8 && T < 2) stage.shake = Math.max(stage.shake, 0.32);
          if (T > 2.5) this.set('stalk');
          break;
        }
        case 'stalk': {
          g.set(this.side * rest + Math.sin(t * 0.8) * 0.7, 4.3 * high + Math.sin(t * 1.25) * 0.4, -13.2 + Math.sin(t * 0.6) * 1.1);
          this.dur += dt;
          this.wait -= dt;
          if (this.cast > 0) jaw = 0.9;
          if (!this.raged && this.hp < this.hpMax * 0.5 && !this.shots.length) {
            this.raged = true;
            this.set('rage');
            break;
          }
          /* whoever keeps getting hit still gets an opening */
          if (this.hits >= 2 && !this.shots.length) {
            this.hits = 0;
            this.open();
            break;
          }
          if (this.wait <= 0 && playing) {
            if (this.attack(this.choose()))
              this.wait =
                lerp(2.9, 1.9, clamp(this.heat + (G.level + tune.lift) * 0.01, 0, 1)) *
                [1, 1.16, 0.96, 0.78][SAVE.jinn] *
                (1 - 0.08 * this.lack) *
                (this.raged ? 0.88 : 1);
            else this.wait = 0.18;
          }
          break;
        }
        case 'rage':
          g.set(this.side * 0.9, 6.6 * high, -13.5);
          w = 3;
          hood = 1;
          jaw = T > 0.4 && T < 1.7 ? 1 : 0.1;
          if (T > 0.35 && !this.storm) {
            this.storm = 1;
            this.say('cb_rise', { rate: 1.08 });
            audio.play('thunder');
            stage.flash = 1;
            stage.shake = 0.9;
            this.heat = Math.min(1, this.heat + 0.2);
          }
          if (T > 1.9) {
            this.set('stalk');
            this.wait = 0.5;
          }
          break;
        case 'strike': {
          const a = this.shots.find((o) => o.k === 'bite');
          if (!a) {
            this.set('stalk');
            break;
          }
          hood = 1;
          if (a.eta > 0.36) {
            /* it draws back, and further back the closer the blow is */
            const k = smooth(clamp(1 - (a.eta - 0.36) / Math.max(0.3, a.T - 0.36), 0, 1));
            g.set(lerp(this.pos.x, a.x, 0.7), (4.4 + k * 1.5) * high, -13.6 - k * 2.2);
            w = 5;
            jaw = 0.25 + k * 0.75;
            this.from = null;
          } else {
            if (!this.from) {
              this.from = this.pos.clone();
              this.say('cb_strike');
            }
            const u = clamp(1 - a.eta / 0.36, 0, 1),
              k = u ** 1.6;
            this.pos.set(
              lerp(this.from.x, a.x, smooth(u)),
              lerp(this.from.y, 1.05, k) + Math.sin(u * Math.PI) * 0.35,
              lerp(this.from.z, -1.0, k)
            );
            this.vel.set(0, 0, 0);
            w = 0;
            jaw = 1 - 0.95 * smooth(clamp((u - 0.86) / 0.14, 0, 1));
            look *= 0.4;
          }
          break;
        }
        case 'down': {
          /* the blow has gone past him: for a moment the crown lies beside the road */
          g.set(this.downX, 0.95, -3.1 - T * 1.6);
          w = 9;
          hood = 0.5;
          jaw = 0.05;
          if (T > 0.95) {
            if (this.raged && this.again && this.attack('bite', 0.98)) this.again = false;
            else {
              this.set('stalk');
              if (this.guard >= this.need) this.open();
            }
          }
          break;
        }
        case 'open': {
          if (p.dash <= 0) this.lane = T > 0.4 ? p.lane : this.lane;
          const near = Math.abs(this.pos.x - p.x) < 2.8;
          g.set((this.lane - 1) * LANE + Math.sin(t * 2.6) * 0.35, 1.45 + Math.sin(t * 3.1) * 0.18, p.dash > 0 && near ? 3 : -7.6);
          w = p.dash > 0 ? 8 : 3.6;
          hood = 0.25;
          jaw = 0.4 + Math.sin(t * 5) * 0.12;
          bz = -13;
          if (p.dash > 0 && this.pos.z > -2.4 && near) {
            this.wound();
            break;
          }
          if (T > (hoard.opened(2) ? 6.6 : 5.6)) {
            this.set('stalk');
            this.wait = 0.9;
            this.say('cb_hiss', { vol: 0.7 });
            ui.toast('It shakes it off', 'warn');
          }
          break;
        }
        case 'reel':
          g.set(this.side * (rest + 1.2) + Math.sin(T * 19) * 0.7 * Math.max(0, 1 - T), 5.2, -15.5);
          w = 4;
          jaw = 0.85 * Math.max(0, 1 - T * 0.8);
          if (T > 1.5) {
            this.set('stalk');
            this.wait = 0.6;
          }
          break;
        case 'die':
          hood = Math.max(0, 1 - T * 0.8);
          jaw = T < 1.6 ? 1 : 0.5;
          bz = -14;
          if (T < 0.9) {
            g.set(this.side * 0.8 + Math.sin(T * 26) * 0.9, 6.4, -12.5);
            w = 5;
          } else {
            g.set(this.side * 8.6, -3.4, -11);
            w = 2.5;
            look = this.side * 0.9;
            if (!this.sunk && this.pos.y < 0.6) {
              this.sunk = true;
              this.splash(this.pos.x, this.pos.z, 70);
              stage.shake = 1;
              audio.play('cb_slam', 0, { at: [this.pos.x, this.pos.z] });
            }
          }
          if (T > 2.5 && !this.paid) {
            this.paid = true;
            if (!hoard.artefact(JUNGLE)) ui.toast('The crown is yours', 'relic');
          }
          if (T > 3.4) this.end();
          break;
        case 'leave':
          g.set(this.side * 13, -5, -34);
          w = 1.4;
          hood = 0.2;
          if (T > 2.6) this.end();
          break;
      }
    if (w) this.spring(g, w, dt);
    this.base.x = damp(this.base.x, this.side * 6.3, 3, dt);
    this.base.z = damp(this.base.z, bz, 2.4, dt);
    this.look = damp(this.look || 0, look, 7, dt);
    this.hood = damp(this.hood, hood, 7, dt);
    this.jaw = damp(this.jaw, Math.max(jaw, this.flinch > 0.6 ? 0.7 : 0), 16, dt);
    if (this.on && this.st !== 'die' && this.st !== 'leave') ui.foe(this);
  },
  end() {
    this.on = false;
    this.sunk = this.paid = this.gone = false;
    this.size = 1;
    this.set('away');
    this.root.visible = false;
    this.head.userData.crown.visible = true;
    this.shine.visible = true;
    this.clearShots();
  },
  /* puts the head where it is and lays the body behind it */
  pose(dt) {
    const H = this.pos,
      B = this.base,
      S = this.size,
      t = U.uTime.value,
      h = this.head,
      D = h.userData,
      hit = this.flinch;
    this.root.scale.setScalar(S);
    const down = clamp(Math.atan2(H.y * S - 1.3, Math.max(2, -H.z * S)), -0.2, 0.75),
      reach = clamp((H.z - B.z - 4.2) / 7, 0, 1);
    h.position.copy(H);
    h.rotation.set(
      (this.st === 'far' ? 0.1 : down) -
        this.jaw * 0.3 +
        (this.st === 'strike' && this.from ? 0.1 : 0) +
        Math.sin(t * 1.1) * 0.03 -
        hit * 0.3 * Math.sin(t * 40) * 0.5,
      this.look + hit * 0.16 * Math.sin(t * 34),
      clamp(-this.vel.x * 0.05, -0.4, 0.4) + Math.sin(t * 0.7) * 0.05 + (this.st === 'open' ? Math.sin(t * 2.6) * 0.22 : 0)
    );
    D.jaw.rotation.x = this.jaw * 0.86;
    /* the tongue flicks out, mostly with the mouth shut */
    const f = this.jaw > 0.5 ? 0.55 + 0.25 * Math.sin(t * 9) : Math.max(0, Math.sin(t * 1.7)) ** 6 * (0.8 + 0.2 * Math.sin(t * 46));
    D.tongue.scale.set(1, 1, Math.max(0.02, f * 1.15));
    D.tongue.rotation.x = Math.sin(t * 17) * 0.1 * f + this.jaw * 0.32;
    for (const e of D.eyes) e.scale.y = lerp(0.2, 1, clamp(this.awake || 0, 0, 1)) * (Math.sin(t * 0.9) > 0.994 ? 0.1 : 1);
    this.shine.material.opacity =
      (this.st === 'open' || this.st === 'down' ? 0.42 + 0.14 * Math.sin(t * 12) : 0.26 + 0.08 * Math.sin(t * 3)) *
      (this.st === 'far' ? 1.5 : 1);
    this.shine.scale.setScalar(this.st === 'open' ? 1.12 : this.st === 'far' ? 1.5 : 0.9);
    /* the line of the body, head first */
    _q.setFromEuler(_e.copy(h.rotation));
    _f.set(0, 0, 1).applyQuaternion(_q);
    _u.set(0, 1, 0).applyQuaternion(_q);
    const L = line,
      R = clamp(H.y / 4, 0.25, 1.4);
    set(L[0], H.x - _f.x * 0.3, H.y - 0.02 - _f.y * 0.3, H.z - _f.z * 0.3, _u.x, _u.y, _u.z);
    set(L[1], H.x - _f.x * 1.3, H.y - 0.14 - _f.y * 1.1, H.z - _f.z * 1.3, _u.x, _u.y, _u.z);
    const px = (a, b, k) => lerp(a, b, k);
    /* reared: straight down behind the head. Striking: a long bow from the base to where the head has gone */
    set(
      L[2],
      px(px(H.x, B.x, 0.08), px(B.x, H.x, 0.82), reach),
      px(H.y - 0.95 * R, Math.max(H.y + 0.5, 1.6), reach),
      px(H.z - 1.85, px(B.z, H.z, 0.72), reach),
      0,
      px(0.5, 1, reach),
      px(-1, -0.15, reach)
    );
    set(
      L[3],
      px(px(H.x, B.x, 0.24), px(B.x, H.x, 0.5), reach),
      px(H.y * 0.5 + 0.15, Math.max(2.6, H.y * 0.6 + 1.9), reach),
      px(H.z - 2.05, px(B.z, H.z, 0.42), reach),
      0,
      px(0.15, 1, reach),
      px(-1, -0.4, reach)
    );
    set(
      L[4],
      px(px(H.x, B.x, 0.62), px(B.x, H.x, 0.14), reach),
      px(H.y * 0.14, 1.7, reach),
      px(H.z - 2.5, B.z + 0.4, reach),
      0,
      px(0.55, 0.5, reach),
      -1
    );
    set(L[5], B.x, -0.55, Math.min(H.z - 3.6, B.z - 1.2), 0, 1, -0.45);
    /* from here on it lies in the water beside the road and swims: every place on it goes the way the head went */
    for (let i = 6; i < L.length; i++) {
      const z = L[5][2] - (i - 5) * 4.3,
        s = G.dist - z * S,
        k = smooth((i - 5) / 2),
        o = this.side / S;
      set(
        L[i],
        lerp(B.x, o * (7.6 + (S > 1 ? 9 : 0)) + Math.sin(s * 0.17) * 1.5 + this.side * (i - 6) * 0.35, k),
        -0.95 / S + (Math.sin(s * 0.26 + i * 0.2) * 0.5 + 0.35) * 1.5 * (S > 1 ? 1.5 : 1),
        z,
        0,
        1,
        0
      );
    }
    this.hide.shape(L, this.hood, 0, BIG);
    /* water runs off it, and is thrown up where the body goes in */
    if (S === 1 && dt && Math.random() < dt * 26) {
      stage.fx.add(H.x + rand(-0.7, 0.7), H.y - 0.4, H.z + rand(-0.4, 1), 0, -1, 2, 0.045, 0.9, FX.water, -11, 0.7, 0.2);
      stage.fx.add(B.x + rand(-1.4, 1.4), -0.3, B.z + rand(-1, 1), rand(-2, 2), rand(1.5, 4), 3, 0.2, 0.7, FX.water, -9, 0.55, 1.8);
    }
  },
  runShots(dt, playing) {
    if (!this.shots.length) return;
    const v = G.speed,
      t = U.uTime.value;
    this.shots = this.shots.filter((a) => {
      if (a.off) return false;
      a.eta -= dt;
      const z = G.dist - a.s,
        q = clamp(1 - Math.max(0, a.eta) / a.T, 0, 1);
      if (!playing) {
        if (a.m) a.m.visible = false;
        if (a.k === 'low' || a.k === 'high') this.coil.visible = this.across.visible = false;
        return false;
      }
      if (a.k === 'bite') {
        /* the mark comes to him with the road */
        const D = a.m.userData;
        a.m.position.set(a.x, 0, Math.min(z, 0.2));
        D.fill.scale.z = 0.3 + q * 0.9;
        D.fill.material.opacity = 0.2 + q * 0.55;
        D.ring.scale.setScalar(lerp(1.9, 1.05, q) + Math.sin(t * 22) * 0.05);
        D.arrows.material.opacity = 0.35 + 0.6 * Math.abs(Math.sin(t * 9));
        if (a.eta > 0) return true;
        a.m.visible = false;
        const hit = Math.abs(p.x - a.x) < 1.15;
        stage.shake = Math.max(stage.shake, 0.5);
        stage.fx.burst(a.x, 0.2, -1.2, 18, 0xcfc8b0, 5, 0.22, 0.7, -8);
        debris.spray(a.x, 0.3, -1.4, 6, 0x8f8a74, 0, 4, 2, 0.35);
        if (this.st === 'strike') {
          this.downX = a.x;
          this.again = this.raged && Math.random() < 0.6;
          this.set('down');
        }
        this.resolve('bite', hit && this.hurt());
        return false;
      }
      if (a.k === 'low' || a.k === 'high') {
        this.throwCoil(a, z, dt);
        if (!a.done && z > -0.4) {
          a.done = true;
          const hit = a.k === 'low' ? p.y < 0.56 : p.y + (p.slide > 0 ? 0.72 : 1.62) > 1.3;
          this.resolve(a.k, hit && this.hurt());
        }
        if (z > 9) {
          this.coil.visible = this.across.visible = false;
          return false;
        }
        return this.coil.visible;
      }
      /* venom */
      const D = a.m.userData;
      if (a.air < 1) {
        if (!a.air) this.mouth(_v).toArray((a.o = []));
        a.air = Math.min(1, a.air + dt / a.fly);
        const u = a.air;
        D.a.visible = true;
        D.b.visible = D.c.visible = false;
        a.m.position.set(0, 0, 0);
        D.a.position.set(lerp(a.o[0], a.x, u), lerp(a.o[1], 0.2, u) + Math.sin(u * Math.PI) * 2.2, lerp(a.o[2], z, u));
        D.a.scale.set(1, 1, 1.5);
        if (Math.random() < dt * 60)
          stage.fx.add(D.a.position.x, D.a.position.y, D.a.position.z, 0, 0, 0, 0.1, 0.4, FX.venom, -3, 0.8, 0.5);
        if (a.air >= 1) {
          stage.fx.burst(a.x, 0.2, z, 20, FX.venom, 4.5, 0.14, 0.8, -9);
          D.a.visible = false;
          D.b.visible = D.c.visible = true;
        }
      } else {
        a.m.position.set(a.x, 0, z);
        D.b.scale.setScalar(1 + 0.05 * Math.sin(t * 7));
        D.c.material.opacity = 0.4 + 0.2 * Math.sin(t * 6);
        if (Math.random() < dt * 9) stage.fx.add(a.x + rand(-0.8, 0.8), 0.1, z + rand(-1, 1), 0, 1.4, 0, 0.12, 0.7, FX.venom, 0, 0.6, 1.2);
      }
      if (!a.done && z > -0.5) {
        a.done = true;
        const hit = Math.abs(p.x - a.x) < 1.1 && p.y < 0.45,
          got = hit && this.hurt();
        if (a.first || got) this.resolve('spit', got);
      }
      if (z > 9) {
        a.m.visible = false;
        return false;
      }
      return a.m.visible;
    });
  },
  mouth(v) {
    return v
      .set(0, -0.25, 1.4 * BIG)
      .applyQuaternion(this.head.quaternion)
      .add(this.pos);
  },
  /* a length of its body across the road: the tail to jump over, or a bow of it to slide under */
  throwCoil(a, z, dt) {
    const low = a.k === 'low',
      /* it is there, and lies still, well before he is */
      k = clamp((a.T - 0.3 - Math.max(a.eta, 0.95)) / Math.max(0.35, a.T - 1.25), 0, 1),
      up = smooth(k),
      over = up + Math.sin(k * Math.PI) * 0.18,
      s = a.side,
      L = (this.coilLine ||= Array.from({ length: 9 }, () => [0, 0, 0, 0, 1, 0])),
      t = U.uTime.value,
      w = Math.sin(t * 5) * 0.04;
    a.slide = (a.slide || 0) + dt * (low ? 1.2 : 3);
    const y = low ? lerp(3.4, 0.36, up) : lerp(-2.6, 2.02, over),
      reach = low ? lerp(-0.4, 1, up) : 1; // the tail comes over from one side
    for (let i = 0; i < 9; i++) {
      const u = i / 8,
        x = s * lerp(12, -11.5 * reach, u),
        ax = Math.abs(x),
        side = smooth(clamp((ax - 4.9) / 4.6, 0, 1));
      set(
        L[i],
        x,
        lerp(y + w * Math.sin(u * 9), -1.7, side) + (low ? 0 : -0.12 * (x / 4) ** 2 * (1 - side)),
        z + Math.sin(u * 6 + a.s) * 0.35 * (low ? 1 : 0.5),
        0,
        1,
        0
      );
    }
    this.loop.shape(L, 0, a.slide * s, low ? 0.46 : 0.76);
    const m = this.across;
    m.position.set(0, 0, z);
    m.material.opacity = (0.25 + 0.3 * Math.abs(Math.sin(t * 8))) * clamp(-z / 6, 0, 1);
    m.material.color.setHex(low ? 0xff5a24 : 0xffc04a);
    if (!a.down && k > 0.92) {
      a.down = 1;
      audio.play('cb_slam', 0, { at: [0, z], still: 1, close: 1, vol: low ? 1 : 0.7 });
      stage.shake = Math.max(stage.shake, 0.4);
      if (low) for (let i = -3; i < 4; i++) stage.fx.burst(i * 1.2, 0.2, z, 4, 0xcfc8b0, 3, 0.24, 0.7, -6);
      this.splash(s * 7, z, 16);
      this.splash(-s * 7, z, 16);
    }
  },
  /* what he carries of it: the talwar in his hand */
  wear() {
    const w = this.sword;
    if (!w) return;
    const hold = this.kit.talwar > 0 && state !== 'menu' && (this.on || jungleStart(G.run) >= 0 || beforeJungle(G.run));
    w.visible = hold;
    if (hold && !w.parent && stage.nomad) stage.nomad.grip(w);
  },
  crownFalls(dt) {
    const f = this.fallen;
    if (!f.visible) return;
    const U_ = f.userData;
    U_.t += dt;
    if (U_.t < 2.1) {
      U_.v.y -= 13 * dt;
      f.position.addScaledVector(U_.v, dt);
      f.rotation.x += dt * 5;
      f.rotation.z += dt * 3;
      if (f.position.y < 0.5) {
        f.position.y = 0.5;
        U_.v.y = Math.abs(U_.v.y) * 0.45;
        U_.v.multiplyScalar(0.8);
        if (!U_.hit++) audio.play('cb_crown');
      }
    } else {
      /* and into his hands */
      const k = clamp((U_.t - 2.1) / 0.7, 0, 1);
      f.position.lerp(_v.set(p.x, p.y + 2.5 - k * 1.2, -0.4), 1 - Math.exp(-7 * dt));
      f.rotation.x = damp(f.rotation.x % 6.283, 0, 6, dt);
      f.rotation.z = damp(f.rotation.z % 6.283, 0, 6, dt);
      f.rotation.y += dt * 3;
      f.scale.setScalar(Math.max(0.01, 0.8 * (1 - k * k)));
      if (k >= 1) {
        f.visible = false;
        f.scale.setScalar(1);
        stage.fx.burst(p.x, p.y + 1.4, 0, 30, FX.gold, 4, 0.09, 0.9, -1);
      }
    }
    if (Math.random() < dt * 30)
      stage.fx.add(
        f.position.x + rand(-0.6, 0.6),
        f.position.y + rand(-0.2, 0.4),
        f.position.z,
        0,
        0.6,
        0,
        0.06,
        0.6,
        pick([FX.gold, FX.teal]),
        0,
        0.9,
        0.3
      );
  }
};
