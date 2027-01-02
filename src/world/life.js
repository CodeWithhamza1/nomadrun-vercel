import * as THREE from 'three';
import { rand } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { audio } from '../audio/audio.js';
import { of } from '../data/realms.js';
import { HIGHLANDS } from '../data/biomes.js';
import { G, state } from '../game/state.js';
import { M4, cyl, lathe, merge, part } from '../render/geometry.js';
import { U, stage } from '../render/stage.js';
import { _e, _m, _q, _s, _v } from './scenery.js';
import { BEND_GLSL, bend } from './path.js';
import { zone } from './terrain.js';

export let flock, jellies;
let covey,
  bird = { s: -1e9, t: -1, next: 120 };
/* wildlife: a flapping flock over open country, drifting lantern jellies in the forest */
export function buildLife() {
  /* near: among the trees or up from the roadside, so it has to follow the winding trail like they do */
  const mk = (geo, n, frag, vert, near) => {
    const m = new THREE.InstancedMesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        uniforms: { ...bend, uTime: U.uTime, uC: { value: new THREE.Color() }, uHazeC: U.uHazeC, uFogD: U.uFogD, uA: { value: 0 } },
        vertexShader: `${BEND_GLSL} uniform float uTime; varying float vD; varying vec3 vP; varying vec3 vN; void main(){ vP=position; vN=normalize(normalMatrix*mat3(instanceMatrix)*normal); vec3 q=position; float ph=instanceMatrix[3].x*1.7+instanceMatrix[3].z; ${vert} vec4 mv=modelViewMatrix*instanceMatrix*vec4(q,1.0); vD=-mv.z; gl_Position=projectionMatrix*${near ? 'bendView(mv)' : 'mv'}; }`,
        fragmentShader: `uniform vec3 uC,uHazeC; uniform float uFogD,uA,uTime; varying float vD; varying vec3 vP,vN; void main(){ float f=1.0-exp(-uFogD*uFogD*vD*vD*0.45); ${frag}
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`
      }),
      n
    );
    m.frustumCulled = false;
    m.renderOrder = 3;
    stage.scene.add(m);
    return m;
  };
  const g = new THREE.BufferGeometry(),
    v = [
      0, 0, -0.5, 0, 0, 0.35, 1.15, 0, 0.15, 1.15, 0, 0.15, 0.5, 0, -0.25, 0, 0, -0.5, 0, 0, -0.5, 0, 0, 0.35, -1.15, 0, 0.15, -1.15, 0,
      0.15, -0.5, 0, -0.25, 0, 0, -0.5
    ];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
  g.computeVertexNormals();
  flock = mk(g, 16, 'gl_FragColor=vec4(mix(uC,uHazeC,f),uA);', 'q.y+=abs(q.x)*sin(uTime*(6.0+fract(ph)*2.0)+ph)*0.62;');
  flock.userData.p = Array.from({ length: 16 }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 2.6 + rand(-0.6, 0.6),
    y: rand(-1, 1),
    z: Math.ceil(i / 2) * 2.4 + rand(-0.6, 0.6)
  }));
  covey = mk(g.clone(), 12, 'gl_FragColor=vec4(mix(uC,uHazeC,f),uA);', 'q.y+=abs(q.x)*sin(uTime*(17.0+fract(ph)*5.0)+ph)*0.8;', true);
  covey.visible = false;
  const dome = part(
      lathe(
        [
          [0.02, 0.62],
          [0.4, 0.52],
          [0.66, 0.2],
          [0.7, 0],
          [0.55, -0.06],
          [0.3, 0.04]
        ],
        18
      ),
      0xffffff
    ),
    arms = Array.from({ length: 7 }, (_, i) => {
      const t = (i / 7) * 6.283,
        r = i % 2 ? 0.42 : 0.2;
      return part(cyl(0.035, 0.008, 2.2 + (i % 3) * 0.5, 4, 6).translate(0, -1.2, 0), 0xffffff, M4(Math.cos(t) * r, 0, Math.sin(t) * r));
    });
  jellies = mk(
    merge([dome, ...arms]),
    9,
    'float e=pow(clamp(1.0-abs(vN.z),0.0,1.0),1.6); gl_FragColor=vec4(uC*(0.35+e*1.7),(0.25+e*0.7)*uA*(1.0-f)*(vP.y<-0.1?0.55:1.0));',
    'float pu=sin(uTime*1.7+ph); if(q.y<0.0){ q.x+=sin(uTime*1.3+q.y*2.2+ph)*0.16*-q.y; q.z+=cos(uTime*1.1+q.y*1.9+ph)*0.13*-q.y; } else q.xz*=1.0+pu*0.09;',
    true
  );
  jellies.material.blending = THREE.AdditiveBlending;
  jellies.userData.p = Array.from({ length: 9 }, () => ({
    x: rand(6, 17) * (Math.random() < 0.5 ? -1 : 1),
    y: rand(6, 13),
    s: rand(0, 170),
    k: rand(1.5, 3.4)
  }));
}
/* partridges in the grass: nobody sees them until he is almost upon them */
function flush(dt) {
  const b = bird,
    d = G.dist;
  if (d + 400 < b.next || b.next < d - 60) b.next = d + rand(90, 200);
  if (b.t < 0 && d > b.next - 24) {
    b.next = d + rand(140, 300);
    if (state !== 'playing' || [1, 3, 5].includes(zone.a)) return;
    b.t = 0;
    b.s = d + 24;
    b.side = Math.random() < 0.5 ? -1 : 1;
    b.p = Array.from({ length: 12 }, () => ({
      x: b.side * rand(4.6, 9),
      z: rand(-3, 4),
      vx: b.side * rand(0.5, 5),
      vy: rand(4, 8),
      vz: rand(3, 11),
      at: rand(0, 0.5),
      k: rand(0.32, 0.46)
    }));
    audio.play('wings', 0, { pan: b.side * 0.6 });
  }
  covey.visible = b.t >= 0;
  if (b.t < 0) return;
  b.t += dt;
  covey.material.uniforms.uC.value.setHex(zone.a === 2 || zone.a === 11 || zone.a === HIGHLANDS ? 0xdfe6ee : 0x4a3a2a);
  covey.material.uniforms.uA.value = 1;
  b.p.forEach((q, i) => {
    const t = Math.max(0, b.t - q.at),
      drag = t / (1 + t * 0.35);
    _e.set(-0.3, -b.side * 0.4, 0);
    _m.compose(
      _v.set(q.x + q.vx * drag, 0.3 + q.vy * drag, d - b.s + q.z - q.vz * t),
      _q.setFromEuler(_e),
      _s.setScalar(t > 0 ? q.k : 0.0001)
    );
    covey.setMatrixAt(i, _m);
  });
  covey.instanceMatrix.needsUpdate = true;
  if (b.t > 5 || d - b.s > 30) b.t = -1;
}
export function updateLife(wt, dt) {
  flush(dt);
  const t = U.uTime.value,
    a = 1 - wt(1),
    fu = flock.material.uniforms,
    ju = jellies.material.uniforms;
  flock.visible = a > 0.02;
  jellies.visible = wt(1) > 0.02;
  fu.uA.value = a;
  ju.uA.value = wt(1) * (SAVE.focus ? 0.45 : 1);
  if (flock.visible) {
    fu.uC.value.setHex(
      [
        0x4a2f22,
        0,
        0x24425e,
        0x120a0c,
        0xf4f6ea,
        0x1a0a30,
        0x141a22,
        0xffffff,
        0x1c2620,
        0x3a2c1c,
        0x20262e,
        0x2a3440,
        0x16201a,
        ...of('birds')
      ][(zone.t < 0.5 && zone.a !== 1) || zone.b === 1 ? zone.a : zone.b]
    );
    const cx = Math.sin(t * 0.09) * 26 + Math.sin(t * 0.031) * 14,
      hd = Math.cos(t * 0.09) * 0.5;
    flock.userData.p.forEach((q, i) => {
      _e.set(0, -hd, -hd * 0.5);
      _m.compose(
        _v.set(cx + q.x, 21 + q.y + Math.sin(t * 0.4 + i * 0.5) * 1.2, -78 + q.z + Math.sin(t * 0.13) * 14),
        _q.setFromEuler(_e),
        _s.setScalar(1.25)
      );
      flock.setMatrixAt(i, _m);
    });
    flock.instanceMatrix.needsUpdate = true;
  }
  if (jellies.visible) {
    jellies.userData.p.forEach((q, i) => {
      let z = ((((G.dist - q.s) % 170) + 170) % 170) - 150;
      ju.uC.value.setHex(0x58ffd8);
      _e.set(Math.sin(t * 0.5 + i) * 0.16, t * 0.1 + i, Math.cos(t * 0.4 + i) * 0.16);
      _m.compose(
        _v.set(q.x + Math.sin(t * 0.22 + i * 2) * 1.6, q.y + Math.sin(t * 0.5 + i) * 0.9, z),
        _q.setFromEuler(_e),
        _s.setScalar(q.k)
      );
      jellies.setMatrixAt(i, _m);
    });
    jellies.instanceMatrix.needsUpdate = true;
  }
}
