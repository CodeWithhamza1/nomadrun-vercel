import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { audio } from '../audio/audio.js';
import { BIOME_LEN, LANE } from '../core/constants.js';
import { buzz, clamp, damp, lerp, pick, rand, seeded, smooth } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { BIOMES, JUNGLE, beforeJungle, biomeAt, natural } from '../data/biomes.js';
import { hero } from '../data/heroes.js';
import { JINN } from '../data/jinn.js';
import { cobra } from './cobra.js';
import { titan } from './titans.js';
import { debris } from './debris.js';
import { mind } from './jinn-mind.js';
import { FEARS } from '../data/combos.js';
import { PAY } from '../data/economy.js';
import { forks } from './forks.js';
import { hoard } from './hoard.js';
import { riddle } from './riddle.js';
import { satchel } from './satchel.js';
import { GEO, OBMAT } from './obstacles.js';
import { coins, powers } from './powerups.js';
import { tune } from '../data/levels.js';
import { events } from './events.js';
import { comboUp, slip } from './rules.js';
import { found } from './shards.js';
import { G, p, state } from './state.js';
import { track } from './track.js';
import { profile } from '../player/profile.js';
import { M4, cone, cyl, lathe, merge, part, rock } from '../render/geometry.js';
import { stdMat } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';
import { ui } from '../ui/ui.js';
import { BEND_GLSL, bend } from '../world/path.js';

export const warden = {
  on: false,
  st: 'away',
  t: 0,
  pos: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  goal: new THREE.Vector3(),
  shots: [],
  nextAt: 430,
  met: 0,
  banished: 0,
  heat: 0,
  build() {
    mind.load();
    const root = (this.root = new THREE.Group());
    this.kind = JINN[0];
    this.forms = [];
    this.fx = [];
    const mesh = (geo, m, par) => {
      const o = new THREE.Mesh(geo, m);
      o.frustumCulled = false;
      par.add(o);
      return o;
    };
    /* smokeless fire: a body of flowing flame, dark heart, bright edge, dissolving into a tail */
    const fire = (j) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: true,
        side: THREE.DoubleSide,
        /* he stands on the same winding, climbing trail as everything else: without this a hill hid him up to the waist */
        uniforms: {
          ...bend,
          uTime: U.uTime,
          uNoise: U.uNoise,
          uCore: { value: new THREE.Color(j.core) },
          uHot: { value: new THREE.Color(j.hot) },
          uTip: { value: new THREE.Color(j.tip) },
          uFl: { value: 0 },
          uLoose: { value: j.id === 'ghul' ? 1 : 0.55 }
        },
        vertexShader: `${BEND_GLSL} uniform float uTime,uFl,uLoose; attribute float aGlow; attribute vec3 color; varying vec3 vN,vV,vP; varying float vG,vS; void main(){ vec3 q=position; vS=1.0-color.r; float fr=clamp((1.35-q.y)*0.8,0.0,1.0)*step(aGlow,0.5)*color.r; float a=uTime*4.0; q.x+=(sin(q.y*5.0-a+q.z*3.0)*0.09+sin(q.y*11.0-a*1.7)*0.035)*(0.14+0.11*color.r+fr*1.5)*uLoose; q.z+=cos(q.y*4.3-a*0.9+q.x*3.0)*0.08*(0.14+0.11*color.r+fr*1.4)*uLoose; q+=normal*(sin(q.y*9.0-a*2.0+q.x*8.0)*0.018+uFl*0.05); vP=position; vG=aGlow; vec4 mv=modelViewMatrix*vec4(q,1.0); vN=normalize(normalMatrix*normal); vV=-mv.xyz; gl_Position=projectionMatrix*bendView(mv); }`,
        fragmentShader: `uniform sampler2D uNoise; uniform float uTime,uFl; uniform vec3 uCore,uHot,uTip; varying vec3 vN,vV,vP; varying float vG,vS; void main(){
        vec2 uv=vec2(atan(vP.x,vP.z+0.4)*0.32,vP.y*0.24); float n=texture2D(uNoise,uv*1.6+vec2(0.0,-uTime*0.42)).r, m=texture2D(uNoise,uv*3.7+vec2(uTime*0.05,-uTime*0.85)).g; float f=n*0.62+m*0.38, rim=pow(clamp(1.0-abs(dot(normalize(vN),normalize(vV))),0.0,1.0),1.7);
        vec3 N=normalize(vN); if(dot(N,vV)<0.0) N=-N; float lit=0.62+0.62*pow(clamp(dot(N,normalize(vec3(0.35,0.75,0.5)))*0.5+0.5,0.0,1.0),1.6), dt=texture2D(uNoise,uv*9.0+vec2(uTime*0.03,-uTime*0.5)).b;
        /* molten cracks that crawl under the smoke */
        float cr=abs(texture2D(uNoise,uv*2.6+vec2(m*0.12,-uTime*0.06)).g-0.5), vein=smoothstep(0.075,0.0,cr)*(0.55+0.45*sin(uTime*3.0+vP.y*6.0))*step(vG,0.5);
        float h=clamp(rim*1.05+smoothstep(0.42,0.78,f)*0.7+(dt-0.5)*0.35,0.0,1.6); vec3 c=mix(uCore,uHot,smoothstep(0.28,0.95,h)); c=mix(c,uTip,smoothstep(0.95,1.5,h)); c*=(0.8+h*0.75)*lit; c+=mix(uHot,uTip,0.45)*vein*1.15; if(vG>0.5) c=mix(uTip*2.6,vec3(3.0),vG-1.0);
        float tail=max(vS,smoothstep(-0.55,1.25,vP.y+(f-0.5)*1.5)); if(vG<0.5&&tail<0.32) discard; c+=uHot*uFl*0.5; gl_FragColor=vec4(c,vG>0.5?1.0:min(0.97,tail+rim*0.3));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
      });
    const limb = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v))), 16, r, 9),
      P = (g, m, glow = 0) => part(g, 0xffffff, m, glow),
      eyes = (y, z, w, s, tilt) =>
        [-1, 1].map((k) => P(new THREE.SphereGeometry(s, 10, 8), M4(k * w, y, z, 0, 0, k * tilt, 1.7, 0.75, 0.6), 1.4));
    /* tongues of flame streaming up off shoulders and crown */
    const tongues = (list) => list.map(([x, y, z, h, r, lx, lz]) => P(cone(r, h, 7).translate(0, h / 2, 0), M4(x, y, z, lz, 0, lx)));
    const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, g = 0) => P(new THREE.SphereGeometry(r, 12, 9), M4(x, y, z, 0, 0, 0, sx, sy, sz), g),
      both = (f) => [f(-1), f(1)],
      B = (w, h, d, m, g = 0) => P(new THREE.BoxGeometry(w, h, d), m, g);
    /* brow, nose, cheekbones, teeth: gives every head a readable face behind the glow */
    const face = (y, z, w, o = {}) => [
      ...both((k) => P(cyl(0.028, 0.02, w * 1.25, 7), M4(k * w * 0.95, y + 0.062, z + 0.012, 0, 0, Math.PI / 2 + k * (o.brow || -0.34)))),
      P(cone(0.036, 0.17, 6), M4(0, y - 0.035, z + 0.03, -0.22)),
      ...both((k) => ball(0.05, k * w * 1.15, y - 0.085, z - 0.035, 1.1, 0.6, 0.8)),
      ...(o.teeth
        ? Array.from({ length: o.teeth }, (_, i) => {
            const u = (i / (o.teeth - 1)) * 2 - 1;
            return P(
              cone(0.017 + (Math.abs(u) > 0.6 ? 0.009 : 0), 0.06 + (Math.abs(u) > 0.6 && Math.abs(u) < 0.95 ? 0.05 : 0), 5),
              M4(u * w * 1.05, y - 0.165 - Math.abs(u) * -0.012, z - Math.abs(u) * 0.045 - 0.01, Math.PI),
              1.25
            );
          })
        : [])
    ];
    /* chest, collar bones, belly and spine laid over the core */
    const flesh = (y, w, d, k2 = 1) => [
      ...both((k) => ball(0.2 * k2, k * w * 0.46, y, d, 1.1, 0.78, 0.5)),
      ...both((k) =>
        P(
          limb(
            [
              [k * 0.04, y + 0.24, d * 0.7],
              [k * w * 0.5, y + 0.3, d * 0.62],
              [k * w, y + 0.27, d * 0.1]
            ],
            0.026 * k2
          )
        )
      ),
      ...[0, 1, 2].flatMap((i) => both((k) => ball(0.082 * k2, k * 0.088 * k2, y - 0.27 - i * 0.16, d - 0.04 - i * 0.025, 1, 0.82, 0.5))),
      ...Array.from({ length: 6 }, (_, i) => P(cone(0.045, 0.17, 5), M4(0, y + 0.25 - i * 0.2, -d - 0.06, -1.9)))
    ];
    const horn = (x, y, z, L, curl, r) => {
      const pts = Array.from({ length: 6 }, (_, i) => {
          const u = i / 5;
          return [x + Math.sign(x) * Math.sin(u * curl) * L * 0.55, y + u * L * 0.8, z - Math.sin(u * 2.2) * L * 0.28];
        }),
        c = new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v))),
        g = new THREE.TubeGeometry(c, 18, r, 7),
        q = g.attributes.position,
        a = new THREE.Vector3();
      for (let i = 0; i < q.count; i++) {
        const u = Math.floor(i / 8) / 18,
          o = c.getPointAt(Math.min(1, u)),
          s = (1 - u * 0.92) * (1 + 0.13 * Math.sin(u * 44));
        a.fromBufferAttribute(q, i).sub(o).multiplyScalar(s).add(o);
        q.setXYZ(i, a.x, a.y, a.z);
      }
      g.computeVertexNormals();
      return P(g);
    };
    const G = (g, m, col = 0xffcf5e, glow = 0.18) => part(g, col, m, glow),
      chain = (pts, n, r = 0.036) => {
        const c = new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v)));
        return Array.from({ length: n }, (_, i) => {
          const o = c.getPointAt(i / (n - 1));
          return G(new THREE.TorusGeometry(r, r * 0.3, 5, 10), M4(o.x, o.y, o.z, i % 2 ? 1.57 : 0.3, i % 2 ? 0.5 : 0, i * 0.4));
        });
      };
    const gold = (this.gold = stdMat(null, { rough: 0.28, metal: 0.7, glowK: 0.5, ao: 0 }));
    for (const j of JINN) {
      const g = new THREE.Group(),
        F = fire(j),
        head = new THREE.Group(),
        aL = new THREE.Group(),
        aR = new THREE.Group();
      let torso,
        skull,
        arm,
        trim = [],
        wear = [],
        sat = [],
        hy = 2.5,
        ay = 2.1,
        ax = 0.5;
      if (j.id === 'ghul') {
        // gaunt, stooped, long reach, beast-like muzzle
        torso = [
          P(
            lathe(
              [
                [0.02, -0.9],
                [0.2, -0.3],
                [0.3, 0.4],
                [0.24, 0.95],
                [0.2, 1.3],
                [0.34, 1.75],
                [0.4, 2.05],
                [0.24, 2.3],
                [0.12, 2.42]
              ],
              26
            ),
            M4(0, 0, 0, 0.16, 0, 0, 1, 1, 0.8)
          ),
          ...[0, 1, 2, 3].flatMap((i) =>
            [-1, 1].map((k) =>
              P(
                limb(
                  [
                    [k * 0.04, 1.4 + i * 0.16, 0.42],
                    [k * 0.24, 1.42 + i * 0.16, 0.36],
                    [k * 0.34, 1.5 + i * 0.16, 0.08]
                  ],
                  0.028
                ),
                null
              )
            )
          ),
          ...tongues([
            [0.2, 2.1, -0.3, 0.5, 0.1, -0.3, -0.7],
            [-0.2, 2.1, -0.3, 0.6, 0.1, 0.3, -0.7],
            [0, 1.8, -0.34, 0.6, 0.12, 0, -0.9]
          ])
        ];
        skull = [
          P(new THREE.SphereGeometry(0.24, 18, 14), M4(0, 0.05, 0.04, 0, 0, 0, 0.9, 1, 1.05)),
          P(cone(0.17, 0.5, 10), M4(0, -0.07, 0.34, 1.72, 0, 0, 1, 1, 0.8)),
          ...[-1, 1].map((k) => P(cone(0.09, 0.42, 7), M4(k * 0.19, 0.3, -0.06, -0.35, 0, k * -0.35))),
          ...eyes(0.1, 0.235, 0.1, 0.04, -0.35),
          P(new THREE.BoxGeometry(0.2, 0.018, 0.02), M4(0, -0.13, 0.49), 1.1)
        ];
        arm = [
          P(
            limb(
              [
                [0, 0, 0],
                [0.16, -0.55, 0.08],
                [0.1, -1.1, 0.3],
                [0.06, -1.55, 0.5]
              ],
              0.085
            )
          ),
          ...[0, 1, 2, 3].map((i) => P(cone(0.03, 0.5, 6), M4(0.06 + (i - 1.5) * 0.07, -1.78, 0.6, 2.75, 0, (i - 1.5) * -0.13)))
        ];
        ay = 2.12;
        ax = 0.4;
        hy = 2.42;
      } else if (j.id === 'silat') {
        // tall, veiled, hair streaming as flame
        torso = [
          P(
            lathe(
              [
                [0.05, -1],
                [0.34, -0.4],
                [0.5, 0.2],
                [0.36, 0.9],
                [0.22, 1.35],
                [0.27, 1.75],
                [0.31, 2.02],
                [0.16, 2.25],
                [0.09, 2.45]
              ],
              28
            ),
            M4(0, 0, 0, 0, 0, 0, 1, 1, 0.78)
          ),
          P(
            lathe(
              [
                [0.75, 0.3],
                [0.5, 1],
                [0.36, 1.55],
                [0.33, 1.95]
              ],
              24
            ),
            M4(0, 0, -0.08, 0, 0, 0, 1, 1, 0.8)
          ),
          ...Array.from({ length: 11 }, (_, i) => {
            const t = (i / 10 - 0.5) * 2.7;
            return P(
              limb(
                [
                  [Math.sin(t) * 0.16, 2.8, -0.05],
                  [Math.sin(t) * 0.38, 2.5, -0.2 - Math.cos(t) * 0.12],
                  [Math.sin(t) * 0.56, 1.9, -0.34],
                  [Math.sin(t) * 0.8, 1.1 + (i % 3) * 0.2, -0.5]
                ],
                0.055
              )
            );
          })
        ];
        skull = [
          P(new THREE.SphereGeometry(0.2, 18, 14), M4(0, 0.08, 0.04, 0, 0, 0, 0.9, 1.18, 0.95)),
          ...eyes(0.11, 0.215, 0.078, 0.034, -0.28)
        ];
        trim = [
          part(new THREE.TorusGeometry(0.2, 0.018, 6, 26), 0xffd27a, M4(0, 0.2, 0.03, 1.35), 0.2),
          part(new THREE.OctahedronGeometry(0.045, 0), 0xffe9b0, M4(0, 0.22, 0.24), 0.8),
          part(
            lathe(
              [
                [0.19, -0.2],
                [0.2, -0.06],
                [0.185, 0.06]
              ],
              18
            ),
            0x7a1442,
            M4(0, 0.01, 0.05),
            0.15
          )
        ];
        arm = [
          P(
            limb(
              [
                [0, 0, 0],
                [0.13, -0.42, 0.04],
                [0.15, -0.85, 0.2],
                [0.1, -1.15, 0.42]
              ],
              0.062
            )
          ),
          ...[0, 1, 2, 3].map((i) => P(cone(0.018, 0.28, 6), M4(0.1 + (i - 1.5) * 0.045, -1.28, 0.5, 2.6, 0, (i - 1.5) * -0.12)))
        ];
        ax = 0.33;
        hy = 2.62;
      } else if (j.id === 'marid') {
        // giant, winged
        torso = [
          P(
            lathe(
              [
                [0.04, -1],
                [0.3, -0.35],
                [0.42, 0.3],
                [0.36, 0.95],
                [0.42, 1.35],
                [0.58, 1.8],
                [0.62, 2.08],
                [0.36, 2.32],
                [0.16, 2.46]
              ],
              30
            ),
            M4(0, 0, 0, 0, 0, 0, 1.05, 1, 0.74)
          ),
          ...[-1, 1].flatMap((k) =>
            Array.from({ length: 7 }, (_, i) =>
              P(
                limb(
                  [
                    [k * 0.25, 2.1, -0.3],
                    [k * (0.9 + i * 0.08), 2.75 - i * 0.18, -0.5],
                    [k * (1.75 - i * 0.07), 2.9 - i * 0.42, -0.55],
                    [k * (2.25 - i * 0.17), 2.4 - i * 0.52, -0.5]
                  ],
                  0.075 - i * 0.004
                )
              )
            )
          ),
          ...[-1, 1].map((k) => P(new THREE.SphereGeometry(0.27, 14, 10), M4(k * 0.55, 2.1, 0)))
        ];
        skull = [
          P(new THREE.SphereGeometry(0.26, 18, 14), M4(0, 0.08, 0.02, 0, 0, 0, 0.92, 1.12, 0.98)),
          P(cone(0.16, 0.55, 9), M4(0, -0.3, 0.16, Math.PI - 0.2)),
          ...eyes(0.12, 0.255, 0.1, 0.042, -0.4)
        ];
        trim = [
          part(new THREE.TorusGeometry(0.25, 0.032, 6, 26), 0xffcf5e, M4(0, 0.24, 0.01, 1.45), 0.2),
          ...[0, 1, 2, 3, 4].map((i) =>
            part(
              cone(0.04, 0.2 + (i === 2 ? 0.12 : 0), 5),
              0xffcf5e,
              M4(Math.sin((i - 2) * 0.5) * 0.25, 0.36, Math.cos((i - 2) * 0.5) * 0.25, 0.12),
              0.3
            )
          )
        ];
        arm = [
          P(
            limb(
              [
                [0, 0, 0],
                [0.26, -0.45, 0.02],
                [0.24, -0.95, 0.16],
                [0.12, -1.35, 0.4]
              ],
              0.15
            )
          ),
          P(new THREE.SphereGeometry(0.17, 12, 10), M4(0.12, -1.42, 0.45))
        ];
        ax = 0.62;
        hy = 2.68;
      } else if (j.id === 'shiqq') {
        // two halves of one body, joined by a burning seam that runs from the brow to the belly
        torso = [
          P(
            lathe(
              [
                [0.03, -1],
                [0.24, -0.3],
                [0.4, 0.4],
                [0.32, 0.95],
                [0.36, 1.4],
                [0.5, 1.85],
                [0.5, 2.08],
                [0.26, 2.32],
                [0.13, 2.46]
              ],
              30
            ),
            M4(0, 0, 0, 0, 0, 0, 1.06, 1, 0.78)
          ),
          ...both((k) => ball(0.25, k * 0.47, 2.07, 0)),
          /* shards standing out of the shoulders and down the back */
          ...both((k) => P(cone(0.05, 0.42, 6), M4(k * 0.52, 2.3, -0.08, -0.3, 0, k * -0.5))),
          ...both((k) => P(cone(0.04, 0.32, 6), M4(k * 0.36, 2.36, -0.14, -0.4, 0, k * -0.25)))
        ];
        skull = [
          P(new THREE.SphereGeometry(0.29, 20, 15), M4(0, 0.05, 0.02, 0, 0, 0, 0.94, 1.15, 1)),
          ...eyes(0.1, 0.262, 0.115, 0.05, -0.34),
          P(new THREE.BoxGeometry(0.24, 0.025, 0.03), M4(0, -0.14, 0.275), 1.1),
          /* the seam over brow and chin */
          P(new THREE.BoxGeometry(0.022, 0.2, 0.03), M4(0, 0.27, 0.25, -0.5), 1.35),
          ...tongues([
            [0.12, 0.3, -0.06, 0.55, 0.1, -0.35, -0.3],
            [-0.12, 0.3, -0.06, 0.6, 0.1, 0.35, -0.3],
            [0, 0.34, -0.1, 0.7, 0.12, 0, -0.4]
          ])
        ];
        arm = [
          P(
            limb(
              [
                [0, 0, 0],
                [0.24, -0.5, 0.05],
                [0.2, -1.05, 0.25],
                [0.06, -1.55, 0.5]
              ],
              0.125
            )
          ),
          ...[0, 1, 2, 3].map((i) => P(cone(0.032, 0.5, 6), M4(0.04 + (i - 1.5) * 0.09, -1.8, 0.62, 2.7, 0, (i - 1.5) * -0.14)))
        ];
        ax = 0.5;
        hy = 2.52;
      } else if (j.id === 'khinzab') {
        // stooped whisperer: long hood, veils of breath, whispering tongues circling
        torso = [
          P(
            lathe(
              [
                [0.02, -1],
                [0.22, -0.4],
                [0.46, 0.2],
                [0.42, 0.9],
                [0.3, 1.4],
                [0.4, 1.8],
                [0.44, 2.05],
                [0.24, 2.3],
                [0.12, 2.5]
              ],
              28
            ),
            M4(0, 0, 0, 0.1, 0, 0, 1, 1, 0.8)
          ),
          ...Array.from({ length: 9 }, (_, i) => {
            const t = (i / 9) * 6.283;
            return P(
              limb(
                [
                  [Math.cos(t) * 0.3, 2.1, Math.sin(t) * 0.25],
                  [Math.cos(t + 0.7) * 0.8, 1.7, Math.sin(t + 0.7) * 0.6],
                  [Math.cos(t + 1.6) * 1.05, 1.1 + (i % 3) * 0.25, Math.sin(t + 1.6) * 0.85],
                  [Math.cos(t + 2.4) * 0.85, 0.5 + (i % 3) * 0.3, Math.sin(t + 2.4) * 0.7]
                ],
                0.04
              )
            );
          })
        ];
        skull = [
          P(
            lathe(
              [
                [0.32, -0.34],
                [0.34, -0.02],
                [0.29, 0.24],
                [0.16, 0.46],
                [0.02, 0.72]
              ],
              20
            ),
            M4(0, 0.03, -0.08, -0.18)
          ),
          P(new THREE.SphereGeometry(0.21, 16, 12), M4(0, 0.02, 0.08, 0, 0, 0, 0.9, 1.2, 0.9)),
          ...eyes(0.09, 0.27, 0.085, 0.03, 0.35),
          ...[-1, 0, 1].map((k) => P(new THREE.SphereGeometry(0.035, 8, 6), M4(k * 0.06, -0.13, 0.27, 0, 0, 0, 1, 1.5, 0.5), 1.2))
        ];
        arm = [
          P(
            limb(
              [
                [0, 0, 0],
                [0.18, -0.5, 0.1],
                [0.05, -0.95, 0.34],
                [-0.1, -1.1, 0.62]
              ],
              0.06
            )
          ),
          ...[0, 1, 2, 3, 4].map((i) => P(cone(0.016, 0.42, 5), M4(-0.1 + (i - 2) * 0.04, -1.16, 0.82, 1.9, 0, (i - 2) * -0.16)))
        ];
        ax = 0.36;
        hy = 2.58;
      } else if (j.id === 'ghawwas') {
        // the diver: broad shoulders, a long finned tail in place of legs, webbed hands
        torso = [
          P(
            lathe(
              [
                [0.02, -1.25],
                [0.12, -0.8],
                [0.22, -0.2],
                [0.31, 0.45],
                [0.3, 0.95],
                [0.33, 1.4],
                [0.5, 1.85],
                [0.52, 2.08],
                [0.27, 2.3],
                [0.15, 2.46]
              ],
              28
            ),
            M4(0, 0, 0, 0.05, 0, 0, 1, 1, 0.78)
          ),
          ...[-1, 1].map((k) => P(new THREE.SphereGeometry(0.24, 14, 10), M4(k * 0.52, 2.04, 0))),
          /* tail fan */
          ...[-2, -1, 0, 1, 2].map((i) =>
            P(cone(0.12, 0.95, 5).translate(0, -0.45, 0), M4(i * 0.05, -0.95, -0.05, 0.25, 0, i * 0.42, 1, 1, 0.22))
          ),
          /* the sail along his back and fins on the hips */
          ...Array.from({ length: 9 }, (_, i) =>
            P(cone(0.07, 0.62 - Math.abs(i - 3) * 0.06, 5), M4(0, 2.15 - i * 0.24, -0.34, -1.05, 0, 0, 0.35, 1, 1))
          ),
          ...[-1, 1].flatMap((k) =>
            [0, 1, 2].map((i) =>
              P(cone(0.07, 0.5, 5), M4(k * (0.4 - i * 0.05), 0.75 - i * 0.24, -0.05, -0.2, 0, k * -(1.9 + i * 0.15), 1, 1, 0.3))
            )
          )
        ];
        skull = [
          P(new THREE.SphereGeometry(0.26, 18, 14), M4(0, 0.06, 0.03, 0, 0, 0, 0.92, 1.12, 1.05)),
          P(new THREE.SphereGeometry(0.14, 12, 9), M4(0, -0.12, 0.17, 0, 0, 0, 1.1, 0.7, 1)),
          /* a crest that opens like a fan */
          ...[-3, -2, -1, 0, 1, 2, 3].map((i) =>
            P(
              cone(0.05, 0.62 - Math.abs(i) * 0.06, 5).translate(0, 0.28, 0),
              M4(0, 0.16, -0.08, -0.5 - Math.abs(i) * 0.05, 0, i * 0.3, 1, 1, 0.35)
            )
          ),
          ...[-1, 1].flatMap((k) =>
            [0, 1, 2].map((i) =>
              P(cone(0.035, 0.36, 5).translate(0, 0.16, 0), M4(k * 0.22, 0.04 - i * 0.06, 0, 0, 0, k * -(1.1 + i * 0.35), 1, 1, 0.4))
            )
          ),
          ...eyes(0.08, 0.27, 0.115, 0.05, -0.28)
        ];
        arm = [
          P(
            limb(
              [
                [0, 0, 0],
                [0.22, -0.42, 0.04],
                [0.22, -0.86, 0.2],
                [0.08, -1.2, 0.44]
              ],
              0.125
            )
          ),
          P(new THREE.SphereGeometry(0.14, 12, 9), M4(0.07, -1.26, 0.5)),
          ...[-2, -1, 0, 1, 2].map((i) =>
            P(cone(0.05, 0.42, 5).translate(0, -0.2, 0), M4(0.07 + i * 0.05, -1.3, 0.54, -0.7, 0, i * 0.26, 1, 1, 0.3))
          ),
          ...[0, 1, 2].map((i) => P(cone(0.05, 0.34, 5), M4(0.3, -0.5 - i * 0.18, 0.05 + i * 0.05, -0.3, 0, -1.6, 1, 1, 0.3)))
        ];
        ax = 0.55;
        hy = 2.55;
      } else if (j.id === 'qareen') {
        // the runner's own outline, in shadow
        torso = [
          P(
            lathe(
              [
                [0.36, -0.05],
                [0.34, 0.1],
                [0.3, 0.5],
                [0.24, 0.85],
                [0.3, 1.2],
                [0.34, 1.45],
                [0.22, 1.62],
                [0.13, 1.75]
              ],
              24
            ),
            M4(0, 0.55, 0, 0, 0, 0, 1, 1, 0.74)
          ),
          ...[-1, 1].map((k) =>
            P(
              limb(
                [
                  [k * 0.13, 0.7, 0],
                  [k * 0.15, 0.3, 0.1],
                  [k * 0.15, -0.1, -0.05],
                  [k * 0.14, -0.5, 0.05]
                ],
                0.11
              )
            )
          ),
          P(
            lathe(
              [
                [0.75, -0.2],
                [0.62, 0.5],
                [0.42, 1.2],
                [0.32, 1.55]
              ],
              24
            ),
            M4(0, 0.62, -0.16, 0, 0, 0, 1, 1, 0.55)
          ),
          P(new THREE.TorusGeometry(0.26, 0.05, 7, 22), M4(0, 1.05, 0, Math.PI / 2, 0, 0, 1, 0.8, 1))
        ];
        skull = [
          P(new THREE.SphereGeometry(0.2, 18, 14), M4(0, 0.02, 0.02, 0, 0, 0, 0.95, 1.1, 1)),
          ...[0, 1, 2, 3].map((i) =>
            P(new THREE.TorusGeometry(0.2 - i * 0.018, 0.06, 7, 22), M4(0, 0.12 + i * 0.045, 0, Math.PI / 2 + (i % 2 ? 0.2 : -0.16), 0, 0))
          ),
          P(
            lathe(
              [
                [0.3, -0.32],
                [0.25, -0.12],
                [0.2, 0.02]
              ],
              18
            )
          ),
          ...eyes(0.04, 0.195, 0.075, 0.03, -0.3)
        ];
        arm = [
          P(
            limb(
              [
                [0, 0, 0],
                [0.1, -0.35, 0],
                [0.1, -0.62, 0.14],
                [0.06, -0.85, 0.36]
              ],
              0.085
            )
          ),
          P(new THREE.SphereGeometry(0.085, 10, 8), M4(0.06, -0.9, 0.4))
        ];
        ax = 0.36;
        ay = 1.98;
        hy = 2.42;
      } else {
        // broad and powerful, mane of fire
        torso = [
          P(
            lathe(
              [
                [0.05, -0.9],
                [0.34, -0.2],
                [0.46, 0.4],
                [0.38, 0.95],
                [0.46, 1.35],
                [0.64, 1.75],
                [0.68, 2.02],
                [0.4, 2.28],
                [0.18, 2.4]
              ],
              30
            ),
            M4(0, 0, 0, 0.06, 0, 0, 1.04, 1, 0.8)
          ),
          ...[-1, 1].map((k) => P(new THREE.SphereGeometry(0.33, 14, 10), M4(k * 0.62, 2.05, 0))),
          ...tongues([
            [0.62, 2.2, -0.08, 0.75, 0.16, -0.35, -0.35],
            [-0.62, 2.2, -0.08, 0.75, 0.16, 0.35, -0.35],
            [0.4, 2.25, -0.22, 0.85, 0.15, -0.15, -0.5],
            [-0.4, 2.25, -0.22, 0.85, 0.15, 0.15, -0.5]
          ])
        ];
        skull = [
          P(new THREE.SphereGeometry(0.28, 18, 14), M4(0, 0.06, 0.04, 0, 0, 0, 1, 1, 0.98)),
          P(new THREE.BoxGeometry(0.34, 0.16, 0.2), M4(0, -0.15, 0.14)),
          ...tongues([
            [0, 0.22, 0, 0.8, 0.17, 0, -0.25],
            [0.14, 0.2, -0.02, 0.62, 0.13, -0.3, -0.3],
            [-0.14, 0.2, -0.02, 0.62, 0.13, 0.3, -0.3],
            [0.22, 0.08, -0.06, 0.5, 0.11, -0.6, -0.3],
            [-0.22, 0.08, -0.06, 0.5, 0.11, 0.6, -0.3]
          ]),
          ...eyes(0.09, 0.29, 0.115, 0.046, -0.42),
          P(new THREE.BoxGeometry(0.24, 0.035, 0.03), M4(0, -0.16, 0.25), 1.2)
        ];
        arm = [
          P(
            limb(
              [
                [0, 0, 0],
                [0.28, -0.42, 0.04],
                [0.26, -0.9, 0.2],
                [0.1, -1.25, 0.46]
              ],
              0.175
            )
          ),
          P(new THREE.SphereGeometry(0.22, 12, 10), M4(0.1, -1.32, 0.5))
        ];
        ax = 0.66;
        hy = 2.5;
      }
      if (j.id === 'ghul') {
        // ribs, matted mane, ragged wrappings, bones that circle him
        torso.push(
          ...flesh(1.86, 0.3, 0.2, 0.8),
          ...Array.from({ length: 9 }, (_, i) => {
            const t = (i - 4) * 0.24;
            return P(
              limb(
                [
                  [Math.sin(t) * 0.2, 2.3, -0.18],
                  [Math.sin(t) * 0.34, 2.05, -0.4],
                  [Math.sin(t) * 0.42, 1.6 - (i % 3) * 0.14, -0.5]
                ],
                0.038
              )
            );
          }),
          ...both((k) =>
            P(
              limb(
                [
                  [k * 0.16, 0.75, 0.1],
                  [k * 0.3, 0.2, 0.16],
                  [k * 0.22, -0.35, -0.05],
                  [k * 0.3, -0.8, -0.25]
                ],
                0.09
              )
            )
          )
        );
        skull.push(
          ...face(0.1, 0.22, 0.1, { teeth: 7, brow: -0.5 }),
          horn(-0.13, 0.2, -0.05, 0.5, 1.6, 0.05),
          horn(0.13, 0.2, -0.05, 0.5, 1.6, 0.05),
          ...both((k) => P(cone(0.05, 0.24, 6), M4(k * 0.25, 0.04, -0.06, 0, 0, k * -1.25)))
        );
        wear = [
          ...[0.55, 0.95, 1.32].map((y, i) =>
            G(new THREE.TorusGeometry(0.265 - i * 0.01, 0.022, 5, 22), M4(0, y, 0.02, 1.45 + i * 0.14, i * 0.2), 0x9a8666, 0)
          ),
          ...chain(
            [
              [-0.33, 2.08, 0.12],
              [0, 1.72, 0.34],
              [0.33, 2.08, 0.12]
            ],
            11
          )
        ];
        sat = Array.from({ length: 7 }, (_, i) => {
          const t = (i / 7) * 6.283,
            m = M4(Math.cos(t) * 1.25, 1.2 + Math.sin(t * 2) * 0.5, Math.sin(t) * 1.25, t, i, t * 2);
          return i % 2 ? G(cyl(0.02, 0.02, 0.3, 6), m, 0xe9dcc0, 0.1) : G(new THREE.SphereGeometry(0.07, 8, 6), m, 0xe9dcc0, 0.1);
        });
      } else if (j.id === 'silat') {
        // pleated veil, headdress of coins, mirrors in orbit
        torso.push(
          ...both((k) =>
            P(
              limb(
                [
                  [k * 0.05, 2.05, 0.2],
                  [k * 0.16, 1.75, 0.26],
                  [k * 0.1, 1.4, 0.24]
                ],
                0.026
              )
            )
          ),
          ...Array.from({ length: 13 }, (_, i) => {
            const t = (i / 12 - 0.5) * 2.9 + Math.PI / 2;
            return P(
              limb(
                [
                  [Math.cos(t) * 0.24, 1.3, Math.sin(t) * 0.2],
                  [Math.cos(t) * 0.42, 0.75, Math.sin(t) * 0.36],
                  [Math.cos(t) * 0.56, 0.1, Math.sin(t) * 0.5],
                  [Math.cos(t) * 0.5, -0.55, Math.sin(t) * 0.42]
                ],
                0.03
              )
            );
          })
        );
        skull.push(
          ...face(0.11, 0.2, 0.078, { brow: -0.2 }),
          P(new THREE.TorusGeometry(0.05, 0.014, 6, 14, 3.1), M4(0, -0.075, 0.2, 0, 0, Math.PI), 1)
        );
        wear = [
          G(new THREE.TorusGeometry(0.25, 0.026, 6, 28), M4(0, 1.32, 0, 1.57, 0, 0, 1, 0.8, 1)),
          ...Array.from({ length: 13 }, (_, i) => {
            const t = (i / 12 - 0.5) * 3 + Math.PI / 2;
            return G(
              new THREE.OctahedronGeometry(0.032, 0),
              M4(Math.cos(t) * 0.26, 1.22 - (i % 2) * 0.06, Math.sin(t) * 0.22, 0, 0, 0, 1, 1.7, 0.6),
              i % 2 ? 0xffe9b0 : 0xff6fb0,
              0.5
            );
          }),
          ...chain(
            [
              [-0.2, 2.02, 0.16],
              [0, 1.88, 0.28],
              [0.2, 2.02, 0.16]
            ],
            9,
            0.022
          )
        ];
        trim.push(
          ...Array.from({ length: 9 }, (_, i) => {
            const t = (i - 4) * 0.3;
            return G(
              cyl(0.022, 0.022, 0.006, 8),
              M4(Math.sin(t) * 0.205, 0.14 - (i % 2) * 0.03, Math.cos(t) * 0.2 + 0.03, 1.57),
              0xffd98a,
              0.4
            );
          }),
          ...both((k) => G(new THREE.TorusGeometry(0.05, 0.009, 5, 16), M4(k * 0.2, -0.06, 0.02, 0, 1.3), 0xffd98a, 0.4))
        );
        sat = Array.from({ length: 6 }, (_, i) => {
          const t = (i / 6) * 6.283,
            m = M4(Math.cos(t) * 1.15, 1.6 + Math.sin(t * 3) * 0.4, Math.sin(t) * 1.15, 0, -t, i * 0.6);
          return [
            G(new THREE.OctahedronGeometry(0.12, 0), m.clone().multiply(M4(0, 0, 0, 0, 0, 0, 0.8, 1.2, 0.12)), 0xffe6f2, 0.9),
            G(new THREE.TorusGeometry(0.13, 0.014, 5, 18), m)
          ];
        }).flat();
      } else if (j.id === 'marid') {
        // armour of gold, feathered wings, water bound around him
        torso.push(
          ...flesh(1.9, 0.52, 0.36, 1.35),
          ...both((k) =>
            Array.from({ length: 6 }, (_, i) => {
              const y = 2.55 - i * 0.3,
                x = k * (1.1 + i * 0.06);
              return P(
                new THREE.PlaneGeometry(0.9 - i * 0.06, 0.34).translate(k * 0.32, -0.1, 0),
                M4(x, y, -0.54 - i * 0.012, 0.12, k * 0.28, k * (-0.35 - i * 0.12))
              );
            })
          ).flat()
        );
        skull.push(
          ...face(0.13, 0.245, 0.1, { brow: -0.42 }),
          ...Array.from({ length: 5 }, (_, i) =>
            P(
              limb(
                [
                  [(i - 2) * 0.05, -0.16, 0.2],
                  [(i - 2) * 0.075, -0.4, 0.26],
                  [(i - 2) * 0.06, -0.68 + Math.abs(i - 2) * 0.07, 0.2]
                ],
                0.034
              )
            )
          ),
          ...both((k) =>
            P(
              limb(
                [
                  [k * 0.03, -0.085, 0.25],
                  [k * 0.13, -0.1, 0.22],
                  [k * 0.22, -0.2, 0.14]
                ],
                0.022
              )
            )
          )
        );
        wear = [
          G(new THREE.TorusGeometry(0.5, 0.05, 7, 30), M4(0, 1.02, 0, 1.57, 0, 0, 0.84, 0.66, 1)),
          G(new THREE.OctahedronGeometry(0.13, 0), M4(0, 1.02, 0.34, 0, 0, 0, 1, 1, 0.5), 0x7fe0ff, 0.9),
          ...Array.from({ length: 9 }, (_, i) => {
            const t = (i - 4) * 0.3 + Math.PI / 2;
            return G(
              new THREE.BoxGeometry(0.1, 0.34 - Math.abs(i - 4) * 0.03, 0.02),
              M4(Math.cos(t) * 0.46, 0.82, Math.sin(t) * 0.36, 0.12, Math.PI / 2 - t),
              i % 2 ? 0xffcf5e : 0xd9992e,
              0.1
            );
          }),
          ...both((k) =>
            [0, 1].map((i) =>
              G(
                new THREE.SphereGeometry(0.31 - i * 0.03, 14, 6, 0, 6.3, 0, 1.1),
                M4(k * (0.57 + i * 0.03), 2.12 - i * 0.1, 0, 0, 0, k * -0.4)
              )
            )
          ).flat(),
          ...chain(
            [
              [-0.5, 2.16, 0.16],
              [-0.2, 1.8, 0.42],
              [0, 1.72, 0.46],
              [0.2, 1.8, 0.42],
              [0.5, 2.16, 0.16]
            ],
            17,
            0.045
          ),
          G(new THREE.OctahedronGeometry(0.1, 0), M4(0, 1.62, 0.47, 0, 0, 0, 1, 1.4, 0.5), 0x7fe0ff, 0.9)
        ];
        trim.push(
          G(new THREE.OctahedronGeometry(0.05, 0), M4(0, 0.3, 0.27, 0, 0, 0, 1, 1.4, 0.6), 0x7fe0ff, 1),
          ...both((k) => G(new THREE.TorusGeometry(0.065, 0.013, 5, 16), M4(k * 0.26, -0.06, 0.02, 0, 1.4)))
        );
        sat = Array.from({ length: 9 }, (_, i) => {
          const t = (i / 9) * 6.283;
          return G(
            new THREE.IcosahedronGeometry(0.07 + (i % 3) * 0.045, 1),
            M4(Math.cos(t) * 1.5, 0.9 + Math.sin(t * 2) * 0.55, Math.sin(t) * 1.5, 0, 0, 0, 1, 1.25, 1),
            0x8fdcff,
            0.75
          );
        });
      } else if (j.id === 'ifrit') {
        // ram horns, broken chains, embers and slabs of cooled rock
        torso.push(
          ...flesh(1.86, 0.56, 0.4, 1.5),
          ...Array.from({ length: 8 }, (_, i) => {
            const t = (i / 8) * 6.283;
            return P(rock(0.16, 0.3, i + 500, 0), M4(Math.cos(t) * 0.52, 0.55 + (i % 3) * 0.2, Math.sin(t) * 0.4, i, t, 0, 1, 0.7, 0.5));
          }),
          ...both((k) =>
            P(
              limb(
                [
                  [k * 0.2, 0.5, 0.05],
                  [k * 0.36, 0.05, 0.12],
                  [k * 0.3, -0.45, -0.05],
                  [k * 0.36, -0.95, 0.08]
                ],
                0.17
              )
            )
          )
        );
        skull.push(
          ...face(0.13, 0.27, 0.11, { teeth: 6, brow: -0.52 }),
          horn(-0.2, 0.2, -0.02, 0.85, 2.7, 0.085),
          horn(0.2, 0.2, -0.02, 0.85, 2.7, 0.085),
          ...both((k) => P(cone(0.03, 0.16, 6), M4(k * 0.09, -0.1, 0.29, 0, 0, 0)))
        );
        wear = [
          G(new THREE.TorusGeometry(0.47, 0.055, 7, 28), M4(0, 0.98, 0, 1.57, 0, 0, 1, 0.8, 1), 0x8a5a2a, 0),
          G(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 10), M4(0, 0.98, 0.4, 1.57), 0xffcf5e, 0.25)
        ];
        wear.forEach((g) => {
          g.computeVertexNormals();
        });
        sat = Array.from({ length: 10 }, (_, i) => {
          const t = (i / 10) * 6.283;
          return G(
            rock(0.08 + (i % 3) * 0.035, 0.3, i + 520, 0),
            M4(Math.cos(t) * 1.4, 1.1 + Math.sin(t * 3) * 0.7, Math.sin(t) * 1.4, i, t, 0),
            i % 2 ? 0x3a2018 : 0xff7a22,
            i % 2 ? 0.1 : 1.2
          );
        });
      } else if (j.id === 'shiqq') {
        // ribs on both sides of the seam, and the heart that holds the halves together
        torso.push(
          ...flesh(1.86, 0.4, 0.28, 1.02),
          ...both((k) =>
            [0, 1, 2, 3].map((i) =>
              P(
                limb(
                  [
                    [k * 0.05, 1.56 - i * 0.17, 0.315 - i * 0.012],
                    [k * 0.24, 1.53 - i * 0.17, 0.25],
                    [k * 0.36, 1.6 - i * 0.17, 0.04]
                  ],
                  0.026
                )
              )
            )
          ).flat(),
          ...[0, 1, 2, 3, 4, 5, 6].map((i) =>
            P(
              new THREE.BoxGeometry(0.03 + (i % 2) * 0.014, 0.2, 0.03),
              M4((i % 2 ? 1 : -1) * 0.012, 2.12 - i * 0.18, 0.345 - Math.abs(i - 1.5) * 0.012, 0, 0, i % 2 ? 0.16 : -0.16),
              1.3
            )
          ),
          P(new THREE.IcosahedronGeometry(0.1, 1), M4(0, 1.74, 0.34, 0, 0, 0, 1, 1.25, 0.6), 1.5),
          ...Array.from({ length: 12 }, (_, i) => {
            const t = (i / 12) * 6.283;
            return P(
              limb(
                [
                  [Math.sin(t) * 0.32, 0.6, Math.cos(t) * 0.26],
                  [Math.sin(t) * 0.42, 0, Math.cos(t) * 0.34],
                  [Math.sin(t + 0.3) * 0.36, -0.6 - (i % 3) * 0.2, Math.cos(t + 0.3) * 0.28]
                ],
                0.045
              )
            );
          })
        );
        skull.push(
          ...face(0.1, 0.27, 0.115, { teeth: 7, brow: -0.4 }),
          horn(0.17, 0.24, -0.04, 0.66, 2, 0.062),
          horn(-0.17, 0.24, -0.04, 0.66, 2, 0.062),
          ...both((k) => P(cone(0.05, 0.3, 6), M4(k * 0.3, 0.08, -0.04, 0, 0, k * -1.2)))
        );
        wear = [
          G(new THREE.TorusGeometry(0.37, 0.026, 6, 26), M4(0, 1, 0, 1.57, 0, 0, 1, 0.8, 1), 0xc9b26a, 0.1),
          ...chain(
            [
              [-0.42, 2.14, 0.2],
              [0, 1.92, 0.42],
              [0.42, 2.14, 0.2]
            ],
            13,
            0.03
          )
        ];
        sat = Array.from({ length: 12 }, (_, i) => {
          const t = (i / 12) * 6.283;
          return G(
            new THREE.SphereGeometry(0.03 + (i % 3) * 0.012, 7, 5),
            M4(Math.cos(t) * (1 + (i % 2) * 0.4), 0.8 + ((i * 0.37) % 1.8), Math.sin(t) * (1 + (i % 2) * 0.4)),
            0xd8ff7a,
            1.6
          );
        });
      } else if (j.id === 'ghawwas') {
        // pearls on a cord, a rope over one shoulder, more pearls and a trident drifting round him
        torso.push(...flesh(1.86, 0.42, 0.26, 1.05));
        skull.push(...face(0.05, 0.25, 0.08, { teeth: 7, brow: -0.36 }));
        wear = [
          ...Array.from({ length: 15 }, (_, i) => {
            const t = (i / 14 - 0.5) * 3.2;
            return G(
              new THREE.SphereGeometry(0.052 + (i === 7 ? 0.04 : 0), 10, 8),
              M4(Math.sin(t) * 0.44, 2 - Math.cos(t) * 0.24, 0.2 + Math.cos(t) * 0.18),
              0xfff3e0,
              0.55
            );
          }),
          /* a rope over one shoulder */
          G(
            new THREE.TorusGeometry(0.62, 0.03, 6, 34),
            M4(0, 1.45, 0.02, 0, 0, 0.75, 0.62, 1.12, 1).multiply(M4(0, 0, 0, 0.35)),
            0xd8b880,
            0.12
          ),
          G(new THREE.TorusGeometry(0.34, 0.035, 6, 26), M4(0, 0.72, 0.02, 1.5, 0, 0, 1, 0.8, 1), 0xffcf5e, 0.25)
        ];
        sat = [
          ...Array.from({ length: 6 }, (_, i) => {
            const t = (i / 6) * 6.283;
            return G(
              new THREE.SphereGeometry(0.085, 12, 9),
              M4(Math.cos(t) * 1.35, 1.4 + Math.sin(t * 2) * 0.45, Math.sin(t) * 1.35),
              0xfff3e0,
              0.9
            );
          }),
          ...[0, 3.14].flatMap((t) => {
            const m = M4(Math.cos(t) * 1.05, 1.5, Math.sin(t) * 1.05, 0, -t, 0.12);
            return [
              G(cyl(0.025, 0.025, 2.1, 7), m.clone(), 0x8a6a3a, 0),
              ...[-1, 0, 1].map((k) => G(cone(0.035, 0.4, 5), m.clone().multiply(M4(k * 0.12, 1.2, 0)), 0xeafcff, 0.7)),
              G(new THREE.BoxGeometry(0.3, 0.035, 0.035), m.clone().multiply(M4(0, 1.02, 0)), 0xffcf5e, 0.3)
            ];
          })
        ];
      } else if (j.id === 'khinzab') {
        // layered cowl, many whispering mouths, drifting veils
        torso.push(
          ...[0, 1, 2].map((i) =>
            P(
              lathe(
                [
                  [0.47 + i * 0.05, 1.95 - i * 0.3],
                  [0.4 + i * 0.03, 2.12 - i * 0.28],
                  [0.25, 2.34 - i * 0.2]
                ],
                26
              ),
              M4(0, 0, 0, 0.08 + i * 0.03, 0, 0, 1, 1, 0.84)
            )
          ),
          ...Array.from({ length: 12 }, (_, i) => {
            const t = (i / 12) * 6.283;
            return P(
              limb(
                [
                  [Math.cos(t) * 0.4, 0.95, Math.sin(t) * 0.34],
                  [Math.cos(t) * 0.5, 0.35, Math.sin(t) * 0.42],
                  [Math.cos(t + 0.3) * 0.42, -0.5 - (i % 3) * 0.2, Math.sin(t + 0.3) * 0.36]
                ],
                0.036
              )
            );
          })
        );
        skull.push(
          ...both((k) =>
            P(
              limb(
                [
                  [k * 0.2, 0.1, 0.14],
                  [k * 0.28, -0.12, 0.12],
                  [k * 0.2, -0.42, 0.16]
                ],
                0.03
              )
            )
          ),
          P(new THREE.TorusGeometry(0.27, 0.026, 6, 24, 4.4), M4(0, 0.06, 0.1, 0.1, 0, -0.63)),
          P(cone(0.05, 0.5, 7), M4(0, 0.82, -0.2, -0.6))
        );
        wear = [
          ...chain(
            [
              [-0.36, 2.02, 0.2],
              [0, 1.62, 0.46],
              [0.36, 2.02, 0.2]
            ],
            13,
            0.032
          ),
          G(new THREE.OctahedronGeometry(0.08, 0), M4(0, 1.52, 0.47, 0, 0, 0, 1, 1.5, 0.5), 0x9ffff0, 1),
          G(new THREE.TorusGeometry(0.43, 0.028, 6, 26), M4(0, 0.95, 0.02, 1.5, 0, 0, 1, 0.8, 1), 0x8f7ad9, 0.3)
        ];
        sat = Array.from({ length: 6 }, (_, i) => {
          const t = (i / 6) * 6.283,
            m = M4(Math.cos(t) * 1.3, 1.5 + Math.sin(t * 2) * 0.5, Math.sin(t) * 1.3, 0, -t + Math.PI / 2, 0);
          return [
            G(new THREE.TorusGeometry(0.1, 0.024, 6, 18), m.clone().multiply(M4(0, 0, 0, 0, 0, 0, 1.3, 0.7, 1)), 0x9ffff0, 1.2),
            G(cone(0.022, 0.62, 4), m.clone().multiply(M4(0, -0.42, 0, Math.PI, 0, 0.2, 1, 1, 0.3)), 0x8f7ad9, 0.6)
          ];
        }).flat();
      } else {
        // the runner's own kit, tarnished, with shadow blades in orbit
        torso.push(
          P(new THREE.BoxGeometry(0.14, 0.28, 0.3), M4(0.32, 1.02, 0.02)),
          P(new THREE.TorusGeometry(0.3, 0.025, 6, 22), M4(0, 1.6, 0, 0, 1.57, 0.7, 0.8, 1.1, 1)),
          ...Array.from({ length: 9 }, (_, i) => {
            const t = (i / 8 - 0.5) * 2.6;
            return P(
              limb(
                [
                  [Math.sin(t) * 0.3, 2.05, -0.1 - Math.cos(t) * 0.14],
                  [Math.sin(t) * 0.5, 1.3, -0.32 - Math.cos(t) * 0.16],
                  [Math.sin(t) * 0.72, 0.5 - (i % 2) * 0.2, -0.5 - Math.cos(t) * 0.2]
                ],
                0.032
              )
            );
          }),
          ...both((k) => P(new THREE.SphereGeometry(0.13, 12, 7, 0, 6.3, 0, 1.4), M4(k * 0.33, 1.98, 0, 0, 0, k * -0.4)))
        );
        skull.push(
          ...face(0.05, 0.185, 0.07, { brow: -0.3 }),
          P(
            limb(
              [
                [0, 0.16, -0.2],
                [0.1, -0.1, -0.4],
                [0.05, -0.6, -0.55],
                [0.14, -1.1, -0.5]
              ],
              0.045
            )
          )
        );
        wear = [
          G(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 8), M4(0, 1.05, 0.235, 1.57), 0xb9c6d6, 0.3),
          ...chain(
            [
              [-0.22, 1.95, 0.12],
              [0, 1.84, 0.24],
              [0.22, 1.95, 0.12]
            ],
            9,
            0.02
          )
        ];
        sat = Array.from({ length: 5 }, (_, i) => {
          const t = (i / 5) * 6.283,
            m = M4(Math.cos(t) * 1.2, 1.5, Math.sin(t) * 1.2, 0, -t, 0.5);
          return [
            G(cone(0.05, 0.5, 4), m.clone().multiply(M4(0, 0.3, 0, 0, 0, 0, 1, 1, 0.25)), 0xdfeaf6, 0.5),
            G(new THREE.BoxGeometry(0.17, 0.025, 0.035), m.clone().multiply(M4(0, 0.03, 0)), 0xffd24a, 0.3),
            G(cyl(0.016, 0.016, 0.15, 6), m.clone().multiply(M4(0, -0.06, 0)), 0x4a3a2a, 0)
          ];
        }).flat();
      }
      if (['silat', 'marid', 'ifrit'].includes(j.id)) {
        const cx = j.id === 'silat' ? 0.125 : 0.17,
          cr = j.id === 'silat' ? 0.085 : j.id === 'marid' ? 0.175 : 0.2;
        arm.cuff = part(new THREE.TorusGeometry(cr, cr * 0.28, 8, 20), 0xffcf5e, M4(cx, j.id === 'silat' ? -1 : -1.12, 0.3, 1.1), 0.15);
        if (j.id === 'ifrit')
          arm.cuff = merge([
            arm.cuff,
            ...chain(
              [
                [0.17, -1.22, 0.36],
                [0.3, -1.55, 0.5],
                [0.2, -1.9, 0.4],
                [0.3, -2.2, 0.5]
              ],
              9,
              0.05
            )
          ]);
      }
      mesh(merge(torso.flat()), F, g);
      if (wear.length) mesh(merge(wear.flat()), gold, g);
      const orb = new THREE.Group();
      if (sat.length) mesh(merge(sat.flat()), gold, orb);
      g.add(orb);
      head.position.set(0, hy, 0.06);
      const firm = (g) => {
        g.attributes.color.array.fill(0);
        return g;
      };
      mesh(firm(merge(skull)), F, head);
      if (trim.length) mesh(merge(trim), gold, head);
      const aG = firm(merge([...arm]));
      for (const [A, k] of [
        [aL, -1],
        [aR, 1]
      ]) {
        A.position.set(k * ax, ay, 0.04);
        const m = mesh(aG, F, A);
        m.scale.x = k;
        if (arm.cuff) mesh(arm.cuff, gold, A).scale.x = k;
        g.add(A);
      }
      g.add(head);
      g.visible = false;
      g.userData = { head, aL, aR, F, orb };
      this.forms.push(g);
      root.add(g);
    }
    const glow = (this.glow = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), OBMAT.soft(0xffffff, 0.3, true)));
    glow.position.set(0, 1.6, -0.7);
    glow.renderOrder = 3;
    glow.frustumCulled = false;
    root.add(glow);
    root.visible = false;
    stage.scene.add(root);
    const WHITE = 0xffffff,
      soft = OBMAT.soft;
    this.tint = [glow.material];
    const track_ = (c, o, a, m) => {
      const x = soft(c, o, a, m);
      this.tint.push(x);
      return x;
    };
    /* attack effects */
    const mat = (this.mat = track_(WHITE, 0.95, true, null)),
      mk = (geo, m = mat) => {
        const o = new THREE.Mesh(geo, m);
        o.frustumCulled = false;
        o.renderOrder = 5;
        return o;
      };
    const zig = (s) => {
      const r = seeded(s),
        pts = [],
        br = [];
      let x = 0,
        z = 0;
      for (let i = 0; i <= 12; i++) {
        pts.push(new THREE.Vector3(x, i * 1.7, z));
        if (i && i % 3 === 0) {
          const b = [new THREE.Vector3(x, i * 1.7, z)];
          for (let j = 1; j < 4; j++) b.push(new THREE.Vector3(x + (r() - 0.5) * 3 * j * 0.6, i * 1.7 - j * 0.8, z));
          br.push(b);
        }
        x += (r() - 0.5) * 1.7;
        z += (r() - 0.5) * 0.8;
      }
      const T = (a, w) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(a, false, 'catmullrom', 0), a.length * 3, w, 4);
      return mergeGeometries([T(pts, 0.1), ...br.map((b) => T(b, 0.045))]);
    };
    const strip = new THREE.PlaneGeometry(2.1, 7).applyMatrix4(M4(0, 0.05, 0, -Math.PI / 2)),
      arc = (r, w, y) => {
        const a = new THREE.RingGeometry(r, r + w, 40, 1, Math.PI * 0.22, Math.PI * 0.56);
        return a.applyMatrix4(M4(0, y, -r * 0.82, Math.PI / 2, 0, 0, 1.18, 1, 1));
      };
    this.pool = { bolt: [], wave: [], orb: [] };
    for (let i = 0; i < 5; i++) {
      const o = new THREE.Group(),
        ring = mk(GEO.ring),
        fill = mk(strip, track_(WHITE, 0.5, true)),
        z = mk(zig(i * 37 + 5));
      o.add(ring, fill, z);
      o.userData = { ring, fill, z };
      this.pool.bolt.push(o);
    }
    for (let i = 0; i < 3; i++) {
      const o = new THREE.Group();
      [
        [5, 1.1, 0],
        [5.25, 0.5, 0.12],
        [5.35, 0.3, 0.3],
        [5.1, 0.7, -0.1]
      ].forEach((a) => o.add(mk(arc(...a))));
      const sheet = mk(new THREE.PlaneGeometry(8.4, 0.8).translate(0, 0, 0.2), track_(WHITE, 0.8, true));
      o.add(sheet);
      this.pool.wave.push(o);
    }
    for (let i = 0; i < 3; i++) {
      const o = new THREE.Group();
      const c = mk(new THREE.IcosahedronGeometry(0.36, 1), OBMAT.soft(0xffd0ea, 1, true, null)),
        hl = mk(new THREE.PlaneGeometry(2.6, 2.6), track_(WHITE, 0.8, true)),
        r = mk(GEO.ring);
      r.scale.setScalar(0.7);
      o.add(c, hl, r);
      o.userData = { r };
      this.pool.orb.push(o);
    }
    for (const k in this.pool)
      this.pool[k].forEach((o) => {
        o.visible = false;
        stage.scene.add(o);
      });
  },
  become(j) {
    this.kind = j;
    this.forms.forEach((g, i) => (g.visible = JINN[i] === j));
    const f = this.forms[JINN.indexOf(j)].userData;
    this.head = f.head;
    this.aL = f.aL;
    this.aR = f.aR;
    this.F = f.F;
    this.orb = f.orb;
    this.root.scale.setScalar(j.scale);
    this.tint.forEach((m) => m.color.setHex(j.foe));
    this.glow.material.color.setHex(j.hot);
  },
  reset() {
    this.on = false;
    this.st = 'away';
    this.nextAt = 430;
    this.met = 0;
    this.banished = 0;
    this.heat = 0;
    this.heard = 0;
    this.clearShots();
    track.duel = false;
    mind.last = mind.prev = 1;
    mind.cue = null;
    if (this.root) this.root.visible = false;
    ui.foe(null);
    audio.duel = false;
    audio.part();
  },
  /* its voice comes from where it stands, and is never lost in the distance */
  say(n) {
    audio.play(n, 0, { at: [this.pos.x, this.pos.z], still: 1, close: 1 });
  },
  clearShots() {
    this.shots.forEach((a) => {
      if (a.m) a.m.visible = false;
    });
    this.shots.length = 0;
  },
  set(st) {
    this.st = st;
    this.t = 0;
  },
  begin() {
    this.on = true;
    this.met++;
    const b = biomeAt(G.run);
    this.become(JINN[natural(b) ? BIOMES[b].jinn : b]);
    audio.meet(this.kind.id);
    profile.add('jinnMet');
    profile.tally('met', this.kind.id);
    const J = SAVE.jinn;
    this.hpMax = this.hp = J === 1 ? Math.min(7, 4 + this.met) : J === 2 ? Math.min(12, 6 + this.met * 2) : Math.min(18, 10 + this.met * 2);
    this.guard = 0;
    this.need = J === 3 ? 3 : 2;
    this.dur = 0;
    this.wait = 1.6;
    this.growl = 2.6;
    this.hits = 0;
    this.flip = this.cast = this.flash = 0;
    this.rammed = false;
    this.lastKind = '';
    this.side = Math.random() < 0.5 ? -1 : 1;
    track.duel = true;
    this.pos.set(this.side * 9, 6, 9);
    this.vel.set(0, 0, 0);
    this.root.visible = true;
    this.set('enter');
    this.say('foeEnter');
    audio.duel = true;
    ui.cine(2.2);
    ui.foe(this);
    ui.levelCard2(this.kind.name, this.met < 3 ? 'Throw your dagger at it' : 'Throw, dodge, dash');
    /* what it fears is somewhere on the road ahead, unless the runner carries it already */
    const fear = FEARS[this.kind.id];
    if (!satchel.slots.some((s) => s.k === fear)) {
      if (track.item && track.item.s - G.dist > 25) track.item.k = fear;
      else {
        track.counter = fear;
        track.itemAt = 0;
      }
    }
    stage.shake = Math.max(stage.shake, 0.5);
    stage.flash = 1;
  },
  end(beaten) {
    this.clearShots();
    track.duel = false;
    mind.cue = null;
    mind.store();
    this.nextAt = G.run + (beaten ? 1100 : 900);
    audio.duel = false;
    audio.part();
    ui.foe(null);
    this.beaten = beaten;
    this.set('leave');
    if (beaten) {
      this.banished++;
      profile.add('jinnBeaten');
      profile.tally('beaten', this.kind.id);
      G.score += 1000 * this.met;
      G.gap = Math.min(100, G.gap + 40);
      G.stamina = 100;
      comboUp(2);
      const b = biomeAt(G.run);
      /* seven lands have shards, and one is left behind */
      if (b < SAVE.shards.length) found(b);
      const pay = PAY.jinn(this.met);
      coins.add(pay);
      persist();
      ui.toast(this.kind.name + ' defeated  +' + pay + ' coins', 'relic');
      this.say('foeDie');
      /* the prize is heard after him, not over him */
      audio.play('relic', 0, { delay: 0.75 });
      audio.play('coins', 0, { delay: 1.15 });
      stage.flash = 1;
      stage.shake = 1;
      stage.fx.burst(this.pos.x, this.pos.y + 1.5, this.pos.z, 46, this.kind.foe, 8, 0.2, 1.3, -3);
      debris.spray(this.pos.x, this.pos.y + 1.4, this.pos.z, 16, this.kind.hot, 0, 4, -5, 0.6);
    } else {
      ui.toast(this.kind.name + ' withdraws', 'warn');
      this.say('foeLaugh');
    }
  },
  /* fairness check: is there an obstacle-free window around T seconds from now? returns the first usable T */
  window(T0, pad) {
    const v = G.speed;
    for (let T = T0; T < T0 + 1.6; T += 0.1) {
      const s = G.dist + v * T;
      if (
        !track.obs.some((o) => !o.passed && Math.abs(o.s - s) < v * pad + (o.type === 'boulder' || o.type === 'tumble' ? 7 : 1.5)) &&
        !this.shots.some((a) => Math.abs(a.eta - T) < 0.55)
      )
        return T;
    }
    return 0;
  },
  /* utility AI: score each attack from the player's weak spots, variety, and the current situation, then sample */
  choose() {
    const lv = G.level,
      h = this.heat,
      c = [
        ['bolt', 1.2],
        ['wave', 1.1],
        ['orb', this.met > 1 ? 0.9 : 0],
        ['charge', this.met > 1 ? 0.8 : 0],
        ['wall', lv > 6 && SAVE.jinn > 1 ? 0.6 : 0]
      ]
        .filter((k) => k[1])
        .map(([k, b]) => {
          let u = b + mind.weakness(k) * (SAVE.jinn === 1 ? -0.9 : 1.1 * (0.3 + h)) + (k === this.kind.likes ? 0.55 : 0);
          if (k === this.lastKind) u -= 0.75;
          if (k === 'wave' && G.stamina < 25) u += 0.15;
          if (k === 'charge' && p.cool <= 0) u -= 0.35;
          if (G.gap < 25) u -= k === 'charge' || k === 'orb' ? 0.4 : 0;
          return [k, Math.exp(u / lerp(0.7, 0.32, h))];
        });
    let r = rand(c.reduce((a, k) => a + k[1], 0));
    for (const k of c) if ((r -= k[1]) <= 0) return k[0];
    return 'bolt';
  },
  get warn() {
    return lerp(1.65, 1.02, clamp(this.heat * 0.7 + (G.level + tune.lift) * 0.012, 0, 1)) * [1, 1.12, 0.92, 0.74][SAVE.jinn];
  },
  mesh(k) {
    const m = this.pool[k].find((o) => !o.visible);
    if (m) m.visible = true;
    return m;
  },
  fire(k) {
    const W = this.warn,
      pads = { bolt: 0.5, wave: 0.6, orb: 0.6, charge: 0.75, wall: 0.8 },
      T = this.window(k === 'wall' ? Math.max(1.7, W * 1.5) : W, pads[k]);
    if (!T) return false;
    const v = G.speed;
    if (k === 'bolt') {
      /* aim where the player is likely to be, then chase the dodge he has learned to expect */
      const first = Math.random() < 0.55 + this.heat * 0.2 ? p.lane : mind.likely(mind.predict(T)),
        lanes = [first];
      const combo = SAVE.jinn === 1 ? 0 : SAVE.jinn === 3 ? 1 + (this.heat > 0.6 ? 1 : 0) : G.level > 7 ? 1 : 0;
      let last = first,
        at = T;
      this.addBolt(first, T);
      for (let i = 0; i < combo; i++) {
        at += Math.max(0.62, 0.85 - this.heat * 0.2);
        if (track.obs.some((o) => !o.passed && Math.abs(o.s - G.dist - v * at) < v * 0.5)) break;
        const q = mind.predict(at, last),
          nx = mind.likely(q.map((a, j) => (j === last ? 0 : a)));
        this.addBolt(nx, at);
        last = nx;
      }
      mind.cue = { lane: first };
      ui.teach('foeBolt');
    }
    if (k === 'wave') {
      const m = this.mesh('wave');
      if (!m) return false;
      const low = Math.random() < clamp(0.5 + (mind.lowFail || 0) * 0.25, 0.25, 0.75);
      this.shots.push({ k, m, low, z: -(v + 9) * T, eta: T, spd: v + 9 });
      this.say('foeWave');
      ui.teach(low ? 'foeLow' : 'foeHigh');
    }
    if (k === 'orb') {
      const m = this.mesh('orb');
      if (!m) return false;
      this.shots.push({
        k,
        m,
        x: this.pos.x,
        y: this.pos.y + 2,
        z: this.pos.z,
        T,
        eta: T + 0.15,
        z0: this.pos.z,
        x0: this.pos.x,
        y0: this.pos.y + 2
      });
      this.say('foeOrb');
      ui.teach('foeOrb');
    }
    if (k === 'wall') {
      const s = G.dist + v * T,
        q = mind.predict(T),
        hot = mind.likely(q),
        open = pick([0, 1, 2].filter((l) => l !== hot)),
        b = biomeAt(G.run);
      [0, 1, 2]
        .filter((l) => l !== open)
        .forEach((l) => {
          const o = track.add(b, 'block', l, s);
          o.rise = 0;
        });
      this.shots.push({ k, eta: T });
      audio.play('crack');
      stage.shake = Math.max(stage.shake, 0.3);
    }
    if (k === 'charge') {
      this.set('charge');
      this.lane = p.lane;
      this.T = T + 0.15;
      this.shots.push({ k, eta: this.T, x: (p.lane - 1) * LANE });
      mind.cue = { lane: p.lane };
      this.say('foeCharge');
      ui.teach('foeCharge');
    }
    this.lastKind = k;
    this.cast = 0.7;
    return true;
  },
  addBolt(l, T) {
    const m = this.mesh('bolt');
    if (!m) return;
    m.userData.z.visible = false;
    this.shots.push({ k: 'bolt', m, lane: l, x: (l - 1) * LANE, s: G.dist + G.speed * T, T, eta: T, hitT: 0 });
    audio.play('foeCue');
  },
  hurt(k) {
    if (p.dash > 0 || p.safe > 0 || p.fly > 0 || p.ride) return false;
    if (powers.absorb()) return false;
    p.stumble = 0.5;
    p.safe = 1.2;
    slip();
    G.gap -= [0, 5, 9, 14][SAVE.jinn];
    if (G.gap < 8) G.gap = 8;
    G.chain *= 0.5;
    G.combo = 1 + Math.floor(G.chain);
    this.heat = Math.max(0, this.heat - 0.3);
    this.hits++;
    this.wait += 0.9;
    stage.shake = Math.max(stage.shake, 0.75);
    audio.play('foeHit');
    buzz(70);
    stage.fx.burst(p.x, 1, 0, 16, this.kind.foe, 4, 0.16, 0.8, 0);
    ui.toast(
      {
        bolt: 'Struck  the storm gains',
        wave: 'Cut down  the storm gains',
        orb: 'Burned  the storm gains',
        charge: 'Rammed  the storm gains'
      }[k] || 'Hit',
      'warn'
    );
    if (Math.random() < 0.5) this.say('foeLaugh');
    return true;
  },
  resolve(k, hit) {
    mind.result(k, hit);
    mind.cue = null;
    if (hit) return;
    this.guard++;
    this.heat = Math.min([0, 0.45, 0.8, 1][SAVE.jinn], this.heat + 0.05);
    G.score += 40 * G.combo;
    comboUp(0.3);
    audio.play('foeMiss');
    if (this.guard >= this.need && this.st !== 'charge' && this.on) this.expose();
  },
  /* the power it fears: a third of its strength gone, and it stands there open */
  dread(k) {
    this.clearShots();
    this.cried = performance.now();
    this.struck({ x: this.pos.x, y: 1.8, z: this.pos.z }, Math.max(3, Math.ceil(this.hpMax * 0.35)));
    if (!this.on || this.hp <= 0) return;
    this.expose();
    ui.toast(this.kind.name + ' fears it\nopen now, dash', 'relic');
    stage.flash = 1;
    this.say('foeWound');
  },
  expose() {
    if (this.st === 'expose') return;
    this.set('expose');
    this.guard = 0;
    this.lane = p.lane;
    p.cool = 0;
    this.shots
      .filter((a) => a.k !== 'wall')
      .forEach((a) => {
        if (a.m) a.m.visible = false;
      });
    this.shots.length = 0;
    ui.toast('Open now  DASH', 'relic');
    audio.play('foeOpen');
  },
  struck(at, extra) {
    // khanjar hit: 1 point, 2 while he is open or casting
    const n =
      extra || (this.st === 'expose' || this.cast > 0 || this.st === 'charge' ? 2 : 1) * (hero().dmg || 1) * (powers.on('fire') ? 2 : 1);
    this.hp = Math.max(0, this.hp - n);
    this.flash = 1;
    G.score += 60 * n * G.combo;
    comboUp(0.2);
    stage.shake = Math.max(stage.shake, 0.22);
    audio.play('blade', 0, { rate: n > 1 ? 1.15 : 1 });
    buzz(25);
    stage.fx.burst(at.x, at.y, at.z, n > 1 ? 16 : 9, this.kind.tip, 5, 0.08, 0.6, -5);
    if (n > 1) ui.toast('Critical', 'near');
    if (this.hp <= 0) return this.end(true);
    /* daggers come fast: it cries out, but not at every one */
    const now = performance.now();
    if (now - (this.cried || 0) > 850) {
      this.cried = now;
      this.say('foeCry');
    }
  },
  wound() {
    this.hp = Math.max(0, this.hp - 4);
    this.heat = Math.min([0, 0.45, 0.8, 1][SAVE.jinn], this.heat + 0.08);
    stage.shake = 0.9;
    stage.flash = 0.8;
    G.score += 300 * G.combo;
    comboUp(1);
    this.say('foeWound');
    audio.play('smash');
    buzz(60);
    stage.fx.burst(this.pos.x, 1.8, this.pos.z, 30, this.kind.foe, 7, 0.18, 1, -4);
    debris.spray(this.pos.x, 1.8, this.pos.z, 9, this.kind.hot, 0, 4, -6, 0.5);
    if (this.hp <= 0) return this.end(true);
    this.side *= -1;
    this.set('reel');
  },
  update(dt) {
    const r = this.root,
      t = U.uTime.value,
      playing = state === 'playing';
    if (!playing && state !== 'gameover') {
      if (r.visible && (state === 'menu' || state === 'calibrating')) this.reset();
      return;
    }
    if (playing) {
      mind.watch(dt);
      const into = G.run % BIOME_LEN;
      if (this.st === 'away' && SAVE.jinn && this.heard !== this.nextAt && G.run > this.nextAt - 180) {
        /* fetch its voice while it is still on its way */
        this.heard = this.nextAt;
        const b = biomeAt(this.nextAt + 60);
        if (b !== JUNGLE && !titan.holds(this.nextAt + 60) && (cobra.tame || !beforeJungle(this.nextAt + 60)) && !cobra.on)
          audio.meet(JINN[natural(b) ? BIOMES[b].jinn : b].id);
      }
      if (
        this.st === 'away' &&
        SAVE.jinn &&
        G.run > this.nextAt &&
        /* the jungle has a ruler of its own, and in the land before it the road belongs to the search for its weaknesses,
           until it has been beaten */
        biomeAt(G.run) !== JUNGLE &&
        !titan.holds(G.run) &&
        !titan.holds(G.run + 260) &&
        (cobra.tame || !beforeJungle(G.run)) &&
        into > 60 &&
        into < 480 &&
        p.dash <= 0 &&
        !track.ride &&
        !events.k &&
        !track.zone &&
        !forks.cur &&
        !riddle.now
      )
        this.begin();
    }
    if (this.st === 'away') {
      this.runShots(dt, playing);
      return;
    }
    this.t += dt;
    this.cast = Math.max(0, (this.cast || 0) - dt);
    const g = this.goal,
      T = this.t;
    let w = 3.4;
    if (!playing && this.st !== 'leave') {
      g.set(p.x + 1.6, 1.1, -3.4);
      w = 2;
    } else
      switch (this.st) {
        case 'enter':
          /* never further out than this: beyond it stand trees and walls, and they would cut into him */
          g.set(this.side * (stage.camera.aspect < 0.8 ? 3.4 : 4.1), SAVE.focus ? 4.8 : 2.6, SAVE.focus ? -19 : -13);
          w = 2.6;
          if (T > 1.9) this.set('stalk');
          break;
        case 'stalk': {
          /* circle ahead of the player, drifting toward the lane he expects next */
          const q = mind.predict(0.8),
            ex = (q[2] - q[0]) * LANE;
          if (!this.flip || T > this.flip) {
            this.flip = T + rand(2.2, 4);
            if (Math.random() < 0.5) this.side *= -1;
          }
          const hover = this.cast > 0;
          g.set(
            hover ? ex * 0.6 : this.side * (stage.camera.aspect < 0.8 ? 2.8 : 3.9) + ex * 0.15,
            (SAVE.focus ? 2.2 : 0) + (hover ? 3.5 : 2.4 + Math.sin(t * 1.1) * 0.5),
            (SAVE.focus ? -6 : 0) + (hover ? -15 : -13 + Math.sin(t * 0.7) * 1.6)
          );
          if (SAVE.focus && !hover && Math.abs(g.x) < 2.6) g.x = this.side * 2.6;
          this.dur += dt;
          this.wait -= dt;
          this.growl -= dt;
          if (this.growl <= 0 && !hover) {
            this.growl = rand(4, 6.5);
            this.say('foeGrowl');
          }
          const span = 24 + this.hpMax;
          if (this.dur > span && !this.shots.length) {
            this.end(false);
            break;
          }
          if (this.hits >= (SAVE.jinn === 3 ? 5 : 3) && !this.shots.length) {
            this.hits = 0;
            this.expose();
            break;
          } // a struggling player still gets an opening
          if (this.wait <= 0) {
            const k = this.choose();
            if (this.fire(k))
              this.wait = lerp(3.5, 2.2, clamp(this.heat + (G.level + tune.lift) * 0.01, 0, 1)) * [1, 1.15, 0.95, 0.72][SAVE.jinn];
            else this.wait = 0.2;
          }
          break;
        }
        case 'charge': {
          const a = this.shots.find((o) => o.k === 'charge'),
            x = a ? a.x : 0;
          this.T -= dt;
          if (this.T > 0.42) {
            g.set(x, 0.5, -19);
            w = 5.5;
          } else {
            this.vel.set(0, 0, 0);
            this.pos.x = damp(this.pos.x, x, 20, dt);
            this.pos.y = damp(this.pos.y, 0.15, 16, dt);
            this.pos.z += 44 * dt;
            w = 0;
            stage.fx.add(this.pos.x + rand(-0.6, 0.6), rand(0.3, 2.4), this.pos.z, 0, 0.4, -4, 0.35, 0.5, this.kind.foe, 0, 0.5, 1);
          }
          if (a) a.eta = this.T;
          if (this.pos.z > -1.4 && !this.rammed) {
            this.rammed = true;
            const near = Math.abs(p.x - this.pos.x) < 1.25;
            if (near && p.dash > 0) {
              this.shots = this.shots.filter((o) => o !== a);
              this.rammed = false;
              this.guard = 0;
              this.wound();
              break;
            }
            this.resolve('charge', near && this.hurt('charge'));
          }
          if (this.pos.z > 7) {
            this.rammed = false;
            this.shots = this.shots.filter((o) => o !== a);
            this.pos.set(this.side * 10, 6, 8);
            this.set('enter');
            this.t = 0.9;
            if (this.guard >= this.need) this.expose();
          }
          break;
        }
        case 'expose': {
          if (p.dash <= 0) this.lane = T > 0.5 ? p.lane : this.lane;
          g.set((this.lane - 1) * LANE, 0.25, p.dash > 0 && Math.abs(this.pos.x - p.x) < 2.8 ? 3 : -8.5);
          w = p.dash > 0 ? 8 : 4;
          if (p.dash > 0 && this.pos.z > -2.2 && Math.abs(this.pos.x - p.x) < 2.8) {
            this.wound();
            break;
          }
          if (T > (hoard.opened(2) ? 8.5 : 7.5)) {
            this.set('stalk');
            this.wait = 0.8;
            ui.toast(this.kind.name + ' recovers', 'warn');
            this.say('foeLaugh');
          }
          break;
        }
        case 'reel':
          g.set(this.side * (stage.camera.aspect < 0.8 ? 3.6 : 4.4), 4, -19);
          w = 3;
          if (T > 1.7) {
            this.set('stalk');
            this.wait = 0.7;
          }
          break;
        case 'leave':
          g.set(this.side * 14, 13, -46);
          w = 1.5;
          if (T > 2.6 || (this.beaten && T > 0.35)) {
            this.on = false;
            this.set('away');
            r.visible = false;
          }
          break;
      }
    if (w) {
      const v = this.vel,
        P = this.pos;
      for (const k of ['x', 'y', 'z']) {
        v[k] += ((g[k] - P[k]) * w * w - 2 * w * v[k]) * dt;
        P[k] += v[k] * dt;
      }
    }
    /* pose */
    const ex = this.st === 'expose',
      cs = smooth(this.cast / 0.35),
      ch = this.st === 'charge';
    r.position.set(this.pos.x, this.pos.y + Math.sin(t * 1.9) * 0.14, this.pos.z);
    r.rotation.set(
      clamp(this.vel.z * 0.03, -0.5, 0.5) + (ch ? 0.55 : ex ? 0.28 : 0),
      clamp(Math.atan2(p.x - this.pos.x, -this.pos.z + 4), -0.8, 0.8),
      clamp(-this.vel.x * 0.05, -0.5, 0.5) + (this.st === 'reel' ? Math.sin(T * 24) * 0.16 * Math.max(0, 1 - T) : 0)
    );
    this.head.rotation.set(
      -r.rotation.x * 0.8 + (ex ? 0.12 : Math.sin(t * 1.3) * 0.08),
      Math.sin(t * 0.9) * 0.15,
      Math.sin(t * 2.2) * 0.06
    );
    const la = lerp(-0.35, -2.5, cs);
    this.aL.rotation.set(damp(this.aL.rotation.x, ch ? -1.5 : ex ? 0.2 : la + Math.sin(t * 1.7) * 0.12, 12, dt), 0, -0.35 - cs * 0.3);
    this.aR.rotation.set(damp(this.aR.rotation.x, ch ? -1.35 : ex ? 0.35 : lerp(-0.25, -1.9, cs), 12, dt), 0, 0.3);
    this.glow.material.opacity = ex ? 0.34 + Math.sin(t * 9) * 0.12 : 0.22 + cs * 0.4;
    this.F.uniforms.uFl.value = damp(
      this.F.uniforms.uFl.value,
      this.st === 'reel'
        ? Math.max(0, 1 - T * 1.5)
        : (this.flash = Math.max(0, (this.flash || 0) - dt * 5)) > 0.05
          ? this.flash * 2.2
          : ex
            ? 0.25 + Math.sin(t * 10) * 0.15
            : 0,
      30,
      dt
    );
    if (this.orb) this.orb.visible = !SAVE.focus;
    if (SAVE.focus) this.glow.material.opacity *= 0.5;
    if (playing && Math.random() < dt * (SAVE.focus ? 8 : 34))
      stage.fx.add(
        this.pos.x + rand(-0.6, 0.6),
        this.pos.y + rand(0.1, 1),
        this.pos.z - 0.3,
        rand(-0.4, 0.4),
        rand(0.6, 1.8),
        -2,
        0.07,
        0.8,
        pick([this.kind.hot, this.kind.tip]),
        1,
        0.9,
        0.2
      );
    if (this.orb) {
      const k = 1 + cs * 0.35 + (ex ? 0.3 : 0);
      this.orb.rotation.y += dt * (ch ? 7 : ex ? 0.4 : 1.1 + cs * 3);
      this.orb.rotation.z = Math.sin(t * 0.7) * 0.12;
      this.orb.scale.set(k, 1, k);
      this.orb.position.y = Math.sin(t * 1.4) * 0.12;
    }
    this.runShots(dt, playing);
    ui.foe(this);
  },
  runShots(dt, playing) {
    const v = G.speed,
      t = U.uTime.value;
    this.shots = this.shots.filter((a) => {
      a.eta -= dt;
      if (!playing) {
        if (a.m) a.m.visible = false;
        return false;
      }
      if (a.k === 'bolt') {
        const z = G.dist - a.s,
          D = a.m.userData,
          q = clamp(1 - Math.max(0, -z / Math.max(6, v)) / a.T, 0, 1);
        a.m.position.set(a.x, 0, z);
        D.ring.scale.setScalar(lerp(2, 1.05, q) + Math.sin(t * 22) * 0.05);
        D.fill.material.opacity = 0.15 + q * 0.5;
        D.fill.scale.z = q;
        if (!a.done && z > -1.6) {
          a.done = true;
          D.z.visible = true;
          D.z.rotation.y = rand(6);
          stage.flash = 0.7;
          stage.shake = Math.max(stage.shake, 0.4);
          audio.play('zap', 0, { pan: a.x / 4 });
          stage.fx.burst(a.x, 0.3, z, 12, this.kind.foe, 5, 0.13, 0.6);
          this.resolve('bolt', Math.abs(p.x - a.x) < 1.12 && this.hurt('bolt'));
        }
        if (a.done) {
          a.hitT += dt;
          D.z.visible = a.hitT < 0.16 && ((a.hitT * 40) | 0) % 3 !== 1;
        }
        if (z > 8) {
          a.m.visible = false;
          return false;
        }
        return a.m.visible;
      }
      if (a.k === 'wave') {
        a.z += a.spd * dt;
        a.m.position.set(0, a.low ? 0.42 : 1.62 + Math.sin(t * 9) * 0.04, a.z);
        a.m.rotation.z = Math.sin(t * 13) * 0.015;
        if (Math.random() < dt * 50)
          stage.fx.add(rand(-3.6, 3.6), a.low ? 0.15 : 1.5, a.z, 0, a.low ? 1.4 : -0.4, -4, 0.16, 0.45, this.kind.foe, 0, 0.8, 1);
        if (!a.done && a.z > -0.35) {
          a.done = true;
          const hit = a.low ? p.y < 0.62 : p.y + (p.slide > 0 ? 0.72 : 1.62) > 1.3;
          mind.lowFail = lerp(mind.lowFail || 0, hit ? (a.low ? 1 : -1) : 0, 0.35);
          this.resolve('wave', hit && this.hurt('wave'));
        }
        if (a.z > 9) {
          a.m.visible = false;
          return false;
        }
        return a.m.visible;
      }
      if (a.k === 'orb') {
        const left = Math.max(0, a.eta),
          q = 1 - left / (a.T + 0.15);
        if (left > 0.5) a.x = damp(a.x, p.x, 5.5, dt);
        else a.lock = 1;
        a.z = lerp(a.z0, 0, q * q * 0.35 + q * 0.65);
        if (a.eta < 0) a.z += v * dt * 1.2 + (a.over = (a.over || 0) + v * dt * 1.2);
        const y = lerp(a.y0, 0.95, smooth(q * 1.4));
        a.m.position.set(a.x, y, a.z);
        a.m.children[0].rotation.x += dt * 9;
        a.m.userData.r.position.y = (-y / 0.7) * 0.7 + 0.02;
        a.m.userData.r.material.opacity = 1;
        if (Math.random() < dt * 45) stage.fx.add(a.x, y, a.z, rand(-1, 1), rand(-1, 1), -5, 0.2, 0.5, this.kind.foe, 0, 0.7, 1);
        if (!a.done && a.eta <= 0) {
          a.done = true;
          this.resolve('orb', Math.abs(p.x - a.x) < 0.95 && p.y < 1.25 && this.hurt('orb'));
        }
        if (a.z > 9) {
          a.m.visible = false;
          return false;
        }
        return a.m.visible;
      }
      if (a.k === 'wall') {
        if (a.eta <= 0) {
          this.resolve('wall', false);
          return false;
        }
        return true;
      }
      return true;
    });
  }
};
