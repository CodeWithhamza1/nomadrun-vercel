import * as THREE from 'three';
import { weld } from '../render/weld.js';
import { audio } from '../audio/audio.js';
import { LANE, SETTLE } from '../core/constants.js';
import { clamp, lerp, rand, seeded, smooth } from '../core/helpers.js';
import { BIOMES } from '../data/biomes.js';
import { GEO, OBMAT } from './obstacles.js';
import { M4, cone, cyl, merge, part, rock } from '../render/geometry.js';
import { BEND_GLSL, stdMat } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';
import { bend } from '../world/path.js';
import { cat } from '../world/titans/cat.js';
import { eagle } from '../world/titans/eagle.js';

/* What the five outer realms are known for, built like the machines in traps.js: a clear sign from far away, everything decided
   SETTLE seconds before arrival, and always one clean answer.

   avalanche  snow comes down the slope and buries two lanes         bolt    lightning strikes a marked lane and stays in it
   gale       not a hit: wind that shoves him sideways (rules.js)    swoop   a young roc flies at him down one lane: duck or leave
   darts      a hail of darts across the whole road: slide           timber  bamboo falls across: low to jump, or high to slide
   pounce     a panther leaps over the road: slide                   flood   water rises; only the marked slabs stay dry */
const geo = (k, f) => GEO[k] || (GEO[k] = weld(f()));
const mats = {};
const mat = (k, f) => mats[k] || (mats[k] = f());
const here = (o, z) => ({ at: [o.x, z] });
const SNOW = 0xf2f8ff,
  ICE = 0xa8d4ff,
  SPARK = 0x9fdcff,
  FOAM = 0xe2fbf4;
/* one sign for all of them: a band on the road where it will happen */
const band = (sub, k, w, d, col, a = 0.45) => {
  const m = sub(
    geo('band' + k, () => new THREE.PlaneGeometry(w, d).applyMatrix4(M4(0, 0.06, 0, -Math.PI / 2))),
    mat('band' + k, () => OBMAT.soft(col, a, true, null)),
    0
  );
  m.renderOrder = 3;
  return m;
};
/* lightning: a crooked line of light, thick below; drawn twice at a right angle */
export const boltShape = (seed, h) => {
  const q = seeded(seed),
    a = [];
  for (const turn of [0, 1.57]) {
    let x = 0;
    for (let i = 0; i < 9; i++) {
      const y0 = (i / 9) * h,
        y1 = ((i + 1) / 9) * h,
        nx = (q() - 0.5) * 1.5 * (1 - i / 12),
        w = 0.17 - i * 0.008,
        g = new THREE.BufferGeometry();
      g.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([x - w, y0, 0, x + w, y0, 0, nx + w, y1, 0, x - w, y0, 0, nx + w, y1, 0, nx - w, y1, 0], 3)
      );
      g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(18), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
      a.push(part(g, 0xffffff, M4(0, 0, 0, 0, turn), 1));
      x = nx;
    }
  }
  return merge(a);
};
const wind = () =>
  mat(
    'gale',
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { ...bend, uTime: U.uTime, uA: { value: 0 }, uDir: { value: 1 } },
        vertexShader: `${BEND_GLSL} uniform float uTime,uDir; attribute float aP; varying vec2 vU; void main(){ vU=uv; vec3 q=position; q.x=mod(q.x+uTime*uDir*(20.0+aP*9.0)+aP*40.0,26.0)-13.0; gl_Position=projectionMatrix*bendView(modelViewMatrix*vec4(q.x+position.x*0.0+(uv.x-0.5)*4.6,q.y+sin(uTime*2.0+aP*30.0+uv.x*3.0)*0.14,q.z,1.0)); }`,
        fragmentShader: `uniform float uA; varying vec2 vU; void main(){ float a=sin(vU.x*3.14159)*smoothstep(0.0,0.5,vU.y)*smoothstep(1.0,0.5,vU.y); gl_FragColor=vec4(vec3(1.0,0.92,0.84)*a*uA,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`
      })
  );
const flood = () =>
  mat(
    'flood',
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          ...bend,
          uTime: U.uTime,
          uNoise: U.uNoise,
          uTopC: U.uTopC,
          uHazeC: U.uHazeC,
          uSunC: U.uSunC,
          uFogD: U.uFogD,
          uDim: U.uDim
        },
        /* aE: distance to the nearest dry edge */
        vertexShader: `${BEND_GLSL} attribute float aE; varying vec2 vP; varying float vE,vD; void main(){ vP=position.xz; vE=aE; vec4 mv=bendView(modelViewMatrix*vec4(position,1.0)); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `uniform sampler2D uNoise; uniform vec3 uTopC,uHazeC,uSunC; uniform float uTime,uFogD,uDim; varying vec2 vP; varying float vE,vD;
        void main(){ float a=texture2D(uNoise,vP*0.09+vec2(uTime*0.05,uTime*0.11)).r, b=texture2D(uNoise,vP*0.27-vec2(uTime*0.13,uTime*0.05)).g;
          float foam=smoothstep(0.62,0.1,vE+(a-0.5)*0.7)*0.85+smoothstep(0.66,0.8,a*0.5+b*0.5)*0.5;
          float gl=smoothstep(0.6,0.95,b*0.6+a*0.5);
          vec3 c=mix(vec3(0.02,0.17,0.17),uHazeC*0.55+uTopC*0.2,0.25+0.4*a)+uSunC*gl*0.16; c=mix(c,vec3(0.86,0.98,0.94),clamp(foam,0.0,1.0))*uDim;
          float f=1.0-exp(-uFogD*uFogD*vD*vD); gl_FragColor=vec4(mix(c,uHazeC,f),0.9);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
      })
  );

export const REALM_TRAPS = {
  avalanche: {
    hit: [1.2, 0, 9],
    hw: 2.3,
    build(g, sub) {
      /* a front of snow that rolls over itself, and the mass behind it */
      const D = g.userData;
      D.roll = sub(
        geo('snowroll', () => {
          const q = seeded(77);
          return merge(
            Array.from({ length: 22 }, (_, i) => {
              const t = i * 2.4,
                r = 0.5 + q() * 0.55;
              return part(
                rock(0.55 + q() * 0.4, 0.2, 3001 + i, 0),
                i % 6 ? SNOW : ICE,
                M4(Math.cos(t) * r, Math.sin(t) * r, (q() - 0.5) * 2.3, q() * 3, q() * 3)
              );
            })
          );
        }),
        mat('snow', () => stdMat('v_snow', { base: 0xe8eef4, ao: 0, mark: 0xff7a2a })),
        1.05
      );
      D.mass = sub(
        geo('snowmass', () => {
          const q = seeded(78);
          return merge([
            ...Array.from({ length: 16 }, (_, i) =>
              part(
                rock(0.8 + q() * 0.5, 0.2, 3030 + i, 1),
                i % 7 ? SNOW : 0xcfe2f4,
                M4((i % 4) * 1.02 - 1.1, 0.35 + q() * 1, (Math.floor(i / 4) - 1.5) * 0.72, q() * 3, q() * 3, 0, 1, 0.8, 1)
              )
            ),
            part(cone(0.12, 2.6, 5), 0x3c4a3a, M4(0.6, 1.5, 0.2, 0, 0, -1.1)),
            part(cone(0.1, 1.9, 5), 0x3c4a3a, M4(-0.7, 1.3, 0.5, 0.4, 0, 0.8))
          ]);
        }),
        mat('snow'),
        0
      );
      D.roll.castShadow = D.mass.castShadow = true;
      D.band = band(sub, 'snow', 4.7, 2.4, 0xff7a3a);
    },
    reset(o) {
      o.dir = o.lane === 0 ? -1 : 1;
      o.x = o.dir * 12;
      o.a = 0;
    },
    move(o, dt, z, eta, D) {
      const shut = (o.dir * LANE) / 2,
        from = o.dir * 13,
        run = Math.abs(from - shut);
      if (!o.heard && eta < SETTLE + 2.1 && z < 0) {
        o.heard = 1;
        audio.play('avalanche', 0, { at: [o.dir * 8, z] });
      }
      if (!o.go && eta < SETTLE + 1) o.go = 1;
      if (o.go && !o.down) {
        o.w += 32 * dt;
        o.a = Math.min(run, o.a + o.w * dt);
        if (o.a >= run) {
          o.down = true;
          audio.play('thud', 0, { ...here(o, z), rate: 0.7 });
          stage.shake = Math.max(stage.shake, 0.5);
          for (let i = 0; i < 5; i++) stage.fx.burst(shut - o.dir * (2.3 - i * 0.9), 0.5, z, 7, SNOW, 4.2, 0.42, 1.1, -2);
        }
        if (z > -75)
          for (let i = 0; i < 2; i++)
            if (Math.random() < dt * 70)
              stage.fx.add(
                o.x + rand(-2.4, 2.4),
                rand(0.2, 2.6),
                z + rand(-1.4, 1.4),
                -o.dir * rand(1, 5),
                rand(0.5, 2.6),
                0,
                rand(0.3, 0.7),
                0.9,
                SNOW,
                -1,
                0.5,
                2.4
              );
      }
      o.x = from - o.dir * o.a;
      const on = o.a / run,
        slope = o.dir * (o.x * o.dir - 2.4);
      D.roll.rotation.z = -o.dir * o.a * 0.9 * (o.down ? 0 : 1) + (o.down ? (D.roll.userData.end ??= 0) : 0);
      D.roll.position.set(-o.dir * 1.5, 1.05 + Math.max(0, Math.abs(slope) - 2.3) * 0.32, 0);
      D.mass.position.set(o.dir * 0.4, Math.max(0, Math.abs(slope) - 2.3) * 0.36, 0);
      const k = smooth(clamp(on * 2.4 + 0.1, 0, 1));
      D.mass.scale.set(k, k * (o.down ? 0.92 : 1), k);
      D.roll.scale.setScalar(0.55 + 0.45 * k);
      D.band.position.x = shut - o.x;
      D.band.visible = eta > -0.1;
      return 0;
    }
  },

  bolt: {
    hit: [0.75, 0, 9],
    hw: 0.95,
    build(g, sub) {
      const D = g.userData,
        light = mat('boltlight', () => OBMAT.soft(0xbfe6ff, 1, true, null));
      D.ring = sub(
        GEO.ring,
        mat('boltring', () => OBMAT.soft(SPARK, 0.95, true, null)),
        0.02
      );
      D.ring.renderOrder = 4;
      D.scorch = sub(
        geo('scorch', () => new THREE.CircleGeometry(1.15, 26).applyMatrix4(M4(0, 0.05, 0, -Math.PI / 2, 0, 0, 1, 1, 1.25))),
        mat('scorch', () => OBMAT.soft(0x120c18, 0.8, false)),
        0
      );
      D.scorch.renderOrder = 2;
      D.big = [0, 1].map((i) =>
        sub(
          geo('bolt' + i + 'big', () => boltShape(501 + i, 30)),
          light,
          0
        )
      );
      D.arcs = [0, 1, 2].map((i) =>
        sub(
          geo('arc' + i, () =>
            boltShape(511 + i, 2.3).applyMatrix4(M4((i - 1) * 0.55, 0, (i % 2) * 0.5 - 0.25, 0, i, (i - 1) * 0.35, 0.55, 1, 0.55))
          ),
          light,
          0
        )
      );
      for (const m of [...D.big, ...D.arcs]) m.renderOrder = 6;
    },
    reset(o) {
      o.live = false;
    },
    move(o, dt, z, eta, D) {
      const t = o.t;
      if (!o.go && eta < SETTLE * 0.62) {
        o.go = 1;
        o.live = true;
        o.at = t;
        if (z < 4) {
          audio.play('zap', 0, here(o, z));
          audio.play('lightning', 0, here(o, z));
        }
        stage.flash = Math.max(stage.flash, 0.55);
        stage.shake = Math.max(stage.shake, 0.32);
        stage.fx.burst(o.x, 0.2, z, 22, 0xd8f0ff, 7, 0.1, 0.6, -8);
      }
      const age = o.go ? t - o.at : -1,
        near = clamp(1 - (eta - SETTLE * 0.62) / 2.6, 0, 1);
      D.ring.visible = eta > -0.4;
      D.ring.scale.setScalar(o.go ? 1.05 : lerp(1.9, 1.05, near) + Math.sin(t * 20) * 0.05);
      D.scorch.visible = !!o.go;
      D.big.forEach((m, i) => (m.visible = age >= 0 && age < 0.34 && Math.floor(t * 26) % 2 === i));
      /* before it strikes small sparks climb out of the ground there; afterwards the charge runs about on it */
      D.arcs.forEach((m, i) => {
        m.visible = (o.go || Math.random() < near * 0.5) && Math.random() < 0.62;
        m.rotation.y = Math.floor(t * 18 + i * 3) * 1.9;
        m.scale.y = o.go ? 0.7 + Math.random() * 0.5 : 0.25 + near * 0.35;
      });
      if (z > -70 && Math.random() < dt * (o.go ? 26 : 9 * near))
        stage.fx.add(o.x + rand(-0.8, 0.8), 0.1, z + rand(-0.8, 0.8), 0, rand(1, 4), 0, 0.06, 0.5, SPARK, 0, 0.9, 0.4);
      return 0;
    }
  },

  /* a stretch of `hd` metres to each side of its middle. What the wind does to him stands in rules.js */
  gale: {
    hit: [0, 0, 0],
    hw: 0,
    build(g, sub) {
      const D = g.userData;
      D.air = sub(
        geo('galeair', () => {
          const q = seeded(91),
            pos = [],
            uv = [],
            ph = [];
          for (let i = 0; i < 46; i++) {
            const y = 0.3 + q() * 4.4,
              z = (q() - 0.5) * 2,
              h = 0.02 + q() * 0.05,
              x = q() * 26;
            for (const [u, v] of [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 0],
              [1, 1],
              [0, 1]
            ]) {
              pos.push(x, y + (v - 0.5) * h, z);
              uv.push(u, v);
              ph.push(i / 46);
            }
          }
          const b = new THREE.BufferGeometry();
          b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
          b.setAttribute('aP', new THREE.Float32BufferAttribute(ph, 1));
          return b;
        }),
        wind(),
        0
      );
      D.air.renderOrder = 6;
      /* long pennants on poles show from afar which way it blows */
      const cloth = mat('pennant', () => stdMat(null, { rough: 0.8, ao: 0, side: THREE.DoubleSide, glowK: 1 }));
      D.flags = [-1, 1].map((k) => {
        const q = new THREE.Group(),
          m = new THREE.Mesh(
            geo('galepole', () =>
              merge([
                part(cyl(0.05, 0.08, 4.6, 7), 0x5a4438, M4(0, 2.2, 0)),
                part(new THREE.SphereGeometry(0.11, 8, 6), 0xd8a040, M4(0, 4.55, 0), 0.3)
              ])
            ),
            cloth
          ),
          f = new THREE.Mesh(
            geo('galeflag', () =>
              merge(
                Array.from({ length: 7 }, (_, i) =>
                  part(
                    new THREE.ConeGeometry(0.3 - i * 0.03, 0.44, 8, 1, true).rotateZ(Math.PI / 2),
                    i % 2 ? 0xf4ead6 : 0xd8402c,
                    M4(0.24 + i * 0.36, 0, 0),
                    0.16
                  )
                )
              )
            ),
            cloth
          );
        f.position.y = 4.1;
        m.frustumCulled = f.frustumCulled = false;
        m.castShadow = true;
        q.add(m, f);
        q.position.x = k * 4.9;
        q.userData.f = f;
        g.add(q);
        return q;
      });
    },
    move(o, dt, z, eta, D) {
      const k = clamp(1 - Math.abs(z) / (o.hd * 1.5), 0, 1);
      D.air.scale.z = o.hd;
      D.air.material.uniforms.uA.value = lerp(0.14, 0.5, smooth(clamp(k * 2, 0, 1)));
      D.air.material.uniforms.uDir.value = o.dir;
      D.flags.forEach((q, i) => {
        q.position.z = o.hd - 1;
        q.userData.f.rotation.set(0, (o.dir > 0 ? 0 : Math.PI) + Math.sin(o.t * 7 + i) * 0.16, Math.sin(o.t * 11 + i * 2) * 0.07 * o.dir);
      });
      if (Math.abs(z) < o.hd + 20 && Math.random() < dt * 60)
        stage.fx.add(
          -o.dir * rand(4, 9),
          rand(0.2, 3),
          -rand(0, 26),
          o.dir * rand(13, 20),
          rand(-0.6, 0.9),
          0,
          rand(0.04, 0.12),
          0.9,
          BIOMES[o.b].dust,
          0,
          0.7,
          1
        );
      if (Math.abs(z) < o.hd + 30 && (o.snd = (o.snd || 0) - dt) <= 0) {
        o.snd = 1.5;
        audio.play('gale', 0, { at: [-o.dir * 4, Math.min(0, z + o.hd)], vol: Math.abs(z) < o.hd ? 1 : 0.6 });
      }
      return 0;
    }
  },

  swoop: {
    hit: [0.7, 0.92, 2.5],
    hw: 0.95,
    build(g, sub) {
      const D = g.userData;
      D.bird = eagle(0.62);
      g.add(D.bird.root);
      D.shade = sub(
        geo('birdshade', () => new THREE.CircleGeometry(1, 22).applyMatrix4(M4(0, 0.06, 0, -Math.PI / 2, 0, 0, 1.25, 1, 0.8))),
        mat('birdshade', () => OBMAT.soft(0x0c0814, 0.6, false)),
        0
      );
      D.shade.renderOrder = 2;
      D.ring = sub(GEO.ring, OBMAT.ring, 0.02);
      D.ring.renderOrder = 3;
    },
    move(o, dt, z, eta, D) {
      if (!o.go && eta < SETTLE + 1.3 && z < 0) {
        o.go = 1;
        audio.play('screech', 0, { at: [o.x, z] });
      }
      /* it comes down in a long curve, is lowest when it meets him, and climbs away behind */
      const e = clamp(eta, -1.5, 4),
        y = e > 0 ? 1.55 + e ** 2 * 1.35 : 1.55 + e * e * 5;
      o.shift = -e * 11;
      D.bird.root.position.set(Math.sin(e * 1.7) * 0.5 * Math.max(0, e - 0.8), y, 0);
      D.bird.pose({ t: o.t, flap: e > 1.1 ? 1 : 0.12, dive: clamp(1 - Math.abs(e) / 1.6, 0, 1), dt, turn: Math.PI });
      D.shade.position.z = D.ring.position.z = e * 11;
      D.shade.scale.setScalar(clamp(1.3 - y * 0.1, 0.35, 1.1));
      D.ring.scale.setScalar(1.05 + 0.08 * Math.sin(o.t * 9));
      D.ring.visible = e > -0.05;
      if (Math.abs(e) < 0.5 && Math.random() < dt * 30)
        stage.fx.add(o.x + rand(-1.2, 1.2), y + rand(-0.3, 0.5), z, rand(-1, 1), rand(-0.5, 1), 3, 0.1, 1.2, 0x8a7a94, 1, 0.8, 1);
      return 0;
    }
  },

  darts: {
    hit: [0.3, 0.95, 1.7],
    hw: 3.9,
    build(g, sub) {
      const D = g.userData;
      /* two lions' heads on posts, mouths open */
      sub(
        geo('lions', () =>
          merge(
            [-1, 1].flatMap((k) => {
              const at = M4(k * 4.75, 0, 0, 0, k * -Math.PI * 0.5);
              return [
                part(new THREE.BoxGeometry(1.2, 0.5, 1.2), 0x857c62, M4(0, 0.2, 0), 0, 1, true),
                part(cyl(0.34, 0.46, 1, 8), 0xbcb294, M4(0, 0.85, 0), 0, 1, true),
                part(new THREE.SphereGeometry(0.58, 14, 10), 0xbcb294, M4(0, 1.62, 0)),
                ...Array.from({ length: 11 }, (_, i) =>
                  part(
                    cone(0.17, 0.6, 5),
                    0xa89f80,
                    M4(Math.cos(i * 0.57) * 0.56, 1.66 + Math.sin(i * 0.57) * 0.56, -0.12, -0.3, 0, i * 0.57 - 1.57)
                  )
                ),
                part(new THREE.BoxGeometry(0.62, 0.3, 0.5), 0xbcb294, M4(0, 1.5, 0.52), 0, 1, true),
                part(new THREE.BoxGeometry(0.5, 0.17, 0.52), 0x857c62, M4(0, 1.1, 0.46, 0.3), 0, 1, true),
                part(new THREE.SphereGeometry(0.2, 10, 8), 0xff6a24, M4(0, 1.3, 0.5), 2.2),
                ...[-1, 1].map((s) => part(new THREE.SphereGeometry(0.075, 8, 6), 0xffa040, M4(s * 0.21, 1.8, 0.5), 2.4))
              ].map((q) => q.applyMatrix4(at));
            })
          )
        ),
        mat('lions', () => stdMat('r_ruin', { base: 0xbcb294, mark: 0xff5a2a, glowK: 1.1 })),
        0
      ).castShadow = true;
      const dart = geo('dart', () =>
        merge([
          part(cyl(0.022, 0.022, 0.95, 5).rotateZ(Math.PI / 2), 0xffe0a0, null, 0.9),
          part(cone(0.055, 0.24, 5).rotateZ(-Math.PI / 2), 0xffffff, M4(0.56, 0, 0), 1.2),
          part(new THREE.BoxGeometry(0.22, 0.13, 0.02), 0xff5a2a, M4(-0.42, 0, 0), 1)
        ])
      );
      D.darts = Array.from({ length: 9 }, () =>
        sub(
          dart,
          mat('dart', () => stdMat(null, { rough: 0.5, ao: 0, glowK: 1.3 })),
          1.3
        )
      );
      D.band = band(sub, 'darts', 8.6, 0.5, 0xff5a2a, 0.6);
    },
    move(o, dt, z, eta, D) {
      const on = eta < 4.6;
      D.darts.forEach((m, i) => {
        const k = i % 2 ? 1 : -1,
          u = (o.t * 1.9 + i * 0.37) % 1;
        m.visible = on && u < 0.86;
        m.position.set(k * lerp(-4.3, 4.3, u / 0.86), 1.02 + (i % 4) * 0.2, (i % 3) * 0.14 - 0.14);
        m.rotation.y = k > 0 ? 0 : Math.PI;
      });
      D.band.material.opacity = 0.4 + 0.2 * Math.sin(o.t * 9);
      if (on && z > -48 && z < 1 && (o.snd = (o.snd || 0) - dt) <= 0) {
        o.snd = 0.24;
        audio.play('dart', 0, { at: [rand(-4, 4), z], rate: rand(0.9, 1.15) });
      }
      return 0;
    }
  },

  timber: {
    hit: [0.5, 0, 0.84],
    hw: 3.9,
    build(g, sub, b) {
      const D = g.userData;
      const hinge = new THREE.Group();
      g.add(hinge);
      D.hinge = hinge;
      D.cane = new THREE.Mesh(
        geo('timber', () => {
          const a = [],
            q = seeded(95);
          for (let i = 0; i < 4; i++) {
            const L = 10.4 - i * 0.5,
              r = 0.2 - i * 0.02,
              dx = (i - 1.5) * 0.2,
              dz = (i % 2) * 0.28 - 0.14,
              c = [0x86ac40, 0x9ab84a, 0x6f9a34, 0xb0b45a][i];
            a.push(part(cyl(r * 0.72, r, L, 9, 1), c, M4(dx, L / 2, dz, 0, 0, (i - 1.5) * 0.012)));
            for (let j = 1; j < 15; j++) a.push(part(cyl(r * 1.02, r * 1.02, 0.06, 9), 0xe4e4b8, M4(dx, (j / 15) * L, dz)));
          }
          /* leaves that come down with it */
          for (let i = 0; i < 34; i++)
            a.push(
              part(
                cone(0.13, 0.9 + q() * 0.5, 3).scale(1, 1, 0.22),
                [0x86ac44, 0xa8c456][i % 2],
                M4((q() - 0.5) * 1.3, 7.4 + q() * 3, (q() - 0.5) * 1.4, q() * 3, q() * 6, q() * 3)
              )
            );
          return merge(a);
        }),
        OBMAT[b]
      );
      D.cane.castShadow = true;
      D.cane.frustumCulled = false;
      hinge.add(D.cane);
      D.rest = sub(
        geo('timberrest', () =>
          merge(
            [-1, 1].flatMap((k) => [
              part(rock(0.95, 0.22, 3101 + k, 1), 0x8f967e, M4(k * 4.9, 0.5, 0, 0, 0, 0, 1, 1.5, 1)),
              part(rock(0.5, 0.22, 3104 + k, 0), 0x8f967e, M4(k * 4.9, 1.45, 0.1)),
              part(new THREE.SphereGeometry(0.34, 8, 6), 0x5f8a34, M4(k * 4.9, 1.78, 0, 0, 0, 0, 1.4, 0.4, 1.3))
            ])
          )
        ),
        mat('timberrest', () => stdMat('r_moss', { base: 0x8f967e })),
        0
      );
      D.rest.castShadow = true;
      D.band = band(sub, 'timber', 8.6, 0.9, 0xff8a3a, 0.5);
    },
    reset(o) {
      o.high = Math.random() < 0.5;
      o.hy = null;
      o.a = 0.16;
      o.live = false;
    },
    move(o, dt, z, eta, D) {
      const y = o.high ? 1.96 : 0.3;
      if (!o.go && eta < SETTLE + 0.95) {
        o.go = 1;
        if (z < 0) audio.play('timber', 0, { at: [o.dir * 5, z] });
      }
      if (o.go && !o.down) {
        o.w += (1.4 + 9.5 * Math.sin(o.a)) * dt;
        o.a += o.w * dt;
        if (o.a >= 1.571) {
          o.a = 1.571;
          if (o.w > 1) {
            audio.play('thud', 0, { at: [0, z], rate: 1.25 });
            stage.shake = Math.max(stage.shake, 0.34);
            for (let i = 0; i < 4; i++) stage.fx.burst((i - 1.5) * 2.1, o.high ? 1.9 : 0.25, z, 6, 0xb8c878, 3, 0.2, 0.9, -2);
          }
          o.w *= -0.2;
          if (Math.abs(o.w) < 0.35) o.down = true;
        }
      }
      o.live = o.a > 1.3;
      o.hy = o.high ? [1.34, 2.4] : [0, 0.84];
      D.rest.visible = o.high;
      D.hinge.position.set(-o.dir * 5.1, y, 0);
      D.hinge.rotation.z = -o.dir * (o.a - (o.go ? 0 : Math.sin(o.t * 2) * 0.03));
      D.band.visible = eta > -0.1;
      D.band.position.y = 0;
      return 0;
    }
  },

  pounce: {
    hit: [0.55, 0.95, 2.4],
    hw: 3.9,
    build(g, sub) {
      const D = g.userData;
      D.cat = cat(0.92);
      g.add(D.cat.root);
      D.band = band(sub, 'pounce', 8.8, 0.9, 0xff5a3a, 0.5);
    },
    reset(o) {
      o.leap = false;
    },
    move(o, dt, z, eta, D) {
      const from = -o.dir * 6.6,
        /* crouched at the edge of the green; in the air while he passes underneath */
        u = clamp((0.52 - eta) / 0.98, 0, 1);
      if (!o.go && eta < SETTLE + 1.5 && z < 0) {
        o.go = 1;
        audio.play('catgrowl', 0, { at: [from, z] });
      }
      if (!o.leap && u > 0) {
        o.leap = true;
        audio.play('catleap', 0, { at: [from * 0.5, z] });
        stage.fx.burst(from, 0.4, z, 12, 0x7a9a3a, 4, 0.2, 0.9, -4);
      }
      const x = from + o.dir * 13.4 * u,
        y = u > 0 && u < 1 ? 1.28 + Math.sin(u * Math.PI) * 0.62 - 1.2 * Math.max(0, Math.abs(u - 0.5) - 0.34) * 3 : 0;
      D.cat.root.position.set(x, Math.max(0, y), 0);
      D.cat.root.visible = u < 1;
      D.cat.pose({
        t: o.t,
        dt,
        turn: (o.dir > 0 ? -1 : 1) * (Math.PI / 2),
        crouch: u > 0 ? 0 : 1 - clamp((eta - 0.5) * 0.8, 0, 0.4),
        leap: u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0,
        rise: u,
        run: 0,
        glow: 1
      });
      D.band.visible = eta > -0.05;
      D.band.material.opacity = 0.34 + 0.2 * Math.sin(o.t * 10);
      return 0;
    }
  },

  /* `way`: [from, to, lane] of the dry slabs, in metres from its middle */
  flood: {
    hit: [0, 0, 0],
    hw: 0,
    build(g, sub) {
      const D = g.userData;
      D.water = new THREE.Mesh(new THREE.BufferGeometry(), flood());
      D.water.frustumCulled = false;
      D.water.renderOrder = 3;
      g.add(D.water);
      D.slabs = new THREE.InstancedMesh(
        geo('floodslab', () =>
          merge([
            part(new THREE.BoxGeometry(2.2, 0.2, 1, 1, 1, 1), 0xe8ecdc, M4(0, 0, 0), 0, 1, true),
            part(new THREE.BoxGeometry(2.3, 0.03, 0.1), 0xffb04a, M4(0, 0.1, 0.46), 1.4)
          ])
        ),
        mat('floodslab', () => stdMat('r_ruin', { base: 0xc8ccbc, ao: 0, mark: 0xffa43a })),
        24
      );
      D.slabs.frustumCulled = false;
      D.slabs.receiveShadow = true;
      g.add(D.slabs);
    },
    dress(o) {
      const D = o.mesh.userData,
        pos = [],
        edge = [],
        quad = (x0, x1, z0, z1, e0, e1) => {
          /* e0, e1: is the left, right side next to a slab? */
          const xs = [x0, Math.min(x1, x0 + 0.8), Math.max(x0, x1 - 0.8), x1],
            e = [e0 ? 0 : 2, 1.2, 1.2, e1 ? 0 : 2];
          for (let i = 0; i < 3; i++)
            for (const [a, zz] of [
              [i, z0],
              [i, z1],
              [i + 1, z1],
              [i, z0],
              [i + 1, z1],
              [i + 1, z0]
            ]) {
              pos.push(xs[a], 0, zz);
              edge.push(e[a]);
            }
        };
      const M = new THREE.Matrix4();
      let n = 0;
      /* cut the stretch wherever a slab begins or ends, and lay water beside whatever is dry there */
      const cuts = [...new Set([-o.hd, o.hd, ...o.way.flatMap((w) => [w[0], w[1]])])].sort((a, b) => a - b);
      for (let i = 0; i < cuts.length - 1; i++) {
        const a = cuts[i],
          b = cuts[i + 1],
          dry = new Set(o.way.filter((w) => w[0] <= a + 1e-3 && w[1] >= b - 1e-3).map((w) => w[2]));
        let x = -5.4;
        for (let l = 0; l < 3; l++)
          if (dry.has(l)) {
            quad(x, (l - 1) * LANE - 1.15, -b, -a, dry.has(l - 1), true);
            x = (l - 1) * LANE + 1.15;
          }
        quad(x, 5.4, -b, -a, x > -5.4, false);
      }
      for (const [a, b, l] of o.way) {
        const k = Math.max(1, Math.round((b - a) / 2.2)),
          L = (b - a) / k;
        for (let i = 0; i < k && n < 24; i++)
          D.slabs.setMatrixAt(n++, M.makeScale(1, 1, L - 0.12).setPosition((l - 1) * LANE, 0, -(a + (i + 0.5) * L)));
      }
      D.slabs.count = n;
      D.slabs.instanceMatrix.needsUpdate = true;
      const g = D.water.geometry;
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aE', new THREE.Float32BufferAttribute(edge, 1));
    },
    move(o, dt, z, eta, D) {
      const lead = eta - o.hd / 14,
        k = smooth(clamp((3.4 - lead) / 1.5, 0, 1));
      if (!o.go && k > 0) {
        o.go = 1;
        audio.play('tide', 0, { at: [0, z + o.hd] });
      }
      o.open = k > 0.5;
      D.water.position.y = lerp(-0.25, 0.15, k) + Math.sin(o.t * 1.6) * 0.02;
      D.water.visible = k > 0.02;
      D.slabs.position.y = lerp(-0.08, 0.045, k);
      if (k > 0 && k < 1 && Math.random() < dt * 40)
        stage.fx.add(rand(-4.6, 4.6), 0.1, z + rand(-o.hd, o.hd), 0, rand(1, 3), 0, 0.14, 0.6, FOAM, -7, 0.8, 1.4);
      return 0;
    }
  }
};
