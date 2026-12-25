import * as THREE from 'three';
import { bend } from '../world/path.js';
import { audio } from '../audio/audio.js';
import { LANE, SETTLE } from '../core/constants.js';
import { clamp, damp, rand } from '../core/helpers.js';
import { GEO, OBMAT } from './obstacles.js';
import { M4, cone, cyl, merge, part } from '../render/geometry.js';
import { BEND_GLSL, stdMat } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';
import { armGeometry } from '../world/sealife.js';

const geo = (k, f) => GEO[k] || (GEO[k] = f());
const mats = {};
const mat = (k, f) => mats[k] || (mats[k] = f());
const SPRAY = 0xeafcff;

/* The sea's own hazards, built the same way as those in traps.js */
export const SEA_TRAPS = {
  /* an arm rises beside the road and comes down across two lanes: take the third, or jump it */
  tentacle: {
    hit: [0.5, 0, 0.8],
    hw: 2.35,
    build(g, sub) {
      const hinge = new THREE.Group();
      g.add(hinge);
      const arm = new THREE.Mesh(
        geo('arm', () => armGeometry(6.1, 0.52).applyMatrix4(M4(0, 0, 0, 0, Math.PI))),
        mat('arm', () => stdMat(null, { rough: 0.45, ao: 0, mark: 0xff4a1f }))
      );
      arm.frustumCulled = false;
      arm.castShadow = true;
      hinge.add(arm);
      const mark = sub(
        geo('armmark', () => new THREE.PlaneGeometry(4.7, 1.1).applyMatrix4(M4(0, 0.06, 0, -Math.PI / 2))),
        mat('armmark', () => OBMAT.soft(0xff5038, 0.42, true, null)),
        0
      );
      mark.renderOrder = 3;
      Object.assign(g.userData, { hinge, arm, mark });
    },
    reset(o) {
      o.dir = o.lane === 0 ? -1 : 1;
      o.x = (o.dir * LANE) / 2;
      o.a = -0.25;
      o.live = false;
    },
    move(o, dt, z, eta, D) {
      const up = clamp((3.6 - eta) / 1, 0, 1);
      if (!o.go && eta < SETTLE + 0.55) {
        o.go = 1;
        o.w = -0.9; // draws back first
        if (z < 0) audio.play('serpent', 0, { at: [o.dir * 5, z], rate: 0.8 });
      }
      if (o.go && !o.down) {
        o.w += (4 + 17 * Math.sin(clamp(o.a, 0.05, 1.6))) * dt;
        o.a += o.w * dt;
        if (o.a >= 1.52) {
          o.a = 1.52;
          if (o.w > 1.5) {
            audio.play('thud', 0, { at: [o.x, z] });
            audio.play('splash', 0, { at: [o.x, z] });
            stage.shake = Math.max(stage.shake, 0.42);
            for (let i = 0; i < 4; i++) stage.fx.burst(o.dir * (4 - i * 1.6), 0.3, z, 6, SPRAY, 3.8, 0.24, 0.8, -5);
          }
          o.w *= -0.16;
          if (Math.abs(o.w) < 0.35) o.down = true;
        }
      }
      o.live = o.a > 1.05;
      D.hinge.position.set(o.dir * 5.1 - o.x, -0.1 - (1 - up) * 7.5, 0);
      D.hinge.rotation.set(o.down ? 0 : Math.sin(o.t * 2.4) * 0.1 * (1 - clamp(o.a, 0, 1)), 0, o.dir * o.a);
      D.arm.scale.set(o.dir, 1, 1);
      D.mark.visible = eta > -0.1 && eta < 3.4;
      if (up > 0 && up < 1 && Math.random() < dt * 40) stage.fx.burst(o.dir * 5.2, -0.8, z, 2, SPRAY, 3, 0.26, 0.7, -5);
      return 0;
    }
  },

  /* a crab the size of a cart, always walking sideways */
  crab: {
    hit: [0.5, 0, 1.05],
    hw: 0.95,
    stagger: true,
    build(g, sub) {
      const m = mat('crab', () => stdMat(null, { rough: 0.55, ao: 0, mark: 0xffc23a }));
      const body = sub(
        geo('crab', () =>
          merge([
            part(new THREE.SphereGeometry(0.5, 18, 12), 0xe0552e, M4(0, 0.62, 0, 0, 0, 0, 1.75, 0.72, 1.2)),
            part(new THREE.SphereGeometry(0.5, 14, 8), 0xffd2a0, M4(0, 0.5, 0.06, 0, 0, 0, 1.5, 0.5, 1.12)),
            ...Array.from({ length: 5 }, (_, i) =>
              part(cone(0.07, 0.2, 5), 0xffb27a, M4((i - 2) * 0.27, 0.99 - Math.abs(i - 2) * 0.05, 0, 0, 0, (2 - i) * 0.2))
            ),
            ...[-1, 1].flatMap((k) => [
              part(cyl(0.035, 0.045, 0.32, 6), 0xe0552e, M4(k * 0.2, 1.02, 0.42, 0.2)),
              part(new THREE.SphereGeometry(0.085, 10, 8), 0x14161e, M4(k * 0.2, 1.2, 0.46)),
              part(new THREE.SphereGeometry(0.032, 8, 6), 0xffffff, M4(k * 0.2, 1.23, 0.54), 1.6)
            ])
          ])
        ),
        m,
        0
      );
      body.castShadow = true;
      const legs = [-1, 1].flatMap((k) =>
        [0, 1, 2].map((i) => {
          const l = sub(
            geo('crableg' + k, () =>
              merge([
                part(cyl(0.05, 0.075, 0.62, 6), 0xc7431f, M4(k * 0.26, 0.16, 0, 0, 0, k * -1.05)),
                part(cone(0.055, 0.66, 6), 0xffb27a, M4(k * 0.62, -0.02, 0, 0, 0, Math.PI + k * 0.32))
              ])
            ),
            m,
            0.42
          );
          l.position.x = k * 0.6;
          l.position.z = (i - 1) * 0.36;
          l.rotation.y = k * (1 - i) * 0.35;
          l.userData.p = i * 2.1 + (k > 0 ? 1 : 0);
          return l;
        })
      );
      const claws = [-1, 1].map((k) => {
        const c = sub(
          geo('crabclaw' + k, () =>
            merge([
              part(cyl(0.09, 0.11, 0.62, 7), 0xe0552e, M4(k * 0.16, 0.12, 0.22, 0.9, 0, k * -0.5)),
              part(new THREE.SphereGeometry(0.27, 12, 9), 0xff6a3a, M4(k * 0.3, 0.4, 0.56, 0, 0, 0, 0.8, 1.2, 0.7)),
              part(cone(0.15, 0.52, 6), 0xff6a3a, M4(k * 0.18, 0.82, 0.56, 0, 0, k * -0.28, 1, 1, 0.6)),
              part(cone(0.11, 0.42, 6), 0xffd2a0, M4(k * 0.47, 0.78, 0.56, 0, 0, k * 0.3, 1, 1, 0.6))
            ])
          ),
          m,
          0.62
        );
        c.position.x = k * 0.62;
        c.castShadow = true;
        return c;
      });
      Object.assign(g.userData, { body, legs, claws });
    },
    reset(o) {
      o.vx = o.dir * 2.4;
    },
    move(o, dt, z, eta, D) {
      if (eta < SETTLE && eta > -1) {
        o.vx *= Math.exp(-9 * dt);
        o.x = damp(o.x, Math.round(o.x / LANE) * LANE, 7, dt);
      } else {
        o.x += o.vx * dt;
        if (Math.abs(o.x) > 2.7) {
          o.x = Math.sign(o.x) * 2.7;
          o.vx = -o.vx;
        }
      }
      const go = clamp(Math.abs(o.vx) / 2.4, 0, 1);
      D.body.position.y = Math.abs(Math.sin(o.t * 11)) * 0.06 * go;
      D.legs.forEach((l) => (l.rotation.z = Math.sin(o.t * 15 + l.userData.p) * 0.34 * go));
      D.claws.forEach((c, i) => {
        c.rotation.x = -0.25 - (1 - go) * 0.55 + Math.sin(o.t * 5 + i * 2) * 0.12;
        c.rotation.z = (i ? 1 : -1) * Math.sin(o.t * 6) * 0.1;
      });
      if (z > -28 && z < 1 && go > 0.2 && (o.snd = (o.snd || 0) - dt) <= 0) {
        o.snd = 0.3;
        audio.play('crab', 0, { at: [o.x, z] });
      }
      return 0;
    }
  },

  /* a wave that has jumped the wall and runs down the causeway */
  wave: {
    hit: [0.5, 0, 0.86],
    hw: 4.2,
    stagger: true,
    build(g, sub) {
      /* a curling crest, hollow in front, drawn as one strip */
      const water = sub(
        geo('wave', () => {
          const prof = [
              [-2.6, 0],
              [-1.7, 0.16],
              [-0.9, 0.55],
              [-0.35, 0.98],
              [0.1, 1.16],
              [0.5, 1.06],
              [0.68, 0.8],
              [0.52, 0.62],
              [0.34, 0.4],
              [0.4, 0]
            ],
            W = 14,
            pos = [],
            uv = [],
            idx = [];
          for (let j = 0; j < prof.length; j++)
            for (let i = 0; i <= W; i++) {
              pos.push((i / W) * 9.6 - 4.8, prof[j][1], prof[j][0]);
              uv.push(i / W, j / (prof.length - 1));
            }
          for (let j = 0; j < prof.length - 1; j++)
            for (let i = 0; i < W; i++) {
              const a = j * (W + 1) + i,
                b = a + W + 1;
              idx.push(a, b, a + 1, b, b + 1, a + 1);
            }
          const q = new THREE.BufferGeometry();
          q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
          q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
          q.setIndex(idx);
          q.computeVertexNormals();
          return q;
        }),
        mat(
          'wave',
          () =>
            new THREE.ShaderMaterial({
              transparent: true,
              side: THREE.DoubleSide,
              uniforms: {
                uTime: U.uTime,
                ...bend,
                uNoise: U.uNoise,
                uHazeC: U.uHazeC,
                uFogD: U.uFogD,
                uSunC: U.uSunC,
                uDim: U.uDim
              },
              vertexShader: `${BEND_GLSL} uniform float uTime; varying vec2 vU; varying vec3 vN,vV; varying float vD; void main(){ vU=uv; vec3 q=position; q.y*=1.0+0.14*sin(q.x*1.9+uTime*5.0)+0.08*sin(q.x*4.3-uTime*7.0); q.z+=0.16*sin(q.x*1.3+uTime*3.0)*uv.y; vec4 mv=modelViewMatrix*vec4(q,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); vD=-mv.z; gl_Position=projectionMatrix*bendView(mv); }`,
              fragmentShader: `uniform sampler2D uNoise; uniform vec3 uHazeC,uSunC; uniform float uTime,uFogD,uDim; varying vec2 vU; varying vec3 vN,vV; varying float vD; void main(){
              float n=texture2D(uNoise,vec2(vU.x*1.3,vU.y*0.8-uTime*0.55)).r, m=texture2D(uNoise,vec2(vU.x*3.1+uTime*0.1,vU.y*2.0-uTime*0.9)).g;
              float fr=pow(1.0-abs(dot(normalize(vN),vV)),2.0);
              vec3 c=mix(vec3(0.01,0.16,0.24),vec3(0.06,0.55,0.55),vU.y*0.7+n*0.3)+fr*uHazeC*0.5+uSunC*0.05;
              float foam=smoothstep(0.52,0.66,vU.y+(n-0.5)*0.55)*(1.0-smoothstep(0.74,0.84,vU.y))+smoothstep(0.66,0.8,m)*0.45+smoothstep(0.07,0.0,vU.y)*0.6+smoothstep(0.95,1.0,vU.y);
              c=mix(c,vec3(0.95,1.0,1.0),clamp(foam,0.0,1.0))*uDim; float f=1.0-exp(-uFogD*uFogD*vD*vD); gl_FragColor=vec4(mix(c,uHazeC,f),mix(0.86,1.0,clamp(foam,0.0,1.0)));
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
              }`
            })
        ),
        0
      );
      water.renderOrder = 4;
      g.userData.water = water;
    },
    move(o, dt, z, eta, D) {
      o.shift = -clamp(eta, -1.2, 5) * 8;
      const show = clamp((5 - eta) * 0.7, 0.05, 1);
      D.water.scale.set(1, show, show);
      if (z > -60 && Math.random() < dt * 60)
        stage.fx.add(
          rand(-4.4, 4.4),
          rand(0.7, 1.2) * show,
          z + o.shift + 0.6,
          rand(-0.5, 0.5),
          rand(0.5, 2),
          2,
          0.13,
          0.5,
          SPRAY,
          -5,
          0.8,
          1.4
        );
      if (z > -50 && z < 4 && (o.snd = (o.snd || 0) - dt) <= 0) {
        o.snd = 0.8;
        audio.play('surf', 0, { at: [0, z] });
      }
      return 0;
    }
  }
};
