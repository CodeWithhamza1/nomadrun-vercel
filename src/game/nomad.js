import * as THREE from 'three';
import { fuseRigid } from '../render/rigid.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp, smooth } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { SKINS } from '../data/cloaks.js';
import { HEROES, OUTFITS } from '../data/heroes.js';
import { Cloth, _p } from './cloth.js';
import {
  hairShape,
  beardShape,
  below,
  bootFoot,
  bootLeg,
  headShape,
  cowl,
  sleeve,
  soften,
  sole,
  trouser,
  trunk,
  turban
} from './figure.js';
import { Hang, ankle, hips, reach } from './gait.js';
import { blade } from './khanjar.js';
import { events } from './events.js';
import { G, p, state } from './state.js';
import { lathe } from '../render/geometry.js';
import { U, _white, stage } from '../render/stage.js';
import { TEX, brocadeTexture, canvasOf, cloakTexture } from '../render/textures.js';
import { biome, look } from '../world/look.js';
import { trail } from '../world/path.js';
import { river } from '../world/rivers.js';
import { gust } from '../world/world.js';

const _foot = [0, 0, 0],
  _leg = [0, 0];
/* textured material with a biome-coloured rim so the runner always separates from the background */
export function charMat(tex, color, o = {}) {
  const t = TEX[tex],
    m = new THREE.MeshStandardMaterial(
      Object.assign({ map: t ? t.map : null, normalMap: t ? t.normal : null, roughnessMap: t ? t.orm : null, color, roughness: 1 }, o)
    );
  if (tex === 'weave') {
    m.normalScale.set(0.6, 0.6);
    m.userData.cloth = true;
  }
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = U.uRim;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\nif(!gl_FrontFacing) diffuseColor.rgb*=vec3(0.42,0.4,0.44);\nfloat rf=pow(1.0-saturate(abs(dot(normal,normalize(vViewPosition)))),2.6); totalEmissiveRadiance+=uRim*rf*0.5;'
      );
  };
  m.customProgramCacheKey = () => 'char';
  return m;
}
export class Nomad {
  constructor() {
    const cloth = charMat('weave', 0x39408f),
      wrap = charMat('weave', 0x4d57b8),
      skin = charMat(null, 0x9a6242, { roughness: 0.62 }),
      leather = charMat('leather', 0x8a5a34),
      dark = charMat('leather', 0x5a3a26),
      pants = charMat('weave', 0x5b5068),
      sash = charMat('weave', 0xd39a3f),
      brass = charMat(null, 0xe0a94a, { roughness: 0.28, metalness: 0.85, emissive: 0x3a2405 }),
      glass = charMat(null, 0x241203, { roughness: 0.08, metalness: 0.3, emissive: 0xff9a2e, emissiveIntensity: 0.55 });
    const uvk = (g, u, v) => {
      const a = g.attributes.uv;
      for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v);
      return g;
    };
    const add = (p, g, m, x = 0, y = 0, z = 0) => {
        const o = new THREE.Mesh(g, m);
        o.position.set(x, y, z);
        o.castShadow = true;
        p.add(o);
        return o;
      },
      grp = (p, x, y, z) => {
        const g = new THREE.Group();
        g.position.set(x, y, z);
        p.add(g);
        return g;
      };
    const turned = (pts, u = 1, v = 1, seg = 18) => uvk(lathe(pts, seg), u, v),
      ball = (r, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b),
      ring = (R, r, u = 6) => uvk(new THREE.TorusGeometry(R, r, 8, 22), u, 1);
    const bro = charMat('weave', 0xd39a3f, { roughness: 0.6 });
    bro.map = brocadeTexture();
    const hair = charMat(null, 0x17100c, { roughness: 0.8 }),
      gemM = charMat(null, 0x1fb8a8, { roughness: 0.12, metalness: 0.2, emissive: 0x0a5f58 }),
      parch = charMat('weave', 0xf0dfb8),
      feather = charMat(null, 0xe8d9b8, { side: THREE.DoubleSide }),
      lampM = charMat(null, 0xffc46a, { emissive: 0xffa63a, emissiveIntensity: 1.7 });
    /* folds pressed into a turned shape: deepest at the bottom, gone at the top */
    const pleat = (g, n, amp, y0, y1) => {
      const q = g.attributes.position;
      for (let i = 0; i < q.count; i++) {
        const x = q.getX(i),
          z = q.getZ(i),
          y = q.getY(i),
          a = Math.atan2(x, z),
          k = 1 + amp * clamp((y1 - y) / (y1 - y0), 0, 1) * (Math.cos(a * n) + 0.35 * Math.cos(a * (n * 2 - 3) + 1));
        q.setX(i, x * k);
        q.setZ(i, z * k);
      }
      g.computeVertexNormals();
      return g;
    };
    this.root = new THREE.Group();
    this.body = grp(this.root, 0, 0.92, 0);
    this.torso = grp(this.body, 0, 0, 0);
    /* tunic with a flared hem, sash, crossed straps */
    this.hem = add(
      this.body,
      pleat(
        turned(
          [
            [0.31, -0.27],
            [0.292, -0.22],
            [0.262, -0.15],
            [0.23, -0.08],
            [0.185, 0.06],
            [0.17, 0.12]
          ],
          3,
          1,
          44
        ),
        11,
        0.05,
        -0.27,
        0.04
      ),
      cloth
    );
    this.hem.scale.z = 0.84;
    this.hem.material.side = THREE.DoubleSide;
    this.hemTrim = add(
      this.body,
      pleat(
        uvk(
          lathe(
            [
              [0.316, -0.28],
              [0.312, -0.232]
            ],
            44
          ),
          5,
          1
        ),
        11,
        0.05,
        -0.27,
        0.04
      ),
      bro
    );
    this.hemTrim.scale.z = 0.84;
    bro.side = THREE.DoubleSide;
    {
      const g = trunk();
      g.userData.metric = true;
      add(this.torso, g, cloth);
    }
    for (let i = 0; i < 3; i++) {
      const r = add(this.torso, ring(0.18, 0.034), sash, 0, 0.03 + i * 0.042, 0);
      r.rotation.set(Math.PI / 2 + (i - 1) * 0.1, (i - 1) * 0.08, 0);
      r.scale.y = 0.76;
    }
    {
      const bk = add(this.torso, new THREE.CylinderGeometry(0.052, 0.056, 0.028, 8), brass, 0, 0.07, -0.163);
      bk.rotation.x = Math.PI / 2;
      add(this.torso, new THREE.OctahedronGeometry(0.024, 0), gemM, 0, 0.07, -0.183).scale.z = 0.6;
    }
    /* placket with buttons, yoke seam, side dagger, coin purse, prayer-bead loop on the belt */
    {
      const pl = add(this.torso, uvk(new THREE.BoxGeometry(0.062, 0.3, 0.012), 0.25, 1.2), bro, 0, 0.29, -0.146);
      pl.rotation.x = -0.14;
      for (let i = 0; i < 4; i++) add(this.torso, ball(0.0125, 8, 6), brass, 0, 0.19 + i * 0.062, -0.143 - i * 0.009);
      const sh = grp(this.torso, 0.13, 0.0, -0.16);
      sh.rotation.set(-0.1, -0.25, -0.55);
      add(sh, uvk(new THREE.BoxGeometry(0.045, 0.2, 0.024), 0.5, 0.6), dark, 0, -0.06, 0);
      add(sh, new THREE.ConeGeometry(0.024, 0.07, 6), brass, 0.01, -0.18, 0).rotation.z = Math.PI + 0.3;
      add(sh, new THREE.CylinderGeometry(0.013, 0.016, 0.1, 8), leather, 0, 0.09, 0);
      add(sh, ball(0.02, 8, 6), brass, 0, 0.145, 0);
      add(sh, new THREE.BoxGeometry(0.06, 0.013, 0.03), brass, 0, 0.042, 0);
      add(
        this.torso,
        turned(
          [
            [0.001, -0.055],
            [0.036, -0.04],
            [0.04, -0.01],
            [0.02, 0.02],
            [0.028, 0.035]
          ],
          1,
          1,
          10
        ),
        dark,
        -0.2,
        -0.035,
        -0.1
      );
      for (let i = 0; i < 9; i++) {
        const t = (i / 9) * 6.283;
        add(this.torso, ball(0.0105, 6, 5), i ? gemM : brass, -0.06 + Math.sin(t) * 0.034, -0.02 + Math.cos(t) * 0.05, -0.185);
      }
    }
    const tail = add(this.torso, uvk(new THREE.BoxGeometry(0.07, 0.3, 0.02), 0.4, 1.4), sash, -0.15, -0.1, -0.13);
    tail.rotation.set(-0.12, 0.5, -0.08);
    {
      const P = [
          [-0.17, 0.5, -0.06],
          [-0.12, 0.43, -0.135],
          [-0.03, 0.32, -0.166],
          [0.08, 0.18, -0.16],
          [0.17, 0.08, -0.115],
          [0.235, 0.02, -0.03]
        ],
        c = new THREE.CatmullRomCurve3(P.map((v) => new THREE.Vector3(...v))),
        st = add(this.torso, uvk(new THREE.TubeGeometry(c, 22, 0.017, 6), 5, 1), leather);
      for (const u of [0.3, 0.5, 0.7]) {
        const o = c.getPointAt(u);
        add(this.torso, new THREE.BoxGeometry(0.03, 0.022, 0.012), brass, o.x, o.y, o.z - 0.016).rotation.z = 0.85;
      }
    }
    const sat = grp(this.torso, 0.28, 0.0, 0.02);
    add(sat, uvk(new THREE.BoxGeometry(0.12, 0.25, 0.31), 0.8, 0.8), leather);
    add(sat, uvk(new THREE.BoxGeometry(0.135, 0.13, 0.325), 0.8, 0.4), dark, 0.004, 0.07, 0);
    add(sat, new THREE.BoxGeometry(0.02, 0.06, 0.06), brass, 0.075, 0.0, 0);
    this.sat = sat;
    sat.scale.set(0.86, 0.82, 0.8);
    const gourd = add(
      this.torso,
      turned(
        [
          [0.001, -0.1],
          [0.055, -0.08],
          [0.066, -0.03],
          [0.03, 0.03],
          [0.036, 0.06],
          [0.016, 0.1]
        ],
        1,
        1,
        12
      ),
      dark,
      -0.255,
      -0.06,
      -0.02
    );
    gourd.rotation.z = -0.15;
    add(gourd, new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6), brass, 0, 0.11, 0);
    add(sat, uvk(new THREE.BoxGeometry(0.018, 0.2, 0.035), 0.3, 0.8), dark, 0.066, 0.02, 0.09);
    add(sat, uvk(new THREE.BoxGeometry(0.018, 0.2, 0.035), 0.3, 0.8), dark, 0.066, 0.02, -0.09);
    for (const k of [-1, 1]) add(sat, new THREE.BoxGeometry(0.024, 0.026, 0.042), brass, 0.07, -0.04, k * 0.09);
    /* head: turban coils, veil, goggles */
    this.head = grp(this.torso, 0, 0.605, -0.004);
    this.head.scale.setScalar(0.84);
    const TB = grp(this.head, 0, 0, 0),
      VL = grp(this.head, 0, 0, 0),
      GG = grp(this.head, 0, 0, 0);
    this.hg = { turban: TB, veil: VL, goggles: GG };
    add(this.head, headShape(), skin, 0, 0.115, -0.02);
    add(this.head, new THREE.CylinderGeometry(0.058, 0.068, 0.15, 16), skin, 0, -0.03, 0.012).rotation.x = 0.12;
    add(TB, turban(), wrap, 0, 0.2, 0.004);
    add(TB, hairShape(), hair, 0, 0.115 - 0.045, -0.02);
    add(TB, new THREE.CylinderGeometry(0.034, 0.034, 0.012, 12), brass, 0, 0.21, -0.178).rotation.x = Math.PI / 2;
    add(TB, new THREE.OctahedronGeometry(0.022, 0), gemM, 0, 0.21, -0.188).scale.set(1, 1.3, 0.6);
    for (let i = 0; i < 3; i++) {
      const q = add(TB, new THREE.ConeGeometry(0.013, 0.13 - Math.abs(i - 1) * 0.03, 5), feather, (i - 1) * 0.018, 0.285, -0.165);
      q.rotation.set(0.12, 0, (i - 1) * -0.22);
      q.scale.z = 0.35;
    }
    add(
      VL,
      pleat(
        turned(
          [
            [0.15, -0.12],
            [0.143, -0.05],
            [0.146, 0.03],
            [0.138, 0.1]
          ],
          2.2,
          0.8,
          30
        ),
        7,
        0.035,
        -0.1,
        0.08
      ),
      wrap,
      0,
      0,
      -0.022
    ).scale.set(1, 1, 1.24);
    {
      const g = cowl();
      g.userData.metric = true;
      add(this.head, g, wrap);
    }
    for (const k of [-1, 1]) {
      add(GG, new THREE.CylinderGeometry(0.052, 0.046, 0.05, 16), brass, k * 0.06, 0.128, -0.158).rotation.x = Math.PI / 2;
      add(GG, new THREE.CylinderGeometry(0.041, 0.041, 0.012, 16), glass, k * 0.06, 0.128, -0.187).rotation.x = Math.PI / 2;
      add(GG, ring(0.05, 0.007, 3), dark, k * 0.06, 0.128, -0.182);
      for (let i = 0; i < 4; i++) {
        const t = i * 1.571 + 0.78;
        add(GG, ball(0.006, 6, 4), brass, k * 0.06 + Math.cos(t) * 0.046, 0.128 + Math.sin(t) * 0.046, -0.186);
      }
    }
    const band = add(GG, ring(0.139, 0.0125, 3), dark, 0, 0.13, -0.012);
    band.rotation.x = Math.PI / 2;
    band.scale.set(0.97, 1.09, 1);
    /* face, seen when there is no veil or goggles */
    const eyeW = charMat(null, 0xf6efe2, { roughness: 0.35 }),
      eyeB = charMat(null, 0x20120a, { roughness: 0.2 }),
      brow = charMat(null, 0x1c120c),
      lip = charMat(null, 0x8a3f38, { roughness: 0.55 });
    const FC = (this.hg.face = grp(this.head, 0, 0, 0));
    const iris = charMat(null, 0x5a3416, { roughness: 0.15 }),
      glint = charMat(null, 0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.9 }),
      MO = (this.hg.mouth = grp(this.head, 0, 0, 0)),
      BR = (this.hg.beard = grp(this.head, 0, 0, 0));
    for (const k of [-1, 1]) {
      add(FC, ball(0.025, 12, 9), eyeW, k * 0.052, 0.126, -0.146).scale.set(1.3, 0.82, 0.6);
      add(FC, ball(0.0165, 10, 8), iris, k * 0.05, 0.126, -0.157).scale.set(1, 1.05, 0.5);
      add(FC, ball(0.0095, 8, 6), eyeB, k * 0.05, 0.126, -0.1625).scale.set(1, 1.05, 0.5);
      add(FC, ball(0.0036, 6, 4), glint, k * 0.05 + 0.006, 0.132, -0.168);
      const lid = add(FC, new THREE.SphereGeometry(0.0275, 12, 6, 0, 6.3, 0, 1.25), skin, k * 0.052, 0.1275, -0.1455);
      lid.scale.set(1.3, 0.86, 0.66);
      lid.rotation.x = -0.35;
      const lash = add(FC, new THREE.TorusGeometry(0.03, 0.0032, 5, 12, 2.4), hair, k * 0.052, 0.1235, -0.157);
      lash.rotation.set(-0.1, 0, 0.37);
      lash.scale.set(1.08, 0.62, 1);
      for (let i = 0; i < 3; i++)
        add(
          FC,
          new THREE.BoxGeometry(0.024, 0.0095, 0.011),
          brow,
          k * (0.03 + i * 0.02),
          0.163 + (i === 1 ? 0.006 : i === 2 ? 0.001 : 0),
          -0.153 + i * 0.003
        ).rotation.z = k * (0.25 - i * 0.28);
      add(this.head, ball(0.022, 8, 6), skin, k * 0.127, 0.112, -0.012).scale.set(0.42, 1.3, 0.85);
    }
    add(MO, ball(0.02, 12, 6), lip, 0, 0.0632, -0.1585).scale.set(1.1, 0.25, 0.36);
    add(MO, ball(0.018, 12, 6), lip, 0, 0.0505, -0.157).scale.set(1.08, 0.3, 0.4);
    add(BR, beardShape(), hair, 0, 0.115, -0.02);
    hair.side = THREE.DoubleSide;
    const SC = (this.hg.scarf = grp(this.head, 0, 0, 0));
    add(SC, uvk(new THREE.SphereGeometry(0.19, 20, 14, Math.PI * 1.5 + 0.8, Math.PI * 2 - 1.6), 3, 2), wrap, 0, 0.125, 0.004).scale.set(
      0.98,
      1.14,
      1.02
    );
    add(SC, ring(0.148, 0.022, 4), wrap, 0, 0.118, -0.085).scale.set(0.86, 1.06, 1);
    add(
      SC,
      pleat(
        turned(
          [
            [0.275, -0.2],
            [0.262, -0.14],
            [0.24, -0.08],
            [0.19, 0],
            [0.15, 0.05]
          ],
          2.4,
          0.7,
          40
        ),
        9,
        0.05,
        -0.2,
        0.03
      ),
      wrap,
      0,
      -0.01,
      0.005
    );
    add(
      SC,
      pleat(
        uvk(
          lathe(
            [
              [0.279, -0.212],
              [0.274, -0.178]
            ],
            40
          ),
          5,
          1
        ),
        9,
        0.05,
        -0.2,
        0.03
      ),
      bro,
      0,
      -0.01,
      0.005
    );
    for (let i = 0; i < 9; i++) {
      const t = Math.PI + (i - 4) * 0.33;
      add(
        SC,
        new THREE.CylinderGeometry(0.0105, 0.0105, 0.004, 8),
        brass,
        Math.sin((i - 4) * 0.27) * 0.134,
        0.118 + Math.cos((i - 4) * 0.27) * 0.163,
        -0.108
      ).rotation.x = Math.PI / 2;
    }
    add(
      SC,
      turned(
        [
          [0.02, -0.42],
          [0.13, -0.3],
          [0.17, -0.1],
          [0.12, 0.06],
          [0.02, 0.14]
        ],
        1.6,
        1.4
      ),
      wrap,
      0,
      0.02,
      0.13
    ).scale.z = 0.5;
    const HD = (this.hg.hood = grp(this.head, 0, 0, 0));
    add(HD, uvk(new THREE.SphereGeometry(0.205, 20, 14, Math.PI * 1.5 + 0.85, Math.PI * 2 - 1.7), 3, 2), cloth, 0, 0.12, 0.01).scale.set(
      1,
      1.16,
      1.12
    );
    add(HD, new THREE.ConeGeometry(0.09, 0.26, 10), cloth, 0, 0.2, 0.2).rotation.x = 1.9;
    add(HD, ring(0.165, 0.02, 5), bro, 0, 0.12, -0.1).scale.set(0.92, 1.14, 1);
    for (const k of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const q = add(
          HD,
          new THREE.ConeGeometry(0.026, 0.17 - i * 0.03, 5),
          feather,
          k * (0.185 + i * 0.008),
          0.2 - i * 0.045,
          0.03 + i * 0.035
        );
        q.rotation.set(-1.0 - i * 0.12, 0, k * -0.35);
        q.scale.x = 0.28;
      }
    const HM = (this.hg.helm = grp(this.head, 0, 0, 0)),
      steel = charMat(null, 0xb4bcc8, { roughness: 0.28, metalness: 0.75, emissive: 0x20242c });
    add(
      HM,
      turned(
        [
          [0.185, 0.1],
          [0.19, 0.16],
          [0.165, 0.27],
          [0.09, 0.37],
          [0.02, 0.43],
          [0.008, 0.55]
        ],
        1,
        1
      ),
      steel
    );
    add(HM, ring(0.187, 0.016, 3), brass, 0, 0.115, 0).rotation.x = Math.PI / 2;
    add(HM, new THREE.BoxGeometry(0.022, 0.13, 0.014), steel, 0, 0.09, -0.178);
    add(
      HM,
      uvk(
        new THREE.LatheGeometry(
          [
            [0.25, -0.12],
            [0.215, 0],
            [0.19, 0.1]
          ].map((v) => new THREE.Vector2(...v)),
          20,
          Math.PI + 0.8,
          Math.PI * 2 - 1.6
        ),
        4,
        2
      ),
      steel,
      0,
      0,
      0.02
    );
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * 6.283,
        q = add(HM, new THREE.CylinderGeometry(0.0045, 0.009, 0.2, 5), brass, Math.cos(t) * 0.134, 0.245, Math.sin(t) * 0.134);
      q.rotation.set(-Math.sin(t) * 0.52, 0, Math.cos(t) * 0.52);
    }
    add(
      HM,
      uvk(
        lathe(
          [
            [0.193, 0.102],
            [0.196, 0.15]
          ],
          28
        ),
        5,
        1
      ),
      bro
    );
    for (let i = 0; i < 5; i++)
      add(
        HM,
        uvk(new THREE.TorusGeometry(0.198 + i * 0.011, 0.0065, 6, 22, 4.5).rotateZ(-0.68), 14, 1),
        steel,
        0,
        0.075 - i * 0.034,
        0.02
      ).rotation.x = Math.PI / 2;
    for (let i = 0; i < 7; i++) {
      const q = add(HM, new THREE.ConeGeometry(0.034, 0.24, 7), sash, 0, 0.47 - i * 0.03, 0.06 + i * 0.03);
      q.rotation.x = 1.9 + i * 0.1;
      q.scale.x = 0.5;
    }
    for (const k of [-1, 1])
      add(HM, uvk(new THREE.SphereGeometry(0.06, 10, 8), 1, 1), steel, k * 0.165, 0.05, -0.06).scale.set(0.35, 1.2, 0.9);
    HM.position.y = 0.045;
    this.hg.helm.traverse((o) => {
      if (o.material) o.material.side = THREE.DoubleSide;
    });
    const ST = (this.hg.star = grp(this.head, 0, 0, 0));
    add(ST, ring(0.187, 0.01, 3), brass, 0, 0.2, 0.0).rotation.x = Math.PI / 2 - 0.12;
    for (let i = 0; i < 9; i++) {
      const t = Math.PI + (i - 4) * 0.3,
        L = 0.035 + 0.03 * (1 - Math.abs(i - 4) / 4);
      add(ST, new THREE.CylinderGeometry(0.0025, 0.0025, L, 4), brass, Math.sin(t) * 0.188, 0.2 - L / 2, Math.cos(t) * 0.188);
      add(ST, ball(0.0085, 6, 5), i % 2 ? gemM : lampM, Math.sin(t) * 0.19, 0.2 - L - 0.008, Math.cos(t) * 0.19);
    }
    for (const k of [-1, 1])
      add(ST, new THREE.TorusGeometry(0.03, 0.006, 5, 14, 4.4), brass, k * 0.185, 0.02, -0.04).rotation.set(0, Math.PI / 2, 0.8);
    add(
      ST,
      new THREE.OctahedronGeometry(0.038, 0),
      charMat(null, 0xfff2b8, { emissive: 0xffd765, emissiveIntensity: 1.6 }),
      0,
      0.225,
      -0.185
    ).scale.set(1, 1.5, 0.6);
    /* worn gear */
    this.gear = { blades: grp(this.torso, 0, 0, 0), armour: grp(this.torso, 0, 0, 0), astro: grp(this.torso, 0, 0, 0) };
    for (const k of [-1, 1]) {
      const sw = grp(this.gear.blades, k * 0.06, 0.32, 0.34);
      sw.rotation.set(0.12, 0, k * 0.62);
      add(sw, new THREE.BoxGeometry(0.05, 0.62, 0.018), dark, 0, -0.12, 0);
      add(sw, new THREE.BoxGeometry(0.15, 0.025, 0.03), brass, 0, 0.2, 0);
      add(sw, new THREE.CylinderGeometry(0.017, 0.017, 0.17, 8), leather, 0, 0.3, 0);
      add(sw, ball(0.026, 8, 6), brass, 0, 0.395, 0);
      add(this.gear.armour, new THREE.SphereGeometry(0.15, 16, 10, 0, 6.3, 0, 1.6), steel, k * 0.25, 0.44, 0).scale.set(1.05, 0.85, 1.1);
      add(this.gear.armour, ring(0.14, 0.014, 3), brass, k * 0.25, 0.44, 0).rotation.x = Math.PI / 2;
    }
    add(
      this.gear.armour,
      turned(
        [
          [0.2, 0.12],
          [0.215, 0.25],
          [0.236, 0.4],
          [0.2, 0.5]
        ],
        1,
        1
      ),
      steel
    ).scale.z = 0.76;
    add(this.gear.astro, ring(0.085, 0.012, 3), brass, -0.27, 0.06, -0.1).rotation.y = 0.5;
    add(this.gear.astro, ring(0.055, 0.009, 3), brass, -0.27, 0.06, -0.1).rotation.y = 1.4;
    this.dressHem = add(
      this.body,
      pleat(
        turned(
          [
            [0.345, -0.62],
            [0.33, -0.55],
            [0.312, -0.46],
            [0.29, -0.36],
            [0.262, -0.25],
            [0.232, -0.13],
            [0.2, 0],
            [0.17, 0.1]
          ],
          3,
          2,
          52
        ),
        13,
        0.07,
        -0.62,
        0.02
      ),
      cloth
    );
    this.dressHem.scale.z = 0.88;
    this.dressTrim = add(
      this.dressHem,
      pleat(
        uvk(
          lathe(
            [
              [0.353, -0.626],
              [0.343, -0.552]
            ],
            52
          ),
          7,
          1
        ),
        13,
        0.07,
        -0.62,
        0.02
      ),
      bro
    );
    cloth.side = THREE.DoubleSide;
    const shell = (r, d) => {
      const a = [];
      for (let i = 0; i < 3; i++)
        a.push(new THREE.SphereGeometry(r - i * 0.012, 14, 7, 0, 6.3, 0, 1.15 - i * 0.16).translate(0, i * -0.03, 0));
      return a;
    };
    /* Tariq: layered leather shoulders. Rafiq: ridged plates, medallion. Nura: turning astrolabe, star lamp. Zayan: hip lantern, letters, map case. Sahar: ribbons and a wind flute. */
    {
      const g = this.gear,
        K = (n) => (g[n] = grp(this.torso, 0, 0, 0));
      K('courier');
      K('falconer');
      K('wind');
      K('rose');
      K('rider');
      K('lamp');
      /* Zynep: wreath of roses, garland, basket of herbs, remedy bottles */
      {
        const rose = (par, x, y, z, r, m) => {
            add(par, ball(r * 0.55, 8, 6), m, x, y, z);
            for (let i = 0; i < 5; i++) {
              const t = i * 1.257;
              add(par, ball(r * 0.5, 7, 5), m, x + Math.cos(t) * r * 0.55, y + Math.sin(t) * r * 0.55, z).scale.set(1, 1, 0.7);
            }
          },
          pink = charMat(null, 0xe0527c, { roughness: 0.6 }),
          cream = charMat(null, 0xffe1e4, { roughness: 0.6 }),
          leaf = charMat(null, 0x5f8a45, { roughness: 0.8, side: THREE.DoubleSide });
        for (let i = 0; i < 13; i++) {
          const t = (i / 13) * 6.283,
            x = Math.sin(t) * 0.188,
            z = Math.cos(t) * 0.196;
          rose(g.rose, x, 0.845 + Math.cos(t) * -0.012, z, 0.036, i % 3 ? pink : cream);
          const l = add(g.rose, new THREE.ConeGeometry(0.017, 0.06, 4), leaf, x * 1.05, 0.81, z * 1.05);
          l.rotation.set(Math.cos(t) * 1.2, 0, Math.sin(t) * -1.2);
          l.scale.z = 0.4;
        }
        const bk = grp(g.rose, 0, 0.24, 0.38);
        add(
          bk,
          uvk(
            lathe(
              [
                [0.001, -0.15],
                [0.1, -0.15],
                [0.13, -0.02],
                [0.145, 0.08],
                [0.13, 0.085]
              ],
              16
            ),
            4,
            2
          ),
          leather
        );
        for (let i = 0; i < 3; i++) add(bk, ring(0.112 + i * 0.014, 0.011, 8), dark, 0, -0.11 + i * 0.075, 0).rotation.x = Math.PI / 2;
        for (let i = 0; i < 7; i++) {
          const t = i * 0.9;
          rose(
            bk,
            Math.cos(t) * 0.07 * (i ? 1 : 0),
            0.12 + (i % 2) * 0.025,
            Math.sin(t) * 0.07 * (i ? 1 : 0),
            0.042,
            i % 3 === 1 ? cream : pink
          );
        }
        for (let i = 0; i < 9; i++) {
          const t = i * 0.7,
            q = add(bk, new THREE.ConeGeometry(0.02, 0.15, 4), leaf, Math.cos(t) * 0.11, 0.13, Math.sin(t) * 0.11);
          q.rotation.set(Math.sin(t) * 0.7, 0, Math.cos(t) * -0.7);
          q.scale.z = 0.35;
        }
        for (let i = 0; i < 3; i++) {
          add(g.rose, new THREE.CylinderGeometry(0.019, 0.023, 0.07, 8), i === 1 ? lampM : gemM, -0.13 + i * 0.055, -0.03, -0.185);
          add(g.rose, new THREE.CylinderGeometry(0.01, 0.01, 0.022, 6), leather, -0.13 + i * 0.055, 0.015, -0.185);
        }
      }
      /* Humza: war drum on the back, fur mantle, tall plume, crossed bandolier, spurs of brass */
      {
        const hide = charMat('leather', 0xead9b4),
          fur = charMat('weave', 0x4a3524, { roughness: 1 }),
          D = grp(g.rider, 0, 0.2, 0.39);
        D.rotation.x = Math.PI / 2 - 0.08;
        add(D, uvk(new THREE.CylinderGeometry(0.215, 0.215, 0.1, 26, 1, true), 6, 0.5), leather);
        add(D, uvk(new THREE.CylinderGeometry(0.207, 0.207, 0.088, 26), 1, 1), hide);
        for (const k of [-1, 1]) add(D, ring(0.215, 0.014, 6), brass, 0, k * 0.045, 0).rotation.x = Math.PI / 2;
        for (let i = 0; i < 12; i++) {
          const t = (i / 12) * 6.283;
          add(D, new THREE.CylinderGeometry(0.0055, 0.0055, 0.11, 5), dark, Math.cos(t) * 0.222, 0, Math.sin(t) * 0.222).rotation.y = t;
        }
        for (let i = 0; i < 8; i++) {
          const t = i * 0.7854,
            q = add(D, new THREE.BoxGeometry(0.045, 0.004, 0.045), i % 2 ? sash : brass, Math.cos(t) * 0.125, 0.047, Math.sin(t) * 0.125);
          q.rotation.y = t + 0.785;
        }
        add(D, new THREE.CylinderGeometry(0.05, 0.05, 0.005, 8), sash, 0, 0.047, 0);
        for (let i = 0; i < 26; i++) {
          const t = ((i / 25) * 2 - 1) * 2.5,
            q = add(
              g.rider,
              new THREE.ConeGeometry(0.04, 0.13, 5),
              fur,
              Math.sin(t) * 0.245,
              0.47 - Math.abs(Math.sin(t)) * 0.02,
              Math.cos(t) * 0.17
            );
          q.rotation.set(Math.PI + Math.cos(t) * -0.55, 0, Math.sin(t) * 0.75);
        }
        for (let i = 0; i < 4; i++) {
          const q = add(
            g.rider,
            new THREE.ConeGeometry(0.024, 0.34 - i * 0.04, 5),
            i % 2 ? sash : feather,
            0.09 + i * 0.018,
            0.98 - i * 0.012,
            0.04 + i * 0.03
          );
          q.rotation.set(0.35 + i * 0.14, 0, -0.32 - i * 0.1);
          q.scale.z = 0.3;
        }
        for (const k of [-1, 1]) {
          const st = add(g.rider, new THREE.CylinderGeometry(0.011, 0.015, 0.34, 7), leather, k * 0.235, 0.06, 0.16);
          st.rotation.set(0.3, 0, k * 0.2);
          add(st, ball(0.026, 8, 6), hide, 0, -0.17, 0);
        }
        for (let i = 0; i < 5; i++)
          add(
            g.rider,
            new THREE.CylinderGeometry(0.015, 0.015, 0.05, 7),
            brass,
            0.12 - i * 0.055,
            0.41 - i * 0.068,
            -0.15 - i * 0.006
          ).rotation.z = -0.85;
      }
      /* Mojtaba: a brass lantern on a crook over the shoulder, a bedroll, oil flasks, a quilted collar */
      {
        const L = g.lamp,
          glow = charMat(null, 0xffe2a0, { emissive: 0xffa63a, emissiveIntensity: 2.4 }),
          quilt = charMat('weave', 0x8a2f2a, { roughness: 0.95 }),
          S = grp(L, 0.2, 0.36, 0.3);
        S.rotation.set(-0.12, 0, -0.3);
        add(S, uvk(new THREE.CylinderGeometry(0.015, 0.019, 1.5, 8), 1, 4), leather, 0, 0.08, 0);
        add(S, new THREE.TorusGeometry(0.1, 0.014, 6, 16, 3.5), leather, 0.1, 0.83, 0).rotation.z = -0.36;
        for (const y of [-0.5, 0.1, 0.62]) add(S, ring(0.021, 0.006, 2), brass, 0, y, 0).rotation.x = Math.PI / 2;
        const q = (this.lantern = grp(S, 0.2, 0.78, 0));
        q.rotation.z = 0.3;
        add(q, new THREE.TorusGeometry(0.026, 0.006, 5, 14), brass, 0, 0.0, 0);
        add(q, new THREE.ConeGeometry(0.078, 0.07, 8), brass, 0, -0.055, 0);
        add(q, new THREE.CylinderGeometry(0.052, 0.062, 0.14, 8), glow, 0, -0.165, 0);
        for (let i = 0; i < 8; i++) {
          const t = i * 0.785;
          add(q, new THREE.CylinderGeometry(0.0055, 0.0055, 0.15, 4), brass, Math.cos(t) * 0.066, -0.165, Math.sin(t) * 0.066);
        }
        add(q, new THREE.CylinderGeometry(0.075, 0.066, 0.026, 8), brass, 0, -0.248, 0);
        add(q, ball(0.018, 8, 6), brass, 0, -0.272, 0);
        const roll = add(L, uvk(new THREE.CylinderGeometry(0.078, 0.078, 0.46, 14), 2, 2), quilt, 0, 0.5, 0.27);
        roll.rotation.z = Math.PI / 2;
        for (const k of [-1, 1]) {
          add(L, ring(0.081, 0.011, 3), leather, k * 0.13, 0.5, 0.27).rotation.y = Math.PI / 2;
          add(L, new THREE.CylinderGeometry(0.05, 0.05, 0.004, 12), parch, k * 0.232, 0.5, 0.27).rotation.z = Math.PI / 2;
        }
        for (let i = 0; i < 9; i++) {
          const t = (i / 9) * 6.283;
          add(L, ball(0.04, 9, 7), quilt, Math.sin(t) * 0.142, 0.535, Math.cos(t) * 0.118).scale.set(1.15, 0.7, 1);
        }
        for (let i = 0; i < 2; i++) {
          add(L, new THREE.CylinderGeometry(0.03, 0.036, 0.09, 10), i ? gemM : brass, 0.215 - i * 0.06, -0.03, -0.12 - i * 0.03);
          add(L, new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6), leather, 0.215 - i * 0.06, 0.03, -0.12 - i * 0.03);
        }
        add(L, new THREE.CylinderGeometry(0.04, 0.04, 0.012, 16), brass, 0.02, 0.33, -0.176).rotation.x = Math.PI / 2 - 0.1;
        add(L, new THREE.OctahedronGeometry(0.02, 0), glow, 0.02, 0.33, -0.188);
      }
      for (const k of [-1, 1])
        shell(0.128).forEach((q, i) => {
          const o = add(g.blades, uvk(q, 1.4, 0.6), i % 2 ? leather : dark, k * (0.235 + i * 0.024), 0.475, 0);
          o.rotation.z = k * -0.42;
        });
      for (let i = 0; i < 4; i++)
        add(g.blades, new THREE.ConeGeometry(0.012, 0.06, 5), steel, -0.09 + i * 0.058, 0.4 - i * 0.06, -0.165).rotation.x = Math.PI - 0.2;
      for (const k of [-1, 1])
        for (let i = 0; i < 3; i++)
          add(
            g.armour,
            new THREE.SphereGeometry(0.15 - i * 0.008, 16, 6, 0, 6.3, 0.55, 0.75),
            steel,
            k * (0.262 + i * 0.012),
            0.425 - i * 0.045,
            0
          ).rotation.z = k * -0.25;
      add(g.armour, new THREE.CylinderGeometry(0.06, 0.06, 0.016, 14), brass, 0, 0.33, -0.178).rotation.x = Math.PI / 2 - 0.1;
      for (let i = 0; i < 8; i++) {
        const t = i * 0.785;
        add(g.armour, ball(0.009, 6, 4), gemM, Math.cos(t) * 0.042, 0.33 + Math.sin(t) * 0.042, -0.188);
      }
      for (let i = 0; i < 6; i++) {
        const t = (i - 2.5) * 0.5;
        add(
          g.armour,
          uvk(new THREE.BoxGeometry(0.085, 0.17, 0.014), 0.3, 0.5),
          steel,
          Math.sin(t) * 0.245,
          -0.1,
          -Math.cos(t) * 0.2
        ).rotation.set(0.18, -t, 0);
      }
      add(g.astro, new THREE.CylinderGeometry(0.075, 0.075, 0.008, 18), brass, -0.27, 0.06, -0.1).rotation.set(Math.PI / 2, 0, 1.1);
      this.orrery = grp(g.astro, 0.34, 0.68, -0.08);
      add(this.orrery, new THREE.IcosahedronGeometry(0.036, 1), lampM);
      [
        [0.075, 0],
        [0.095, 1.2],
        [0.115, 2.3]
      ].forEach(([r, a]) => {
        const o = add(this.orrery, new THREE.TorusGeometry(r, 0.0045, 5, 26), brass);
        o.rotation.set(a, a * 0.6, 0);
        add(o, ball(0.013, 8, 6), gemM, r, 0, 0);
      });
      for (let i = 0; i < 5; i++)
        add(g.astro, new THREE.OctahedronGeometry(0.013, 0), lampM, -0.1 + i * 0.05, 0.44 - Math.abs(i - 2) * 0.02, -0.165);
      const la = (this.lamp = grp(g.courier, -0.29, 0.03, 0.02));
      add(la, new THREE.CylinderGeometry(0.036, 0.042, 0.012, 8), brass, 0, -0.16, 0);
      add(la, new THREE.CylinderGeometry(0.028, 0.028, 0.075, 8), lampM, 0, -0.115, 0);
      add(la, new THREE.ConeGeometry(0.044, 0.05, 8), brass, 0, -0.055, 0);
      for (let i = 0; i < 4; i++)
        add(la, new THREE.BoxGeometry(0.005, 0.08, 0.005), brass, Math.cos(i * 1.571) * 0.032, -0.115, Math.sin(i * 1.571) * 0.032);
      add(la, new THREE.TorusGeometry(0.017, 0.004, 5, 12), brass, 0, -0.02, 0);
      for (let i = 0; i < 3; i++)
        add(g.courier, new THREE.BoxGeometry(0.012, 0.11, 0.16), parch, 0.262 + i * 0.017, 0.135 + i * 0.008, 0.02 + i * 0.012).rotation.x =
          (i - 1) * 0.16;
      const mc = add(g.courier, uvk(new THREE.CylinderGeometry(0.034, 0.034, 0.4, 10), 1, 1.4), leather, 0.2, 0.54, 0.2);
      mc.rotation.set(0.2, 0, 1.1);
      for (const k of [-1, 1]) add(mc, new THREE.CylinderGeometry(0.037, 0.037, 0.025, 10), brass, 0, k * 0.19, 0);
      for (let i = 0; i < 5; i++) {
        const q = add(g.falconer, new THREE.ConeGeometry(0.02, 0.15, 5), feather, -0.17 + i * 0.012, -0.05 - i * 0.012, -0.13 + i * 0.025);
        q.rotation.set(Math.PI, 0, 0.2 + i * 0.1);
        q.scale.z = 0.3;
      }
      for (let i = 0; i < 7; i++) {
        const t = Math.PI + (i - 3) * 0.28;
        add(
          g.falconer,
          ball(0.0125, 7, 5),
          i % 2 ? gemM : brass,
          Math.sin(t) * 0.21,
          0.43 - Math.cos((i - 3) * 0.5) * 0.05,
          Math.cos(t) * 0.175
        );
      }
      for (const k of [-1, 1])
        for (let i = 0; i < 2; i++) {
          const q = add(
            g.wind,
            uvk(new THREE.BoxGeometry(0.05, 0.34, 0.008), 0.4, 1.6),
            i ? wrap : bro,
            k * (0.2 + i * 0.035),
            -0.08,
            0.06 + i * 0.05
          );
          q.rotation.set(0.35, 0, k * 0.2);
        }
      const fl = add(g.wind, new THREE.CylinderGeometry(0.013, 0.015, 0.3, 8), leather, -0.17, 0.02, -0.14);
      fl.rotation.z = 0.5;
      for (let i = 0; i < 5; i++) add(fl, ball(0.0045, 5, 4), hair, 0, -0.08 + i * 0.035, -0.013);
    }
    this.mats = { cloth, wrap, pants, sash, skin, bro };
    this.steel = steel;
    /* limbs */
    const soft = (o, bones, weigh) => {
        o.userData.soft = soften(o.geometry, bones, weigh);
        this.bent.push(o);
        return o;
      },
      to = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
    this.bent = [];
    const arm = (k) => {
      const a = grp(this.torso, k * 0.235, 0.455, 0);
      const b = grp(a, 0, -0.27, 0);
      /* one sleeve from the shoulder to below the elbow; the cap of it stays with the chest */
      soft(
        add(a, sleeve(), cloth),
        [
          { o: a, m: to(0, 0, 0) },
          { o: b, m: to(0, 0.27, 0) },
          { o: this.torso, m: to(k * 0.235, 0.455, 0) }
        ],
        (x, y) => {
          const e = below(y, -0.27, 0.055),
            t = (1 - below(y, 0.02, 0.055)) * 0.62;
          return [(1 - e) * (1 - t), e, (1 - e) * t];
        }
      );
      /* forearm bound with a strip of cloth and leather cord */
      add(
        b,
        turned(
          [
            [0.001, -0.262],
            [0.031, -0.258],
            [0.034, -0.24],
            [0.037, -0.2],
            [0.045, -0.13],
            [0.05, -0.07],
            [0.046, -0.02]
          ],
          1.1,
          1.1,
          16
        ),
        wrap
      );
      for (let i = 0; i < 7; i++)
        add(b, uvk(new THREE.TorusGeometry(0.0465 - i * 0.0019, 0.0062, 6, 16), 3, 1), wrap, 0, -0.088 - i * 0.022, 0).rotation.set(
          Math.PI / 2 + 0.17,
          0,
          i * 0.1
        );
      for (let i = 0; i < 4; i++)
        add(b, ring(0.049 - i * 0.0038, 0.0045, 2), dark, 0, -0.098 - i * 0.041, 0).rotation.set(
          Math.PI / 2 + (i % 2 ? 0.34 : -0.34),
          0,
          0
        );
      const h = grp(b, 0, -0.25, 0);
      add(h, ball(0.042, 10, 8), skin, 0, -0.022, 0).scale.set(0.62, 1.1, 1);
      for (let i = 0; i < 4; i++) {
        const f = grp(h, k * 0.004, -0.055, -0.03 + i * 0.02);
        f.rotation.x = -0.12 + i * 0.08;
        f.rotation.z = k * -0.35;
        add(f, new THREE.CylinderGeometry(0.0105, 0.0095, 0.034, 6), skin, 0, -0.014, 0);
        const g2 = grp(f, 0, -0.03, 0);
        g2.rotation.z = k * -1.0;
        add(g2, new THREE.CylinderGeometry(0.0095, 0.008, 0.03, 6), skin, 0, -0.012, 0);
        add(g2, ball(0.0085, 6, 4), skin, 0, -0.027, 0);
      }
      const th = grp(h, k * -0.012, -0.02, -0.036);
      th.rotation.set(-0.55, 0, k * -0.3);
      add(th, new THREE.CylinderGeometry(0.012, 0.01, 0.045, 6), skin, 0, -0.02, 0);
      add(th, ball(0.0105, 6, 4), skin, 0, -0.044, 0);
      add(
        b,
        uvk(
          lathe(
            [
              [0.0575, -0.066],
              [0.0585, -0.098]
            ],
            16
          ),
          2,
          1
        ),
        bro
      );
      soft(
        add(
          a,
          uvk(
            lathe(
              [
                [0.0905, -0.03],
                [0.0875, -0.07]
              ],
              22
            ),
            2,
            1
          ),
          bro
        ),
        [
          { o: a, m: to(0, 0, 0) },
          { o: this.torso, m: to(k * 0.235, 0.455, 0) }
        ],
        () => [0.9, 0.1]
      );
      return [a, b];
    };
    const leg = (k) => {
      const a = grp(this.body, k * 0.1, 0.0, 0),
        b = grp(a, 0, -0.42, 0),
        f = grp(b, 0, -0.41, 0),
        hip = { o: this.body, m: to(k * 0.1, 0, 0) };
      /* loose trousers, gathered into the boot */
      soft(add(a, trouser(), pants), [{ o: a, m: to(0, 0, 0) }, { o: b, m: to(0, 0.42, 0) }, hip], (x, y) => {
        const e = below(y, -0.42, 0.07),
          t = (1 - below(y, 0.02, 0.09)) * 0.75;
        return [(1 - e) * (1 - t), e, (1 - e) * t];
      });
      /* boot: soft leg, foot, welted sole, straps */
      soft(
        add(b, bootLeg(), leather),
        [
          { o: b, m: to(0, 0, 0) },
          { o: f, m: to(0, 0.41, 0) }
        ],
        (x, y) => {
          const e = below(y, -0.395, 0.035);
          return [1 - e, e];
        }
      );
      add(f, bootFoot(), leather);
      add(f, sole(), dark);
      add(f, new THREE.CylinderGeometry(0.041, 0.038, 0.02, 14), dark, 0, -0.062, 0.05).scale.set(1, 1, 0.95);
      add(b, uvk(new THREE.TorusGeometry(0.087, 0.0085, 7, 24), 4, 1), dark, 0, -0.116, 0.012).rotation.x = Math.PI / 2;
      add(
        b,
        uvk(
          lathe(
            [
              [0.0885, -0.128],
              [0.087, -0.166]
            ],
            22
          ),
          2,
          1
        ),
        bro,
        0,
        0,
        0.012
      ).scale.z = 1.03;
      for (let i = 0; i < 2; i++) {
        const st = add(b, uvk(new THREE.TorusGeometry(0.0735 - i * 0.0145, 0.0068, 6, 20), 3, 1), dark, 0, -0.212 - i * 0.072, 0.0095);
        st.rotation.set(Math.PI / 2 + (i ? -0.2 : 0.16), 0, 0);
        st.scale.set(1, 1.07, 1.5);
        add(b, new THREE.BoxGeometry(0.022, 0.022, 0.009), brass, k * (0.074 - i * 0.0145), -0.212 - i * 0.072, 0).rotation.y = Math.PI / 2;
      }
      /* strap over the instep */
      const st = add(f, uvk(new THREE.TorusGeometry(0.0475, 0.0062, 6, 16, 3.5), 2, 1), dark, 0, -0.006, -0.036);
      st.rotation.set(-0.55, 0, -0.18);
      add(f, new THREE.BoxGeometry(0.018, 0.018, 0.008), brass, k * 0.046, 0.002, -0.05).rotation.y = Math.PI / 2;
      return [a, b, f];
    };
    this.aL = arm(-1);
    this.aR = arm(1);
    this.lL = leg(-1);
    this.lR = leg(1);
    {
      const gl = grp(this.aL[1], 0, 0, 0);
      add(
        gl,
        uvk(
          lathe(
            [
              [0.082, -0.03],
              [0.074, -0.12],
              [0.06, -0.24]
            ],
            16
          ),
          1.5,
          1.5
        ),
        leather
      );
      for (let i = 0; i < 3; i++) add(gl, ring(0.078 - i * 0.008, 0.008, 3), brass, 0, -0.05 - i * 0.075, 0).rotation.x = Math.PI / 2;
      add(gl, uvk(new THREE.BoxGeometry(0.01, 0.13, 0.012), 0.3, 0.6), dark, -0.04, -0.33, 0);
      const sd = grp(this.aL[1], -0.075, -0.16, -0.01);
      sd.rotation.z = Math.PI / 2;
      add(sd, new THREE.SphereGeometry(0.22, 26, 8, 0, 6.3, 0, 0.72), steel, 0, -0.155, 0);
      add(sd, ring(0.146, 0.012, 3), brass, 0, 0.012, 0).rotation.x = Math.PI / 2;
      add(sd, ball(0.032, 10, 7), brass, 0, 0.066, 0);
      for (let i = 0; i < 8; i++) {
        const t = i * 0.785;
        add(sd, ball(0.0115, 6, 5), i % 2 ? gemM : brass, Math.cos(t) * 0.098, 0.038, Math.sin(t) * 0.098);
      }
      this.armKit = { falconer: gl, armour: sd };
    }
    this.contacts = [
      ...[this.lL, this.lR].flatMap((l) => [
        [l[2], 0, -0.056, -0.165],
        [l[2], 0, -0.07, 0.06],
        [l[1], 0, 0, -0.08],
        [l[1], 0, 0, 0.08]
      ]),
      ...[this.aL, this.aR].map((a) => [a[1], 0, -0.36, 0]),
      [this.body, 0, -0.27, 0.25],
      [this.body, 0, -0.27, -0.25],
      [this.body, 0.28, 0, 0.1],
      [this.torso, 0, 0.3, 0.2],
      [this.torso, 0, 0.3, -0.17],
      [this.torso, 0, -0.02, 0.27],
      [this.torso, 0.34, -0.1, 0],
      [this.head, 0, 0.2, 0.19],
      [this.head, 0, 0.2, -0.2],
      [this.head, 0, 0.35, 0]
    ];
    /* cloth */
    const C = 11,
      pins = Array.from({ length: C }, (_, c) => {
        const t = ((c / (C - 1)) * 2 - 1) * 1.32;
        return new THREE.Vector3(Math.sin(t) * 0.262, 0.535 - Math.abs(t) * 0.045, 0.02 + Math.cos(t) * 0.16);
      });
    this.cm = charMat('weave', 0xffffff, { side: THREE.DoubleSide, roughness: 0.9, alphaTest: 0.5 });
    for (const k of [-1, 1]) {
      add(this.torso, new THREE.CylinderGeometry(0.034, 0.034, 0.016, 12), brass, k * 0.18, 0.49, -0.115).rotation.set(
        Math.PI / 2 - 0.5,
        0,
        k * -0.3
      );
      add(this.torso, new THREE.OctahedronGeometry(0.017, 0), gemM, k * 0.184, 0.494, -0.128);
    }
    for (let i = 0; i < 11; i++) {
      const t = (i / 10) * 2 - 1;
      add(
        this.torso,
        new THREE.TorusGeometry(0.011, 0.0032, 4, 8),
        brass,
        t * 0.165,
        0.462 - (1 - t * t) * 0.05,
        -0.15 - (1 - t * t) * 0.028
      ).rotation.set(0, i % 2 ? 1.2 : 0, t * 0.8);
    }
    this.cloak = new Cloth(
      C,
      14,
      1.02,
      (q) => 0.56 + 0.36 * q,
      pins,
      this.cm,
      (u, v) => {
        /* gathered under the collar, falling in long soft pleats */
        const w = u * 6.28318;
        return (
          (0.3 + 0.7 * v) * (0.0135 * Math.cos(w * 5.5 + Math.sin(v * 5) * 0.5) + 0.006 * Math.cos(w * 9 - v * 3)) +
          0.004 * Math.cos(w * 13) * (1 - v)
        );
      }
    );
    /* the cloth's own weave, finer than the picture on it */
    this.cm.normalMap = TEX.weave.normal.clone();
    this.cm.normalMap.repeat.set(4.4, 5.2);
    this.cm.normalMap.needsUpdate = true;
    this.cm.roughnessMap = null;
    add(
      this.torso,
      uvk(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(pins.map((v) => v.clone().add(new THREE.Vector3(0, 0.006, -0.004)))),
          40,
          0.0215,
          9
        ),
        9,
        1
      ),
      bro
    );
    for (let i = 1; i < 14; i++) {
      const v = new THREE.CatmullRomCurve3(pins).getPointAt(i / 14);
      add(this.torso, ball(0.0085, 7, 5), brass, v.x * 1.07, v.y + 0.004, 0.02 + (v.z - 0.02) * 1.12);
    }
    this.scarf = new Cloth(
      3,
      12,
      0.82,
      (q) => 0.12 - 0.03 * q,
      [-1, 0, 1].map((k) => new THREE.Vector3(0.07 + k * 0.012, 0.575 + k * 0.05, 0.16 - k * 0.012)),
      charMat('weave', 0x4d57b8, { side: THREE.DoubleSide })
    );
    this.bake();
    this.phase = 0;
    this.pose = { fly: 0, run: 1, jump: 0, slide: 0, dash: 0, fall: 0 };
    this.sq = 0;
    this.sqv = 0;
    this.lean = this.leanV = 0;
    this.yaw = 0;
    this.pt = this.ptV = 0; // pitch and roll of the body after a knock
    this.rl = this.rlV = 0;
    this.acc = 0;
    this.bagSwing = new Hang(9.5, 0.24);
    this.lampSwing = new Hang(7, 0.16);
    this.was = 0;
    this.tumble = 0;
    stage.scene.add(this.root);
    this.dress(SAVE.skin);
    this.become(SAVE.hero, SAVE.outfit);
    const sh = canvasOf(64),
      c = sh.getContext('2d'),
      gr = c.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(0,0,0,.62)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 64, 64);
    this.blob = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false })
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.position.y = 0.03;
    this.blob.renderOrder = 1;
    stage.scene.add(this.blob);
    this.aura = new THREE.Mesh(
      new THREE.SphereGeometry(1.25, 20, 14),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: U.uTime, uA: { value: 0 }, uC: { value: new THREE.Color(0x7fd8ff) } },
        vertexShader:
          'varying vec3 vN,vP; void main(){ vN=normalize(normalMatrix*normal); vP=position; vec4 m=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*m; }',
        fragmentShader:
          'uniform float uTime,uA; uniform vec3 uC; varying vec3 vN,vP; void main(){ float f=pow(clamp(1.0-abs(vN.z),0.0,1.0),2.0); float b=0.5+0.5*sin(vP.z*7.0-uTime*30.0+sin(vP.x*5.0+vP.y*4.0)*2.0); gl_FragColor=vec4(uC*(0.6+b),f*uA*(0.35+b*0.65));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
      })
    );
    this.aura.scale.set(0.9, 1, 1.5);
    stage.scene.add(this.aura);
  }
  /* the figure is built from a few hundred small parts; fuse everything that shares a joint and a material into one draw */
  bake() {
    const keep = new Set([this.hem, this.hemTrim, this.dressHem, this.dressTrim, ...this.bent]),
      live = new Set([
        this.root,
        this.body,
        this.torso,
        this.head,
        this.sat,
        this.orrery,
        this.lamp,
        ...this.aL,
        ...this.aR,
        ...this.lL,
        ...this.lR,
        ...Object.values(this.hg),
        ...Object.values(this.gear),
        ...Object.values(this.armKit)
      ]);
    const walk = (joint, o, M, bag) => {
      for (const c of [...o.children]) {
        if (keep.has(c)) continue;
        c.updateMatrix();
        if (live.has(c)) {
          fuse(c);
          continue;
        }
        const m = new THREE.Matrix4().multiplyMatrices(M, c.matrix);
        if (c.isMesh) {
          let g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
          for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
          if (c.material.userData.cloth && c.material !== this.mats.bro) {
            const t = g.attributes.uv.array;
            for (let i = 0; i < t.length; i++) t[i] *= c.geometry.userData.metric ? 1 : 2.3;
          }
          g.applyMatrix4(m);
          if (!bag.has(c.material)) bag.set(c.material, []);
          bag.get(c.material).push(g);
        }
        walk(joint, c, m, bag);
      }
    };
    const fuse = (j) => {
      const bag = new Map(),
        kids = [...j.children];
      walk(j, j, new THREE.Matrix4(), bag);
      for (const c of kids) if (!keep.has(c) && !live.has(c)) j.remove(c);
      for (const [m, a] of bag) {
        const o = new THREE.Mesh(mergeGeometries(a), m);
        o.castShadow = true;
        o.frustumCulled = false;
        j.add(o);
      }
    };
    fuse(this.root);
    this.fused = fuseRigid(this.root);
  }
  /* put on a hero: colours, headwear, gear */
  become(hi, oi) {
    const h = HEROES[hi] || HEROES[0],
      f = (OUTFITS[oi] && OUTFITS[oi].fit) || h.fit,
      M = this.mats;
    M.cloth.color.setHex(f[0]);
    M.wrap.color.setHex(f[1]);
    M.pants.color.setHex(f[2]);
    M.sash.color.setHex(f[3]);
    M.bro.color.setHex(f[3]).lerp(_white, 0.3);
    M.skin.color.setHex(h.skin);
    this.scarf.mesh.material.color.setHex(f[1]);
    for (const k of ['turban', 'scarf', 'hood', 'helm']) this.hg[k].visible = h.head === k;
    this.hg.veil.visible = !!h.veil;
    this.hg.goggles.visible = !!h.goggles;
    this.hg.face.visible = !h.goggles;
    this.hg.mouth.visible = !h.veil;
    this.hg.beard.visible = !!h.beard;
    this.hg.turban.position.y = h.veil ? 0 : 0.045;
    this.scarf.mesh.visible = !['rose', 'rider'].includes(h.kit);
    this.hg.star.visible = !!h.star;
    for (const k in this.gear) this.gear[k].visible = h.kit === k;
    for (const k in this.armKit) this.armKit[k].visible = h.kit === k;
    this.robe = !!h.dress;
    this.dressHem.visible = !!h.dress;
    this.hem.visible = this.hemTrim.visible = !h.dress;
    this.root.scale.setScalar(h.size || 1);
    this.cloak.fresh = this.scarf.fresh = true;
    this.fused.refresh();
    this.wear = { wet: 0, snow: 0, dust: 0, t: 0 };
    this.clean = ['cloth', 'wrap', 'pants', 'sash', 'bro'].map((k) => [M[k], M[k].color.clone(), M[k].roughness]);
  }
  /* rain darkens the cloth, snow and dust settle on it, and it takes a while to dry or blow clean */
  weather(dt) {
    const w = this.wear;
    if (!w || (w.t += dt) < 0.12) return;
    const h = w.t,
      out = state === 'menu',
      to = (k, v, up, down) => (w[k] = out ? 0 : w[k] + clamp(v - w[k], -down * h, up * h));
    w.t = 0;
    to('wet', Math.max(events.rain, river.wade(G.dist) ? 0.8 : 0), 0.22, 0.035);
    to('snow', [0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0.3, 1][biome] * (1 - events.rain), 0.03, 0.05);
    to('dust', Math.max([0.7, 0, 0, 0.6, 0, 0, 0, 0.2, 0, 0.35, 0.2, 0][biome], events.dust) * (1 - w.wet), 0.02, 0.05);
    const tint = (c, base) =>
      c
        .copy(base)
        .lerp(_white, 0.34 * w.snow)
        .lerp(look.dust, 0.3 * w.dust)
        .multiplyScalar(1 - 0.36 * w.wet);
    for (const [m, base, r] of this.clean) {
      tint(m.color, base);
      m.roughness = r - 0.45 * w.wet;
    }
    this.cm.color
      .setScalar(1 + 0.25 * w.snow)
      .lerp(look.dust, 0.24 * w.dust)
      .multiplyScalar(1 - 0.36 * w.wet);
    this.cm.roughness = 0.9 - 0.42 * w.wet;
    /* breath in the cold */
    if (!out && [2, 10, 11].includes(biome) && (this.puff = (this.puff || 0) - h) < 0 && p.y < 0.1) {
      this.puff = 0.95;
      for (let i = 0; i < 4; i++)
        stage.fx.add(
          p.x + (Math.random() - 0.5) * 0.12,
          1.62,
          -0.45,
          (Math.random() - 0.5) * 0.5,
          0.35,
          -G.speed * 0.72,
          0.13,
          0.55,
          0xf2f7fc,
          0,
          0.34,
          2.4
        );
    }
  }
  dress(i) {
    const k = SKINS[i] || SKINS[0];
    if (this.cloakTex) this.cloakTex.dispose();
    this.cloakTex = this.cm.map = cloakTexture(k);
    this.cm.emissive.set(k.glow);
    this.cm.emissiveMap = k.glow ? this.cm.map : null;
    this.cm.needsUpdate = true;
  }
  land(v) {
    this.sqv -= Math.min(3.4, v * 0.2);
    this.ptV -= Math.min(1.8, v * 0.1);
    /* he comes down on the leg that was in front */
    this.phase = Math.round(this.phase / Math.PI) * Math.PI + 0.12;
  }
  /* legs push off: the body stretches for a moment */
  leap() {
    this.sqv += 1.1;
    this.ptV += 0.9;
  }
  /* a knock: k is its strength, side the direction it throws him */
  jolt(k, side) {
    this.ptV -= 5.5 * k;
    this.rlV += 4.5 * k * side;
    this.sqv -= 1.2 * k;
  }
  update(dt, p, speed, mode) {
    this.weather(dt);
    const P = this.pose,
      t = U.uTime.value,
      air = p.y > 0.02,
      dead = mode === 'dead',
      k = clamp((speed - 8) / 26, 0, 1);
    P.fly = damp(P.fly, (p.fly > 0 || p.ride) && !dead ? 1 : 0, 8, dt);
    P.jump = damp(P.jump, air && !dead && !(p.fly > 0 || p.ride) ? 1 : 0, 15, dt);
    P.slide = damp(P.slide, p.slide > 0 && !dead ? 1 : 0, 15, dt);
    P.dash = damp(P.dash, p.dash > 0 ? 1 : 0, 9, dt);
    P.fall = damp(P.fall, dead ? 1 : 0, 9, dt);
    P.trip = damp(P.trip || 0, p.stumble > 0 && !dead ? 1 : 0, p.stumble > 0 ? 16 : 5, dt);
    /* landing: the hips ride on two springs, the legs */
    this.sqv += (-150 * this.sq - 14 * this.sqv) * dt;
    this.sq = clamp(this.sq + this.sqv * dt, -0.27, 0.07);
    {
      const h = Math.min(dt, 0.022),
        /* into the push at the start of a lane change, against it at the end; and into every bend of the trail, as far as
           the speed asks for: v2 / r against gravity */
        bank = state === 'menu' ? 0 : clamp((trail.curve * speed * speed) / 9.81, -0.3, 0.3) * 0.7,
        push = clamp(((p.to || 0) - p.x) * 0.21 + p.vx * 0.013, -0.46, 0.46);
      this.leanV += ((push + bank - this.lean) * 170 - 17 * this.leanV) * h;
      this.lean = clamp(this.lean + this.leanV * h, -0.55, 0.55);
      /* the chest follows the hips a moment later */
      this.chestV = (this.chestV || 0) + ((this.lean - (this.chest || 0)) * 95 - 13 * (this.chestV || 0)) * h;
      this.chest = clamp((this.chest || 0) + this.chestV * h, -0.6, 0.6);
      this.yaw = damp(this.yaw, clamp(Math.atan2(p.vx, Math.max(11, speed)) * 0.95, -0.55, 0.55), 13, dt);
      this.ptV += (-150 * this.pt - 13 * this.ptV) * h;
      this.pt = clamp(this.pt + this.ptV * h, -0.5, 0.35);
      this.rlV += (-130 * this.rl - 11 * this.rlV) * h;
      this.rl = clamp(this.rl + this.rlV * h, -0.45, 0.45);
      /* speeding up tips him forward, braking stands him up */
      if (dt > 0) this.acc = damp(this.acc, clamp((speed - this.was) / dt, -30, 30), 5, dt);
      this.was = speed;
      /* uphill he bends into the slope and lifts his knees, downhill he sits back */
      this.slope = damp(this.slope || 0, state === 'menu' ? 0 : clamp(trail.grade, -0.16, 0.16), 3, dt);
    }
    this.tumble = dead ? damp(this.tumble, G.fallDir * 1.45, 6, dt) : 0;
    this.phase += dt * (7.3 + Math.min(speed, 40) * 0.115 + Math.max(0, this.slope) * 6) * (1 - P.fall);
    const a = this.phase,
      u = a / 6.28318,
      run = (1 - P.jump) * (1 - P.slide) * (1 - P.fall) * (1 - P.fly),
      S = Math.sin(a),
      /* rising 0, over the top 0.5, falling 1: one continuous movement through the jump */
      desc = smooth(clamp(0.5 - p.vy / 11, 0, 1)),
      flail = dead && p.y > 0.05 ? 1 : 0,
      hipH = hips(u, k) - P.trip * 0.05;
    this.root.position.set(p.x, p.y, 0);
    this.root.rotation.set(this.tumble, -this.yaw, -this.lean * 0.8 + this.rl);
    const down = P.slide * 0.6 + P.fall * (0.62 - Math.min(0.5, p.y * 0.5));
    this.body.position.y = lerp(0.9, hipH, run) - down - P.fly * 0.1 + this.sq;
    /* the weight goes over the standing foot */
    this.body.position.x = -Math.cos(a - 1) * 0.016 * run;
    this.body.position.z = P.slide * 0.12;
    /* perfect roll: one turn over the shoulder, tucked in */
    const over = p.roll > 0 ? 1 - p.roll / 0.46 : 0,
      tuck = Math.sin(Math.PI * over);
    this.body.rotation.set(
      P.slide * 1.18 * (1 - tuck * 0.6) -
        6.283 * smooth(over) +
        this.pt -
        clamp(this.acc * 0.013, -0.16, 0.16) * run -
        (0.1 + k * 0.12 + this.slope * 0.9) * run -
        P.dash * 0.26 -
        P.jump * (0.04 + 0.17 * desc) -
        P.trip * 0.18 +
        this.sq * 0.75,
      S * 0.13 * run + P.fly * 0.5,
      Math.cos(a - 0.6) * 0.05 * run
    );
    this.torso.rotation.set(
      -0.05 * run - P.slide * 0.2 + P.jump * 0.08 + Math.cos(a * 2 - 1.2) * 0.022 * run,
      -S * (0.27 + k * 0.05) * run + this.yaw * 0.45,
      -Math.cos(a - 0.6) * 0.045 * run - (this.chest - this.lean) * 0.55 + this.lean * 0.25
    );
    /* the head stays level whatever goes on below it, and the eyes go to what is coming */
    const eye = !dead && state === 'playing' ? G.eye : null;
    this.look = damp(this.look || 0, eye ? clamp(Math.atan2(p.x - eye.x, 4 - eye.z) * 1.1, -0.4, 0.4) : 0, 5, dt);
    this.head.rotation.set(
      -(this.body.rotation.x + this.torso.rotation.x) * 0.72 * run -
        P.slide * 0.62 +
        P.dash * 0.16 +
        P.fall * -0.3 +
        P.jump * (0.16 - 0.3 * desc),
      -(this.body.rotation.y + this.torso.rotation.y) * 0.85 * run + this.yaw * 0.5 + this.look,
      this.lean * 0.4 - (this.torso.rotation.z + this.body.rotation.z) * 0.5 * run
    );
    this.hem.rotation.set(Math.sin(a * 2) * 0.05 * run - P.slide * 0.35, 0, S * 0.03 * run);
    this.hem.scale.y = 1 + Math.abs(S) * 0.05 * run;
    this.hemTrim.rotation.copy(this.hem.rotation);
    this.hemTrim.scale.y = this.hem.scale.y;
    this.dressHem.rotation.set(Math.sin(a * 2) * 0.04 * run - P.slide * 0.3, 0, Math.cos(a) * 0.03 * run);
    this.dressHem.scale.x = 1 + Math.abs(S) * 0.05 * run;
    /* what hangs on him is dragged along by its hook */
    if (dt > 0) {
      const hy = p.y + this.body.position.y,
        vy = clamp((hy - (this.hy === undefined ? hy : this.hy)) / dt, -9, 9),
        ay = clamp((vy - (this.hv || 0)) / dt, -90, 90),
        ax = clamp((p.vx - (this.hx || 0)) / dt, -90, 90);
      this.hy = hy;
      this.hv = vy;
      this.hx = p.vx;
      this.bagSwing.step(dt, ay * 0.5 - this.acc * 1.6 + S * 14 * run, -ax * 0.45 + Math.cos(a) * 9 * run);
      this.lampSwing.step(dt, ay * 0.6 - this.acc * 2, -ax * 0.7 + Math.cos(a) * 12 * run);
    }
    this.lamp.rotation.set(this.lampSwing.x, 0, this.lampSwing.z);
    this.lantern.rotation.set(this.lampSwing.x, 0, 0.3 + this.lampSwing.z);
    this.orrery.rotation.set(t * 0.5, t * 0.9, 0);
    this.orrery.position.y = 0.68 + Math.sin(t * 2.1) * 0.03;
    this.sat.rotation.set(this.bagSwing.x, 0, clamp(this.bagSwing.z, -0.12, 0.6));
    const leg = (l, ph, side) => {
      /* on the ground: from the foot up */
      const out = side ? 1 : -1;
      ankle(ph, k, _foot);
      const small = this.robe ? 0.72 : 1,
        lift = 1 + Math.max(0, this.slope) * 2.2;
      reach(
        _foot[0] * small * (1 - P.trip * 0.35) - this.body.position.z,
        this.body.position.y - 0.066 - (_foot[1] - 0.066) * (this.robe ? 0.75 : lift),
        _leg
      );
      const bx = this.body.rotation.x,
        stand = ph - Math.floor(ph) < 0.3 ? 1 : 0.35;
      let hip =
          (_leg[0] - bx) * run +
          P.jump * (side ? 1.12 - desc * 0.6 : -0.42 + desc * 0.78) +
          P.fly * (side ? 0.55 : -0.12) +
          P.slide * (side ? 0.22 : 0.3) +
          P.fall * (side ? -0.35 : 0.3) +
          flail * Math.sin(t * 17 + side * 3) * 0.5,
        knee =
          _leg[1] * run -
          (P.jump * (side ? 1.7 - desc * 1.25 : 1.15 - desc * 0.8) +
            P.fly * (side ? 0.85 : 0.5) +
            P.slide * (side ? 0.5 : 0.08) +
            P.fall * 0.55);
      hip += tuck * 1.5;
      knee -= tuck * 1.5;
      l[0].rotation.x = hip;
      /* the foot comes down near the middle line; in a lane change the outside leg reaches and the inside leg crosses under */
      l[0].rotation.z =
        clamp(this.lean * 0.6 * (side === (this.lean > 0 ? 0 : 1) ? 1 : 0.35), -0.34, 0.34) * (1 - P.slide) -
        out * (0.055 * stand * run) +
        out * (P.slide * 0.16 + P.fall * 0.22 + P.jump * 0.06);
      l[1].rotation.x = knee;
      l[2].rotation.x = (_foot[2] - (bx + hip + knee)) * run + P.jump * (-0.55 + desc * 0.35) + P.slide * 0.2;
    };
    leg(this.lL, u, 0);
    leg(this.lR, u + 0.5, 1);
    const arm = (m, s, d) => {
      /* elbows close when the hand comes forward, open when it goes back */
      m[0].rotation.set(
        (s * (0.68 + k * 0.3) - 0.12) * run -
          P.jump * (0.35 - desc * 0.6) +
          P.slide * (d > 0 ? -0.55 : 0.95) -
          P.dash * 1.15 * run +
          P.fall * 2.1 +
          P.trip * (0.5 + Math.sin(t * 15 + d) * 0.7) +
          flail * Math.sin(t * 19 + d) * 0.8,
        d * -0.28 * Math.max(0, s) * run,
        d *
          (0.15 +
            Math.abs(this.lean) * 0.75 +
            P.fly * (0.95 + Math.sin(t * 2.4 + d) * 0.16) +
            P.jump * (0.7 + desc * 0.45) +
            P.trip * 0.95 +
            P.slide * 0.5 +
            P.fall * 0.5)
      );
      m[1].rotation.x = (1.42 + s * 0.42 - P.trip * 0.6) * run + 0.55 * P.jump + 0.35 * P.slide;
    };
    arm(this.aL, -Math.sin(a - 0.15), -1);
    arm(this.aR, Math.sin(a - 0.15), 1);
    if (blade.swing > 0) {
      const w = blade.swing,
        f = w > 0.6 ? (1 - w) / 0.4 : w / 0.6,
        up = smooth(f);
      this.aR[0].rotation.x = lerp(this.aR[0].rotation.x, 2.7 - (1 - w) * 2.6, up);
      this.aR[0].rotation.z = lerp(this.aR[0].rotation.z, 0.25, up);
      this.aR[1].rotation.x = lerp(this.aR[1].rotation.x, w > 0.6 ? 1.5 : 0.15, up);
    }
    /* plant the lowest point on the ground: no sinking in slides or falls, no floating between steps */
    this.root.updateMatrixWorld(true);
    let low = 9;
    for (const [o, x, y, z] of this.contacts) {
      _p.set(x, y, z).applyMatrix4(o.matrixWorld);
      if (_p.y < low) low = _p.y;
    }
    /* running feet are planted by their own path. Sliding, landing and falling use the lowest point he touches the ground with;
       the two are cross-faded */
    const exact = p.y <= 0.02 ? -low : Math.max(0, -low);
    this.lift = damp(this.lift || 0, exact, 26, dt);
    this.mixR = damp(this.mixR || 0, run > 0.6 ? 1 : 0, 9, dt);
    this.root.position.y += lerp(this.lift, Math.max(0, -low - 0.012) * 0.8, smooth(this.mixR));
    if (dt > 0) {
      this.root.updateMatrixWorld(true);
      const F = this.torso.matrixWorld,
        B = this.body.matrixWorld,
        at = (m, x, y, z, r) => {
          _p.set(x, y, z).applyMatrix4(m);
          return [_p.x, _p.y, _p.z, r];
        },
        balls = [
          at(F, 0, 0.36, -0.03, 0.235),
          at(F, 0, 0.12, -0.02, 0.22),
          at(B, 0, -0.16, -0.03, 0.27),
          /* the heels kick the cloak up from inside */
          at(this.lL[1].matrixWorld, 0, -0.2, 0.02, 0.13),
          at(this.lR[1].matrixWorld, 0, -0.2, 0.02, 0.13),
          at(this.lL[0].matrixWorld, 0, -0.25, 0.02, 0.15),
          at(this.lR[0].matrixWorld, 0, -0.25, 0.02, 0.15)
        ],
        wind = dead ? 1 : 4 + speed * 0.62 + P.dash * 16 + gust * 5;
      {
        const C = this.cloak,
          P0 = C.P,
          e = P0.length - (C.cols >> 1) * 3 - 3;
        this.flip = !dead && P0[e + 2] < P0[(C.cols >> 1) * 3 + 2] - 0.1 ? (this.flip || 0) + dt : 0;
        if (this.flip > 0.2) {
          this.flip = 0;
          C.fresh = true;
        }
      } // cloak caught on the front: hang it on the back again
      const d = Math.min(dt, 0.022);
      this.cloak.step(d, F, wind, balls);
      this.scarf.step(d, F, wind * 1.15, [balls[0]]);
    }
    this.blob.visible = p.y > -0.05 && !p.ride;
    this.blob.position.x = p.x;
    this.blob.position.z = 0.1;
    this.blob.material.opacity = clamp(1 - p.y * 0.3, 0.25, 1);
    this.blob.scale.setScalar(1 + p.y * 0.16);
    this.aura.position.set(p.x, p.y + 0.9, 0.1);
    this.aura.material.uniforms.uA.value = P.dash * 0.2;
    this.aura.visible = P.dash > 0.02;
  }
}
