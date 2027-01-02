import * as THREE from 'three';
import { fuseRigid } from '../render/rigid.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp, smooth } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { SKINS } from '../data/cloaks.js';
import { HEROES, OUTFITS } from '../data/heroes.js';
import { of } from '../data/realms.js';
import { Cloth, Shapes, Skirt } from './cloth.js';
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
  turban,
  drape,
  veil
} from './figure.js';
import { Hang, ankle, hips, reach } from './gait.js';
import { blade } from './khanjar.js';
import { events } from './events.js';
import { G, p, state } from './state.js';
import { mode } from '../race/mode.js';
import { lathe } from '../render/geometry.js';
import { U, _white, stage } from '../render/stage.js';
import { TEX, brocadeTexture, canvasOf, cloakTexture } from '../render/textures.js';
import { biome, look } from '../world/look.js';
import { trail } from '../world/path.js';
import { river } from '../world/rivers.js';
import { gust } from '../world/world.js';
/* what each land leaves on his cloak */
const CAKE = [0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0.3, 1, 0, ...of('snow'), 0],
  DUST = [0.7, 0, 0, 0.6, 0, 0, 0, 0.2, 0, 0.35, 0.2, 0, 0, ...of('dust'), 0];

const _foot = [0, 0, 0],
  _leg = [0, 0],
  _push = [0, 0],
  _p = new THREE.Vector3(),
  _inv = new THREE.Matrix4(),
  _m = new THREE.Matrix4(),
  _qt = new THREE.Quaternion(),
  _x = new THREE.Vector3(),
  _y = new THREE.Vector3(),
  _z = new THREE.Vector3(),
  _d = new THREE.Vector3();
/* textured material with a biome-coloured rim so the runner always separates from the background */
export function charMat(tex, color, o = {}) {
  const { rimK, ...look0 } = o,
    t = TEX[tex],
    m = new THREE.MeshStandardMaterial(
      Object.assign({ map: t ? t.map : null, normalMap: t ? t.normal : null, roughnessMap: t ? t.orm : null, color, roughness: 1 }, look0)
    );
  if (tex === 'weave') {
    m.normalScale.set(0.6, 0.6);
    m.userData.cloth = true;
  }
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = U.uRim;
    s.uniforms.uRimK = { value: rimK === undefined ? 0.2 : rimK };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uRimK;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\nif(!gl_FrontFacing) diffuseColor.rgb*=vec3(0.42,0.4,0.44);\nfloat rf=pow(1.0-saturate(abs(dot(normal,normalize(vViewPosition)))),2.6); totalEmissiveRadiance+=uRim*rf*uRimK;'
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
      glass = charMat(null, 0x3a1a04, { roughness: 0.06, metalness: 0.5, emissive: 0xc8641a, emissiveIntensity: 0.22 });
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
    /* Things that hang from the belt. Each has a hook of its own at (x, y, z) and swings from it; see hang() */
    this.hung = [];
    const hook = (par, x, y, z, drop, thick, objs, wide = 0) => {
      const g = grp(par, x, y, z);
      g.rotation.y = Math.atan2(x, z);
      for (const o of objs) o.parent === g || g.attach(o);
      this.hung.push({ g, drop, thick, wide, a: 0, v: 0, b: 0, w: 0 });
      return g;
    };
    this.root = new THREE.Group();
    this.body = grp(this.root, 0, 0.92, 0);
    this.torso = grp(this.body, 0, 0, 0);
    /* the skirts of the tunic and of the robe are live cloth, see cloth.js */
    cloth.side = bro.side = THREE.DoubleSide;
    this.hem = new Skirt({
      prof: [
        [0.172, 0.1],
        [0.186, 0.04],
        [0.21, -0.03],
        [0.236, -0.1],
        [0.262, -0.17],
        [0.288, -0.235],
        [0.306, -0.29]
      ],
      flat: 0.82,
      n: 11,
      amp: 0.05,
      trim: 0.045,
      motif: 6,
      gap: 0.012,
      mat: cloth,
      border: bro
    });
    this.dressHem = new Skirt({
      prof: [
        [0.172, 0.1],
        [0.2, 0],
        [0.234, -0.11],
        [0.262, -0.22],
        [0.288, -0.33],
        [0.31, -0.44],
        [0.328, -0.54],
        [0.342, -0.63]
      ],
      flat: 0.86,
      seg: 48,
      n: 13,
      amp: 0.06,
      trim: 0.07,
      motif: 8,
      gap: 0.012,
      mat: cloth,
      border: bro
    });
    this.body.add(this.hem.group, this.dressHem.group);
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
      hook(this.torso, 0.13, 0.05, -0.168, 0.23, 0.026, [sh]);
      const purse = add(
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
        0.236,
        -0.03,
        -0.012
      );
      hook(this.torso, 0.232, 0.03, -0.012, 0.11, 0.044, [purse]);
      const beads = [];
      for (let i = 0; i < 9; i++) {
        const t = (i / 9) * 6.283;
        beads.push(add(this.torso, ball(0.0105, 6, 5), i ? gemM : brass, -0.06 + Math.sin(t) * 0.034, -0.02 + Math.cos(t) * 0.05, -0.18));
      }
      hook(this.torso, -0.06, 0.03, -0.18, 0.1, 0.014, beads);
    }
    {
      const P = [
          [-0.17, 0.5, -0.06],
          [-0.12, 0.43, -0.135],
          [-0.03, 0.32, -0.166],
          [0.08, 0.18, -0.16],
          [0.165, 0.09, -0.13],
          [0.213, 0.05, -0.045],
          [0.222, 0.035, 0.05],
          [0.205, 0.04, 0.125]
        ],
        c = new THREE.CatmullRomCurve3(P.map((v) => new THREE.Vector3(...v))),
        st = add(this.torso, uvk(new THREE.TubeGeometry(c, 22, 0.017, 6), 5, 1), leather);
      for (const u of [0.3, 0.5, 0.7]) {
        const o = c.getPointAt(u);
        add(this.torso, new THREE.BoxGeometry(0.03, 0.022, 0.012), brass, o.x, o.y, o.z - 0.016).rotation.z = 0.85;
      }
    }
    /* behind the hip, where a running hand does not pass */
    const sat = grp(hook(this.torso, 0.212, 0.045, 0.14, 0.25, 0.05, [], 0.09), 0, -0.135, 0);
    sat.rotation.y = -Math.PI / 2;
    add(sat, uvk(new THREE.BoxGeometry(0.12, 0.25, 0.31), 0.8, 0.8), leather);
    add(sat, uvk(new THREE.BoxGeometry(0.135, 0.13, 0.325), 0.8, 0.4), dark, 0.004, 0.07, 0);
    add(sat, new THREE.BoxGeometry(0.02, 0.06, 0.06), brass, 0.075, 0.0, 0);
    this.sat = sat;
    sat.scale.set(0.74, 0.74, 0.72);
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
      -0.212,
      -0.085,
      0.095
    );
    add(gourd, new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6), brass, 0, 0.11, 0);
    this.gourd = hook(this.torso, -0.212, 0.03, 0.095, 0.2, 0.066, [gourd]);
    add(sat, uvk(new THREE.BoxGeometry(0.018, 0.2, 0.035), 0.3, 0.8), dark, 0.066, 0.02, 0.09);
    add(sat, uvk(new THREE.BoxGeometry(0.018, 0.2, 0.035), 0.3, 0.8), dark, 0.066, 0.02, -0.09);
    for (const k of [-1, 1]) add(sat, new THREE.BoxGeometry(0.024, 0.026, 0.042), brass, 0.07, -0.04, k * 0.09);
    /* head: turban coils, veil, goggles */
    this.head = grp(this.torso, 0, 0.588, -0.008);
    this.head.scale.setScalar(0.84);
    const TB = grp(this.head, 0, 0, 0),
      VL = grp(this.head, 0, 0, 0),
      GG = grp(this.head, 0, 0, 0);
    this.hg = { turban: TB, veil: VL, goggles: GG };
    add(this.head, headShape(), skin, 0, 0.115, -0.02);
    add(this.head, new THREE.CylinderGeometry(0.058, 0.068, 0.15, 16), skin, 0, -0.03, 0.012).rotation.x = 0.12;
    {
      /* sits low on the nape and high on the brow */
      const o = add(TB, turban(), wrap, 0, 0.178, 0.014);
      o.rotation.x = 0.27;
      o.scale.set(0.95, 1.02, 0.97);
    }
    add(TB, hairShape(), hair, 0, 0.115 - 0.045, -0.02);
    add(TB, new THREE.CylinderGeometry(0.034, 0.034, 0.012, 12), brass, 0, 0.21, -0.178).rotation.x = Math.PI / 2;
    add(TB, new THREE.OctahedronGeometry(0.022, 0), gemM, 0, 0.21, -0.188).scale.set(1, 1.3, 0.6);
    for (let i = 0; i < 3; i++) {
      const q = add(TB, new THREE.ConeGeometry(0.013, 0.13 - Math.abs(i - 1) * 0.03, 5), feather, (i - 1) * 0.018, 0.285, -0.165);
      q.rotation.set(0.12, 0, (i - 1) * -0.22);
      q.scale.z = 0.35;
    }
    {
      const g = veil();
      g.userData.metric = true;
      add(VL, g, wrap);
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
    for (let i = 0; i < 9; i++) {
      add(
        SC,
        new THREE.CylinderGeometry(0.0105, 0.0105, 0.004, 8),
        brass,
        Math.sin((i - 4) * 0.27) * 0.134,
        0.118 + Math.cos((i - 4) * 0.27) * 0.163,
        -0.108
      ).rotation.x = Math.PI / 2;
    }
    /* a round felt cap with a rolled rim, as they wear it in the mountains */
    const CP = (this.hg.cap = grp(this.head, 0, 0, 0)),
      felt = charMat('weave', 0x7d5f40, { roughness: 1 });
    add(CP, hairShape(), hair, 0, 0.115 - 0.045, -0.02);
    add(
      CP,
      turned(
        [
          [0.148, 0.15],
          [0.16, 0.19],
          [0.166, 0.222],
          [0.152, 0.25],
          [0.11, 0.268],
          [0.05, 0.272],
          [0.001, 0.268]
        ],
        1,
        1,
        22
      ),
      felt
    );
    for (let i = 0; i < 3; i++)
      add(CP, uvk(new THREE.TorusGeometry(0.151 + i * 0.003, 0.0185, 8, 28), 9, 1), felt, 0, 0.158 + i * 0.022, 0.001).rotation.set(
        Math.PI / 2,
        0,
        0
      );
    CP.rotation.x = 0.13;
    for (let i = 0; i < 2; i++) {
      const q = add(CP, new THREE.ConeGeometry(0.02, 0.24 - i * 0.05, 5), feather, 0.15, 0.3 - i * 0.02, 0.03 + i * 0.04);
      q.rotation.set(0.5 + i * 0.25, 0, -0.35);
      q.scale.x = 0.3;
    }
    add(CP, new THREE.CylinderGeometry(0.02, 0.02, 0.01, 10), brass, 0.172, 0.19, 0.03).rotation.z = Math.PI / 2;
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
    /* What is carried on the back lies on top of the cloak and holds it down. Each load is a joint of its own that gives a little
       in its straps; the straps run over the shoulders, over the collar of the cloak, to the belt */
    this.packs = {};
    const strap = (par, pts, w = 0.014, m = leather) => {
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v))), 26, w, 6);
      return add(par, uvk(g, 6, 1), m);
    };
    const harness = (par, y, z, wide = 0.1) => {
      for (const k of [-1, 1])
        strap(par, [
          [k * wide, y, z],
          [k * 0.112, 0.52, 0.218],
          [k * 0.13, 0.584, 0.13],
          [k * 0.145, 0.572, 0.01],
          [k * 0.146, 0.5, -0.128],
          [k * 0.135, 0.36, -0.165],
          [k * 0.15, 0.16, -0.135],
          [k * 0.172, 0.05, -0.08]
        ]);
    };
    const packed = (k, par, x, y, z) => ((this.packs[k] = grp(par, x, y, z)).userData.y = y) && this.packs[k],
      bl = packed('blades', this.gear.blades, 0, 0.32, 0.256);
    add(bl, uvk(new THREE.BoxGeometry(0.2, 0.09, 0.012), 1, 0.5), leather, 0, 0.03, -0.022);
    harness(this.gear.blades, 0.37, 0.215, 0.07);
    for (const k of [-1, 1]) {
      const sw = grp(bl, k * 0.06, 0, k * 0.013 + 0.012);
      sw.rotation.set(0.04, 0, k * 0.62);
      add(sw, new THREE.BoxGeometry(0.05, 0.62, 0.018), dark, 0, -0.12, 0);
      add(sw, new THREE.BoxGeometry(0.15, 0.025, 0.03), brass, 0, 0.2, 0);
      add(sw, new THREE.CylinderGeometry(0.017, 0.017, 0.17, 8), leather, 0, 0.3, 0);
      add(sw, ball(0.026, 8, 6), brass, 0, 0.395, 0);
      add(this.gear.armour, new THREE.SphereGeometry(0.14, 16, 10, 0, 6.3, 0, 1.6), steel, k * 0.24, 0.45, 0).scale.set(1.02, 0.85, 1.1);
      add(this.gear.armour, ring(0.132, 0.013, 3), brass, k * 0.24, 0.45, 0).rotation.x = Math.PI / 2;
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
      K('mirror');
      K('chief');
      K('archer');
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
        /* the wreath sits on the head and turns with it */
        const WR = (this.hg.wreath = grp(this.torso, 0, 0, 0));
        for (let i = 0; i < 13; i++) {
          const t = (i / 13) * 6.283,
            x = Math.sin(t) * 0.188,
            z = Math.cos(t) * 0.196;
          rose(WR, x, 0.845 + Math.cos(t) * -0.012, z, 0.036, i % 3 ? pink : cream);
          const l = add(WR, new THREE.ConeGeometry(0.017, 0.06, 4), leaf, x * 1.05, 0.81, z * 1.05);
          l.rotation.set(Math.cos(t) * 1.2, 0, Math.sin(t) * -1.2);
          l.scale.z = 0.4;
        }
        this.head.attach(WR);
        const bk = packed('rose', g.rose, 0, 0.25, 0.374);
        harness(g.rose, 0.33, 0.24, 0.09);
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
          const [bx, bz] = [
              [-0.172, -0.135],
              [-0.208, -0.09],
              [-0.226, -0.034]
            ][i],
            bt = hook(g.rose, bx, 0.035, bz, 0.12, 0.026, []);
          add(bt, new THREE.CylinderGeometry(0.019, 0.023, 0.07, 8), i === 1 ? lampM : gemM, 0, -0.075, 0);
          add(bt, new THREE.CylinderGeometry(0.01, 0.01, 0.022, 6), leather, 0, -0.03, 0);
        }
      }
      /* Humza: war drum on the back, fur mantle, tall plume, crossed bandolier, spurs of brass */
      {
        const hide = charMat('leather', 0xead9b4),
          fur = charMat('weave', 0x4a3524, { roughness: 1 }),
          D0 = packed('rider', g.rider, 0, 0.24, 0.278),
          D = grp(D0, 0, 0, 0);
        D.rotation.x = Math.PI / 2 - 0.05;
        harness(g.rider, 0.4, 0.23, 0.13);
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
              Math.sin(t) * 0.272,
              0.515 - Math.abs(Math.sin(t)) * 0.02,
              0.014 + Math.cos(t) * (Math.cos(t) > 0 ? 0.212 : 0.184)
            );
          q.rotation.set(Math.PI + Math.cos(t) * -0.8, 0, Math.sin(t) * 0.95);
        }
        const PL = (this.hg.plume = grp(this.torso, 0, 0, 0));
        for (let i = 0; i < 4; i++) {
          const q = add(
            PL,
            new THREE.ConeGeometry(0.024, 0.34 - i * 0.04, 5),
            i % 2 ? sash : feather,
            0.09 + i * 0.018,
            0.98 - i * 0.012,
            0.04 + i * 0.03
          );
          q.rotation.set(0.35 + i * 0.14, 0, -0.32 - i * 0.1);
          q.scale.z = 0.3;
        }
        this.head.attach(PL);
        for (const k of [-1, 1]) {
          const st = add(D0, new THREE.CylinderGeometry(0.0095, 0.013, 0.34, 7), leather, 0, 0, 0.064 + k * 0.013);
          st.rotation.set(0, 0, k * 0.8);
          add(st, ball(0.022, 8, 6), hide, 0, -0.17, 0);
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
      /* Muzkan: little mirrors sewn on the chest, a jewel on the brow, earrings, and a frame drum with jingles on her back */
      {
        const g1 = g.mirror,
          glint2 = charMat(null, 0xe8f0ff, { roughness: 0.06, metalness: 0.9, emissive: 0x5a6b88, emissiveIntensity: 0.7 }),
          hide = charMat('leather', 0xf1e3c4),
          wood = charMat('leather', 0x8a3a1e),
          disc = (par, x, y, z, r, tilt) => {
            const o = grp(par, x, y, z);
            o.rotation.set(tilt, Math.atan2(-x, 0.34), 0);
            add(o, new THREE.CylinderGeometry(r, r, 0.006, 12), glint2).rotation.x = Math.PI / 2;
            add(o, ring(r * 1.12, 0.0045, 3), brass);
          };
        for (let y = 0; y < 4; y++)
          for (let x = -2; x <= 2; x++) {
            const px = (x + (y % 2) * 0.5) * 0.05;
            if (Math.abs(px) < 0.125) disc(g1, px, 0.4 - y * 0.055, -0.176 + px * px * 1.1 + y * 0.003, y % 2 ? 0.011 : 0.015, -0.06);
          }
        for (let i = 0; i < 11; i++) {
          const t = (i / 10) * 2 - 1;
          add(g1, ball(0.0105, 7, 5), i % 2 ? gemM : brass, t * 0.15, 0.485 - (1 - t * t) * 0.075, -0.155 - (1 - t * t) * 0.032);
        }
        const JW = (this.hg.jewel = grp(this.torso, 0, 0, 0));
        for (let i = 0; i < 5; i++) add(JW, ball(0.0055, 6, 4), brass, 0, 0.868 - i * 0.012, -0.15 - i * 0.0065);
        add(JW, new THREE.CylinderGeometry(0.018, 0.018, 0.006, 12), brass, 0, 0.8, -0.181).rotation.x = Math.PI / 2;
        add(JW, ball(0.0105, 8, 6), gemM, 0, 0.8, -0.186);
        add(JW, ball(0.006, 6, 4), glint2, 0, 0.777, -0.182);
        for (const k of [-1, 1]) {
          add(JW, ring(0.012, 0.003, 2), brass, k * 0.118, 0.65, -0.05);
          add(JW, new THREE.ConeGeometry(0.02, 0.026, 9), brass, k * 0.118, 0.624, -0.05);
          for (let i = 0; i < 4; i++)
            add(JW, ball(0.004, 5, 4), glint2, k * 0.118 + Math.cos(i * 1.57) * 0.014, 0.607, -0.05 + Math.sin(i * 1.57) * 0.014);
        }
        this.head.attach(JW);
        const M0 = packed('mirror', g1, 0, 0.23, 0.318),
          M = grp(M0, 0, 0, 0);
        M.rotation.x = Math.PI / 2 - 0.05;
        harness(g1, 0.36, 0.25, 0.1);
        add(M, uvk(new THREE.CylinderGeometry(0.18, 0.18, 0.062, 28, 1, true), 6, 0.4), wood);
        add(M, uvk(new THREE.CylinderGeometry(0.173, 0.173, 0.05, 28), 1, 1), hide);
        for (const k of [-1, 1]) add(M, ring(0.18, 0.009, 6), brass, 0, k * 0.03, 0).rotation.x = Math.PI / 2;
        for (let i = 0; i < 8; i++) {
          const t = i * 0.7854 + 0.39,
            j = grp(M, Math.cos(t) * 0.184, 0, Math.sin(t) * 0.184);
          for (const e of [-1, 1]) add(j, new THREE.CylinderGeometry(0.022, 0.022, 0.004, 10), brass, 0, e * 0.009, 0);
        }
        /* a painted star on the skin */
        for (let i = 0; i < 8; i++) {
          const t = i * 0.7854,
            q = add(M, new THREE.ConeGeometry(0.022, 0.085, 3), i % 2 ? sash : wrap, Math.cos(t) * 0.066, 0.026, Math.sin(t) * 0.066);
          q.rotation.set(Math.PI / 2, 0, 0);
          q.rotation.z = -(t - Math.PI / 2);
          q.scale.z = 0.08;
        }
        add(M, new THREE.CylinderGeometry(0.03, 0.03, 0.005, 14), glint2, 0, 0.03, 0);
        for (let i = 0; i < 7; i++) {
          const q = add(M0, new THREE.CylinderGeometry(0.0045, 0.0045, 0.11, 4), i % 2 ? sash : wrap, (i - 3) * 0.009, -0.24, 0.01);
          q.rotation.z = (i - 3) * 0.07;
        }
        add(M0, ball(0.017, 8, 6), brass, 0, -0.187, 0.01);
      }
      /* Urbaab: a tall fan on his turban, a long moustache, a shawl folded over the shoulder, a studded shield and a curved sword */
      {
        const C1 = g.chief,
          hide = charMat('leather', 0x3a2015),
          CR = (this.hg.crest = grp(this.torso, 0, 0, 0));
        for (let i = 0; i < 9; i++) {
          const t = (i - 4) * 0.17,
            q = grp(CR, 0.05 + Math.sin(t) * 0.02, 0.845, 0.02);
          q.rotation.set(0.1, 0.25, -t - 0.12);
          add(q, uvk(new THREE.BoxGeometry(0.036, 0.23, 0.006), 0.3, 1.6), wrap, 0, 0.12, (i % 2) * 0.007).rotation.y = i % 2 ? 0.5 : -0.5;
          add(q, new THREE.BoxGeometry(0.034, 0.018, 0.008), brass, 0, 0.236, (i % 2) * 0.007).rotation.y = i % 2 ? 0.5 : -0.5;
        }
        this.head.attach(CR);
        const MS = (this.hg.moustache = grp(this.head, 0, 0, 0));
        for (const k of [-1, 1])
          for (let i = 0; i < 5; i++) {
            const u = i / 4,
              q = add(
                MS,
                ball(0.0165 * (1 - u * 0.62), 8, 6),
                hair,
                k * (0.012 + u * 0.062),
                0.0815 - Math.sin(u * 2.4) * 0.013 + u * u * 0.016,
                -0.163 + u * 0.03
              );
            q.scale.set(1.35, 0.72, 0.75);
          }
        /* the shawl: down in front, over the left shoulder, down behind */
        const shawl = (par, dx, m, w) => {
          const o = add(
            par,
            uvk(
              new THREE.TubeGeometry(
                new THREE.CatmullRomCurve3(
                  [
                    [-0.13, 0.03, -0.163],
                    [-0.135, 0.2, -0.176],
                    [-0.14, 0.37, -0.176],
                    [-0.15, 0.5, -0.137],
                    [-0.155, 0.585, 0],
                    [-0.145, 0.57, 0.13],
                    [-0.135, 0.47, 0.232],
                    [-0.13, 0.32, 0.25],
                    [-0.13, 0.2, 0.25]
                  ].map((v) => new THREE.Vector3(v[0] + dx, v[1], v[2]))
                ),
                34,
                w,
                7
              ),
              3,
              14
            ),
            m
          );
          return o;
        };
        shawl(C1, -0.024, sash, 0.03);
        shawl(C1, 0.022, wrap, 0.03);
        shawl(C1, 0.055, bro, 0.012);
        for (let i = 0; i < 6; i++) add(C1, new THREE.CylinderGeometry(0.004, 0.004, 0.06, 4), sash, -0.175 + i * 0.016, 0.0, -0.166);
        const SH = packed('chief', C1, 0.03, 0.27, 0.262);
        harness(C1, 0.4, 0.23, 0.12);
        const D = grp(SH, 0, 0, 0);
        D.rotation.x = Math.PI / 2 - 0.05;
        add(D, uvk(new THREE.SphereGeometry(0.31, 28, 7, 0, 6.3, 0, 0.72), 3, 1), hide, 0, -0.232, 0);
        add(D, ring(0.204, 0.0125, 4), brass, 0, 0.002, 0).rotation.x = Math.PI / 2;
        add(D, ring(0.13, 0.006, 4), brass, 0, 0.05, 0).rotation.x = Math.PI / 2;
        for (let i = 0; i < 4; i++) {
          const t = i * 1.5708 + 0.785;
          add(D, new THREE.SphereGeometry(0.03, 12, 6, 0, 6.3, 0, 1.4), brass, Math.cos(t) * 0.095, 0.057, Math.sin(t) * 0.095);
          add(D, ball(0.0095, 7, 5), gemM, Math.cos(t) * 0.095, 0.088, Math.sin(t) * 0.095);
        }
        for (let i = 0; i < 16; i++) add(D, ball(0.0065, 5, 4), brass, Math.cos(i * 0.3927) * 0.172, 0.027, Math.sin(i * 0.3927) * 0.172);
        for (let i = 0; i < 8; i++) {
          const t = i * 0.7854;
          add(D, new THREE.ConeGeometry(0.012, 0.05, 4), brass, Math.cos(t) * 0.036, 0.079, Math.sin(t) * 0.036).rotation.set(
            Math.sin(t) * 1.45,
            0,
            -Math.cos(t) * 1.45
          );
        }
        const sw = hook(C1, -0.225, 0.045, -0.01, 0.34, 0.03, [], 0.03),
          blade2 = [];
        for (let i = 0; i <= 10; i++)
          blade2.push(new THREE.Vector3(0, -0.03 - i * 0.043, -0.05 + i * 0.019 + Math.sin((i / 10) * 3.14) * 0.035));
        const sc = add(sw, uvk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(blade2), 18, 0.017, 7), 1, 5), dark);
        sc.scale.x = 0.62;
        add(sw, ball(0.017, 8, 6), brass, 0, -0.462, 0.14);
        add(sw, new THREE.BoxGeometry(0.02, 0.016, 0.1), brass, 0, -0.018, -0.056);
        const hd = add(sw, new THREE.CylinderGeometry(0.0115, 0.013, 0.1, 8), brass, 0, 0.036, -0.074);
        hd.rotation.x = -0.35;
        add(sw, new THREE.CylinderGeometry(0.026, 0.026, 0.007, 12), brass, 0, 0.085, -0.092).rotation.x = -0.35;
      }
      /* Alee: a quiver of arrows and a horn bow across his back, a strap over the chest */
      {
        const A = g.archer,
          horn = charMat('leather', 0x6b3a1c),
          shaftM = charMat(null, 0xc9a56a, { roughness: 0.8 }),
          fletch = charMat(null, 0xe9ded0, { roughness: 0.9, side: THREE.DoubleSide }),
          Q0 = packed('archer', A, 0, 0.32, 0.262),
          Q = grp(Q0, 0.04, 0.0, 0.012);
        harness(A, 0.38, 0.22, 0.08);
        Q.rotation.set(0.03, 0, -0.5);
        add(
          Q,
          uvk(
            lathe(
              [
                [0.001, -0.25],
                [0.043, -0.25],
                [0.05, -0.05],
                [0.058, 0.17],
                [0.05, 0.172]
              ],
              14
            ),
            2,
            3
          ),
          leather
        );
        for (const y of [-0.2, -0.02, 0.15]) add(Q, ring(0.047 + (y + 0.2) * 0.031, 0.008, 3), brass, 0, y, 0).rotation.x = Math.PI / 2;
        for (let i = 0; i < 7; i++) {
          const t = i * 0.9,
            r = i ? 0.03 : 0,
            a = grp(Q, Math.cos(t) * r, 0.17, Math.sin(t) * r);
          a.rotation.set(Math.sin(t) * 0.07, t, Math.cos(t) * -0.07);
          const h = 0.15 + (i % 3) * 0.018;
          add(a, new THREE.CylinderGeometry(0.0045, 0.0045, h, 5), shaftM, 0, h / 2, 0);
          for (let j = 0; j < 3; j++)
            add(a, new THREE.BoxGeometry(0.034, 0.062, 0.002), j ? fletch : sash, 0, h - 0.034, 0).rotation.y = j * 1.047;
        }
        const pts = [
            [0.02, 0.45],
            [-0.022, 0.41],
            [-0.03, 0.34],
            [0.03, 0.2],
            [0.062, 0.09],
            [0.05, 0],
            [0.062, -0.09],
            [0.03, -0.2],
            [-0.03, -0.34],
            [-0.022, -0.41],
            [0.02, -0.45]
          ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
          B = grp(Q0, -0.03, -0.01, 0.052);
        B.rotation.z = 0.62;
        add(B, uvk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0115, 7), 1, 8), horn);
        add(B, new THREE.CylinderGeometry(0.0165, 0.0165, 0.1, 8), dark, 0.052, 0, 0);
        for (const k of [-1, 1]) add(B, new THREE.CylinderGeometry(0.0145, 0.0145, 0.018, 8), brass, 0.035, k * 0.19, 0);
        add(B, new THREE.CylinderGeometry(0.0022, 0.0022, 0.84, 4), fletch, -0.024, 0, 0);
        for (let i = 0; i < 6; i++)
          add(
            A,
            new THREE.CylinderGeometry(0.012, 0.012, 0.03, 7),
            i % 2 ? brass : dark,
            0.1 - i * 0.043,
            0.4 - i * 0.052,
            -0.166 - i * 0.003
          ).rotation.z = -0.85;
      }
      /* Mojtaba: a brass lantern on a crook over the shoulder, a bedroll, oil flasks, a quilted collar */
      {
        const L = g.lamp,
          glow = charMat(null, 0xffe2a0, { emissive: 0xffa63a, emissiveIntensity: 2.4 }),
          quilt = charMat('weave', 0x8a2f2a, { roughness: 0.95 }),
          S0 = packed('lamp', L, 0, 0.5, 0.285),
          S = grp(S0, 0.215, -0.14, 0.012);
        S.rotation.set(-0.06, 0, -0.3);
        harness(L, 0.46, 0.225, 0.13);
        add(S, uvk(new THREE.CylinderGeometry(0.015, 0.019, 0.93, 8), 1, 3), leather, 0, 0.365, 0);
        add(S, new THREE.TorusGeometry(0.1, 0.014, 6, 16, 3.5), leather, 0.1, 0.83, 0).rotation.z = -0.36;
        for (const y of [-0.08, 0.14, 0.62]) add(S, ring(0.021, 0.006, 2), brass, 0, y, 0).rotation.x = Math.PI / 2;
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
        /* a loop on the end of the bedroll carries the crook */
        add(S0, ring(0.034, 0.007, 2), leather, 0.258, 0, 0.004).rotation.x = Math.PI / 2;
        const roll = add(S0, uvk(new THREE.CylinderGeometry(0.078, 0.078, 0.46, 14), 2, 2), quilt, 0, 0, 0);
        roll.rotation.z = Math.PI / 2;
        for (const k of [-1, 1]) {
          add(S0, ring(0.081, 0.011, 3), leather, k * 0.13, 0, 0).rotation.y = Math.PI / 2;
          add(S0, new THREE.CylinderGeometry(0.05, 0.05, 0.004, 12), parch, k * 0.232, 0, 0).rotation.z = Math.PI / 2;
        }
        for (let i = 0; i < 9; i++) {
          const t = (i / 9) * 6.283;
          add(L, ball(0.04, 9, 7), quilt, Math.sin(t) * 0.142, 0.535, Math.cos(t) * 0.118).scale.set(1.15, 0.7, 1);
        }
        for (let i = 0; i < 2; i++) {
          const fk = hook(L, i ? -0.222 : -0.18, 0.04, i ? -0.052 : -0.128, 0.14, 0.038, []);
          add(fk, new THREE.CylinderGeometry(0.03, 0.036, 0.09, 10), i ? gemM : brass, 0, -0.085, 0);
          add(fk, new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6), leather, 0, -0.025, 0);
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
            new THREE.SphereGeometry(0.14 - i * 0.008, 16, 6, 0, 6.3, 0.55, 0.75),
            steel,
            k * (0.25 + i * 0.01),
            0.425 - i * 0.045,
            0
          ).rotation.z = k * -0.25;
      add(g.armour, new THREE.CylinderGeometry(0.06, 0.06, 0.016, 14), brass, 0, 0.33, -0.178).rotation.x = Math.PI / 2 - 0.1;
      for (let i = 0; i < 8; i++) {
        const t = i * 0.785;
        add(g.armour, ball(0.009, 6, 4), gemM, Math.cos(t) * 0.042, 0.33 + Math.sin(t) * 0.042, -0.188);
      }
      for (let i = 0; i < 6; i++) {
        const t = (i - 2.5) * 0.5,
          pl = hook(g.armour, Math.sin(t) * 0.206, 0.012, -Math.cos(t) * 0.172, 0.185, 0.024, [], 0.04);
        add(pl, uvk(new THREE.BoxGeometry(0.08, 0.155, 0.011), 0.5, 0.9), dark, 0, -0.095, 0);
        add(pl, new THREE.BoxGeometry(0.084, 0.018, 0.015), brass, 0, -0.17, 0);
        for (const e of [-1, 1]) add(pl, ball(0.0065, 6, 4), brass, e * 0.026, -0.045, 0.006);
        add(pl, new THREE.BoxGeometry(0.02, 0.03, 0.006), leather, 0, -0.008, 0);
      }
      {
        const as = hook(g.astro, -0.18, 0.04, -0.128, 0.19, 0.022, []);
        add(as, ring(0.07, 0.01, 3), brass, 0, -0.105, 0);
        add(as, ring(0.046, 0.008, 3), brass, 0.006, -0.112, 0.008).rotation.y = 0.35;
        add(as, new THREE.CylinderGeometry(0.063, 0.063, 0.008, 18), brass, 0, -0.105, 0).rotation.set(Math.PI / 2, 0, 0);
        add(as, ring(0.012, 0.004, 2), brass, 0, -0.022, 0);
      }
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
      const la = (this.lamp = hook(g.courier, -0.186, 0.03, -0.12, 0.19, 0.046, []));
      add(la, new THREE.CylinderGeometry(0.036, 0.042, 0.012, 8), brass, 0, -0.16, 0);
      add(la, new THREE.CylinderGeometry(0.028, 0.028, 0.075, 8), lampM, 0, -0.115, 0);
      add(la, new THREE.ConeGeometry(0.044, 0.05, 8), brass, 0, -0.055, 0);
      for (let i = 0; i < 4; i++)
        add(la, new THREE.BoxGeometry(0.005, 0.08, 0.005), brass, Math.cos(i * 1.571) * 0.032, -0.115, Math.sin(i * 1.571) * 0.032);
      add(la, new THREE.TorusGeometry(0.017, 0.004, 5, 12), brass, 0, -0.02, 0);
      const pp = hook(g.courier, 0.212, 0.045, 0.14, 0.25, 0.05, [], 0.09);
      for (let i = 0; i < 3; i++)
        add(pp, new THREE.BoxGeometry(0.12, 0.08, 0.01), parch, 0.008 - i * 0.008, -0.036 + i * 0.005, (i - 1) * 0.017).rotation.z =
          (i - 1) * 0.12;
      const mp = packed('courier', g.courier, 0, 0.41, 0.23),
        mc = add(mp, uvk(new THREE.CylinderGeometry(0.034, 0.034, 0.38, 12), 1, 1.4), leather, 0, 0, 0);
      mc.rotation.set(0, 0, 0.8);
      strap(g.courier, [
        [-0.125, 0.52, 0.236],
        [-0.118, 0.565, 0.195],
        [-0.13, 0.585, 0.12],
        [-0.145, 0.572, 0.01],
        [-0.146, 0.5, -0.128],
        [-0.1, 0.36, -0.176],
        [0.02, 0.2, -0.178],
        [0.13, 0.08, -0.15]
      ]);
      strap(g.courier, [
        [0.118, 0.31, 0.24],
        [0.112, 0.43, 0.238],
        [0.112, 0.53, 0.215],
        [0.13, 0.582, 0.13],
        [0.145, 0.572, 0.01],
        [0.146, 0.5, -0.128],
        [0.135, 0.36, -0.165],
        [0.15, 0.16, -0.135],
        [0.172, 0.05, -0.08]
      ]);
      for (const k of [-1, 1]) add(mc, new THREE.CylinderGeometry(0.037, 0.037, 0.025, 10), brass, 0, k * 0.165, 0);
      const fe = hook(g.falconer, -0.19, 0.03, -0.112, 0.18, 0.02, [], 0.03);
      for (let i = 0; i < 5; i++) {
        const q = add(fe, new THREE.ConeGeometry(0.02, 0.15, 5), feather, (i - 2) * 0.024, -0.085 + Math.abs(i - 2) * 0.008, 0);
        q.rotation.set(Math.PI, 0, (i - 2) * 0.16);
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
      const fl = add(g.wind, new THREE.CylinderGeometry(0.013, 0.015, 0.3, 8), leather, -0.19, 0.02, -0.135);
      fl.rotation.z = 0.5;
      hook(g.wind, -0.185, 0.07, -0.13, 0.18, 0.02, [fl]);
      for (let i = 0; i < 5; i++) add(fl, ball(0.0045, 5, 4), hair, 0, -0.08 + i * 0.035, -0.013);
    }
    this.mats = { cloth, wrap, pants, sash, skin, bro };
    /* the loose end of the sash, and ribbons, lie on the cloth below them and move with it */
    sash.side = wrap.side = THREE.DoubleSide;
    for (const K of [this.hem, this.dressHem]) {
      const n = K === this.hem ? 5.4 : 4;
      K.strip(-2.3, 0.075, n, sash);
      K.ribbons = [-1.85, -1.35, 1.75, 2.15].map((a, i) => K.strip(a, 0.05, n + 0.6, i % 3 ? bro : wrap));
    }
    this.steel = steel;
    /* limbs */
    const soft = (o, bones, weigh) => {
        o.userData.soft = soften(o.geometry, bones, weigh);
        this.bent.push(o);
        return o;
      },
      to = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
    this.bent = [];
    {
      const neck = new THREE.Matrix4().compose(this.head.position, new THREE.Quaternion(), this.head.scale),
        g = cowl();
      g.userData.metric = true;
      /* the scarf round his neck turns with the head at the top and lies on the shoulders below */
      soft(
        add(this.head, g, wrap),
        [
          { o: this.head, m: to(0, 0, 0) },
          { o: this.torso, m: neck }
        ],
        (x, y) => {
          const t = below(y, -0.03, 0.07);
          return [1 - t, t];
        }
      );
    }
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
      const a = grp(this.body, k * 0.107, 0.0, 0),
        b = grp(a, 0, -0.42, 0),
        f = grp(b, 0, -0.41, 0),
        hip = { o: this.body, m: to(k * 0.107, 0, 0) };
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
    for (const m of [wrap, bro]) {
      const g = drape(m === bro),
        up = new THREE.Matrix4().compose(this.head.position, new THREE.Quaternion(), this.head.scale).invert(),
        o = add(this.hg.scarf, g, m);
      if (m === wrap) g.userData.metric = true;
      soft(
        o,
        [
          { o: this.torso, m: to(0, 0, 0) },
          { o: this.head, m: up },
          { o: this.aL[0], m: to(0.235, -0.455, 0) },
          { o: this.aR[0], m: to(-0.235, -0.455, 0) }
        ],
        (x, y, z) => {
          const h = 1 - below(y, 0.6, 0.06),
            s = Math.min(0.55, Math.max(0, (Math.abs(x) - 0.17) / 0.16) * below(y, 0.53, 0.06));
          return [(1 - h) * (1 - s), h, x < 0 ? (1 - h) * s : 0, x > 0 ? (1 - h) * s : 0];
        }
      );
    }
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
      const sd = grp(this.aL[1], -0.088, -0.19, -0.01);
      sd.rotation.z = Math.PI / 2;
      add(sd, new THREE.SphereGeometry(0.22, 26, 8, 0, 6.3, 0, 0.72), steel, 0, -0.155, 0);
      add(sd, ring(0.146, 0.012, 3), brass, 0, 0.012, 0).rotation.x = Math.PI / 2;
      add(sd, ball(0.032, 10, 7), brass, 0, 0.066, 0);
      for (let i = 0; i < 8; i++) {
        const t = i * 0.785;
        add(sd, ball(0.0115, 6, 5), i % 2 ? gemM : brass, Math.cos(t) * 0.098, 0.038, Math.sin(t) * 0.098);
      }
      /* bangles, and an archer's bracer */
      const bg = grp(this.aL[1], 0, 0, 0),
        br = grp(this.aL[1], 0, 0, 0);
      for (let i = 0; i < 7; i++)
        add(bg, ring(0.0505 - i * 0.0012, 0.0052, 2), i % 3 === 1 ? gemM : brass, 0, -0.155 - i * 0.0125, 0).rotation.x = Math.PI / 2;
      add(
        br,
        uvk(
          lathe(
            [
              [0.062, -0.07],
              [0.057, -0.14],
              [0.048, -0.22]
            ],
            16
          ),
          1.5,
          1.2
        ),
        leather
      );
      for (let i = 0; i < 3; i++)
        add(br, ring(0.0605 - i * 0.0058, 0.006, 3), i === 1 ? brass : dark, 0, -0.088 - i * 0.054, 0).rotation.x = Math.PI / 2;
      this.armKit = { falconer: gl, armour: sd, mirror: bg, archer: br };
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
    /* the cloak hangs from a line over the back of both shoulders */
    const C = 15,
      pins = Array.from({ length: C }, (_, c) => {
        return this.hook(new THREE.Vector3(), (c / (C - 1)) * 2 - 1, 1.2);
      }),
      top = pins.reduce((q, v, i) => (i ? q + v.distanceTo(pins[i - 1]) : 0), 0);
    /* a sheet seen along its edge is all rim: it gets much less of that light than a limb */
    this.cm = charMat('weave', 0xffffff, { side: THREE.DoubleSide, roughness: 0.9, alphaTest: 0.5, rimK: 0.05 });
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
    this.shapes = new Shapes();
    this.cloak = new Cloth({
      cols: C,
      rows: 13,
      len: 0.94,
      wide: (v) => top * 1.04 + (1.06 - top) * Math.pow(v, 0.85),
      natural: (v) => top * 0.94 + (0.68 - top) * v,
      gather: 42,
      folds: 5,
      pins,
      /* the edges lie behind his arms, the middle straight behind his back */
      out: (t) => {
        const a = t * 1.2;
        return [Math.sin(a) * 0.5, Math.cos(a) + 0.32];
      },
      mat: this.cm,
      /* gathered under the collar, falling in long soft pleats */
      fold: (u, v) => {
        const w = u * 6.28318;
        return 0.0045 * (1 + Math.cos(w * 5 + 0.4)) * smooth(clamp(v / 0.12, 0, 1)) + 0.0022 * (1 + Math.cos(w * 11 - v * 3));
      },
      weight: 0.95,
      stiff: 0.45,
      carry: 0.9,
      gap: 0.02,
      skin: 0.011
    });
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
    this.scarf = new Cloth({
      cols: 3,
      rows: 12,
      len: 0.8,
      wide: (v) => 0.115 - 0.035 * v,
      natural: (v) => 0.11 - 0.035 * v,
      gather: 0,
      pins: [-1, 0, 1].map((k) => new THREE.Vector3(0.03 + k * 0.05, 0.6 - Math.abs(k) * 0.006, 0.135 - Math.abs(k) * 0.008)),
      out: () => [0, 1],
      mat: charMat('weave', 0x4d57b8, { side: THREE.DoubleSide, rimK: 0.12 }),
      weight: 0.42,
      stiff: 0.2,
      carry: 0.86,
      gap: 0.02,
      skin: 0.012,
      top: true, // it lies over everything, also over what he carries
      below: this.cloak
    });
    this.bake();
    this.phase = 0;
    this.gait = 8;
    /* the satchel presses the cloth under it against the hip */
    /* his arms and the satchel keep the cloth down at his sides */
    this.sidePress = (i, y) => {
      const s = Math.abs(this.skirt.sin[i]);
      return s < 0.6 || y < -0.2 ? 9 : y > 0.02 ? 0.225 : 0.225 + (0.02 - y) * 0.4;
    };
    this.pose = { fly: 0, run: 1, jump: 0, slide: 0, dash: 0, fall: 0 };
    this.sq = 0;
    this.sqv = 0;
    this.lean = this.leanV = 0;
    this.yaw = 0;
    this.pt = this.ptV = 0; // pitch and roll of the body after a knock
    this.rl = this.rlV = 0;
    this.acc = 0;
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
    /* names, so that a tool can say what touches what */
    const names = { root: this.root, hips: this.body, chest: this.torso, head: this.head, bag: this.sat };
    [this.aL, this.aR].forEach((q, i) => q.forEach((o, j) => (names[['upperarm', 'forearm'][j] + 'LR'[i]] = o)));
    [this.lL, this.lR].forEach((q, i) => q.forEach((o, j) => (names[['thigh', 'shin', 'foot'][j] + 'LR'[i]] = o)));
    for (const k in this.hg) names['head_' + k] = this.hg[k];
    for (const k in this.gear) names['gear_' + k] = this.gear[k];
    for (const k in this.armKit) names['arm_' + k] = this.armKit[k];
    Object.assign(names, { hem: this.hem.group, dress: this.dressHem.group });
    for (const k in this.packs) names['pack_' + k] = this.packs[k];
    for (const k in names) names[k].name = k;
    const keep = new Set([this.hem.group, this.dressHem.group, ...this.bent]),
      live = new Set([
        this.root,
        this.body,
        this.torso,
        this.head,
        this.sat,
        this.orrery,
        this.lamp,
        ...Object.values(this.packs),
        ...this.hung.map((h) => h.g),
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
  /* the cloths that hang free of him are drawn on their own */
  loose() {
    return [this.cloak.mesh, this.scarf.mesh];
  }
  /* put on a hero: colours, headwear, gear */
  become(hi, oi) {
    this.worn = hi + '/' + oi;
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
    for (const k of ['turban', 'scarf', 'hood', 'helm', 'cap']) this.hg[k].visible = h.head === k;
    this.hg.veil.visible = !!h.veil;
    this.hg.goggles.visible = !!h.goggles;
    this.hg.face.visible = !h.goggles;
    this.hg.mouth.visible = !h.veil;
    this.hg.beard.visible = !!h.beard;
    this.hg.turban.position.y = h.veil ? 0 : 0.045;
    this.scarf.mesh.visible = !['rose', 'rider', 'mirror', 'archer'].includes(h.kit);
    this.hg.star.visible = !!h.star;
    this.hg.wreath.visible = h.kit === 'rose';
    this.hg.plume.visible = h.kit === 'rider';
    this.hg.jewel.visible = h.kit === 'mirror';
    this.hg.crest.visible = this.hg.moustache.visible = h.kit === 'chief';
    for (const k in this.gear) this.gear[k].visible = h.kit === k;
    for (const k in this.armKit) this.armKit[k].visible = h.kit === k;
    this.robe = !!h.dress;
    this.dressHem.group.visible = !!h.dress;
    this.hem.group.visible = !h.dress;
    this.skirt = h.dress ? this.dressHem : this.hem;
    this.kit = h.kit;
    for (const K of [this.hem, this.dressHem]) for (const r of K.ribbons) r.visible = h.kit === 'wind';
    this.drape = h.head === 'scarf';
    /* the loose end comes from under the cap, or from the top of the cloth on his shoulders */
    this.scarf.pins.forEach((q, i) =>
      q.set(
        0.03 + (i - 1) * 0.05,
        (this.drape ? 0.592 : 0.6) - Math.abs(i - 1) * 0.006,
        (this.drape ? 0.205 : 0.135) - Math.abs(i - 1) * (this.drape ? 0.003 : 0.008)
      )
    );
    /* how many rows of the cloak lie under straps or cloth */
    this.cloak.held =
      { courier: 2.6, blades: 2.6, rose: 3, rider: 2.6, lamp: 1.6, mirror: 3, chief: 2.6, archer: 2.6 }[h.kit] || (this.drape ? 2.6 : 0);
    /* under a shawl its corners start further in, clear of the arms */
    this.cloak.pins.forEach((q, i, A) => this.hook(q, (i / (A.length - 1)) * 2 - 1, this.drape ? 0.95 : 1.2));
    this.crown = { turban: 0.212, scarf: 0.2, hood: 0.232, helm: 0.212, cap: 0.19 }[h.head]; // how wide the head is with what he wears on it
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
    to('snow', CAKE[biome] * (1 - events.rain), 0.03, 0.05);
    to('dust', Math.max(DUST[biome], events.dust) * (1 - w.wet), 0.02, 0.05);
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
    if (!out && [2, 10, 11, 13, 15].includes(biome) && (this.puff = (this.puff || 0) - h) < 0 && p.y < 0.1) {
      this.puff = 0.95;
      for (let i = 0; i < 4; i++)
        stage.fx.add(
          p.x + (Math.random() - 0.5) * 0.12,
          1.62,
          -0.45,
          (Math.random() - 0.5) * 0.5,
          0.35,
          -G.speed * 0.72,
          0.07,
          0.34,
          0xf2f7fc,
          0,
          0.12,
          2.4
        );
    }
  }
  dress(i) {
    const k = SKINS[i] || SKINS[0];
    this.skin = SKINS[i] ? i : 0;
    /* the picture that glows is always there, black for cloaks that do not: one shader serves them all */
    this.cm.map = this.cm.emissiveMap = this.sewn(this.skin);
    this.cm.emissive.set(k.glow);
  }
  /* The cloth of a cloak takes a phone a moment to paint, so the last few are kept, and the shop asks for one before it is needed */
  sewn(i) {
    const R = (this.rolls ||= new Map());
    let t = R.get(i);
    if (!t) {
      t = cloakTexture(SKINS[i]);
      stage.renderer.initTexture(t);
    }
    R.delete(i);
    R.set(i, t);
    for (const k of [...R.keys()])
      if (R.size > 3 && k !== i && k !== this.skin) {
        R.get(k).dispose();
        R.delete(k);
      }
    return t;
  }
  /* put on what is written down, and touch nothing that is on already */
  wearing({ skin, hero, outfit }) {
    if (this.skin !== skin) this.dress(skin);
    if (this.worn !== hero + '/' + outfit) this.become(hero, outfit);
  }
  /* a blade in the right hand: its grip is the origin, it points along +y */
  grip(o) {
    o.position.set(-0.012, -0.3, 0);
    o.rotation.set(-1.75, 0, 0.16);
    o.scale.setScalar(0.78);
    this.aR[1].add(o);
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
  /* Every move has its own pose, and a pose can change from one picture to the next: he lands, dodges, strikes. A body cannot.
     Where a joint is told to be somewhere it could not have got to, the difference is kept and let go over the next moment, so
     every movement grows out of the one before it, whatever the two are. */
  settle(dt) {
    if (!this.joints) {
      this.joints = [this.body, this.torso, this.head, ...this.aL, ...this.aR, ...this.lL, ...this.lR];
      this.told = this.joints.map((o) => [o.rotation.x, o.rotation.y, o.rotation.z]);
      this.pace = this.joints.map(() => [0, 0, 0]);
      this.owed = this.joints.map(() => [0, 0, 0]);
    }
    if (dt <= 0) return;
    const ease = Math.exp(-11 * dt),
      axes = ['x', 'y', 'z'];
    this.joints.forEach((o, i) => {
      const T = this.told[i],
        V = this.pace[i],
        W = this.owed[i];
      for (let c = 0; c < 3; c++) {
        const now = o.rotation[axes[c]];
        let d = now - T[c];
        d -= Math.round(d / 6.28318530718) * 6.28318530718; // a full turn is no turn
        const over = d - V[c] * dt;
        if (Math.abs(over) > 0.1) W[c] -= over;
        /* after a jump his own speed runs out over a few pictures; otherwise it is the speed of the pose */
        V[c] += (clamp(d / dt, -14, 14) - V[c]) * (Math.abs(over) > 0.1 ? 0.35 : 1);
        T[c] = now;
        W[c] *= ease;
        o.rotation[axes[c]] = now + W[c];
      }
    });
  }
  /* everything of him that cloth can touch, as capsules */
  solids() {
    const S = this.shapes,
      T = this.torso,
      B = this.body,
      kit = this.kit,
      robe = this.robe;
    S.reset();
    S.add(T, -0.13, 0.435, 0.004, 0.13, 0.435, 0.004, 0.142, 0.142); // shoulders and shoulder blades
    for (const k of [-1, 1]) S.add(T, k * 0.07, 0.4, 0, k * 0.058, 0.02, 0, 0.148, 0.134); // chest to waist
    S.add(T, -0.05, 0.07, 0, 0.05, 0.07, 0, 0.164, 0.164); // sash
    S.add(T, -0.08, 0.5, 0.02, 0.08, 0.5, 0.02, 0.142, 0.142); // the cloth round his neck
    S.add(this.head, 0, 0.2, 0, 0, -0.06, 0.006, this.crown, this.hg.helm.visible ? 0.25 : 0.118);
    if (this.hg.hood.visible) S.add(this.head, 0, 0.2, 0.18, 0, 0.16, 0.31, 0.085, 0.03);
    [this.aL, this.aR].forEach((a, i) => {
      const k = i ? 1 : -1;
      S.add(a[0], 0, 0.0, 0, 0, -0.25, 0, 0.092, 0.081);
      S.add(a[1], 0, 0, 0, 0, -0.23, 0, kit === 'falconer' && !i ? 0.084 : 0.074, kit === 'falconer' && !i ? 0.07 : 0.045);
      S.add(a[1], k * -0.01, -0.24, 0, k * -0.02, -0.33, 0, 0.05, 0.042);
    });
    [this.lL, this.lR].forEach((l) => {
      if (!robe) S.add(l[0], 0, -0.05, 0, 0, -0.42, 0, 0.122, 0.094);
      S.add(l[1], 0, 0, 0.004, 0, -0.33, 0.004, 0.096, 0.066);
      S.add(l[2], 0, 0.0, 0.05, 0, -0.03, -0.12, 0.062, 0.05);
    });
    S.add(this.sat, -0.01, 0, -0.1, -0.01, 0, 0.1, 0.138, 0.138);
    if (kit === 'courier') S.add(this.sat, 0, 0.13, -0.09, 0, 0.13, 0.09, 0.05, 0.05);
    S.add(this.gourd, 0, -0.06, 0, 0, -0.16, 0, 0.066, 0.066); // gourd
    if (kit === 'armour') {
      S.add(this.armKit.armour, 0, -0.02, 0, 0, 0.03, 0, 0.155, 0.13);
      for (const k of [-1, 1]) S.add(T, k * 0.23, 0.42, 0.01, k * 0.27, 0.36, 0.01, 0.17, 0.15);
    }
    if (kit === 'blades') for (const k of [-1, 1]) S.add(T, k * 0.23, 0.455, 0, k * 0.285, 0.43, 0, 0.13, 0.12);

    /* worn over the cloak */
    const over = (o, ...q) => S.add(o, ...q, true),
      K = this.packs[kit];
    /* the drum: a flat plate, laid out in bars */
    if (kit === 'rider')
      for (const y of [-0.18, -0.1, 0, 0.1, 0.18]) {
        const w = Math.sqrt(0.232 * 0.232 - y * y) - 0.03;
        over(K, -w, y, 0, w, y, 0, 0.066, 0.066);
      }
    /* the frame drum and the round shield, the same way */
    if (kit === 'mirror' || kit === 'chief')
      for (const y of [-0.15, -0.06, 0.06, 0.15]) {
        const R = kit === 'mirror' ? 0.198 : 0.212,
          w = Math.sqrt(R * R - y * y) - 0.03;
        over(K, -w, y, 0, w, y, 0, 0.05, 0.05);
      }
    if (kit === 'chief') over(T, -0.13, 0.22, 0.25, -0.14, 0.5, 0.215, 0.04, 0.04);
    if (kit === 'archer') {
      over(K, 0.04 - 0.12, -0.22, 0.012, 0.04 + 0.085, 0.155, 0.012, 0.056, 0.062);
      over(K, -0.03 + 0.24, -0.35, 0.052, -0.03 - 0.24, 0.33, 0.052, 0.03, 0.03);
    }
    if (kit === 'rose') over(K, 0, 0.07, 0, 0, -0.13, 0, 0.148, 0.106);
    if (kit === 'lamp') over(K, -0.21, 0, 0, 0.21, 0, 0, 0.084, 0.084);
    if (kit === 'courier') {
      over(K, 0.137, -0.132, 0, -0.137, 0.132, 0, 0.038, 0.038);
      over(T, 0.118, 0.31, 0.24, 0.112, 0.52, 0.222, 0.017, 0.017);
      over(T, -0.125, 0.5, 0.236, -0.118, 0.55, 0.205, 0.017, 0.017);
    }
    const Y = {
      blades: [0.07, 0.37, 0.215],
      rose: [0.09, 0.33, 0.24],
      rider: [0.13, 0.4, 0.23],
      lamp: [0.13, 0.46, 0.225],
      mirror: [0.1, 0.36, 0.25],
      chief: [0.12, 0.4, 0.23],
      archer: [0.08, 0.38, 0.22]
    }[kit];
    if (Y) for (const k of [-1, 1]) over(T, k * Y[0], Y[1], Y[2] + 0.004, k * 0.112, 0.52, 0.222, 0.017, 0.017);
    if (kit === 'rider')
      for (const k of [-1, 1]) {
        over(T, 0, 0.45, 0.236, k * 0.14, 0.45, 0.205, 0.016, 0.016);
        over(T, k * 0.14, 0.45, 0.205, k * 0.255, 0.45, 0.11, 0.016, 0.016);
      }
    if (kit === 'blades')
      for (const k of [-1, 1]) over(K, k * -0.17, 0.32, k * 0.013 + 0.012, k * 0.31, -0.35, k * 0.013 + 0.012, 0.034, 0.034);
    if (this.drape) {
      const e = [
        [-0.29, 0.43, 0.13],
        [-0.19, 0.4, 0.225],
        [0, 0.348, 0.262],
        [0.19, 0.4, 0.225],
        [0.29, 0.43, 0.13]
      ];
      /* from the neck down to its hem, and along the hem */
      over(T, 0, 0.585, 0.2, 0, 0.35, 0.262, 0.01, 0.01);
      for (const k of [-1, 1]) over(T, k * 0.09, 0.585, 0.18, k * 0.19, 0.4, 0.225, 0.01, 0.01);
      for (let i = 0; i < 4; i++) over(T, ...e[i], ...e[i + 1], 0.008, 0.008);
    }
  }
  /* a point on the line over the back of his shoulders; t: -1..1 from left to right, far: how far round it goes */
  hook(v, t, far) {
    const a = t * far;
    return v.set(Math.sin(a) * 0.25, 0.552 - 0.04 * t * t, 0.018 + Math.cos(a) * 0.15 + 0.018 * t * t * t * t);
  }
  /* What hangs from the belt swings from its hook: pulled down by its weight, thrown about by his steps, and pushed out by the
     cloth it lies on, never through it */
  hang(h) {
    const K = this.skirt,
      pack = this.packs[this.kit];
    /* a load on the back gives a little in its straps at every step */
    if (pack) {
      this.sagV = clamp(
        (this.sagV || 0) + (-420 * (this.sag || 0) - 17 * (this.sagV || 0) - clamp(this.upA || 0, -50, 50) * 0.11) * h,
        -0.6,
        0.6
      );
      this.sag = clamp((this.sag || 0) + this.sagV * h, -0.016, 0.012);
      this.swayV = clamp(
        (this.swayV || 0) + (-260 * (this.sway || 0) - 13 * (this.swayV || 0) + clamp(this.sideA || 0, -30, 30) * 0.5) * h,
        -3,
        3
      );
      this.sway = clamp((this.sway || 0) + this.swayV * h, -0.07, 0.07);
      pack.position.y = pack.userData.y + this.sag;
      pack.rotation.set(this.sag * 2.5, 0, this.sway);
      pack.updateMatrixWorld(true);
    }
    _qt.copy(this.torso.quaternion).invert();
    _d.set(0, -1, 0).transformDirection(_inv);
    for (const o of this.hung) {
      const g = o.g;
      if (g.parent.visible === false) continue;
      _p.copy(g.position).applyMatrix4(g.parent.matrixWorld).applyMatrix4(_inv);
      const an = Math.atan2(_p.x, _p.z),
        s = Math.sin(an),
        c = Math.cos(an),
        r0 = Math.hypot(_p.x, _p.z);
      /* where the cloth is under it */
      let most = -0.25;
      for (let k = 1; k <= 4; k++) {
        const l = (o.drop * k) / 4,
          y = _p.y - l * Math.cos(o.a);
        let R = K.radius(an, y);
        if (o.wide) {
          const w = o.wide / Math.max(0.15, r0);
          R = Math.max(R, K.radius(an - w, y) * Math.cos(w), K.radius(an + w, y) * Math.cos(w));
        }
        if (R) most = Math.max(most, Math.atan2(R + o.thick - r0, l));
      }
      /* a pendulum: out and in, and along the belt */
      const rate = 9.81 / (o.drop * 0.7),
        out = Math.atan2(_d.x * s + _d.z * c, Math.max(0.2, -_d.y)),
        side = Math.atan2(_d.x * c - _d.z * s, Math.max(0.2, -_d.y)),
        ax = -clamp(this.sideA || 0, -24, 24),
        heavy = 1 + clamp((this.upA || 0) * 0.04, -0.8, 1.5);
      o.v += ((clamp(out, -0.3, 0.9) - o.a) * rate * heavy * 1.6 - 5.5 * o.v + (ax * s * 0.35) / o.drop) * h;
      o.w += ((clamp(side, -0.7, 0.7) - o.b) * rate * heavy * 1.6 - 5.5 * o.w + (ax * c * 0.35) / o.drop) * h;
      o.a += clamp(o.v, -9, 9) * h;
      o.b = clamp(o.b + clamp(o.w, -9, 9) * h, -0.6, 0.6);
      if (o.a < most) {
        o.v = clamp((most - o.a) / h, 0, 2.2);
        o.a = most;
      }
      if (o.a > 1.35) o.a = 1.35;
      const sa = Math.sin(o.a) * Math.cos(o.b),
        ca = Math.cos(o.a) * Math.cos(o.b),
        sb = Math.sin(o.b);
      /* its own up, out and along */
      _y.set(-(s * sa + c * sb), ca, -(c * sa - s * sb));
      _z.set(s, 0, c)
        .addScaledVector(_y, -(_y.x * s + _y.z * c))
        .normalize();
      _x.crossVectors(_y, _z);
      g.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)).premultiply(_qt);
      g.updateMatrixWorld(true);
    }
  }
  /* the skirts, then the cloak over them, then the scarf over that */
  cloth(dt, speed, p, dead) {
    const h = Math.min(dt, 0.022),
      P = this.pose,
      K = this.skirt,
      still = dead ? smooth(clamp(speed / 6, 0, 1)) : 1;
    _inv.copy(this.body.matrixWorld).invert();
    K.reset();
    for (const l of [this.lL, this.lR]) {
      K.limb(_inv, l[0], 0, 0.0, 0.004, 0, -0.4, -0.004, 0.128, 0.094, 5);
      K.limb(_inv, l[1], 0, -0.03, 0.004, 0, -0.33, 0.006, 0.097, 0.066, 4);
      if (this.robe) K.limb(_inv, l[2], 0, 0.0, 0.06, 0, -0.03, -0.15, 0.062, 0.05, 2);
    }
    K.step(
      h,
      (0.25 + clamp(speed / 30, 0, 1) * 0.75) * still,
      this.sideA || 0,
      this.upA || 0,
      Math.sin(U.uTime.value * 3.1),
      this.sidePress,
      this.body.matrixWorld
    );
    this.hang(h);
    {
      const e = this.torso.matrixWorld.elements,
        l = 1 / (Math.hypot(e[8], e[9], e[10]) || 1),
        back = this.shapes.back;
      for (let i = 0; i < 3; i++) back[i] = e[8 + i] * l;
    }
    this.solids();
    this.shapes.skirt = K;
    this.shapes.inv = _inv;
    /* the air he feels. A real runner never meets more than 10 m/s; the road here is faster than any legs, so the wind is not */
    const air = (dead ? 0.5 : 1.3) + (0.1 * speed + P.dash * 2.4 + gust * 0.8) * still * (1 - P.slide * 0.8);
    /* the wind comes a little from his left, so the cloak streams out to the right of him */
    _push[0] = 19 * still * clamp(speed / 14, 0, 1) * (1 - P.slide);
    _push[1] = clamp(this.acc, -14, 14) * 0.55;
    this.cloak.wrap = damp(this.cloak.wrap, p.roll > 0.06 ? 1 : 0, p.roll > 0.06 ? 30 : 9, h);
    if (this.cloak.wrap < 0.01) this.cloak.wrap = 0;
    const fine = h > 0.0172 ? 2 : 1; // a slow picture is worked out in two halves
    this.cloak.step(h, this.torso.matrixWorld, air, _push, this.shapes, fine);
    if (this.scarf.mesh.visible) this.scarf.step(h, this.torso.matrixWorld, air * 1.1, _push, this.shapes, fine);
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
    /* once down, he goes limp: on his face with an arm out in front, or flat on his back */
    P.rest = dead ? damp(P.rest || 0, P.fall > 0.7 && p.y <= 0.06 ? 1 : 0, 4.5, dt) : 0;
    const face = G.fallDir < 0;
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
    this.gait = 7.3 + Math.min(speed, 40) * 0.115 + Math.max(0, this.slope) * 6;
    this.phase += dt * this.gait * (1 - P.fall);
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
        (0.15 + k * 0.11 + this.slope * 0.9) * run -
        P.dash * 0.24 -
        P.jump * (0.04 + 0.17 * desc) -
        P.trip * 0.18 +
        this.sq * 0.75,
      S * 0.16 * run + P.fly * 0.5,
      Math.cos(a - 0.6) * 0.05 * run
    );
    this.torso.rotation.set(
      -0.07 * run - P.slide * 0.2 + P.jump * 0.08 - P.dash * 0.08 + Math.cos(a * 2 - 1.2) * 0.022 * run,
      /* in a dash he turns the left shoulder forward and goes through behind it */
      -S * (0.3 + k * 0.05) * run * (1 - P.dash * 0.75) + this.yaw * 0.45 - P.dash * 0.42,
      -Math.cos(a - 0.6) * 0.045 * run - (this.chest - this.lean) * 0.55 + this.lean * 0.25
    );
    /* the head stays level whatever goes on below it, and the eyes go to what is coming */
    const eye = !dead && state === 'playing' ? G.eye : null;
    this.look = damp(this.look || 0, eye ? clamp(Math.atan2(p.x - eye.x, 4 - eye.z) * 1.1, -0.4, 0.4) : 0, 5, dt);
    this.head.rotation.set(
      -(this.body.rotation.x + this.torso.rotation.x) * 0.72 * run -
        P.slide * 0.62 +
        P.dash * 0.16 +
        P.fall * lerp(-0.3, face ? 0.12 : 0.1, P.rest) +
        P.jump * (0.16 - 0.3 * desc),
      -(this.body.rotation.y + this.torso.rotation.y) * 0.85 * run + this.yaw * 0.5 + this.look,
      this.lean * 0.4 - (this.torso.rotation.z + this.body.rotation.z) * 0.5 * run
    );
    /* what hangs on him is dragged along by its hook */
    if (dt > 0) {
      const hy = p.y + this.body.position.y,
        vy = clamp((hy - (this.hy === undefined ? hy : this.hy)) / dt, -9, 9),
        ay = clamp((vy - (this.hv || 0)) / dt, -90, 90),
        ax = clamp((p.vx - (this.hx || 0)) / dt, -90, 90);
      this.sideA = damp(this.sideA || 0, ax, 14, dt);
      this.upA = damp(this.upA || 0, ay, 14, dt);
      this.hy = hy;
      this.hv = vy;
      this.hx = p.vx;
      this.lampSwing.step(dt, ay * 0.6 - this.acc * 2, -ax * 0.7 + Math.cos(a) * 12 * run);
    }
    this.lantern.rotation.set(this.lampSwing.x, 0, 0.3 + this.lampSwing.z);
    this.orrery.rotation.set(t * 0.5, t * 0.9, 0);
    this.orrery.position.y = 0.68 + Math.sin(t * 2.1) * 0.03;
    /* waiting for the start of a race he runs on the spot */
    const stand0 = mode.on ? lerp(0.12, 1, clamp(speed / 7, 0, 1)) : 1;
    const leg = (l, ph, side) => {
      /* on the ground: from the foot up */
      const out = side ? 1 : -1;
      ankle(ph, k, _foot);
      const small = this.robe ? 0.72 : 1,
        lift = 1 + Math.max(0, this.slope) * 2.2;
      reach(
        _foot[0] * small * stand0 * (1 - P.trip * 0.35) - this.body.position.z,
        this.body.position.y - 0.066 - (_foot[1] - 0.066) * (this.robe ? 0.75 : lift),
        _leg
      );
      const bx = this.body.rotation.x,
        stand = smooth(clamp(1 - Math.abs(ph - Math.floor(ph) - 0.15) / 0.3, 0, 1)) * 1.3 - 0.3;
      let hip =
          (_leg[0] - bx) * run +
          P.jump * (side ? 1.12 - desc * 0.6 : -0.42 + desc * 0.78) +
          P.fly * (side ? 0.55 : -0.12) +
          P.slide * (side ? 0.22 : 0.3) +
          P.fall * lerp(side ? -0.35 : 0.3, side ? 0.02 : face ? 0.12 : 0.3, P.rest) +
          flail * Math.sin(t * 17 + side * 3) * 0.5,
        knee =
          _leg[1] * run -
          (P.jump * (side ? 1.7 - desc * 1.25 : 1.15 - desc * 0.8) +
            P.fly * (side ? 0.85 : 0.5) +
            P.slide * (side ? 0.5 : 0.08) +
            P.fall * lerp(0.55, side ? 0.08 : 0.5, P.rest));
      hip += tuck * 1.5;
      knee -= tuck * 1.5;
      l[0].rotation.x = hip;
      /* the foot comes down near the middle line; in a lane change the outside leg reaches and the inside leg crosses under */
      l[0].rotation.z =
        clamp(this.lean * 0.6 * (side === (this.lean > 0 ? 0 : 1) ? 1 : 0.35), -0.34, 0.34) * (1 - P.slide) -
        out * (0.055 * stand * run) +
        out * (P.slide * 0.16 + P.fall * 0.22 + P.jump * 0.06);
      l[1].rotation.x = knee;
      l[2].rotation.x = clamp(_foot[2] - (bx + hip + knee), -0.95, 0.5) * run + P.jump * (-0.55 + desc * 0.35) + P.slide * 0.2;
    };
    leg(this.lL, u, 0);
    leg(this.lR, u + 0.5, 1);
    /* Upper arms swing from the shoulder, which moves with them; elbows open as the hand passes the hip on its way back and
       close as it comes up in front, where it crosses a little towards the middle */
    const arm = (m, s, c, d) => {
      const right = d > 0,
        D = P.dash * run,
        R = run * (1 - D * 0.85),
        J = P.jump,
        shield = !right && this.kit === 'armour' ? 1 : 0, // carried a little away from the side, and lower
        lead = right ? 0 : 1; // the arm across from the leg that leads the jump
      m[0].position.set(d * (0.235 - 0.008 * Math.abs(s) * run), 0.455 + 0.01 * Math.max(0, s) * run + J * 0.014, -s * 0.026 * run);
      m[0].rotation.set(
        (s * (s > 0 ? 0.5 + k * 0.16 : 0.74 + k * 0.18) - 0.06) * R +
          D * (right ? -0.12 + s * 0.15 : 1.42) +
          J * lerp(lead ? 0.95 : -0.15, 0.22, desc) +
          P.fly * 0.12 +
          P.slide * (right ? -0.28 : 0.85) +
          P.fall * lerp(1.7, face ? (right ? 2.9 : 2.2) : 0.12, P.rest) +
          P.trip * (0.55 + Math.sin(t * 15 + d) * 0.55) +
          flail * Math.sin(t * 19 + d) * 0.7,
        d * -0.3 * Math.max(0, s) * R + D * (right ? 0 : -0.55) + J * d * -0.1,
        d *
          ((0.18 + (right ? 0.04 : 0) + 0.13 * Math.max(0, -s)) * run * (1 - D * 0.6) +
            Math.abs(this.lean) * 0.7 +
            P.fly * (0.95 + Math.sin(t * 2.4 + d) * 0.16) +
            J * lerp(0.42, 1.0, desc) +
            P.trip * 0.85 +
            P.slide * (right ? 0.75 : 0.4) +
            P.fall * lerp(0.5, face ? (right ? 0.25 : 0.75) : right ? 1.0 : 0.6, P.rest) +
            shield * run * 0.16)
      );
      m[1].rotation.x =
        (1.78 + s * 0.12 + c * 0.2 - shield * 0.34) * R +
        D * (right ? 1.85 : 1.08) +
        J * lerp(lead ? 1.25 : 1.1, 0.55, desc) +
        P.fly * 0.25 +
        P.slide * 0.45 +
        P.fall * lerp(0.7, face ? (right ? 0.3 : 1.3) : 0.35, P.rest) -
        P.trip * 0.5;
      m[1].rotation.z = 0;
    };
    arm(this.aL, -Math.sin(a - 0.15), -Math.cos(a - 0.15), -1);
    arm(this.aR, Math.sin(a - 0.15), Math.cos(a - 0.15), 1);
    if (blade.swing > 0) {
      const w = blade.swing,
        f = w > 0.6 ? (1 - w) / 0.4 : w / 0.6,
        up = smooth(f);
      this.aR[0].rotation.x = lerp(this.aR[0].rotation.x, 2.7 - (1 - w) * 2.6, up);
      this.aR[0].rotation.z = lerp(this.aR[0].rotation.z, 0.25, up);
      this.aR[1].rotation.x = lerp(this.aR[1].rotation.x, w > 0.6 ? 1.5 : 0.15, up);
    }
    this.settle(dt);
    /* plant the lowest point on the ground: no sinking in slides or falls, no floating between steps */
    this.root.updateMatrixWorld(true);
    let low = 9;
    for (const [o, x, y, z] of this.contacts) {
      /* cloth gives way under him when he lies on it */
      _p.set(x, y, o === this.body ? z * (1 - 0.5 * P.rest) : z).applyMatrix4(o.matrixWorld);
      if (_p.y < low) low = _p.y;
    }
    /* running feet are planted by their own path. Sliding, landing and falling use the lowest point he touches the ground with;
       the two are cross-faded */
    const load = { rose: 0.5, rider: 0.35, lamp: 0.37, blades: 0.29, courier: 0.27, mirror: 0.36, chief: 0.34, archer: 0.33 }[this.kit];
    if (load) {
      _p.set(0, 0.24, load).applyMatrix4(this.torso.matrixWorld);
      if (_p.y < low) low = _p.y;
    }
    const exact = p.y <= 0.02 ? -low : Math.max(0, -low);
    this.lift = damp(this.lift || 0, exact, 26, dt);
    this.mixR = damp(this.mixR || 0, run > 0.6 ? 1 : 0, 9, dt);
    this.root.position.y += lerp(this.lift, Math.max(0, -low - 0.012) * 0.8, smooth(this.mixR));
    if (dt > 0) {
      this.root.updateMatrixWorld(true);
      this.cloth(dt, speed, p, dead);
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
