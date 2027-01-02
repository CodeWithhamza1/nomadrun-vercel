import * as THREE from 'three';
import { weld } from '../../render/weld.js';
import { seeded } from '../../core/helpers.js';
import { GEO, OBMAT, take } from '../../game/obstacles.js';
import { M4, cone, cyl, merge, part, rock } from '../../render/geometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BEND_GLSL, stdMat } from '../../render/shaders.js';
import { U, stage } from '../../render/stage.js';
import { bend } from '../path.js';
import { COURSE, PLAIN, cut } from '../jungle.js';

/* What the monsters of the outer realms put in the runner's way (game/titans.js), one lane wide (wall) or right across the
   road (ridge). Made the first time they are needed and used again after that. */
const geo = (k, f) => GEO[k] || (GEO[k] = weld(f()));
const mats = {};
const mat = (k, f) => mats[k] || (mats[k] = f());
const thing = (key, g, m, cast = true) =>
  take('blow_' + key, () => {
    const o = new THREE.Mesh(g(), m());
    o.castShadow = cast;
    o.frustumCulled = false;
    stage.scene.add(o);
    return o;
  });
const ice = () => mat('ice', () => stdMat('r_ice', { base: 0x8fb4d8, rough: 0.35, ao: 0, glowK: 0.5 })),
  foam = () => mat('foam', () => stdMat(null, { rough: 0.25, ao: 0, glowK: 0.5 })),
  stone = () => mat('stone', () => stdMat('r_carve', { base: 0xb0a888, ao: 0 }));
/* spikes of ice, all leaning a little out of the middle */
const spikes = (seed, n, w, h) => {
  const q = seeded(seed);
  return merge(
    Array.from({ length: n }, (_, i) => {
      const x = ((i + 0.5) / n - 0.5) * w + (q() - 0.5) * 0.3,
        k = h * (0.65 + q() * 0.5);
      return part(
        cone(0.16 + 0.16 * k, k, 5).translate(0, k / 2 - 0.05, 0),
        i % 3 ? 0xbfe2ff : 0xe8f6ff,
        M4(x, 0, (q() - 0.5) * 0.7, (q() - 0.5) * 0.35, q() * 3, -x * 0.1 + (q() - 0.5) * 0.3),
        0.14,
        1,
        true
      );
    })
  );
};
/* a crest of water right across the road */
const crest = () => {
  const N = 40,
    R = 9,
    pos = [],
    col = [],
    glow = [],
    idx = [],
    c = new THREE.Color();
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= R; j++) {
      const x = (i / N - 0.5) * 15,
        u = j / R,
        h = 0.5 + 0.09 * Math.sin(x * 1.7) + 0.05 * Math.sin(x * 3.9 + 1);
      /* it leans over towards him */
      pos.push(x, Math.sin(u * Math.PI) * h * (1 - 0.08 * u), (u - 0.45) * 1.9 + 0.35 * Math.sin(u * Math.PI) ** 3);
      const f = Math.max(0, 1 - Math.abs(u - 0.6) * 4);
      c.set(0x1f8a86).lerp(new THREE.Color(0xf0fffa), f);
      c.toArray(col, col.length);
      glow.push(0.05 + f * 0.25);
      if (i < N && j < R) {
        const a = i * (R + 1) + j,
          b = a + R + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};
/* a jet of water standing in one lane: two skins of streaks that race upward, torn open higher up */
const jet = () =>
  mergeGeometries(
    [0.62, 0.84].map((r, i) => {
      const g = new THREE.CylinderGeometry(r * 0.72, r, 5, 20, 8, true).translate(0, 2.45, 0),
        p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const y = p.getY(k) / 5,
          f = 1 + 0.55 * Math.max(0, y - 0.6) * 2 + 0.3 * Math.max(0, 0.12 - y) * 5;
        p.setX(k, p.getX(k) * f);
        p.setZ(k, p.getZ(k) * f);
      }
      const e = new Float32Array(p.count).fill(i);
      g.setAttribute('aSkin', new THREE.BufferAttribute(e, 1));
      return g;
    })
  );
const spray = () =>
  mat(
    'spray',
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { ...bend, uTime: U.uTime, uNoise: U.uNoise, uSunC: U.uSunC, uTopC: U.uTopC },
        vertexShader: `${BEND_GLSL} attribute float aSkin; varying vec2 vU; varying float vS,vE; void main(){ vU=uv; vS=aSkin; vec4 m=modelViewMatrix*vec4(position,1.0); vec3 n=normalize(normalMatrix*vec3(position.x,0.0,position.z)); vE=abs(n.z); gl_Position=projectionMatrix*bendView(m); }`,
        fragmentShader: `uniform sampler2D uNoise; uniform float uTime; uniform vec3 uSunC,uTopC; varying vec2 vU; varying float vS,vE;
        void main(){ float t=uTime*(1.5+vS*0.5);
          float a=texture2D(uNoise,vec2(vU.x*(1.0+vS),vU.y*0.34-t)).r, b=texture2D(uNoise,vec2(vU.x*2.0+0.3,vU.y*0.8-t*1.35)).g;
          float k=smoothstep(0.34+vU.y*0.22,0.72,a*0.6+b*0.5), rim=pow(1.0-vE,1.6);
          float al=clamp(k*0.85+rim*0.35+0.16,0.0,1.0)*smoothstep(1.0,0.72,vU.y+b*0.2)*smoothstep(0.0,0.03,vU.y);
          vec3 c=mix(vec3(0.05,0.34,0.36),vec3(0.86,1.0,0.97),clamp(k+rim*0.4,0.0,1.0))*(0.45+0.25*uSunC+0.35*uTopC);
          gl_FragColor=vec4(c,al*0.92);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
      })
  );
const column = () =>
  merge([
    cut(1.7, 0.5, 1.7, PLAIN, 0x9c957a, M4(0, 0.2, 0), 621),
    part(cyl(0.62, 0.7, 3.6, 14), 0xb0a888, M4(0, 2.2, 0), 0, 2),
    ...[0.9, 2.1, 3.3].map((y, i) => part(new THREE.TorusGeometry(0.68, 0.08, 5, 16).rotateX(Math.PI / 2), 0xc4bb9c, M4(0, y, 0, 0, i))),
    cut(1.5, 0.45, 1.5, COURSE, 0xc4bb9c, M4(0, 4.1, 0.1, 0.08, 0.1, 0.06), 622),
    part(rock(0.5, 0.3, 623, 0), 0x9c957a, M4(0.8, 0.2, 0.7)),
    part(rock(0.36, 0.3, 624, 0), 0xb0a888, M4(-0.9, 0.15, 0.5))
  ]);
export const blows = {
  wall: {
    frost: () => thing('ice', () => geo('blowIce', () => spikes(601, 9, 1.9, 3.3)), ice),
    leviathan: () => thing('jet', () => geo('blowJet', jet), spray, false),
    guardian: () => thing('column', () => geo('blowColumn', column), stone)
  },
  ridge: {
    frost: () => thing('ridge', () => geo('blowRidge', () => spikes(602, 22, 8.6, 0.72)), ice),
    leviathan: () => thing('crest', () => geo('blowCrest', crest), foam, false)
  }
};
/* one of each, for the moment the game starts: what they are drawn with is then ready (main.js) */
export const sample = (shape) => [
  ...[...Object.values(blows.wall), ...Object.values(blows.ridge)].map((f) => f()),
  flash(shape),
  /* the guardian's broken stones are many of one kind */
  take('blow_grit', () => new THREE.InstancedMesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), stone(), 1))
];
/* lightning that strikes one lane and stands in it for a moment */
export const flash = (shape) =>
  take('blow_bolt', () => {
    const g = new THREE.Group(),
      a = new THREE.Mesh(
        geo('blowBolt', () => shape(641, 26)),
        mat('bolt', () => OBMAT.soft(0xcfeaff, 1, true, null))
      ),
      b = new THREE.Mesh(
        geo('blowScorch', () => new THREE.CircleGeometry(1.15, 26).applyMatrix4(M4(0, 0.05, 0, -Math.PI / 2, 0, 0, 1, 1, 1.25))),
        mat('scorch', () => OBMAT.soft(0x9fd4ff, 0.75, true))
      );
    for (const o of [a, b]) {
      o.frustumCulled = false;
      o.renderOrder = 6;
      g.add(o);
    }
    g.userData = { a, b };
    stage.scene.add(g);
    return g;
  });
