import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, damp, pick, rand, seeded } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { hero } from '../data/heroes.js';
import { ICON, POWERS } from '../data/powers.js';
import { OBMAT } from './obstacles.js';
import { powers } from './powerups.js';
import { satchel } from './satchel.js';
import { simurgh } from './simurgh.js';
import { G, p, state } from './state.js';
import { track } from './track.js';
import { twins } from './twins.js';
import { M4, cone, cyl, lathe, merge, part } from '../render/geometry.js';
import { patch, stdMat } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';
import { TEX, canvasOf } from '../render/textures.js';

/* --- meshes: coins, pick-up lantern, carpet, shield, falcon --- */
export let coinMesh, pick3d, carpet, guardMesh, falcon;
export const iconTex = {};
export function buildGear() {
  const c = canvasOf(128),
    g = c.getContext('2d');
  g.fillStyle = '#d99a1e';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#ffd765';
  g.beginPath();
  g.arc(64, 64, 54, 0, 7);
  g.fill();
  g.strokeStyle = '#a86a10';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(64, 64, 45, 0, 7);
  g.stroke();
  g.fillStyle = '#b87613';
  g.save();
  g.translate(64, 64);
  for (let i = 0; i < 2; i++) {
    g.rotate(Math.PI / 4);
    g.fillRect(-21, -21, 42, 42);
  }
  g.fillStyle = '#ffe08a';
  g.beginPath();
  g.arc(0, 0, 13, 0, 7);
  g.fill();
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const face = (k) => {
      const q = new THREE.PlaneGeometry(0.5, 0.5);
      return part(q, 0xffffff, M4(0, 0, k * 0.032, 0, k < 0 ? Math.PI : 0), 0.12);
    },
    rimG = cyl(0.27, 0.27, 0.06, 22).toNonIndexed();
  rimG.attributes.uv.array.fill(0.02);
  const disc = (k) => {
    const n = 22,
      pos = [],
      uv = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832,
        b = ((i + 1) / n) * 6.2832;
      pos.push(0, 0, 0, Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0, Math.cos(b) * 0.27, Math.sin(b) * 0.27, 0);
      uv.push(0.5, 0.5, 0.5 + Math.cos(a) * 0.47, 0.5 + Math.sin(a) * 0.47, 0.5 + Math.cos(b) * 0.47, 0.5 + Math.sin(b) * 0.47);
    }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    q.computeVertexNormals();
    return part(q, 0xffffff, M4(0, 0, k * 0.031, 0, k < 0 ? Math.PI : 0), 0.1);
  };
  const cm = patch(new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.3, metalness: 0.35 }), {
    glow: 0xffb02e,
    glowK: 2.2,
    ao: 0
  });
  coinMesh = new THREE.InstancedMesh(merge([disc(1), disc(-1), part(rimG, 0xffc64a, M4(0, 0, 0, Math.PI / 2), 0.15)]), cm, 110);
  for (let i = 0; i < 110; i++) coinMesh.setColorAt(i, new THREE.Color(1, 1, 1));
  coinMesh.frustumCulled = false;
  coinMesh.count = 0;
  stage.scene.add(coinMesh);
  for (const q of POWERS) {
    const k = canvasOf(128),
      x = k.getContext('2d');
    const r = x.createRadialGradient(64, 70, 6, 64, 64, 63),
      hx = '#' + new THREE.Color(q.col).getHexString();
    /* light behind glass: white where the flame is, the colour of the power around it */
    r.addColorStop(0, '#fff6dc');
    r.addColorStop(0.3, '#ffe2a4');
    r.addColorStop(0.7, hx);
    r.addColorStop(0.86, hx + 'cc');
    r.addColorStop(1, hx + '00');
    x.fillStyle = r;
    x.beginPath();
    x.arc(64, 64, 63, 0, 7);
    x.fill();
    x.save();
    x.translate(19, 19);
    x.scale(1.5, 1.5);
    const P = new Path2D(ICON[q.k]);
    x.lineWidth = 7;
    x.lineJoin = x.lineCap = 'round';
    x.strokeStyle = '#1a1d42';
    x.stroke(P);
    x.fillStyle = '#fffaf0';
    x.fill(P);
    if (['carpet', 'horn', 'drum', 'feather'].includes(q.k)) {
      x.lineWidth = 3;
      x.strokeStyle = '#fffaf0';
      x.stroke(P);
    }
    x.restore();
    const tx = new THREE.CanvasTexture(k);
    tx.colorSpace = THREE.SRGBColorSpace;
    iconTex[q.k] = tx;
  }
  pick3d = new THREE.Group();
  const im = OBMAT.soft(0xffffff, 1, false, iconTex.magnet),
    orb = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.12), im),
    halo = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), OBMAT.soft(0xffffff, 0.55, true)),
    ring = new THREE.Mesh(
      merge([
        part(
          lathe(
            [
              [0.05, 1.22],
              [0.1, 1.14],
              [0.07, 1.08],
              [0.2, 1.02],
              [0.5, 0.82],
              [0.74, 0.66],
              [0.78, 0.6],
              [0.7, 0.56]
            ],
            8
          ),
          0xc8923a,
          null,
          0.04
        ),
        part(
          lathe(
            [
              [0.7, -0.56],
              [0.78, -0.62],
              [0.7, -0.72],
              [0.4, -0.82],
              [0.44, -0.92],
              [0.02, -0.94]
            ],
            8
          ),
          0xc8923a,
          null,
          0.04
        ),
        part(new THREE.TorusGeometry(0.12, 0.025, 6, 16), 0xe8b04a, M4(0, 1.36, 0)),
        /* pierced collars above and below the glass */
        ...[0.58, -0.58].map((h) => part(new THREE.TorusGeometry(0.72, 0.035, 5, 8), 0xc98f34, M4(0, h, 0, Math.PI / 2, 0, 0), 0.05)),
        ...Array.from({ length: 8 }, (_, i) => {
          const t = i * 0.7854;
          return [
            part(new THREE.BoxGeometry(0.045, 1.2, 0.045), 0xd8a044, M4(Math.cos(t) * 0.73, 0, Math.sin(t) * 0.73, 0, -t), 0.08),
            part(new THREE.SphereGeometry(0.042, 8, 6), 0xf0c878, M4(Math.cos(t) * 0.79, 0.62, Math.sin(t) * 0.79), 0.2),
            part(cone(0.03, 0.13, 5), 0xf3c869, M4(Math.cos(t) * 0.72, -0.82, Math.sin(t) * 0.72, Math.PI), 0.3)
          ];
        }).flat()
      ]),
      stdMat(null, { rough: 0.28, metal: 0.6, ao: 0 })
    );
  halo.position.z = -0.1;
  pick3d.add(halo, orb, ring);
  pick3d.userData = { im, halo, ring };
  pick3d.children.forEach((o) => {
    o.frustumCulled = false;
    o.renderOrder = 5;
  });
  pick3d.visible = false;
  stage.scene.add(pick3d);
  /* woven carpet that ripples in the wind */
  const w = canvasOf(512, 768),
    y = w.getContext('2d'),
    knot = seeded(23);
  y.scale(4, 4);
  const RED = '#7c1420',
    TEAL = '#1d5f63',
    GOLD = '#d2a24a',
    CREAM = '#ead9b6',
    INK = '#1a1c38',
    rect = (x, yy, ww, h, c) => {
      y.fillStyle = c;
      y.fillRect(x, yy, ww, h);
    },
    /* every edge in a knotted carpet runs in small steps */
    lozenge = (cx, cy, rx, ry, c, n = 9) => {
      y.fillStyle = c;
      for (let i = -n; i <= n; i++) {
        const q = (1 - Math.abs(i) / (n + 1)) * rx;
        y.fillRect(cx - q, cy + (i * ry) / n - ry / n / 2, q * 2, ry / n + 0.2);
      }
    };
  rect(0, 0, 128, 192, INK);
  rect(2, 2, 124, 188, GOLD);
  rect(4, 4, 120, 184, RED);
  for (let i = 0; i < 24; i++) for (const x of [9, 119]) lozenge(x, 9 + i * 7.6, 3, 3, i % 2 ? CREAM : GOLD, 3);
  for (let i = 0; i < 15; i++) for (const q of [9, 183]) lozenge(9 + i * 7.86, q, 3, 3, i % 2 ? CREAM : GOLD, 3);
  rect(14, 14, 100, 164, GOLD);
  rect(15.5, 15.5, 97, 161, TEAL);
  for (let i = 0; i < 18; i++) for (const x of [20.5, 107.5]) lozenge(x, 22 + i * 8.7, 3.4, 3.4, i % 2 ? RED : CREAM, 4);
  for (let i = 0; i < 10; i++) for (const q of [20.5, 171.5]) lozenge(24.5 + i * 8.8, q, 3.4, 3.4, i % 2 ? RED : CREAM, 4);
  rect(25.5, 25.5, 77, 141, GOLD);
  rect(27, 27, 74, 138, RED);
  /* field: a great medallion, quarter medallions in the corners, small flowers between */
  for (const [x, q] of [
    [27, 27],
    [101, 27],
    [27, 165],
    [101, 165]
  ]) {
    y.save();
    y.beginPath();
    y.rect(27, 27, 74, 138);
    y.clip();
    lozenge(x, q, 25, 34, GOLD, 12);
    lozenge(x, q, 22, 30, INK, 12);
    lozenge(x, q, 14, 19, TEAL, 9);
    lozenge(x, q, 7, 9, CREAM, 5);
    y.restore();
  }
  lozenge(64, 96, 34, 50, GOLD, 18);
  lozenge(64, 96, 31.5, 46.5, TEAL, 18);
  lozenge(64, 96, 23, 34, CREAM, 14);
  lozenge(64, 96, 20.5, 30.5, RED, 14);
  lozenge(64, 96, 12, 18, GOLD, 9);
  lozenge(64, 96, 9.5, 14.5, INK, 9);
  lozenge(64, 96, 4, 6, CREAM, 4);
  for (let i = 0; i < 26; i++) {
    const x = 33 + knot() * 62,
      q = 34 + knot() * 124;
    if (Math.abs(x - 64) / 37 + Math.abs(q - 96) / 54 < 1) continue;
    lozenge(x, q, 2.2, 2.2, i % 2 ? GOLD : CREAM, 3);
  }
  /* rows of knots, uneven dye, a little wear */
  y.globalAlpha = 0.16;
  for (let i = 0; i < 9000; i++) {
    y.fillStyle = knot() > 0.45 ? '#000' : '#fff';
    y.fillRect(knot() * 128, Math.floor(knot() * 384) / 2, 0.5 + knot() * 2.4, 0.45);
  }
  y.globalAlpha = 1;
  const ct = new THREE.CanvasTexture(w);
  ct.anisotropy = stage.maxAniso;
  ct.colorSpace = THREE.SRGBColorSpace;
  carpet = new THREE.Mesh(
    part(new THREE.PlaneGeometry(1.7, 2.7, 8, 14), 0xffffff, M4(0, 0, 0, -Math.PI / 2)),
    patch(
      new THREE.MeshStandardMaterial({
        map: ct,
        normalMap: TEX.weave.normal,
        normalScale: new THREE.Vector2(0.7, 0.7),
        vertexColors: true,
        roughness: 0.95,
        side: THREE.DoubleSide
      }),
      {
        ao: 0,
        sway: 'transformed.y+=sin(position.z*2.6-uTime*9.0)*0.07*(0.35+abs(position.z)*0.6)+pow(abs(position.z)*0.6,3.0)*0.09;'
      }
    )
  );
  carpet.frustumCulled = false;
  carpet.castShadow = true;
  carpet.visible = false;
  stage.scene.add(carpet);
  /* The shield: a bubble as thin as glass. Fifteen great circles, the mirror planes of an icosahedron, are drawn on it in
     light; where they cross, a spark sits */
  const G5 = (1 + Math.sqrt(5)) / 2,
    planes = [];
  for (const [x, y, z] of [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
  ])
    planes.push(new THREE.Vector3(x, y, z));
  for (const s1 of [-1, 1])
    for (const s2 of [-1, 1])
      for (const k of [0, 1, 2]) {
        const v = [0.5, (s1 * G5) / 2, (s2 * (G5 - 1)) / 2];
        planes.push(new THREE.Vector3(v[k], v[(k + 1) % 3], v[(k + 2) % 3]).normalize());
      }
  guardMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.24, 5),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: U.uTime, uA: { value: 0 }, uPl: { value: planes } },
      vertexShader:
        'varying vec3 vN,vP; void main(){ vN=normalize(normalMatrix*normal); vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uTime,uA; uniform vec3 uPl[15]; varying vec3 vN,vP; void main(){ vec3 n=normalize(vP); float e=1.0-abs(normalize(vN).z), a=uTime*0.12; n.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*n.xz;
        float w=max(fwidth(n.x)+fwidth(n.y)+fwidth(n.z),0.004)*0.55, line=0.0, cross=1.0, near=0.0;
        for(int i=0;i<15;i++){ float d=abs(dot(n,uPl[i])); line=max(line,smoothstep(w*1.5,w*0.35,d)); float g=smoothstep(0.05,0.0,d); near+=g; }
        float star=smoothstep(3.6,5.0,near), haze=max(0.0,near-1.0)*0.03, run=smoothstep(0.35,0.0,abs(fract(vP.y*0.28-uTime*0.22)-0.5));
        float rim=pow(e,3.6)*0.85+smoothstep(0.93,1.0,e)*0.5;
        float k=line*(0.16+0.34*run+0.3*e)+star*(0.5+0.4*run)+haze+rim*0.55+0.018;
        gl_FragColor=vec4(mix(vec3(1.0,0.66,0.2),vec3(1.0,0.93,0.72),star)*(0.8+star*1.6+rim*0.5),k*uA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    })
  );
  guardMesh.frustumCulled = false;
  guardMesh.renderOrder = 6;
  guardMesh.visible = false;
  stage.scene.add(guardMesh);
  /* Layla's falcon */
  const wing = (k) => {
    const q = new THREE.BufferGeometry();
    q.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          0,
          0,
          -0.12,
          k * 0.34,
          0.02,
          -0.16,
          0,
          0,
          0.12,
          k * 0.34,
          0.02,
          -0.16,
          k * 0.3,
          0,
          0.1,
          0,
          0,
          0.12,
          k * 0.34,
          0.02,
          -0.16,
          k * 0.78,
          0,
          0.06,
          k * 0.3,
          0,
          0.1
        ]),
        3
      )
    );
    q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(18), 2));
    q.computeVertexNormals();
    return merge([
      part(q, 0x7a5637),
      ...Array.from({ length: 7 }, (_, i) => {
        const u = i / 6;
        return part(
          new THREE.BoxGeometry(0.075, 0.006, 0.2 - u * 0.05),
          i % 2 ? 0x5b3d24 : 0xa07a52,
          M4(k * (0.2 + u * 0.5), 0.01, 0.1 + u * 0.0 - u * 0.03, 0, k * (0.1 + u * 0.75))
        );
      }),
      part(new THREE.BoxGeometry(0.3, 0.014, 0.04), 0xe9dcc2, M4(k * 0.17, 0.02, -0.12, 0, k * 0.1))
    ]);
  };
  falcon = new THREE.Group();
  const fm = stdMat(null, { rough: 0.8, ao: 0, side: THREE.DoubleSide }),
    bd = new THREE.Mesh(
      merge([
        part(new THREE.SphereGeometry(0.12, 12, 9), 0x8a6440, M4(0, 0, 0, 0, 0, 0, 0.8, 0.8, 1.7)),
        part(new THREE.SphereGeometry(0.075, 10, 8), 0xe9dcc2, M4(0, 0.06, -0.22)),
        part(cone(0.022, 0.07, 5), 0xf0b52e, M4(0, 0.045, -0.31, -1.7)),
        ...[-2, -1, 0, 1, 2].map((i) =>
          part(
            new THREE.BoxGeometry(0.05, 0.01, 0.3),
            i % 2 ? 0x5b3d24 : 0x8a6440,
            M4(i * 0.035, 0.01 - Math.abs(i) * 0.004, 0.29, 0, i * 0.13)
          )
        ),
        ...[-1, 1].flatMap((k) => [
          part(new THREE.SphereGeometry(0.017, 8, 6), 0x140c06, M4(k * 0.05, 0.075, -0.265)),
          part(new THREE.SphereGeometry(0.006, 5, 4), 0xffffff, M4(k * 0.056, 0.082, -0.277), 0.8),
          part(cone(0.012, 0.1, 4), 0xf0b52e, M4(k * 0.045, -0.11, 0.06, Math.PI)),
          part(new THREE.TorusGeometry(0.016, 0.004, 4, 8), 0xffd27a, M4(k * 0.045, -0.08, 0.06, 1.57), 0.3)
        ]),
        ...Array.from({ length: 9 }, (_, i) =>
          part(new THREE.SphereGeometry(0.011, 5, 4), 0x4a2f1a, M4((((i * 7) % 5) - 2) * 0.03, -0.055 + (i % 3) * 0.012, -0.12 + i * 0.03))
        )
      ]),
      fm
    ),
    wl = new THREE.Mesh(wing(-1), fm),
    wr = new THREE.Mesh(wing(1), fm);
  falcon.add(bd, wl, wr);
  falcon.userData = { wl, wr };
  falcon.children.forEach((o) => {
    o.frustumCulled = false;
    o.castShadow = true;
  });
  falcon.scale.setScalar(1);
  falcon.visible = false;
  stage.scene.add(falcon);
  falcon.position.set(1, 2.4, 0.5);
  gearFx.build();
  simurgh.build();
  twins.build();
}
/* One look for each power. Everything is prebuilt and only switched on, so a pick-up costs nothing at the moment it happens. */
export const gearFx = {
  rings: [],
  i: 0,
  beam: null,
  t: 9,
  build() {
    const add = (g, m, o = 5) => {
      const q = new THREE.Mesh(g, m);
      q.frustumCulled = false;
      q.renderOrder = o;
      q.visible = false;
      stage.scene.add(q);
      return q;
    };
    /* arabesque on the ground under the runner */
    const c = canvasOf(256),
      g = c.getContext('2d');
    g.translate(128, 128);
    g.strokeStyle = '#fff';
    g.lineCap = 'round';
    for (const [r, w] of [
      [122, 4],
      [112, 1.6],
      [70, 3],
      [30, 2]
    ]) {
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, 7);
      g.stroke();
    }
    g.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 8);
      g.strokeRect(-64, -64, 128, 128);
    }
    for (let i = 0; i < 16; i++) {
      g.rotate(Math.PI / 8);
      g.beginPath();
      g.ellipse(0, -91, 6, 15, 0, 0, 7);
      g.stroke();
      g.beginPath();
      g.moveTo(-11, -52);
      g.quadraticCurveTo(0, -70, 11, -52);
      g.stroke();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(0, -117, 2.4, 0, 7);
      g.fill();
    }
    const tx = new THREE.CanvasTexture(c);
    this.discs = [0, 1, 2].map(() =>
      add(new THREE.PlaneGeometry(1, 1).applyMatrix4(M4(0, 0, 0, -Math.PI / 2)), OBMAT.soft(0xffffff, 0.8, true, tx), 2)
    );
    /* magnet: dipole field lines with current running along them */
    const loops = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * 6.283,
        pts = Array.from({ length: 9 }, (_, j) => {
          const u = (j / 8) * Math.PI,
            r = 1.75 * Math.sin(u) ** 2;
          return new THREE.Vector3(Math.cos(a) * r, 1 + Math.cos(u) * 1.15 * (0.35 + Math.sin(u) * 0.65), Math.sin(a) * r);
        });
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 26, 0.017, 4);
    });
    const flow = (col, body) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: U.uTime, uNoise: U.uNoise, uC: { value: new THREE.Color(col) }, uA: { value: 0 } },
        vertexShader:
          'varying vec2 vU; varying vec3 vN; void main(){ vU=uv; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform sampler2D uNoise; uniform float uTime,uA; uniform vec3 uC; varying vec2 vU; varying vec3 vN; void main(){ ${body}\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`
      });
    this.magnet = add(
      mergeGeometries(loops),
      flow(
        0xff5a4a,
        'float k=fract(vU.x*2.0-uTime*1.6); float s=pow(k,3.0); gl_FragColor=vec4(mix(uC,vec3(1.0,0.9,0.8),s),(0.16+s*0.9)*uA);'
      )
    );
    /* fire: a ring of flame around the legs; also used, wound up tight, by the storm breaker */
    const cylf = new THREE.CylinderGeometry(0.95, 0.62, 1.25, 28, 1, true).translate(0, 0.6, 0);
    this.flame = add(
      cylf,
      flow(
        0xff4a08,
        'vec2 q=vec2(vU.x*3.0,vU.y*0.55-uTime*1.3); float n=texture2D(uNoise,q).r*0.6+texture2D(uNoise,q*2.3+0.3).g*0.4; float f=smoothstep(vU.y*0.75+0.18,vU.y*0.75+0.5,n+0.12); gl_FragColor=vec4(mix(uC*0.9,vec3(1.0,0.62,0.16),f*(1.0-vU.y)*0.8),f*uA*(1.0-vU.y*0.6));'
      )
    );
    this.gust = add(
      new THREE.CylinderGeometry(1.9, 1.1, 2.6, 30, 1, true).translate(0, 1.2, 0),
      flow(
        0x8fe0c8,
        'float n=texture2D(uNoise,vec2(vU.x*2.0-uTime*2.2,vU.y*1.6+vU.x)).r; float f=smoothstep(0.52,0.8,n)*sin(vU.y*3.1416); gl_FragColor=vec4(uC*(0.8+f),f*uA);'
      )
    );
    this.pillar = add(
      new THREE.CylinderGeometry(0.8, 0.95, 5, 24, 1, true).translate(0, 2.5, 0),
      flow(0xffffff, 'float s=0.6+0.4*sin(vU.x*50.0+uTime*9.0); gl_FragColor=vec4(uC,pow(1.0-vU.y,1.6)*s*uA*(0.35+0.65*abs(vN.z)));')
    );
    const metal = stdMat(null, { rough: 0.28, metal: 0.6, glowK: 1, ao: 0 }),
      M = (a) => add(merge(a), metal, 0);
    /* shield: eight engraved plates; hourglass: a clock underfoot; double: a crown of coins; fire: circling khanjars */
    this.plates = M(
      Array.from({ length: 8 }, (_, i) => {
        const t = i * 0.7854,
          m = M4(Math.sin(t) * 1.02, 0, Math.cos(t) * 1.02, 0, t);
        return [
          part(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 8), 0xffc93f, m.clone().multiply(M4(0, 0, 0, Math.PI / 2)), 0.25),
          part(new THREE.OctahedronGeometry(0.05, 0), 0xfff2c0, m.clone().multiply(M4(0, 0, 0.02, 0, 0, 0, 1, 1, 0.5)), 1.2),
          part(new THREE.TorusGeometry(0.1, 0.012, 5, 16), 0xb87613, m, 0.1)
        ];
      }).flat()
    );
    this.dial = M([
      part(new THREE.TorusGeometry(1.45, 0.03, 6, 48), 0x9fe4ff, M4(0, 0.06, 0, Math.PI / 2), 1),
      part(new THREE.TorusGeometry(1.22, 0.012, 5, 44), 0x58d0ff, M4(0, 0.06, 0, Math.PI / 2), 1),
      ...Array.from({ length: 12 }, (_, i) => {
        const t = i * 0.5236;
        return part(
          new THREE.BoxGeometry(i % 3 ? 0.03 : 0.06, 0.02, i % 3 ? 0.13 : 0.24),
          0xe9f8ff,
          M4(Math.sin(t) * 1.32, 0.06, Math.cos(t) * 1.32, 0, t),
          1
        );
      })
    ]);
    this.hands = [1.1, 0.72].map((L, i) =>
      M([
        part(new THREE.BoxGeometry(0.045 + i * 0.02, 0.02, L), 0xffffff, M4(0, 0.08 + i * 0.02, -L / 2), 1.2),
        part(new THREE.OctahedronGeometry(0.07, 0), 0x9fe4ff, M4(0, 0.09, -L), 1)
      ])
    );
    this.crown = M(
      Array.from({ length: 9 }, (_, i) => {
        const t = (i / 9) * 6.283,
          m = M4(Math.sin(t) * 0.92, Math.sin(t * 3) * 0.08, Math.cos(t) * 0.92, 0, t);
        return [
          part(new THREE.CylinderGeometry(0.115, 0.115, 0.024, 16), 0xffc64a, m.clone().multiply(M4(0, 0, 0, Math.PI / 2)), 0.45),
          part(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 8), 0xffe9a8, m.clone().multiply(M4(0, 0, 0, Math.PI / 2)), 0.6)
        ];
      }).flat()
    );
    this.knives = M(
      Array.from({ length: 4 }, (_, i) => {
        const t = i * 1.571,
          m = M4(Math.sin(t) * 1.05, 0, Math.cos(t) * 1.05, 0, t + 1.571, 0.5);
        return [
          part(cone(0.055, 0.5, 4), 0xffe2b0, m.clone().multiply(M4(0, 0.3, 0, 0, 0, 0, 1, 1, 0.25)), 0.9),
          part(new THREE.BoxGeometry(0.17, 0.024, 0.04), 0xffb02e, m.clone().multiply(M4(0, 0.04, 0)), 0.5),
          part(cyl(0.018, 0.018, 0.15, 6), 0x5a2a14, m.clone().multiply(M4(0, -0.05, 0)), 0.1)
        ];
      }).flat()
    );
    /* carpet: tassels and corner lamps ride along with it */
    this.tassel = new THREE.Mesh(
      merge([
        ...Array.from({ length: 26 }, (_, i) =>
          part(
            cone(0.022, 0.17, 5),
            i % 2 ? 0xf0c65a : 0xd3283a,
            M4(((i % 13) - 6) * 0.135, 0.0, i < 13 ? -1.42 : 1.42, i < 13 ? -1.57 : 1.57),
            0.1
          )
        ),
        ...[-1, 1].flatMap((a) =>
          [-1, 1].map((b) => part(new THREE.OctahedronGeometry(0.055, 0), 0xffe2a0, M4(a * 0.86, 0.06, b * 1.36), 1.4))
        )
      ]),
      metal
    );
    this.tassel.frustumCulled = false;
    carpet.add(this.tassel);
    /* travelling shock rings */
    const rm = OBMAT.soft(0xffffff, 1, true, null);
    for (let i = 0; i < 8; i++) {
      const r = add(mergeGeometries([new THREE.RingGeometry(0.93, 1, 44), new THREE.RingGeometry(0.8, 0.82, 44)]), rm.clone());
      this.rings.push({ m: r, l: 0 });
    }
  },
  ring(o) {
    const r = this.rings[(this.i = (this.i + 1) % this.rings.length)];
    Object.assign(r, { x: p.x, y: 1, z: 0, vz: 0, r: 0.6, vr: 6, life: 0.7, flat: false, wait: 0 }, o);
    r.l = r.life;
    r.m.material.color.setHex(o.col);
  },
  cast(k, col) {
    if (SAVE.focus) {
      if (k === 'horn') this.ring({ col: 0xffe9b0, y: 1.2, z: -2, vz: -50, r: 0.8, vr: 4, life: 0.6 });
      if (k === 'gust') this.ring({ col: 0x8fe0c8, y: 1, z: 1, vz: 26, r: 1, vr: 8, life: 0.6 });
      return;
    }
    this.t = 0;
    this.pillar.material.uniforms.uC.value.setHex(col);
    this.ring({ col, flat: true, y: 0.08, vr: 7 });
    if (k === 'horn')
      for (let i = 0; i < 5; i++)
        this.ring({ col: i % 2 ? 0xffffff : 0xffe9b0, y: 1.3, z: -1, vz: -46, r: 0.7, vr: 5.5, life: 0.85, wait: i * 0.09 });
    if (k === 'gust') {
      this.gustT = 1.1;
      for (let i = 0; i < 3; i++) this.ring({ col: 0x8fe0c8, y: 1.2, z: 0.5, vz: 24, r: 1, vr: 9, life: 0.9, wait: i * 0.12 });
    }
    if (k === 'slow') this.ring({ col: 0x9fe4ff, flat: true, y: 0.12, vr: -1.6, r: 3.4, life: 1 });
    if (k === 'magnet') this.ring({ col, flat: true, y: 1, r: 5, vr: -6, life: 0.7 });
  },
  /* Focus view: one thin ring at the feet in the power's colour says all of it; the road stays clear */
  calm(dt, on, L, show, blink, x, y, t) {
    for (const m of [this.magnet, this.flame, this.gust, this.plates, this.dial, ...this.hands, this.crown, this.knives, this.pillar])
      m.visible = false;
    const act = on ? POWERS.filter((q) => L[q.k] > 0 && !['carpet', 'rush', 'mirage'].includes(q.k)) : [];
    this.discs.forEach((d, i) => {
      const q = act[i];
      if (!show(d, !!q)) return;
      const s = 1.5 + i * 0.35;
      d.scale.set(s, 1, s);
      d.rotation.y = t * 0.5;
      d.position.set(x, 0.04 + i * 0.01, 0.05);
      d.material.color.setHex(q.col);
      d.material.opacity = 0.34 * blink(q.k) * clamp(1 - y * 0.3, 0.1, 1);
    });
    for (const r of this.rings) {
      if (r.l <= 0) {
        r.m.visible = false;
        continue;
      }
      r.l -= dt;
      r.r += r.vr * dt;
      r.z += r.vz * dt;
      r.m.visible = r.l > 0;
      r.m.position.set(r.x, r.y, r.z);
      r.m.rotation.x = 0;
      r.m.scale.setScalar(r.r);
      r.m.material.opacity = (0.3 * r.l) / r.life;
    }
  },
  update(dt) {
    const t = U.uTime.value,
      on = state === 'playing',
      y = p.y,
      x = p.x,
      L = powers.live,
      show = (m, v) => {
        m.visible = v;
        return v;
      },
      blink = (k) => (L[k] < 2 ? 0.45 + 0.55 * Math.abs(Math.sin(t * 9)) : 1);
    this.t += dt;
    this.gustT = Math.max(0, (this.gustT || 0) - dt);
    if (SAVE.focus) {
      this.calm(dt, on, L, show, blink, x, y, t);
      return;
    }
    const act = on ? POWERS.filter((q) => L[q.k] > 0) : [];
    this.discs.forEach((d, i) => {
      const q = act[i];
      if (!show(d, !!q)) return;
      const s = 2.7 + i * 0.85;
      d.scale.set(s, 1, s);
      d.rotation.y = t * (i % 2 ? -0.7 : 0.55);
      d.position.set(x, 0.045 + i * 0.012, 0);
      d.material.color.setHex(q.col);
      d.material.opacity = 0.75 * blink(q.k) * clamp(1 - y * 0.22, 0.15, 1);
    });
    if (show(this.magnet, on && L.magnet > 0)) {
      this.magnet.position.set(x, y, 0);
      this.magnet.rotation.y = t * 0.8;
      this.magnet.material.uniforms.uA.value = 0.8 * blink('magnet');
    }
    if (show(this.flame, on && L.fire > 0)) {
      this.flame.position.set(x, y, 0);
      this.flame.material.uniforms.uA.value = 0.8 * blink('fire');
    }
    if (show(this.knives, on && L.fire > 0)) {
      this.knives.position.set(x, y + 1.25, 0);
      this.knives.rotation.y = -t * 5;
    }
    if (show(this.gust, this.gustT > 0 && on)) {
      const k = 1.1 - this.gustT;
      this.gust.position.set(x, 0, k * 14);
      this.gust.scale.set(1 + k * 1.6, 1 + k * 0.6, 1 + k * 1.6);
      this.gust.material.uniforms.uA.value = Math.min(1, this.gustT * 1.6);
    }
    if (show(this.plates, on && !!p.shield)) {
      this.plates.position.set(x, y + (p.slide > 0 ? 0.5 : 0.95) + Math.sin(t * 2) * 0.05, 0);
      this.plates.rotation.y = t * 1.3;
    }
    if (show(this.dial, on && L.slow > 0)) {
      this.dial.position.set(x, 0.02, 0);
      const k = Math.min(1, (powers.full.slow - L.slow) * 4 + 0.2);
      this.dial.scale.set(k, 1, k);
    }
    this.hands.forEach((h, i) => {
      if (show(h, on && L.slow > 0)) {
        h.position.set(x, 0.02, 0);
        h.rotation.y = -t * (i ? 0.5 : 3);
      }
    });
    if (show(this.crown, on && L.double > 0)) {
      this.crown.position.set(x, y + 1.5, 0);
      this.crown.rotation.set(Math.sin(t * 1.3) * 0.14, t * 2.4, 0);
      if (Math.random() < dt * 14)
        stage.fx.add(x + rand(-0.9, 0.9), y + rand(1.2, 1.9), rand(-0.6, 0.6), 0, 0.4, 1, 0.035, 0.5, 0xffe08a, 0, 1, 0.2);
    }
    if (show(this.pillar, this.t < 0.55 && on)) {
      this.pillar.position.set(x, y, 0);
      this.pillar.material.uniforms.uA.value = (1 - this.t / 0.55) * 0.55;
      this.pillar.scale.set(1 + this.t * 0.7, 1, 1 + this.t * 0.7);
    }
    for (const r of this.rings) {
      if (r.wait > 0) {
        r.wait -= dt;
        r.m.visible = false;
        continue;
      }
      if (r.l <= 0) {
        r.m.visible = false;
        continue;
      }
      r.l -= dt;
      const u = 1 - r.l / r.life;
      r.r += r.vr * dt;
      r.z += r.vz * dt;
      r.m.visible = r.l > 0 && r.r > 0.05;
      r.m.position.set(r.flat ? x : r.x, r.y, r.z);
      r.m.rotation.x = r.flat ? -Math.PI / 2 : 0;
      r.m.scale.setScalar(Math.max(0.05, r.r));
      r.m.material.opacity = (1 - u) * 0.9;
    }
    if (p.fly > 0 && on && Math.random() < dt * 40)
      stage.fx.add(
        x + rand(-0.85, 0.85),
        y - 0.05,
        rand(0.4, 1.6),
        rand(-0.3, 0.3),
        rand(-0.6, 0.1),
        3,
        0.05,
        0.7,
        pick([0xffe08a, 0xe0a0ff, 0xffffff]),
        0,
        1,
        0.3
      );
  }
};
export function updateGear(dt) {
  gearFx.update(dt);
  const t = U.uTime.value,
    playing = state === 'playing',
    h = hero();
  if (playing) {
    powers.tick(dt);
    satchel.tick(dt);
  }
  const q = track.item,
    took = track.took;
  pick3d.visible = !!q || !!took;
  /* the lantern he takes shrinks into his hand instead of going out */
  if (took && !q) {
    const k = (t - took.at) / 0.24;
    pick3d.position.set(took.x + (p.x - took.x) * Math.min(1, k), 1.35 + (p.y - 0.2) * Math.min(1, k), 0);
    pick3d.scale.setScalar(Math.max(0.001, 1 - k * k));
    if (k >= 1 || k < 0) track.took = null;
  } else {
    track.took = null;
    pick3d.scale.setScalar(1);
  }
  if (q) {
    const z = G.dist - q.s,
      D = pick3d.userData;
    pick3d.position.set(q.x, 1.35 + Math.sin(t * 2.6) * 0.13, z);
    D.ring.rotation.set(Math.sin(t * 1.7) * 0.08, t * 0.9, Math.sin(t * 2.1) * 0.06);
    D.halo.material.opacity = 0.45 + Math.sin(t * 5) * 0.15;
    if (z > 9) track.item = null;
  }
  simurgh.update(dt);
  twins.update();
  /* at the edge of a ravine the carpet is already waiting */
  const wait = track.ride && G.dist < track.ride.s0 && track.ride.s0 - G.dist < 90,
    fly = ((p.fly > 0 && !powers.on('rush')) || p.ride || wait) && state !== 'menu';
  carpet.visible = fly || carpet.scale.x > 0.06;
  const cs = damp(carpet.scale.x, fly ? 1 : 0.001, fly ? 9 : 14, dt);
  carpet.scale.setScalar(Math.max(0.001, cs));
  if (wait && !(p.fly > 0)) carpet.position.set(p.x, 0.85, G.dist - track.ride.s0 - 1.2);
  else carpet.position.set(p.x, Math.max(0.1, p.y - 0.05), -0.05);
  carpet.rotation.set(Math.sin(t * 2) * 0.04, 0, -clamp(p.vx * 0.05, -0.4, 0.4));
  const sh = p.shield && state !== 'menu' && state !== 'gameover',
    u = guardMesh.material.uniforms.uA;
  u.value = damp(
    u.value,
    sh
      ? powers.live.shield > 0 && powers.live.shield < 4
        ? 0.45 + 0.45 * Math.sin(t * 12)
        : 0.8
      : p.safe > 0.4 && playing
        ? 0.35 + 0.2 * Math.sin(t * 14)
        : 0,
    9,
    dt
  );
  if (SAVE.focus) u.value = Math.min(u.value, p.shield ? 0.2 : 0.1);
  guardMesh.visible = u.value > 0.02;
  guardMesh.position.set(p.x, p.y + (p.slide > 0 ? 0.66 : 0.98), 0);
  guardMesh.scale.set(1, p.slide > 0 ? 0.72 : 1, 1);
  falcon.visible = !!h.falcon;
  if (h.falcon) {
    const menu = state === 'menu',
      tx = menu ? 1.05 : p.x + Math.sin(t * 0.8) * 1.5,
      m = playing && track.motes.find((o) => !o.dead && o.s - G.dist > 1 && o.s - G.dist < 9 && Math.abs(o.x - p.x) > 0.8),
      k = 1 - Math.exp(-6 * dt);
    falcon.position.x += ((m ? m.x : tx) - falcon.position.x) * k;
    falcon.position.y += ((m ? m.y + 0.3 : (menu ? 1.75 : 2.5) + p.y * 0.8 + Math.sin(t * 1.7) * 0.15) - falcon.position.y) * k;
    falcon.position.z += ((m ? G.dist - m.s : menu ? 0.5 : -0.5) - falcon.position.z) * k;
    const f = Math.sin(t * 11) * (0.35 + 0.3 * Math.sin(t * 0.9));
    falcon.userData.wl.rotation.z = -f;
    falcon.userData.wr.rotation.z = f;
    falcon.rotation.z = clamp((tx - falcon.position.x) * -0.3, -0.5, 0.5);
  }
  if (powers.on('fire') && playing && Math.random() < dt * (SAVE.focus ? 12 : 40))
    stage.fx.add(p.x + 0.32, p.y + 0.95, -0.1, rand(-0.3, 0.3), rand(0.5, 1.5), 3, 0.07, 0.4, pick([0xff6a1f, 0xffd27a]), 1, 0.9, 0.3);
}
