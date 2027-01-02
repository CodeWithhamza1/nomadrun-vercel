import * as THREE from 'three';
import { clamp, lerp, seeded, smooth } from '../../core/helpers.js';
import { M4, cone, merge, part } from '../../render/geometry.js';
import { stdMat } from '../../render/shaders.js';
import { Hide, sheetOf } from '../serpent.js';

/* The Abyssal Leviathan: a head like a pike's with the horns of a goat, and a body that is one long muscle with lights along
   its side. Metres; the head looks along +z, its joint with the neck is the origin. */
const BACK = new THREE.Color(0x1f5a5c),
  SIDE = new THREE.Color(0x3c8f86),
  BELLY = new THREE.Color(0xb9d8bc),
  _c = new THREE.Color(),
  _g = new THREE.Color();
const LIGHT = 0x5cffe0;
export const swell = (d, len) =>
  lerp(0.52, 0.94, smooth(clamp(d / 5, 0, 1))) * lerp(1, 0.3, smooth(clamp((d - len * 0.62) / (len * 0.4), 0, 1)));
/* the colour of the hide round the body: u = -1 belly .. 1 back */
const coat = (u, c) => (u < 0 ? c.lerpColors(SIDE, BELLY, smooth(-u * 1.3)) : c.lerpColors(SIDE, BACK, smooth(u * 1.4)));
/* paints a piece by how it faces: dark above, pale below */
const hideOf = (g) => {
  const q = part(g, 0xffffff),
    n = q.attributes.normal,
    c = q.attributes.color;
  for (let i = 0; i < n.count; i++) coat(n.getY(i), _c).toArray(c.array, i * 3);
  return q;
};
/* a fin: bony rays with skin between them */
function fan(n, len, open, seed) {
  const q = seeded(seed),
    a = [],
    tip = Array.from({ length: n }, (_, i) => {
      const t = lerp(-open, open, i / (n - 1)),
        l = len * (0.72 + 0.28 * Math.sin((i / (n - 1)) * Math.PI)) * (0.94 + q() * 0.1);
      return [Math.sin(t) * l, Math.cos(t) * l];
    });
  const pos = [];
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = tip[i],
      [x1, y1] = tip[i + 1];
    /* the skin hangs in between two rays */
    pos.push(0, 0, 0, x0, y0, 0, (x0 + x1) * 0.44, (y0 + y1) * 0.44, 0.05 * len);
    pos.push(0, 0, 0, (x0 + x1) * 0.44, (y0 + y1) * 0.44, 0.05 * len, x1, y1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  a.push(part(g, 0x2f9c8e, null, 0.16));
  for (const [x, y] of tip)
    a.push(part(cone(0.03, 1, 5).translate(0, 0.5, 0), 0xcfe6c8, M4(0, 0, 0, 0, 0, -Math.atan2(x, y), 1, Math.hypot(x, y), 1)));
  return a;
}
let mats = null;
export function leviathan() {
  mats ||= {
    hide: stdMat('s_cobra', { ao: 0, lift: 2.1, glowK: 1.4 }),
    head: stdMat(null, { rough: 0.34, ao: 0, glowK: 1.5, side: THREE.DoubleSide })
  };
  const body = new Hide(84, { girth: swell }),
    col = body.geo.attributes.color,
    glow = body.geo.attributes.aGlow;
  for (let r = 0; r < 84; r++)
    for (let i = 0; i <= 16; i++) {
      const t = (i / 16) * Math.PI * 2,
        u = -Math.cos(t),
        k = r * 17 + i;
      coat(u, _c);
      /* lamps in a row along each flank */
      const lamp = r % 4 === 0 && Math.abs(u - 0.1) < 0.2;
      if (lamp) _c.set(LIGHT);
      else _c.multiplyScalar(r % 8 < 4 ? 1 : 0.86);
      _c.toArray(col.array, k * 3);
      glow.array[k] = lamp ? 0.9 : 0;
    }
  const mesh = new THREE.Mesh(body.geo, mats.hide);
  /* Skull: wide and ridged behind the eyes, a long flat snout that hooks down at the end. t runs from the neck to the nose,
     s from the left lip over the top to the right one */
  const wide = (t) => lerp(0.5, 0.8, smooth(t / 0.28)) * lerp(1, 0.5, smooth((t - 0.34) / 0.34)) * lerp(1, 0.55, smooth((t - 0.9) / 0.1)),
    high = (t) => lerp(0.52, 0.66, smooth(t / 0.3)) * lerp(1, 0.44, smooth((t - 0.4) / 0.3)) * lerp(1, 0.7, smooth((t - 0.92) / 0.08)),
    lip = (t) => 0.02 - 0.1 * smooth((t - 0.86) / 0.14) + 0.05 * Math.sin(t * 9),
    far = (t) => -0.62 + 2.55 * t,
    bump = (v, at, w) => Math.exp(-(((v - at) / w) ** 2)),
    skull = (t, s, k = 1) => {
      const a = lerp(-1.62, 1.62, s),
        m = Math.abs(a),
        /* brow, the hollow the eye lies in, two keels along the snout, nostrils, bones of the cheek */
        r =
          1 +
          0.3 * bump(t, 0.36, 0.09) * bump(m, 0.78, 0.24) -
          0.26 * bump(t, 0.43, 0.05) * bump(m, 1.12, 0.2) +
          0.16 * bump(t, 0.72, 0.2) * bump(m, 0.5, 0.13) +
          0.22 * bump(t, 0.95, 0.03) * bump(m, 0.55, 0.16) +
          0.14 * bump(t, 0.22, 0.1) * bump(m, 1.35, 0.14) +
          0.03 * Math.sin(t * 46) * bump(m, 0, 0.3) * (1 - t);
      return [Math.sin(a) * wide(t) * r * k, lip(t) + Math.max(0, Math.cos(a) + 0.03) * high(t) * r * k, far(t)];
    };
  const top = sheetOf(
      54,
      40,
      (t, s) => skull(Math.min(1, t), s),
      (C, t, s) => {
        const m = Math.abs(lerp(-1.62, 1.62, s)),
          ridge = bump(m, 0.5, 0.16) * smooth((t - 0.3) / 0.2);
        coat(Math.cos(m) * 1.1 - 0.15, C);
        C.multiplyScalar(0.72 + 0.34 * Math.abs(Math.sin(t * 27 + m * 2)) - 0.3 * bump(t, 0.43, 0.06) * bump(m, 1.1, 0.22) + 0.35 * ridge);
        /* lamps along the lip */
        const lamp = bump(m, 1.4, 0.07) * Math.max(0, Math.sin(t * 40)) ** 6 * (t > 0.3 ? 1 : 0);
        C.lerp(_g.set(LIGHT), lamp);
        return lamp * 1.1;
      },
      false
    ),
    roof = sheetOf(
      20,
      12,
      (t, s) => {
        const u = s * 2 - 1;
        return [u * wide(t) * 0.97, lip(t) + 0.12 * (1 - u * u) * (1 - t * 0.5), far(t) * 0.995];
      },
      (C, t, s) => void C.set(0x8c3646).multiplyScalar(lerp(0.25, 1, t) * (0.7 + 0.4 * Math.abs(Math.cos(s * 16)))),
      true
    ),
    /* the lower jaw, a little longer than the upper */
    chin = sheetOf(
      40,
      26,
      (t, s) => {
        const a = lerp(-1.6, 1.6, s);
        return [
          Math.sin(a) * wide(t) * 0.93 * (1 + 0.1 * bump(t, 0.96, 0.05)),
          -Math.max(0, Math.cos(a) + 0.03) * high(t) * 0.62 * (1 + 0.5 * bump(t, 0.95, 0.06)),
          far(t) * 1.03
        ];
      },
      (C, t, s) => {
        coat(-Math.cos(lerp(-1.6, 1.6, s)) * 0.9 + 0.1, C);
        C.multiplyScalar(0.7 + 0.25 * Math.abs(Math.sin(t * 24)));
      },
      true
    ),
    floor = sheetOf(
      16,
      10,
      (t, s) => {
        const u = s * 2 - 1;
        return [u * wide(t) * 0.9, 0.01 - 0.1 * (1 - u * u), far(t) * 1.01];
      },
      (C, t) => void C.set(0xa04452).multiplyScalar(lerp(0.2, 1, t)),
      false
    );
  /* long thin teeth that do not fit together, as deep-sea fish have them */
  const q = seeded(514),
    teeth = (up) =>
      Array.from({ length: 22 }, (_, i) => {
        const s = i % 2 ? 1 : -1,
          t = lerp(0.42, 0.985, (Math.floor(i / 2) + q() * 0.5) / 11),
          l = (0.1 + q() * 0.16) * (t > 0.8 ? 1.5 : 1),
          z = far(t) * (up ? 1 : 1.03);
        return part(
          cone(0.024 + l * 0.05, l, 6).translate(0, l / 2, 0),
          0xe6e0c4,
          M4(
            s * wide(t) * (up ? 0.93 : 0.86),
            up ? lip(t) + 0.01 : -0.01,
            z,
            (up ? Math.PI : 0) + (q() - 0.5) * 0.3,
            0,
            s * (up ? -0.1 : 0.16)
          ),
          0.05
        );
      });
  const upper = merge([
    ...teeth(true),
    /* the throat: dark, and closed towards the neck */
    part(new THREE.SphereGeometry(0.5, 18, 12), 0x1c0608, M4(0, 0.1, -0.44, 0, 0, 0, 1.05, 0.95, 0.62)),
    ...[-1, 1].flatMap((s) => [
      /* an eye as large as a plate, with a slit, under a heavy lid */
      part(new THREE.SphereGeometry(0.15, 18, 12), 0x2fe6b4, M4(s * 0.55, 0.3, 0.46, 0, 0, 0, 0.72, 1, 1.05), 0.7),
      part(new THREE.SphereGeometry(0.1, 10, 8), 0x02100c, M4(s * 0.625, 0.31, 0.5, 0, s * 0.3, 0, 0.45, 1.15, 0.28)),
      hideOf(new THREE.SphereGeometry(0.2, 14, 8).applyMatrix4(M4(s * 0.55, 0.43, 0.4, 0.25, s * 0.25, s * -0.55, 1, 0.42, 1.7))),
      /* horns: five rings, each narrower, swept back and out */
      ...Array.from({ length: 7 }, (_, i) => {
        const u = i / 6,
          a = -0.9 - u * 0.95;
        return part(
          new THREE.CylinderGeometry(0.135 - u * 0.11, 0.15 - u * 0.11, 0.3, 10),
          _g
            .set(0x2c3a34)
            .lerp(new THREE.Color(0xd8d2a8), u * u)
            .getHex(),
          M4(s * (0.36 + u * 0.42), 0.55 + 0.62 * Math.sin(u * 1.5), -0.16 - u * 1.35, a, 0, s * -0.26),
          0
        );
      }),
      /* the frill stands up behind the jaw when it is angry */
      ...fan(9, 1.15, 1, 31 + s).map((g) => g.applyMatrix4(M4(s * 0.62, 0.08, -0.42, 0.3, s * -0.75, s * -1.3)))
    ]),
    ...fan(6, 0.85, 0.5, 40).map((g) => g.applyMatrix4(M4(0, 0.6, -0.3, -0.9, Math.PI / 2, 0)))
  ]);
  const under = merge([
    ...teeth(false),
    /* a beard of feelers */
    ...Array.from({ length: 7 }, (_, i) =>
      part(
        cone(0.03, 0.35 + q() * 0.4, 5),
        0x58c0a8,
        M4((i - 3) * 0.1, -0.34, 1.55 - Math.abs(i - 3) * 0.2, Math.PI + 0.35, 0, (q() - 0.5) * 0.4),
        0.25
      )
    )
  ]);
  const head = new THREE.Group(),
    jaw = new THREE.Group(),
    add = (g, to) => {
      const o = new THREE.Mesh(g, mats.head);
      o.castShadow = true;
      o.frustumCulled = false;
      to.add(o);
      return o;
    };
  add(upper, head);
  add(top, head).material = mats.hide;
  add(roof, head);
  add(under, jaw);
  add(chin, jaw).material = mats.hide;
  add(floor, jaw);
  jaw.position.set(0, -0.06, 0);
  head.add(jaw);
  head.rotation.order = 'YXZ';
  /* fins along the back: one geometry, set down where the line of the body runs */
  const fins = new THREE.InstancedMesh(merge(fan(5, 0.9, 0.62, 77).map((g) => g.applyMatrix4(M4(0, 0, 0, 0, Math.PI / 2)))), mats.head, 15);
  for (const o of [mesh, fins]) {
    o.frustumCulled = false;
    o.castShadow = true;
  }
  const _m = new THREE.Matrix4(),
    _x = new THREE.Vector3(),
    _y = new THREE.Vector3(),
    _z = new THREE.Vector3();
  return {
    body,
    mesh,
    head,
    jaw,
    fins,
    hide: mats.hide,
    /* puts the fins where the body has just been laid */
    dress(t) {
      const L = body.L,
        D = body.D;
      for (let i = 0; i < 15; i++) {
        const k = 12 + i * 9,
          a = k * 6,
          b = (k - 2) * 6;
        _z.set(L[a] - L[b], L[a + 1] - L[b + 1], L[a + 2] - L[b + 2]).normalize();
        _y.set(L[a + 3], L[a + 4], L[a + 5]);
        _y.addScaledVector(_z, -_y.dot(_z)).normalize();
        _x.crossVectors(_y, _z);
        const s = (0.75 + 0.35 * Math.sin(i * 1.7)) * (1 - i * 0.03);
        _m.makeBasis(_x, _y, _z);
        _m.scale(_z.set(s, s * (1 + 0.08 * Math.sin(t * 3 + i)), s));
        const r = swell(D[k], body.length) * 0.9;
        _m.setPosition(L[a] + _y.x * r, L[a + 1] + _y.y * r, L[a + 2] + _y.z * r);
        fins.setMatrixAt(i, _m);
      }
      fins.instanceMatrix.needsUpdate = true;
    }
  };
}
