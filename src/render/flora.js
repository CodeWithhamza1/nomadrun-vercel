import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import file from '../assets/gfx/flora.webp?url';
import { clamp, lerp, seeded } from '../core/helpers.js';
import { M4 } from './geometry.js';
import { patch } from './shaders.js';
import { stage } from './stage.js';
import { TEX, canvasOf } from './textures.js';

/* Plants are drawn on cards cut from one picture, put together from photographs of real plants (src/assets/gfx/SOURCES.md):

     bough of fir | spray of leaves   | palm leaf
     -------------+-------------------| flower | vine | tall
     grass        | fern | bark       |        |      | grass
                                      | half a crown of fir, lying down

   The colours in it are relative: each plant is tinted by its own vertex colours. If the file does not arrive, the left half is
   painted instead and the plants of the right half borrow from it */
const S = 1024,
  C = S / 2;
export const UV = {
  needle: [0.002, 0.504, 0.248, 0.996],
  leaf: [0.252, 0.504, 0.498, 0.996],
  grass: [0.002, 0.004, 0.248, 0.496],
  fern: [0.252, 0.004, 0.373, 0.496],
  bark: [0.378, 0.004, 0.498, 0.496],
  palm: [0.501, 0.752, 0.999, 0.998],
  flower: [0.502, 0.504, 0.623, 0.746],
  vine: [0.627, 0.254, 0.748, 0.748],
  reed: [0.752, 0.254, 0.998, 0.748],
  crown: [0.501, 0.004, 0.999, 0.246]
};
let photo = null;
export async function loadFlora() {
  try {
    const r = await fetch(file, { priority: 'high' });
    if (!r.ok) return;
    const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' };
    photo = await createImageBitmap(
      await r.blob(),
      (navigator.deviceMemory || 4) <= 2 ? { ...o, resizeWidth: 1024, resizeHeight: 512, resizeQuality: 'medium' } : o
    );
  } catch (e) {
    /* painted, then */
  }
}
let atlas = null;
function paint() {
  const c = canvasOf(S),
    g = c.getContext('2d'),
    q = seeded(91);
  g.lineCap = 'round';
  const grey = (v, a = 1, w = 0) => `rgba(${clamp(v + w * 14, 0, 255) | 0},${v | 0},${clamp(v - w * 18, 0, 255) | 0},${a})`;
  /* a cedar bough: a twig with side shoots, all furred with needles */
  {
    const shoot = (x, y, a, len, w, depth) => {
      const n = Math.round(len / 3.2);
      let px = x,
        py = y;
      for (let i = 0; i < n; i++) {
        const u = i / n,
          A = a + (depth ? 0.16 * u : 0.05 * Math.sin(u * 5)),
          nx = px + Math.cos(A) * 3.2,
          ny = py + Math.sin(A) * 3.2;
        g.strokeStyle = grey(84, 1, 1);
        g.lineWidth = w * (1 - u * 0.7);
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(nx, ny);
        g.stroke();
        for (const s of [-1, 1])
          for (let k = 0; k < 2; k++) {
            const L = (12 + q() * 11) * (1 - u * 0.45),
              B = A + s * (0.6 + q() * 0.6);
            g.strokeStyle = grey(118 + q() * 118 + u * 20);
            g.lineWidth = 1.6 + q() * 1.1;
            g.beginPath();
            g.moveTo(px, py);
            g.lineTo(px + Math.cos(B) * L, py + Math.sin(B) * L);
            g.stroke();
          }
        if (!depth && i % 11 === 5 && u < 0.93)
          for (const s of [-1, 1]) shoot(px, py, A + s * (0.8 + q() * 0.2), (C * 0.43 - 16) * (1 - u * 0.75) * (0.8 + q() * 0.3), 3, 1);
        px = nx;
        py = ny;
      }
    };
    shoot(6, C / 2, 0, C - 36, 7, 0);
  }
  /* a spray of leaves, darker at the back */
  for (let k = 0; k < 230; k++) {
    const t = q() * 6.283,
      r = Math.pow(q(), 0.55) * (C * 0.46) * (0.78 + 0.22 * Math.sin(t * 5 + 1)),
      x = C + C / 2 + Math.cos(t) * r,
      y = C / 2 + Math.sin(t) * r,
      z = k / 230,
      l = 13 + q() * 11;
    g.save();
    g.translate(x, y);
    g.rotate(q() * 6.283);
    const v = 78 + z * 118 + q() * 44;
    g.fillStyle = grey(v);
    g.beginPath();
    g.moveTo(-l, 0);
    g.quadraticCurveTo(-l * 0.2, -l * 0.66, l, 0);
    g.quadraticCurveTo(-l * 0.2, l * 0.66, -l, 0);
    g.fill();
    g.strokeStyle = grey(v * 0.72);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-l, 0);
    g.lineTo(l * 0.8, 0);
    g.stroke();
    g.restore();
  }
  /* grass: blades fanning out of one root */
  for (let i = 0; i < 64; i++) {
    const e = (q() + q() + q()) / 1.5 - 1,
      x = C / 2 + e * C * 0.24,
      lean = e * C * 0.2 + (q() - 0.5) * 90,
      h = C * (0.95 - Math.abs(e) * 0.45) * (0.55 + q() * 0.43),
      w = 4.5 + q() * 4,
      v = 110 + q() * 120,
      k = g.createLinearGradient(0, S, 0, S - h);
    k.addColorStop(0, grey(v * 0.62));
    k.addColorStop(1, grey(v));
    g.fillStyle = k;
    const tx = clamp(x + lean, 6, C - 6);
    g.beginPath();
    g.moveTo(x - w, S);
    g.quadraticCurveTo(x - w * 0.5 + lean * 0.2, S - h * 0.6, tx, S - h);
    g.quadraticCurveTo(x + w * 0.7 + lean * 0.25, S - h * 0.55, x + w, S);
    g.fill();
  }
  /* one fern frond, tip up */
  for (let i = 0; i < 30; i++) {
    const u = i / 30,
      y = S - 8 - u * (C - 26),
      x = C + C * 0.25,
      l = C * 0.235 * Math.sin(Math.min(1, u * 1.15 + 0.16) * Math.PI) + 3;
    for (const s of [-1, 1]) {
      g.fillStyle = grey(120 + q() * 80 + u * 30);
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + s * l * 0.5, y - 15, x + s * l, y - 14 - l * 0.16);
      g.quadraticCurveTo(x + s * l * 0.5, y + 1, x, y + 5);
      g.fill();
    }
  }
  g.strokeStyle = grey(130, 1, 1);
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(C * 1.25, S);
  g.lineTo(C * 1.25, C + 22);
  g.stroke();
  /* turn the picture into plain bytes, filling the gaps with the average so no dark rim creeps in at a distance */
  const im = g.getImageData(0, 0, S, S),
    d = im.data,
    out = new Uint8Array(S * S * 4);
  for (let cy = 0; cy < 2; cy++)
    for (let cx = 0; cx < 2; cx++) {
      const a = [0, 0, 0];
      let n = 0;
      for (let y = 0; y < C; y += 2)
        for (let x = 0; x < C; x += 2) {
          const i = ((cy * C + y) * S + cx * C + x) * 4;
          if (d[i + 3] > 200) {
            a[0] += d[i];
            a[1] += d[i + 1];
            a[2] += d[i + 2];
            n++;
          }
        }
      for (let y = 0; y < C; y++)
        for (let x = 0; x < C; x++) {
          const i = ((cy * C + y) * S + cx * C + x) * 4,
            /* textures start at the bottom row */
            o = ((S - 1 - cy * C - y) * S + cx * C + x) * 4,
            solid = d[i + 3] > 24;
          for (let k = 0; k < 3; k++) out[o + k] = solid ? d[i + k] : a[k] / n;
          out[o + 3] = d[i + 3];
        }
    }
  /* bark, borrowed from the bark texture and greyed */
  const bark = TEX.bark.map.image,
    n = bark.width;
  for (let y = 0; y < C; y++)
    for (let x = 0; x < C / 2; x++) {
      const i = ((y % n) * n + (x % n)) * 4,
        v = Math.pow(bark.data[i] / 255, 1.5) * 235,
        o = (y * S + C + C / 2 + x) * 4;
      out[o] = v;
      out[o + 1] = v * 0.96;
      out[o + 2] = v * 0.9;
      out[o + 3] = 255;
    }
  /* the painted half, and beside it the same again for what was never painted */
  const wide = new Uint8Array(S * S * 8),
    from = (x, y) => {
      /* right half: palm = bough lying down, flower and vine = leaves, tall grass = grass */
      if (y >= S * 0.75) return [x >> 1, C + (((y - S * 0.75) * 2) | 0)];
      if (x >= C) return [x - C, Math.max(0, Math.min(C - 1, y - S * 0.25))];
      return [C + (x % C), C + (y % C)];
    };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4,
        o = (y * S * 2 + x) * 4,
        [fx, fy] = from(x, y),
        j = (fy * S + fx) * 4;
      for (let k = 0; k < 4; k++) {
        wide[o + k] = out[i + k];
        wide[o + S * 4 + k] = out[j + k];
      }
    }
  return finish(new THREE.DataTexture(wide, S * 2, S));
}
function finish(t) {
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = stage.maxAniso;
  t.needsUpdate = true;
  return t;
}
export function floraTexture() {
  if (!atlas && photo) {
    atlas = new THREE.Texture(photo);
    atlas.flipY = false;
    atlas.premultiplyAlpha = false;
    finish(atlas);
  }
  return atlas || (atlas = paint());
}

/* ---- building plants ---- */
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  col = (c) => new THREE.Color(c);
export class Plant {
  constructor(seed) {
    this.q = seeded(seed * 7919 + 11);
    this.P = [];
    this.N = [];
    this.T = [];
    this.K = [];
  }
  vert(p, n, u, v, c, k) {
    this.P.push(p.x, p.y, p.z);
    this.N.push(n.x, n.y, n.z);
    this.T.push(u, v);
    this.K.push(c.r * k, c.g * k, c.b * k);
  }
  /* four corners, bottom edge first; c0 colours the bottom, c1 the top. Normals point away from `heart`, so a card
     cloud is lit like the round crown it stands for */
  quad(p, uv, c0, c1, heart, up = 0.35) {
    const U = [uv[0], uv[2], uv[2], uv[0]],
      V = [uv[1], uv[1], uv[3], uv[3]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      _a.copy(p[i]).sub(heart);
      _a.normalize();
      _a.y += up;
      this.vert(p[i], _a.normalize(), U[i], V[i], i < 2 ? c0 : c1, 1);
    }
    return this;
  }
  /* a card centred on c, facing any way */
  leaf(c, size, uv, c0, c1, heart, e = new THREE.Euler(this.q() * 6, this.q() * 6, this.q() * 6)) {
    const p = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ].map((v) => new THREE.Vector3((v[0] * size) / 2, (v[1] * size) / 2, 0).applyEuler(e).add(c));
    return this.quad(p, uv, c0, c1, heart);
  }
  /* a limb from a to b */
  limb(a, b, r0, r1, colour, seg = 6, k0 = 0.75) {
    const d = _b.copy(b).sub(a).normalize().clone(),
      x = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(),
      y = d.clone().cross(x),
      L = a.distanceTo(b),
      c = col(colour),
      W = UV.bark[2] - UV.bark[0],
      vh = Math.min(1, L / 9) * (UV.bark[3] - UV.bark[1]);
    const at = (i, e) => {
      const t = (i / seg) * 6.283,
        n = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t));
      return [n, (e ? b : a).clone().addScaledVector(n, e ? r1 : r0), UV.bark[0] + (W * i) / seg, UV.bark[1] + (e ? vh : 0), e];
    };
    for (let i = 0; i < seg; i++)
      for (const [j, e] of [
        [i, 0],
        [i + 1, 0],
        [i + 1, 1],
        [i, 0],
        [i + 1, 1],
        [i, 1]
      ]) {
        const [n, p, u, v] = at(j, e);
        this.vert(p, n, u, v, c, e ? 1 : k0);
      }
    return this;
  }
  build(m) {
    const g = new THREE.BufferGeometry(),
      n = this.P.length / 3;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.P), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.N), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.T), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.K), 3));
    g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n), 1));
    if (m) g.applyMatrix4(m);
    return g;
  }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* deodar and pine: a straight stem with tiers of drooping boughs */
export function conifer(seed, h, r, o = {}) {
  const P = new Plant(seed),
    q = P.q,
    a = col(o.dark || 0x14331f),
    b = col(o.light || 0x4c7a44),
    snow = col(0xf0f6fc).multiplyScalar(1.75),
    tiers = (o.tiers || 13) + 2,
    base = o.base === undefined ? 0.14 : o.base;
  P.limb(V(0, -0.8, 0), V(0, h * 0.5, 0), h * 0.026 * (o.thick || 1), h * 0.017, o.bark || 0x6b5240, 7);
  P.limb(V(0, h * 0.5, 0), V(0, h * 0.97, 0), h * 0.017, h * 0.004, o.bark || 0x6b5240, 5, 1);
  for (let t = 0; t < tiers; t++) {
    const u = t / (tiers - 1),
      y = h * lerp(base, 0.95, Math.pow(u, 0.92)),
      L = r * (1 - Math.pow(u, 1.25)) * (0.86 + q() * 0.28) + r * 0.1,
      n = photo ? (u > 0.8 ? 4 : 6) : u > 0.8 ? 5 : 8,
      off = q() * 6;
    for (let i = 0; i < n; i++) {
      const A = off + (i / n) * 6.283 + (q() - 0.5) * 0.3,
        l = L * (photo ? 0.74 : 0.82) * (1 + q() * 0.4),
        w = l * 0.36,
        dir = V(Math.cos(A), 0, Math.sin(A)),
        side = V(-dir.z, (i % 2 ? 1 : -1) * 0.55, dir.x).normalize(),
        lift = l * (o.lift === undefined ? 0.1 : o.lift),
        droop = l * (0.3 + 0.2 * (1 - u)),
        p0 = V(0, y, 0),
        p1 = dir
          .clone()
          .multiplyScalar(l * 0.55)
          .add(V(0, y + lift - droop * 0.25, 0)),
        p2 = dir
          .clone()
          .multiplyScalar(l)
          .add(V(0, y + lift * 0.4 - droop, 0)),
        heart = V(0, y - h * 0.09, 0),
        k = 0.62 + 0.38 * u + (q() - 0.5) * 0.16,
        s = o.snow ? (0.45 + q() * 0.5) * o.snow : 0,
        c0 = a
          .clone()
          .lerp(snow, s * 0.55)
          .multiplyScalar(k),
        c1 = b.clone().lerp(snow, s).multiplyScalar(k),
        M = (UV.needle[0] + UV.needle[2]) / 2 + 0.02;
      const e = (p, f) => [p.clone().addScaledVector(side, -w * f), p.clone().addScaledVector(side, w * f)],
        E0 = e(p0, 1),
        E1 = e(p1, 1),
        E2 = e(p2, 1),
        uv = UV.needle,
        put = (A0, A1, u0, u1, k0, k1) => {
          const pp = [A0[0], A1[0], A1[1], A0[1]],
            uu = [u0, u1, u1, u0],
            vv = [uv[1], uv[1], uv[3], uv[3]],
            cc = [k0, k1, k1, k0];
          for (const j of [0, 1, 2, 0, 2, 3]) {
            const nn = pp[j].clone().sub(heart).normalize();
            nn.y += 0.45;
            P.vert(pp[j], nn.normalize(), uu[j], vv[j], cc[j], 1);
          }
        };
      put(E0, E1, uv[0], M, c0, c0.clone().lerp(c1, 0.55));
      put(E1, E2, M, uv[2], c0.clone().lerp(c1, 0.55), c1);
    }
  }
  /* the body of the crown: halves of a photographed one, standing round the stem like the leaves of an open book */
  if (photo) {
    const low = base - 0.07;
    for (let i = 0; i < 9; i++) {
      const A = (i / 9) * 6.283 + (q() - 0.5) * 0.4,
        R = r * (0.86 + q() * 0.26),
        y0 = h * (low + (q() - 0.5) * 0.05),
        y1 = h * (0.99 + q() * 0.03),
        X = Math.cos(A) * R,
        Z = Math.sin(A) * R,
        tw = (q() - 0.5) * 0.5,
        X1 = Math.cos(A + tw) * R,
        Z1 = Math.sin(A + tw) * R,
        s = o.snow || 0,
        p = [V(0, y0, 0), V(0, y1, 0), V(X1, y1, Z1), V(X, y0, Z)];
      P.quad(
        p,
        UV.crown,
        a
          .clone()
          .lerp(b, 0.25)
          .lerp(snow, s * 0.3),
        a
          .clone()
          .lerp(b, 0.9)
          .lerp(snow, s * 0.9),
        V(0, h * (base * 0.6 + 0.2), 0),
        0.3
      );
    }
  }
  /* the leader: two slim cards, tip up */
  const lead = [UV.needle[0], UV.needle[1] + 0.13, UV.needle[2], UV.needle[3] - 0.13];
  for (const t of photo ? [] : [0, Math.PI / 2]) {
    const x = Math.cos(t) * h * 0.017,
      z = Math.sin(t) * h * 0.017,
      p = [V(x, h * 0.91, z), V(x * 0.3, h * 1.02, z * 0.3), V(-x * 0.3, h * 1.02, -z * 0.3), V(-x, h * 0.91, -z)];
    P.quad(p, lead, a, b, V(0, h * 0.8, 0));
  }
  return P.build();
}
/* chinar, walnut, birch: a forked trunk carrying clouds of leaves */
export function broadleaf(seed, h, r, o = {}) {
  const P = new Plant(seed),
    q = P.q,
    a = col(o.dark || 0x2f4a1c),
    b = col(o.light || 0x86a83e),
    bark = o.bark || 0x7d6a55,
    f = o.fork || 0.42,
    top = V((q() - 0.5) * h * 0.05, h * f, (q() - 0.5) * h * 0.05),
    n = o.n || 34,
    sz = r * (o.leaf || 0.95),
    heart = V(0, h * (f + 0.22), 0),
    ry = h * (1 - f) * 0.5;
  P.limb(V(0, -0.8, 0), top, h * 0.036 * (o.thick || 1), h * 0.024 * (o.thick || 1), bark, 7);
  for (let i = 0; i < 5; i++) {
    const A = (i / 5) * 6.283 + q(),
      e = V(Math.cos(A) * r * 0.62, h * (f + 0.2 + q() * 0.22), Math.sin(A) * r * 0.62);
    P.limb(top, e, h * 0.017 * (o.thick || 1), h * 0.005, bark, 5, 1);
  }
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n,
      k = Math.sqrt(1 - y * y),
      A = i * 2.39996 + q() * 0.5,
      d = 0.62 + q() * 0.46,
      c = V(Math.cos(A) * k * r * d, heart.y + 0.06 * h + y * ry * d, Math.sin(A) * k * r * d),
      t = clamp(0.5 + y * 0.42 + (q() - 0.5) * 0.4, 0, 1),
      hue = o.mix ? col(o.mix[Math.floor(q() * o.mix.length)]) : b;
    const c1 = a.clone().lerp(hue, t),
      c0 = c1.clone().multiplyScalar(0.62);
    P.leaf(c, sz * (0.7 + q() * 0.55), UV.leaf, c0, c1, heart);
    P.leaf(c, sz * (0.7 + q() * 0.55), UV.leaf, c0, c1, heart);
  }
  return P.build();
}
/* bushes and heather */
export function bush(seed, r, o = {}) {
  const P = new Plant(seed),
    q = P.q,
    a = col(o.dark || 0x26401c),
    b = col(o.light || 0x6f9440);
  for (let i = 0; i < (o.n || 11); i++) {
    const A = i * 2.4,
      d = Math.sqrt(q()) * r * 0.7,
      c = V(Math.cos(A) * d, r * (0.28 + q() * 0.42), Math.sin(A) * d),
      hue = o.mix && q() < 0.45 ? col(o.mix[Math.floor(q() * o.mix.length)]) : b;
    P.leaf(c, r * (0.85 + q() * 0.5), UV.leaf, a, hue, V(0, 0, 0));
  }
  return P.build();
}
/* a clump: crossed cards standing on the ground, root to tip shaded */
export function clump(seed, h, w, kind, c0, c1, o = {}) {
  const P = new Plant(seed),
    q = P.q,
    A = col(c0),
    n = o.n || 3;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 3.1416 * (kind === 'fern' ? 2 : 1) + q() * 0.4,
      H = h * (0.8 + q() * 0.4),
      B = col(Array.isArray(c1) ? c1[i % c1.length] : c1),
      ox = (q() - 0.5) * w * (o.spread || 0.5),
      oz = (q() - 0.5) * w * (o.spread || 0.5),
      dx = (Math.cos(t) * w) / 2,
      dz = (Math.sin(t) * w) / 2,
      lean = kind === 'fern' ? h * 0.75 : h * 0.12 * (q() - 0.5),
      lx = -Math.sin(t) * lean,
      lz = Math.cos(t) * lean;
    const p = [V(ox - dx, -0.05, oz - dz), V(ox + dx, -0.05, oz + dz), V(ox + dx + lx, H, oz + dz + lz), V(ox - dx + lx, H, oz - dz + lz)];
    const s = P.N.length;
    P.quad(p, UV[kind], A, B, V(0, -h, 0), 1.4);
    /* grass takes the light of the ground it stands on */
    for (let k = s; k < P.N.length; k += 3) {
      P.N[k] *= 0.4;
      P.N[k + 2] *= 0.4;
    }
  }
  return P.build();
}
/* flower heads on stems, scattered over a square metre or two */
export function flowers(seed, h, cols, n = 9, R = 0.9) {
  const P = new Plant(seed),
    q = P.q,
    up = V(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const x = (q() - 0.5) * 2 * R,
      z = (q() - 0.5) * 2 * R,
      H = h * (0.6 + q() * 0.6),
      c = col(cols[i % cols.length]),
      s = 0.045 + q() * 0.05,
      g = col(0x4f7a34);
    P.limb(V(x, 0, z), V(x, H, z), 0.008, 0.006, 0x5f8a3e, 3, 1);
    /* each blossom looks up and a little to one side */
    const t = q() * 6.283,
      e = new THREE.Euler(-1.1 + (q() - 0.5) * 0.9, t, 0, 'YXZ');
    P.leaf(V(x, H, z), s * 2.6, UV.flower, c, c, V(x, H - 1, z), e);
    if (i % 2) P.leaf(V(x, H * 0.4, z), s * 3.4, UV.leaf, g, g, V(x, 0, z), new THREE.Euler(-0.9, t + 1.4, 0, 'YXZ'));
  }
  return P.build();
}
/* a coconut palm: a leaning, tapering stem and a crown of long feathered leaves that bend under their own weight */
export function palmTree(seed, h, lean, o = {}) {
  const P = new Plant(seed),
    q = P.q,
    at = (t) => V(lean * t * t, h * t, 0.12 * Math.sin(t * 3)),
    a = col(o.dark || 0x3f5a26),
    b = col(o.light || 0x93ac52),
    N = 6;
  P.limb(V(-0.05, -0.8, 0), at(1 / N), h * 0.034, h * 0.024, 0xa08a6c, 7);
  for (let i = 1; i < N; i++)
    P.limb(at(i / N), at((i + 1) / N), h * lerp(0.024, 0.017, i / N), h * lerp(0.023, 0.016, i / N), 0xb09a7a, 6, 0.96);
  const top = at(1),
    n = o.n || 15,
    U0 = UV.palm;
  for (let i = 0; i < n; i++) {
    const A = i * 2.39996 + q() * 0.4,
      rise = lerp(1.25, -0.55, i / (n - 1)), // young leaves stand, old ones hang
      L = h * (0.36 + q() * 0.08),
      w = L * 0.15,
      d = V(Math.cos(A), 0, Math.sin(A)),
      side = V(-d.z, 0, d.x),
      heart = top.clone().add(V(0, -h * 0.12, 0)),
      K = 4,
      dry = i > n - 4 ? 0.7 : 0,
      c0 = a.clone().lerp(col(0x8a6a3a), dry),
      c1 = b
        .clone()
        .lerp(col(0xa8854a), dry)
        .multiplyScalar(0.8 + q() * 0.35);
    let p = top.clone(),
      t = rise;
    const R = [];
    for (let k = 0; k <= K; k++) {
      R.push([
        p
          .clone()
          .addScaledVector(side, -w)
          .add(V(0, -w * 0.25, 0)),
        p
          .clone()
          .addScaledVector(side, w)
          .add(V(0, -w * 0.25, 0))
      ]);
      p = p
        .clone()
        .addScaledVector(d, (Math.cos(t) * L) / K)
        .add(V(0, (Math.sin(t) * L) / K, 0));
      t -= 0.42 + 0.12 * k;
    }
    for (let k = 0; k < K; k++) {
      const u0 = lerp(U0[0], U0[2], k / K),
        u1 = lerp(U0[0], U0[2], (k + 1) / K),
        pp = [R[k][0], R[k + 1][0], R[k + 1][1], R[k][1]],
        uu = [u0, u1, u1, u0],
        vv = [U0[1], U0[1], U0[3], U0[3]],
        cc = [c0.clone().lerp(c1, k / K), c0.clone().lerp(c1, (k + 1) / K)];
      for (const j of [0, 1, 2, 0, 2, 3]) {
        _a.copy(pp[j]).sub(heart).normalize();
        _a.y += 0.5;
        P.vert(pp[j], _a.normalize(), uu[j], vv[j], cc[j === 1 || j === 2 ? 1 : 0], 1);
      }
    }
  }
  return P.build();
}
/* what grows at the edge of the trail in the first eight lands */
export function verge(b) {
  const sum = (a) => mergeGeometries(a);
  if (b === 0)
    return sum([
      clump(60, 0.62, 0.8, 'reed', 0x6a5228, [0xc8a45c, 0xb08a48, 0xd8bc78], { n: 3, spread: 0.7 }),
      clump(61, 0.32, 0.6, 'grass', 0x5c4826, [0xb89858, 0x9c8044], { n: 2, spread: 1.1 })
    ]);
  if (b === 1)
    return sum([
      clump(62, 0.62, 0.44, 'fern', 0x101f1c, [0x2f5f4c, 0x3a6a4a, 0x274f48], { n: 7, spread: 0.4 }),
      clump(63, 0.36, 0.7, 'grass', 0x14221e, [0x35544a, 0x2c4a48], { n: 2, spread: 1.2 })
    ]);
  if (b === 3) return clump(64, 0.4, 0.6, 'reed', 0x17110f, [0x43342c, 0x5a4234], { n: 2, spread: 0.9 });
  if (b === 4)
    return sum([
      clump(65, 0.62, 0.85, 'grass', 0x33451c, [0x7d9444, 0x95a85a, 0x6b8438], { n: 3, spread: 0.8 }),
      flowers(66, 0.55, [0xf4f0e8, 0xe08ab0, 0xc86ad0, 0xf0d060], 5, 0.5)
    ]);
  return clump(67, 0.5, 0.8, 'reed', 0x23251f, [0x6b6f58, 0x7f8068], { n: 3, spread: 0.8 });
}
/* a tree the winter has stripped */
export function bareTree(seed, h, colour = 0x6a5a4c, snow = 0) {
  const P = new Plant(seed),
    q = P.q;
  const grow = (a, d, L, r, k) => {
    const b = a.clone().addScaledVector(d, L);
    P.limb(a, b, r, r * 0.62, snow && k ? 0xc9d6e2 : colour, k > 1 ? 4 : 6, 0.85);
    if (k < 3)
      for (let i = 0; i < (k ? 3 : 4); i++)
        grow(
          a.clone().lerp(b, 0.55 + q() * 0.45),
          d
            .clone()
            .add(V((q() - 0.5) * 1.7, q() * 0.35, (q() - 0.5) * 1.7))
            .normalize(),
          L * (0.5 + q() * 0.22),
          r * 0.5,
          k + 1
        );
  };
  grow(V(0, -0.6, 0), V((q() - 0.5) * 0.2, 1, (q() - 0.5) * 0.2).normalize(), h * 0.45, h * 0.028, 0);
  return P.build();
}

/* ---- materials ---- */
/* wind arrives in waves that travel across the land; close to the runner everything leans out of his way */
const SWAY = (k, stiff) => `
{ vec3 at=vec3(instanceMatrix[3].x,0.0,-instanceMatrix[3].z); float hk=length(instanceMatrix[1].xyz);
  float w=sin(uTime*1.15+at.x*0.09-at.z*0.07)*0.6+0.4*sin(uTime*2.7+at.x*0.4+at.z*0.31);
  float b=${stiff ? 'pow(max(position.y,0.0)*0.1,1.6)' : 'position.y*position.y'}*${k}*(0.55+uWind*0.55);
  vec2 off=vec2(w+0.35,w*0.5)*b;
  ${stiff ? 'off+=vec2(sin(uTime*3.1+position.y*1.7+at.x),cos(uTime*2.6+position.x*1.3+at.z))*0.035*smoothstep(0.4,3.0,length(position.xz));' : 'vec2 dv=at.xz-uFoot.xy; float dl=length(dv*vec2(1.0,0.55)); off+=dv/max(dl,0.3)*smoothstep(4.2,0.6,dl)*uFoot.z*0.55*max(position.y,0.0)*vec2(1.0,-1.0);'}
  transformed.xz+=off/max(hk,0.2); transformed.y-=dot(off,off)*0.35; }`;
/* a bough that comes between the camera and the runner gives way: he always sees the road */
const CLEAR =
  'float nr=length(vViewPosition); if(nr<8.5&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))>smoothstep(4.0,8.5,nr)) discard; ';
export function floraMat(o = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: o.map || floraTexture(),
    vertexColors: true,
    roughness: 0.86,
    metalness: 0,
    side: THREE.DoubleSide,
    alphaTest: 0.42,
    color: o.tint || 0xffffff
  });
  patch(m, { far: o.far, ao: 0, plain: true, sway: o.sway === 0 ? '' : SWAY(o.sway || '0.3', o.stiff) });
  const inner = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    inner(s);
    s.vertexShader = s.vertexShader
      .replace('uniform float uTime;', 'uniform float uTime,uWind; uniform vec4 uFoot; varying float vTone;')
      .replace(
        'vec3 transformed=position;',
        'vec3 transformed=position; { vec2 hp=fract(instanceMatrix[3].xz*vec2(0.137,0.271)); vTone=fract((hp.x+hp.y*3.7)*17.13); }'
      );
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'varying float vTone; uniform vec3 uSunW2;\nvoid main() {')
      /* thin leaves vanish when shrunk: thicken them with distance */
      .replace(
        '#include <map_fragment>',
        `vec4 tx=texture2D(map,vMapUv,-0.6); vec2 mp=fwidth(vMapUv)*${o.texel || '1448.0'}; tx.a*=1.0+max(0.0,0.5*log2(max(dot(mp,mp),1.0)))*0.22; ${o.stiff ? CLEAR : ''}diffuseColor*=vec4(tx.rgb*1.3,min(tx.a,1.0)); diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(0.35,0.55,0.1))),diffuseColor.rgb,0.8)*mix(vec3(0.72,0.74,0.7),vec3(1.2,1.12,0.94),vTone);`
      )
      /* cards are lit as part of a round crown, whichever way they face */
      .replace(
        '#include <normal_fragment_begin>',
        'float faceDirection=1.0; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'
      )
      /* sunlight glowing through the leaves when looking towards it */
      .replace(
        '#include <lights_fragment_end>',
        '#include <lights_fragment_end>\nreflectedLight.directSpecular*=0.0; reflectedLight.indirectSpecular*=0.0;\n{ vec3 vw=inverseTransformDirection(-normalize(vViewPosition),viewMatrix); float th=pow(max(dot(vw,uSunW),0.0),5.0); reflectedLight.directDiffuse+=diffuseColor.rgb*uSunC*th*0.75; }'
      )
      .replace('varying float vTone; uniform vec3 uSunW2;', 'varying float vTone;');
  };
  m.userData.flora = true;
  const key = m.customProgramCacheKey;
  m.customProgramCacheKey = () => 'flora' + (o.stiff ? 1 : 0) + (o.sway || '') + (o.texel || '') + key();
  return m;
}
/* shadows of cut-out cards, riding the same growth as the plant */
export function floraDepth(o) {
  const m = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: o.map || floraTexture(),
    alphaTest: 0.35,
    side: THREE.DoubleSide
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uFar = o.far;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uFar;')
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed=position; float fd=clamp((uFar+(modelMatrix*instanceMatrix[3]).z)/(uFar*0.14),0.0,1.0); transformed*=fd*fd*(3.0-2.0*fd);'
      );
  };
  return m;
}

/* ---- distance pictures ---- */
/* Every tall plant is photographed once at start-up. Beyond 60 m the picture stands in for the plant: two crossed cards
   instead of several hundred triangles, which is what makes a dense forest affordable on a phone. */
export const shots = {
  rt: null,
  n: 0,
  cols: 5,
  rows: 3,
  mat: null,
  take(geo, h, w) {
    const r = stage.renderer;
    if (!this.rt) {
      /* eight bits a colour are enough for what stands sixty metres away, and take half the memory */
      this.rt = new THREE.WebGLRenderTarget(1280, 1536, {
        colorSpace: THREE.SRGBColorSpace,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter
      });
      this.scene = new THREE.Scene();
      this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
      this.flat = new THREE.MeshBasicMaterial({ map: floraTexture(), vertexColors: true, alphaTest: 0.3, side: THREE.DoubleSide });
      this.flat.onBeforeCompile = (s) => {
        /* bake in soft shade: dark low and deep in the crown, light at the top */
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vLit;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit=0.58+0.42*clamp(normal.y*0.8+normal.z*0.35+0.1,0.0,1.0);');
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vLit;')
          .replace(
            '#include <map_fragment>',
            'vec4 tx=texture2D(map,vMapUv,-0.6); diffuseColor*=vec4(tx.rgb*1.5*vLit,tx.a); if(tx.a<0.3) discard; diffuseColor.a=1.0;'
          );
      };
    }
    const i = this.n++,
      x = i % this.cols,
      y = Math.floor(i / this.cols),
      W = 1280 / this.cols,
      H = 1536 / this.rows,
      m = new THREE.Mesh(geo, this.flat);
    m.frustumCulled = false;
    this.scene.add(m);
    Object.assign(this.cam, { left: -w / 2, right: w / 2, top: h, bottom: 0 });
    this.cam.position.set(0, 0, 100);
    this.cam.updateProjectionMatrix();
    const tone = r.toneMapping,
      auto = r.autoClear,
      cc = new THREE.Color();
    r.getClearColor(cc);
    const ca = r.getClearAlpha();
    r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.rt);
    r.setClearColor(0x1c2a18, 0);
    if (!i) r.clear();
    r.autoClear = false;
    this.rt.viewport.set(x * W, y * H, W, H);
    r.setRenderTarget(this.rt);
    r.render(this.scene, this.cam);
    this.rt.viewport.set(0, 0, 1280, 1536);
    r.setRenderTarget(null);
    r.toneMapping = tone;
    r.autoClear = auto;
    r.setClearColor(cc, ca);
    this.scene.remove(m);
    const P = new Plant(i + 900),
      uv = [(x + 0.012) / this.cols, y / this.rows + 0.001, (x + 0.988) / this.cols, (y + 0.996) / this.rows],
      white = col(0xffffff);
    for (const t of [0.35, 0.35 + Math.PI / 2]) {
      const dx = (Math.cos(t) * w) / 2,
        dz = (Math.sin(t) * w) / 2;
      P.quad([V(-dx, 0, -dz), V(dx, 0, dz), V(dx, h, dz), V(-dx, h, -dz)], uv, white, white, V(0, -h * 0.4, 0), 0.6);
    }
    return P.build(M4());
  },
  material(far) {
    /* the pictures are linear light already, so undo the painted-texture curve */
    const m = floraMat({ map: this.rt.texture, sway: 0, far, texel: '700.0' }),
      f = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      f(s);
      s.fragmentShader = s.fragmentShader.replace('tx.rgb*1.3', 'tx.rgb*0.87/max(tx.a,0.2)');
    };
    const key = m.customProgramCacheKey;
    m.customProgramCacheKey = () => 'shot' + key();
    return m;
  }
};
