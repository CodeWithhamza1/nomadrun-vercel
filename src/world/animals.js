import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lerp, seeded } from '../core/helpers.js';
import { beardShape, headShape, turban } from '../game/figure.js';
import { stdMat } from '../render/shaders.js';

/* Animals and people of the road. A body is one smooth skin drawn over a row of rings, from rump to nose; legs, neck and
   tail are the same. They face -z like the runner. All movement happens on the GPU: each vertex knows which limb it
   belongs to and where that limb hangs, each animal carries where it is in its stride, how far it steps, whether its
   head is down in the grass, and whether it walks or gallops. */
export const GAIT_PARS = `attribute vec4 aJ; attribute float aK; attribute vec4 aG;
  /* turns y and z about x: a positive angle swings what hangs down forward, towards -z */
  vec2 turn(vec2 d,float a){ float c=cos(a), s=sin(a); return vec2(d.x*c-d.y*s,d.y*c+d.x*s); }`;
export const GAIT = `
  if(aJ.x>0.5){ vec2 hip=aJ.zw;
    if(aJ.x<1.5){ float hind=step(0.0,aJ.w), ph=aG.x+mix(aJ.y,(1.0-hind)*2.5+step(1.0,aJ.y)*0.55,aG.w), kn=smoothstep(aK+0.05,aK-0.05,position.y);
      vec2 q=vec2(transformed.y-aK,transformed.z-aJ.w); q=mix(q,turn(q,-max(0.0,cos(ph))*aG.y*mix(1.7,1.15,hind)),kn);
      q=turn(vec2(q.x+aK-hip.x,q.y),sin(ph)*aG.y); transformed.yz=q+hip; }
    else if(aJ.x<2.5){ vec2 q=turn(transformed.yz-hip,-(aG.z*aJ.y+sin(aG.x*(1.0+aG.w)+0.6)*aG.y*0.13+sin(uTime*0.7+aG.x)*0.03)); transformed.yz=q+hip; }
    else { float d=max(0.0,aJ.z-position.y); transformed.x+=sin(uTime*2.6+aG.x)*d*0.22; transformed.z+=aG.y*d*0.7; } }
  transformed.y+=(abs(sin(aG.x))*0.06+max(0.0,sin(aG.x))*0.26*aG.w)*aG.y;`;

const BODY = [0, 0, 1, 0];
const tag = (g, j, knee = 0) => {
  const n = g.attributes.position.count,
    a = new Float32Array(n * 4),
    k = new Float32Array(n).fill(knee);
  for (let i = 0; i < n; i++) a.set(j, i * 4);
  g.setAttribute('aJ', new THREE.BufferAttribute(a, 4));
  g.setAttribute('aK', new THREE.BufferAttribute(k, 1));
  return g;
};
/* a skin over rings [z, y, width, height]; the ring stands square to the line through the centres. paint(x, y, z, up, t) -> colour.
   flesh(y, z, out) swells or hollows it: muscles, ribs, the tuck of the belly */
let light = false; // building the plain copy: for shadows, and for animals far off
const HAIR = 3; // repeats of the coat texture per metre
function skin(rings, paint, o = {}) {
  const sides = light ? Math.max(5, Math.round((o.sides || 12) * 0.5)) : o.sides || 12,
    steps = light ? 1 : o.steps || 3,
    x0 = o.x || 0,
    T = [],
    P = [],
    R = [],
    at = (i) => rings[Math.max(0, Math.min(rings.length - 1, i))];
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < steps; j++) {
      const t = j / steps,
        c = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      R.push(
        [0, 1, 2, 3].map((k) => {
          const [a, b, d, e] = c.map((q) => q[k]),
            v = 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
          return k > 1 ? Math.max(0.004, v) : v;
        })
      );
    }
  R.push([...rings[rings.length - 1]]);
  const idx = [],
    C = [],
    col = new THREE.Color();
  let run = 0,
    wide = 0,
    py = 0,
    pz = 0;
  for (const r of R) wide = Math.max(wide, 1.57 * (r[2] + r[3]));
  const turns = Math.max(1, Math.round(wide * HAIR));
  R.forEach((r, i) => {
    const a = R[Math.max(0, i - 1)],
      b = R[Math.min(R.length - 1, i + 1)],
      L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      uz = -(b[1] - a[1]) / L,
      uy = (b[0] - a[0]) / L,
      /* the first ring settles which side is up, every other one follows the ring before it */
      s = (i ? uy * py + uz * pz < 0 : uy < 0 || (Math.abs(uy) < 0.02 && uz > 0)) ? -1 : 1;
    py = uy * s;
    pz = uz * s;
    if (i) run += Math.hypot(r[0] - R[i - 1][0], r[1] - R[i - 1][1]);
    for (let k = 0; k < sides; k++) {
      const t = (k / sides) * 6.28318,
        out = Math.abs(Math.sin(t)),
        f = o.flesh ? o.flesh(r[1] + Math.cos(t) * r[3] * 0.5 * uy * s, r[0], out) : 0,
        w = Math.sin(t) * (r[2] * 0.5 + f),
        h = Math.cos(t) * (r[3] * 0.5 + f * 0.4);
      const x = x0 + w,
        y = r[1] + h * uy * s,
        z = r[0] + h * uz * s;
      P.push(x, y, z);
      T.push((k / sides) * turns, run * HAIR);
      col.set(paint(x, y, z, Math.cos(t), i / (R.length - 1)));
      C.push(col.r, col.g, col.b);
    }
  });
  for (let i = 0; i < R.length - 1; i++)
    for (let k = 0; k < sides; k++) {
      const a = i * sides + k,
        b = i * sides + ((k + 1) % sides);
      idx.push(a, b, a + sides, b, b + sides, a + sides);
    }
  for (const [r, f] of [
    [0, 1],
    [R.length - 1, 0]
  ]) {
    const c = P.length / 3;
    let y = 0,
      z = 0;
    for (let k = 0; k < sides; k++) {
      y += P[(r * sides + k) * 3 + 1] / sides;
      z += P[(r * sides + k) * 3 + 2] / sides;
    }
    P.push(x0, y, z);
    T.push(0, 0);
    C.push(...C.slice(r * sides * 3, r * sides * 3 + 3));
    for (let k = 0; k < sides; k++) {
      const a = r * sides + k,
        b = r * sides + ((k + 1) % sides);
      idx.push(...(f ? [c, b, a] : [c, a, b]));
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(T), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  /* the line may have been drawn either way round: turn the skin right side out */
  const n = g.attributes.normal,
    p = g.attributes.position;
  let out = 0;
  for (let i = 0; i < R.length * sides; i++) out += (p.getX(i) - x0) * n.getX(i);
  if (out < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  g = g.toNonIndexed();
  /* the last strip round the body runs on instead of jumping back to nought */
  {
    const u = g.attributes.uv;
    for (let i = 0; i < u.count; i += 3) {
      const m = Math.max(u.getX(i), u.getX(i + 1), u.getX(i + 2));
      for (let j = 0; j < 3; j++) if (m - u.getX(i + j) > turns * 0.5) u.setX(i + j, u.getX(i + j) + turns);
    }
  }
  const N = g.attributes.position.count;
  g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(N), 1));
  return g;
}
/* a sheet of hair, n strands wide: point(along, down, a number of its own for each strand) -> [x, y, z] */
function drape(n, point, side, colour) {
  const rows = light ? 2 : 5,
    cols = light ? n >> 1 : n,
    P = [],
    C = [],
    T = [],
    idx = [],
    own = (i) => {
      const v = Math.sin(i * 12.9898 + side * 4.1) * 43758.5453;
      return v - Math.floor(v);
    },
    col = new THREE.Color();
  for (let i = 0; i <= cols; i++)
    for (let j = 0; j <= rows; j++) {
      P.push(...point(i / cols, j / rows, own(i)));
      col.set(shade(colour, 0.75 + 0.75 * own(i + 50)));
      C.push(col.r, col.g, col.b);
      T.push(i * 0.09, j * 0.16);
    }
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const a = i * (rows + 1) + j,
        b = a + rows + 1;
      idx.push(...(side < 0 ? [a, b, a + 1, b, b + 1, a + 1] : [a, a + 1, b, b, a + 1, b + 1]));
    }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(T), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g = g.toNonIndexed();
  g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  return g;
}
const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t))).getHex();

const bell = (v, m, w) => Math.exp(-(((v - m) / w) ** 2));
const edge = (v, a, b) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/* H belly height, L body length, D depth, W width, neck [length, rise], head length; coat, belly, sock and mane colours.
   mark: patterns of the coat. body(s, h, up) with s from -0.5 at the chest to 0.5 at the rump and h from 0 at the belly to 1 at the
   back; face(t, up, side) with t from 0 at the poll to 1 at the nose; shank(k, front) with k from 0 at the hoof to 1 at the belly.
   Each gives [colour, how much of it] or nothing */
function beast(o) {
  const { H, L, D, W } = o,
    q = seeded(o.seed || 1),
    M = o.mark || {},
    over = (c, m) => (m ? mix(c, m[0], m[1]) : c),
    grain = (x, y, z) => 0.95 + 0.07 * Math.sin(x * 19 + z * 13 + y * 9) + (q() - 0.5) * 0.06,
    fur = (x, y, z, up) => {
      const t = z / L,
        h = (y - H) / D;
      let c = mix(o.belly, o.coat, edge(h, 0.1, 0.42));
      /* darker along the spine, warmer on the flank */
      c = mix(c, shade(o.coat, 0.62), edge(h, 0.8, 1.05) * (o.spine === undefined ? 0.6 : o.spine));
      c = over(c, M.body && M.body(t, h, up, x / W));
      return shade(c, grain(x, y, z));
    },
    a = [],
    hump = o.hump || 0,
    wi = o.withers || 0,
    lean = o.lean === undefined ? 1 : o.lean;
  /* shoulder, haunch, ribs, the hollow before the hip */
  const flesh = (y, z, out) => {
    const t = z / L,
      h = (y - H) / D,
      low = edge(h, -0.1, 0.25);
    return (
      W *
      out *
      low *
      (0.075 * bell(t, -0.33, 0.1) * bell(h, 0.5, 0.42) +
        0.085 * bell(t, 0.36, 0.12) * bell(h, 0.55, 0.4) -
        0.06 * lean * bell(t, 0.17, 0.07) * bell(h, 0.62, 0.3) -
        0.045 * lean * bell(t, -0.2, 0.035) * bell(h, 0.5, 0.4) +
        0.012 * lean * Math.sin(t * 96) * bell(t, -0.03, 0.13) * bell(h, 0.42, 0.26))
    );
  };
  a.push(
    tag(
      skin(
        [
          [0.53 * L, H + 0.66 * D, 0.14 * W, 0.2 * D],
          [0.5 * L, H + 0.63 * D, 0.52 * W, 0.52 * D],
          [0.43 * L, H + (0.6 + 0.02 * lean) * D, 0.84 * W, (0.86 - 0.06 * lean) * D],
          [0.33 * L, H + (0.57 + 0.045 * lean) * D, 0.94 * W, (0.95 - 0.09 * lean) * D],
          [0.2 * L, H + (0.54 + 0.05 * lean + hump * 0.12) * D, 0.9 * W, (0.93 - 0.13 * lean + hump * 0.24) * D],
          [0.06 * L, H + (0.51 + 0.02 * lean + hump * 0.3) * D, (1.0 - hump * 0.12) * W, (0.95 - 0.04 * lean + hump * 0.6) * D],
          [-0.09 * L, H + (0.48 + hump * 0.36) * D, (1.05 - hump * 0.18) * W, (1.02 + hump * 0.72) * D],
          [-0.23 * L, H + (0.48 + hump * 0.14 + wi) * D, W, (1.1 + hump * 0.28 + wi * 2) * D],
          [-0.35 * L, H + (0.51 + wi * 0.8) * D, 0.85 * W, (1.04 + wi * 1.3) * D],
          [-0.46 * L, H + (0.55 + wi * 0.5) * D, 0.64 * W, (0.82 + wi * 0.8) * D],
          [-0.53 * L, H + 0.6 * D, 0.3 * W, 0.42 * D]
        ],
        fur,
        { sides: o.fine ? 24 : 18, steps: o.fine ? 4 : 3, flesh }
      ),
      BODY
    )
  );
  /* neck and head move as one piece, about the shoulders */
  const [nl, rise] = o.neck,
    nz = -0.4 * L,
    ny = H + 0.72 * D,
    J = [2, o.graze || 1.5, ny, nz],
    pz = nz - nl * Math.cos(rise),
    py = ny + nl * Math.sin(rise),
    hl = o.head,
    dip = o.dip === undefined ? 0.62 : o.dip,
    hz = -Math.cos(dip),
    hy = -Math.sin(dip),
    hw = o.skull || hl * 0.42,
    thick = o.thick || 1,
    along = (y, z) => ((z - nz) * (pz - nz) + (y - ny) * (py - ny)) / (nl * nl),
    throat = (x, y, z, up) => {
      const k = along(y, z);
      let c = mix(o.throat || mix(o.belly, o.coat, 0.4), o.coat, edge(up, -0.75, 0.1));
      c = mix(c, shade(o.coat, 0.66), edge(up, 0.72, 1) * 0.7);
      c = over(c, M.neck && M.neck(k, up));
      return shade(c, grain(x, y, z));
    },
    at = (t, rise2 = 0) => [pz + hz * hl * t - hy * rise2, py + hy * hl * t - hz * rise2];
  a.push(
    tag(
      skin(
        [
          [nz + 0.17 * L, ny - 0.12 * D, 0.6 * W, 0.78 * D],
          [lerp(nz, pz, 0.12), lerp(ny, py, 0.08), 0.52 * W, 0.7 * D * thick],
          [lerp(nz, pz, 0.38), lerp(ny, py, 0.33), 0.4 * W, 0.54 * D * thick],
          [lerp(nz, pz, 0.7), lerp(ny, py, 0.68), 0.31 * W, 0.4 * D * thick],
          [lerp(nz, pz, 0.94), lerp(ny, py, 0.95), 0.27 * W, 0.33 * D * thick],
          [pz, py + 0.02 * hl, 0.24 * W, 0.28 * D * thick]
        ],
        throat,
        { sides: 13, steps: 3 }
      ),
      J
    )
  );
  {
    const face = (x, y, z, up, t) => {
      let c = mix(o.throat || mix(o.belly, o.coat, 0.5), o.coat, edge(up, -0.7, 0));
      c = over(c, M.face && M.face(t, up, Math.abs(x) / hw));
      c = mix(c, o.nose || o.sock, edge(t, 0.86, 0.95) * (o.muzzle === undefined ? 1 : o.muzzle));
      return shade(c, grain(x, y, z));
    };
    const jowl = (y, z, out) => {
      const t = (z - pz) / (hz * hl);
      return hw * out * (0.07 * bell(t, 0.24, 0.12) - 0.05 * bell(t, 0.58, 0.14) + 0.035 * bell(t, 0.92, 0.07));
    };
    a.push(
      tag(
        skin(
          [
            [pz + hl * 0.17, py + hl * 0.01, hw * 0.42, hw * 0.6],
            [...at(0.05, hw * 0.06), hw * 0.92, hw * 1.12],
            [...at(0.24, hw * 0.02), hw, hw * 1.24],
            [...at(0.44, hw * 0.02), hw * 0.8, hw * 1.02],
            [...at(0.64, hw * 0.01), hw * 0.62, hw * 0.8],
            [...at(0.82), hw * 0.57, hw * 0.68],
            [...at(0.94), hw * 0.56, hw * 0.62],
            [...at(1.01), hw * 0.34, hw * 0.36]
          ],
          face,
          { sides: 13, steps: 2, flesh: jowl }
        ),
        J
      )
    );
    /* the line of the mouth */
    for (const k of [-1, 1]) {
      const g = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          [
            [0.99, -0.13, 0.06],
            [0.9, -0.17, 0.25],
            [0.76, -0.2, 0.262],
            [0.68, -0.19, 0.27]
          ].map(([t, r, x]) => {
            const [z, y] = at(t, hw * r);
            return new THREE.Vector3(k * hw * x, y, z);
          })
        ),
        5,
        hw * 0.014,
        3
      ).toNonIndexed();
      a.push(tag(solid(g, 0x120d0a), J));
    }
  }
  for (const k of [-1, 1]) {
    /* cupped ears, pale inside */
    const [ez, ey] = at(0.03, hw * 0.46),
      el = o.ear || hl * 0.3,
      ea = new THREE.SphereGeometry(1, 9, 6);
    {
      const p = ea.attributes.position,
        c = new Float32Array(p.count * 3),
        cl = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i),
          up = (y + 1) / 2,
          wide = Math.max(0, Math.sin(Math.min(1, up * 0.92 + 0.08) * 3.1415)) ** 0.75 * 0.27 * (1 - 0.35 * up),
          cup = z < 0 ? 0.42 : 1;
        p.setXYZ(i, x * wide * el, up * el, (z * 0.13 * cup + (x * x - 0.4) * 0.12) * el);
        cl.set(z < -0.15 && Math.abs(x) < 0.75 ? mix(0xd8a58a, o.belly, 0.45) : up > 0.8 && o.tip ? o.tip : shade(o.coat, 0.88));
        c.set([cl.r, cl.g, cl.b], i * 3);
      }
      ea.setAttribute('color', new THREE.BufferAttribute(c, 3));
      ea.computeVertexNormals();
    }
    let g = ea.toNonIndexed();
    g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
    g.rotateY(k * -0.65);
    g.rotateZ(k * -(o.flop || 0.5));
    g.rotateX(0.18);
    g.translate(k * hw * 0.36, ey - el * 0.06, ez);
    a.push(tag(g, J));
    /* eyes: dark, wet, with a lid above and a spark of light */
    const [oz, oy] = at(0.27, hw * 0.24),
      ox = hw * 0.475;
    const ball = (r, col, x, y, z, sy = 1, glow = 0) => {
      const e = new THREE.SphereGeometry(r, 7, 5).toNonIndexed();
      e.scale(0.62, sy, 1.12);
      e.translate(k * x, y, z);
      const f = solid(e, col);
      if (glow) f.attributes.aGlow.array.fill(glow);
      return tag(f, J);
    };
    a.push(
      ball(hw * 0.098, 0x0b0705, ox, oy, oz),
      ball(hw * 0.12, shade(o.coat, 0.58), ox - hw * 0.012, oy + hw * 0.03, oz, 0.82),
      o.lamp
        ? ball(hw * 0.085, o.lamp, ox + hw * 0.035, oy, oz - hw * 0.02, 0.7, 2.4)
        : ball(hw * 0.02, 0xffffff, ox + hw * 0.058, oy + hw * 0.025, oz - hw * 0.035, 1, 0.5)
    );
    const [mz, my] = at(0.955, hw * 0.1);
    a.push(ball(hw * 0.055, 0x0c0807, hw * 0.17, my, mz, 0.7));
    /* horns or antlers, ringed at the root */
    if (o.horn) {
      const [bz, by] = at(0.08, hw * 0.52),
        pts = o.horn.pts.map(([x, y, z]) => new THREE.Vector3(k * (hw * 0.2 + x), by - 0.02 + y, bz + z)),
        c = new THREE.CatmullRomCurve3(pts),
        n1 = 26,
        g2 = new THREE.TubeGeometry(c, n1, o.horn.r, 6),
        p = g2.attributes.position,
        v = new THREE.Vector3();
      for (let i = 0; i <= n1; i++) {
        const t = i / n1;
        c.getPointAt(t, v);
        const f = (1 - 0.86 * t ** 1.1) * (1 + (o.horn.ring || 0) * Math.max(0, 1 - t * 1.15) * Math.sin(t * (o.horn.rings || 60)));
        for (let r = 0; r <= 6; r++) {
          const m = i * 7 + r;
          p.setXYZ(m, lerp(v.x, p.getX(m), f), lerp(v.y, p.getY(m), f), lerp(v.z, p.getZ(m), f));
        }
      }
      g2.computeVertexNormals();
      const hg = solid(g2.toNonIndexed(), o.horn.col);
      /* paler towards the point */
      {
        const q2 = hg.attributes.position,
          cc = hg.attributes.color,
          top = by + Math.max(...o.horn.pts.map((e) => e[1])),
          cl = new THREE.Color();
        for (let i = 0; i < q2.count; i++) {
          cl.set(mix(shade(o.horn.col, 0.72), o.horn.end || shade(o.horn.col, 1.5), (q2.getY(i) - by) / (top - by)));
          cc.setXYZ(i, cl.r, cl.g, cl.b);
        }
      }
      a.push(tag(hg, J));
      for (const [t, dx, dy, dz] of o.horn.tines || []) {
        c.getPointAt(t, v);
        const g3 = new THREE.ConeGeometry(o.horn.r * 0.62, Math.hypot(dx, dy, dz), 7).toNonIndexed(),
          d = new THREE.Vector3(k * dx, dy, dz);
        g3.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
        g3.translate(v.x + d.x / 2, v.y + d.y / 2, v.z + d.z / 2);
        a.push(tag(solid(g3, shade(o.horn.col, 1.25)), J));
      }
    }
  }
  /* mane: a sheet of hair that starts on the crest and lies against the neck, long on one side, short on the other */
  if (o.mane) {
    const cr = Math.cos(rise),
      sr = Math.sin(rise);
    for (const [k, far] of [
      [1, 1],
      [-1, 0.55]
    ])
      a.push(
        tag(
          drape(
            26,
            (t, v, n) => {
              const u = t * 1.04 - 0.02,
                half = 0.5 * D * thick * lerp(0.74, 0.31, Math.min(1, u * 1.05)),
                wide = 0.5 * W * lerp(0.56, 0.27, u),
                len = far * (0.2 + 0.17 * Math.sin(u * 2.9)) * (0.86 + 0.28 * n),
                fall = v * len,
                e = half + 0.02 - fall * cr,
                side = e > 0 ? Math.sqrt(Math.max(0, 1 - (e / (half + 0.02)) ** 2)) : 1;
              return [
                k * (wide * side + 0.012 + 0.012 * n * v),
                lerp(ny, py, u) + cr * (half + 0.03 * (1 - v)) - fall,
                lerp(nz, pz, u) + sr * half + fall * 0.22 + 0.02 * n * v
              ];
            },
            k,
            o.mane
          ),
          J
        )
      );
  }
  if (o.forelock) {
    const [z, y] = at(0.02, hw * 0.6);
    for (const x of [-0.02, 0.015, 0.035])
      a.push(
        tag(
          skin(
            [
              [z + 0.03, y, 0.035, 0.05],
              [z - 0.05, y - 0.03, 0.04, 0.05],
              [z - 0.1, y - 0.12, 0.03, 0.03],
              [z - 0.115, y - 0.2, 0.006, 0.008]
            ],
            () => shade(o.mane, 0.8 + 0.5 * q()),
            { sides: 4, steps: 2, x }
          ),
          J
        )
      );
  }
  /* long hair hanging from throat and chest */
  if (o.beard)
    for (let i = 0; i < 16; i++) {
      const t = 0.08 + (i / 15) * 0.86,
        z = lerp(nz, pz, t) - 0.13 * D * thick,
        y = lerp(ny, py, t) - 0.2 * D * thick,
        len = o.beard * (0.7 + q() * 0.6) * (1.1 - 0.5 * t);
      a.push(
        tag(
          skin(
            [
              [z + 0.03, y + 0.05, 0.05, 0.07],
              [z, y - len * 0.5, 0.05, 0.07],
              [z + 0.02, y - len, 0.008, 0.012]
            ],
            () => shade(o.coat, 0.55 + 0.25 * q()),
            { sides: 4, steps: 2, x: (q() - 0.5) * 0.16 * W }
          ),
          J
        )
      );
    }
  /* legs: shoulder, knee, cannon, fetlock, hoof */
  const leg = (z, x, phase, hind) => {
      const t = o.leg || 1,
        kn = o.knee || 1,
        r = hind
          ? [
              [z + 0.04 * L, H + 0.72 * D, 0.08 * W, 0.2 * D],
              [z + 0.037 * L, H + 0.6 * D, 0.26 * W, 0.44 * D],
              [z + 0.03 * L, H + 0.4 * D, 0.37 * W, 0.6 * D],
              [z + 0.01 * L, H + 0.12 * D, 0.38 * W, 0.56 * D],
              [z - 0.004 * L, H * 0.84, 0.27 * W, 0.36 * D],
              [z + 0.025 * L, H * 0.66, 0.16 * W * t, 0.21 * D * t],
              [z + 0.052 * L, H * 0.545, 0.128 * W * t * kn, 0.185 * D * t * kn],
              [z + 0.045 * L, H * 0.45, 0.1 * W * t, 0.13 * D * t],
              [z + 0.03 * L, H * 0.22, 0.09 * W * t, 0.108 * D * t],
              [z + 0.018 * L, H * 0.115, 0.115 * W * t, 0.14 * D * t],
              [z + 0.002 * L, H * 0.062, 0.1 * W * t, 0.118 * D * t]
            ]
          : [
              [z + 0.03 * L, H + 0.68 * D, 0.08 * W, 0.18 * D],
              [z + 0.028 * L, H + 0.56 * D, 0.22 * W, 0.36 * D],
              [z + 0.022 * L, H + 0.36 * D, 0.31 * W, 0.5 * D],
              [z + 0.012 * L, H + 0.12 * D, 0.32 * W, 0.42 * D],
              [z, H * 0.86, 0.21 * W, 0.26 * D],
              [z - 0.004 * L, H * 0.66, 0.145 * W * t, 0.175 * D * t],
              [z - 0.006 * L, H * 0.52, 0.135 * W * t * kn, 0.158 * D * t * kn],
              [z, H * 0.44, 0.098 * W * t, 0.112 * D * t],
              [z + 0.002 * L, H * 0.21, 0.086 * W * t, 0.098 * D * t],
              [z + 0.002 * L, H * 0.115, 0.112 * W * t, 0.13 * D * t],
              [z - 0.012 * L, H * 0.062, 0.098 * W * t, 0.112 * D * t]
            ],
        J2 = [1, phase, H + 0.4 * D, z],
        shank = (vx, y, vz) => {
          const k = y / H;
          let c = mix(o.sock, o.coat, edge(k, 0.3, 0.72));
          c = mix(c, o.belly, edge(k, 0.72, 0.95) * (Math.abs(vx) < Math.abs(x) ? 0.75 : 0));
          c = over(c, M.shank && M.shank(k, vz < z, hind));
          return shade(c, grain(vx, y, vz));
        };
      a.push(tag(skin(r, shank, { sides: 10, steps: 2, x }), J2, H * 0.5));
      /* hoof: two toes, or one for a horse, or the broad pad of a camel */
      const hoof = r[r.length - 1],
        hh = H * 0.075,
        pad = o.pad || 1;
      for (const k of o.solid ? [0] : [-1, 1])
        a.push(
          tag(
            skin(
              [
                [hoof[0] + 0.004, hh, hoof[2] * (o.solid ? 0.98 : 0.52) * pad, hoof[3] * 1.02],
                [hoof[0] - 0.01 * L * pad, hh * 0.4, hoof[2] * (o.solid ? 1.16 : 0.62) * pad, hoof[3] * 1.24 * pad],
                [hoof[0] - 0.017 * L * pad, 0, hoof[2] * (o.solid ? 1.3 : 0.7) * pad, hoof[3] * 1.44 * pad]
              ],
              () => o.hoof || 0x1c1713,
              { sides: 7, steps: 1, x: x + k * hoof[2] * 0.27 * pad }
            ),
            J2,
            H * 0.5
          )
        );
    },
    f = -0.33 * L,
    h = 0.37 * L,
    w = 0.27 * W;
  leg(f, -w, 0, false);
  leg(f, w, 3.1416, false);
  leg(h, -w, 3.1416, true);
  leg(h, w, 0, true);
  /* tail: a stem, and a brush of hair that hangs from it */
  const T = o.tail,
    TJ = [3, 0, H + 0.7 * D, 0];
  a.push(
    tag(
      skin(
        [
          [0.49 * L, H + 0.8 * D, 0.06, 0.07],
          [0.55 * L, H + 0.68 * D, T[1] * 0.6, T[1] * 0.6],
          [0.57 * L, H + 0.6 * D - T[0] * 0.45, T[1], T[1]],
          [0.555 * L, H + 0.6 * D - T[0] * 0.8, T[1] * 0.8, T[1] * 0.8],
          [0.55 * L, H + 0.6 * D - T[0], 0.02, 0.02]
        ],
        (x, y, z) =>
          T[3] && y < H + 0.6 * D - T[0] * 0.62
            ? T[3]
            : shade(T[2], o.mane ? 1 + 0.45 * Math.sin(Math.atan2(x, z - 0.56 * L) * 7) : 0.85 + 0.3 * q()),
        { sides: o.mane ? 16 : 9, steps: 3 }
      ),
      TJ
    )
  );
  if (o.load) a.push(...o.load(H, D, W, L, { body: (g) => tag(g, BODY), head: (g) => tag(g, J), at, hw }));
  return finish(a, o.size || 1);
}
function solid(g, col) {
  const n = g.attributes.position.count,
    c = new THREE.Color(col),
    C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) C.set([c.r, c.g, c.b], i * 3);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}
function finish(a, size) {
  const g = mergeVertices(mergeGeometries(a), 1e-4);
  if (size !== 1) {
    g.scale(size, size, size);
    for (let i = 0; i < g.attributes.aJ.count; i++) {
      g.attributes.aK.setX(i, g.attributes.aK.getX(i) * size);
      if (g.attributes.aJ.getX(i) > 0.5) g.attributes.aJ.setZ(i, g.attributes.aJ.getZ(i) * size);
      if (g.attributes.aJ.getX(i) > 0.5) g.attributes.aJ.setW(i, g.attributes.aJ.getW(i) * size);
    }
  }
  return g;
}
/* a striped rug over the hump, two full sacks slung from it with rope, a rolled carpet on top, tassels */
const cargo = (H, D, W) => {
  const a = [],
    RED = 0x9c2f2a,
    GOLD = 0xe0a83a,
    INK = 0x26365c,
    top = H + D * 0.86;
  {
    const seg = 26,
      rows = 16,
      P = [],
      U = [],
      C = [],
      I = [],
      c = new THREE.Color();
    for (let r = 0; r <= rows; r++)
      for (let i = 0; i <= seg; i++) {
        const u = (i / seg) * 2 - 1,
          v = r / rows,
          t = u * 1.95,
          z = lerp(-0.56, 0.44, v),
          hump = 0.44 * D * Math.exp(-(((z + 0.12) / 0.34) ** 2)),
          x = Math.sin(t) * W * 0.575 * (Math.abs(u) > 0.8 ? 1.02 : 1),
          y = top - D * 0.38 + Math.cos(t) * (D * 0.42 + hump) - Math.max(0, Math.abs(u) - 0.8) * 0.5 * D + 0.03;
        P.push(x, y, z + Math.sin(u * 9) * 0.008);
        U.push(u * 3, v * 3);
        const s = Math.abs(((v * 7) % 1) - 0.5) * 2,
          d = Math.abs(((u * 6 + 6) % 1) - 0.5) * 2;
        c.set(v < 0.06 || v > 0.94 || Math.abs(u) > 0.95 ? GOLD : s + d < 0.75 ? GOLD : s < 0.35 ? INK : RED);
        C.push(c.r, c.g, c.b);
      }
    const w = seg + 1;
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < seg; i++) {
        const q = r * w + i;
        I.push(q, q + w, q + 1, q + w, q + w + 1, q + 1);
      }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    if (g.attributes.normal.getY(Math.floor((rows / 2) * w + seg / 2)) < 0) {
      for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]];
      g.setIndex(I);
      g.computeVertexNormals();
    }
    g = g.toNonIndexed();
    g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
    a.push(tag(g, BODY));
  }
  for (const k of [-1, 1]) {
    const x = k * (W * 0.5 + 0.2),
      y = H + D * 0.5;
    a.push(
      tag(
        skin(
          [
            [-0.5, y + 0.02, 0.08, 0.14],
            [-0.43, y, 0.28, 0.46],
            [-0.2, y - 0.03, 0.36, 0.58],
            [0.08, y - 0.03, 0.37, 0.6],
            [0.32, y, 0.29, 0.48],
            [0.4, y + 0.02, 0.09, 0.15]
          ],
          (px, py, pz) => shade(0xb49060, 0.82 + 0.22 * Math.sin(pz * 31 + py * 17) * Math.sin(py * 23)),
          { sides: 14, steps: 4, x }
        ),
        BODY
      )
    );
    for (const z of [-0.3, 0.18]) {
      const g = new THREE.TorusGeometry(1, 0.045, 5, 22);
      g.scale(0.195, 0.31, 0.3);
      g.translate(x, y - 0.02, z);
      a.push(tag(solid(g.toNonIndexed(), 0x4a3524), BODY));
    }
    for (let i = 0; i < 6; i++) {
      const g = new THREE.ConeGeometry(0.02, 0.14, 5);
      g.translate(k * W * 0.56, H + D * 0.3, -0.5 + i * 0.18);
      a.push(tag(solid(g.toNonIndexed(), i % 2 ? GOLD : RED), BODY));
    }
  }
  const roll = new THREE.CylinderGeometry(0.1, 0.1, W * 1.5, 14, 6);
  roll.rotateZ(1.5708);
  roll.translate(0, top + D * 0.42, 0.24);
  a.push(tag(solid(roll.toNonIndexed(), INK), BODY));
  for (const k of [-1, 1]) {
    const g = new THREE.TorusGeometry(0.104, 0.014, 5, 16);
    g.rotateY(1.5708);
    g.translate(k * W * 0.4, top + D * 0.42, 0.24);
    a.push(tag(solid(g.toNonIndexed(), GOLD), BODY));
  }
  return a;
};
/* a head, a beard or a turban made for the runner, worn by somebody else */
const borrow = (g, col, y, z, k = 0.84) => {
  g = g.toNonIndexed();
  g.scale(k, k, k);
  g.translate(0, y, z);
  return solid(g, col);
};
/* someone walking: a long robe with a sash, sleeves, a shawl, a wound turban, a staff */
function walker(robe, wrap, sash, skinCol, seed) {
  const a = [],
    q = seeded(seed),
    folds =
      (c, n = 7) =>
      (x, y, z) =>
        shade(c, 0.78 + 0.3 * Math.abs(Math.sin(Math.atan2(x, z) * n * 0.5 + y * 2.2)) + (q() - 0.5) * 0.05),
    drape = (y, z, out) => (y < 0.95 ? 0.014 * Math.sin(z * 60 + y * 7 + out * 9) * (1 - y) : 0);
  a.push(
    tag(
      skin(
        [
          [0.03, 0.14, 0.58, 0.54],
          [0.02, 0.4, 0.5, 0.45],
          [0.01, 0.72, 0.41, 0.35],
          [0, 0.94, 0.355, 0.275],
          [0, 1.02, 0.35, 0.265],
          [0, 1.18, 0.39, 0.275],
          [0.005, 1.32, 0.43, 0.27],
          [0.01, 1.41, 0.38, 0.225],
          [0.005, 1.47, 0.2, 0.17],
          [0, 1.52, 0.13, 0.13]
        ],
        (x, y, z) => (y < 0.2 ? shade(sash, 0.8) : folds(robe)(x, y, z)),
        { sides: 18, steps: 2, flesh: drape }
      ),
      BODY
    ),
    tag(
      skin(
        [
          [0, 0.93, 0.375, 0.295],
          [0, 0.97, 0.385, 0.305],
          [0, 1.03, 0.37, 0.29]
        ],
        folds(sash, 11),
        { sides: 20, steps: 2 }
      ),
      BODY
    ),
    /* the shawl over his shoulders */
    tag(
      skin(
        [
          [0.01, 1.2, 0.5, 0.34],
          [0.01, 1.3, 0.485, 0.325],
          [0.01, 1.4, 0.4, 0.265],
          [0.0, 1.49, 0.22, 0.2],
          [-0.005, 1.54, 0.17, 0.17]
        ],
        folds(wrap, 13),
        { sides: 18, steps: 2, flesh: (y, z) => 0.008 * Math.sin(z * 90 + y * 40) }
      ),
      BODY
    )
  );
  a.push(
    tag(borrow(headShape(18, 15), skinCol, 1.64, -0.02), BODY),
    tag(borrow(beardShape(24, 20), q() > 0.5 ? 0x8d867c : 0x1d1511, 1.64, -0.02), BODY),
    tag(borrow(turban(30, 20), wrap, 1.712, 0), BODY)
  );
  for (const k of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.012, 7, 5).toNonIndexed();
    eye.scale(1.2, 0.8, 0.6);
    eye.translate(k * 0.041, 1.65, -0.136);
    a.push(tag(solid(eye, 0x140c08), BODY));
    const J = [1, k > 0 ? 3.1416 : 0, 1.38, -1e-4];
    a.push(
      tag(
        skin(
          [
            [0.005, 1.42, 0.1, 0.12],
            [0.01, 1.32, 0.13, 0.15],
            [0.015, 1.14, 0.12, 0.13],
            [-0.03, 0.98, 0.13, 0.14],
            [-0.07, 0.87, 0.155, 0.17]
          ],
          folds(robe),
          { sides: 12, steps: 3, x: k * 0.235 }
        ),
        J,
        -9
      ),
      tag(
        skin(
          [
            [-0.06, 0.92, 0.05, 0.05],
            [-0.08, 0.84, 0.042, 0.06],
            [-0.095, 0.78, 0.045, 0.075],
            [-0.11, 0.72, 0.03, 0.05]
          ],
          () => skinCol,
          { sides: 8, steps: 2, x: k * 0.24 }
        ),
        J,
        -9
      ),
      tag(
        skin(
          [
            [0, 0.5, 0.15, 0.16],
            [0, 0.26, 0.11, 0.12],
            [0.005, 0.1, 0.085, 0.095],
            [-0.015, 0.05, 0.085, 0.13],
            [-0.06, 0.012, 0.09, 0.24]
          ],
          (x, y) => (y < 0.1 ? 0x4a3020 : 0xb8a88c),
          { sides: 9, steps: 3, x: k * 0.1 }
        ),
        [1, k > 0 ? 0 : 3.1416, 0.9, -1e-4],
        0.46
      )
    );
  }
  const staff = new THREE.CylinderGeometry(0.014, 0.019, 1.8, 7, 5).toNonIndexed();
  staff.translate(0.3, 0.9, -0.16);
  a.push(tag(solid(staff, 0x6a4a2c), BODY));
  const g = finish(a, 1),
    u = g.attributes.uv.array;
  for (let j = 0; j < u.length; j++) u[j] *= 1.8;
  return g;
}
const curl = {
  /* an ibex: a long arc sweeping back, knotted all the way */
  ibex: {
    r: 0.05,
    col: 0x6b5a48,
    ring: 0.16,
    rings: 74,
    pts: [
      [0, 0, 0],
      [0.05, 0.3, 0.02],
      [0.13, 0.52, 0.2],
      [0.19, 0.52, 0.44],
      [0.2, 0.36, 0.6]
    ]
  },
  oryx: {
    r: 0.026,
    col: 0x2a231e,
    ring: 0.12,
    rings: 110,
    pts: [
      [0, 0, 0],
      [0.02, 0.3, 0.1],
      [0.05, 0.6, 0.23],
      [0.08, 0.86, 0.38]
    ]
  },
  stag: {
    r: 0.032,
    col: 0x8a6f50,
    end: 0xe8dcc4,
    pts: [
      [0, 0, 0],
      [0.12, 0.2, 0.08],
      [0.28, 0.42, 0.14],
      [0.34, 0.68, 0.08],
      [0.26, 0.9, 0]
    ],
    tines: [
      [0.16, 0.03, 0.16, -0.18],
      [0.45, 0.1, 0.2, -0.16],
      [0.66, -0.04, 0.22, -0.2],
      [0.85, 0.12, 0.2, 0.08]
    ]
  }
};
/* white spots in loose rows, as on a chital */
const spots = (s, h) => {
  const row = h * 5 + Math.sin(s * 9) * 0.25,
    i = Math.round(row),
    c = s * 13 + (i % 2) * 0.5 + Math.sin(i * 7.3) * 0.3,
    d = Math.hypot((row - i) * 1.1, c - Math.round(c));
  return h > 0.42 && h < 1.02 && s > -0.4 && d < 0.36 ? 1 - edge(d, 0.2, 0.36) : 0;
};
export const SPECIES = {
  /* a bay with black points, a blaze and one white sock */
  horse: () =>
    beast({
      H: 0.86,
      L: 1.62,
      D: 0.62,
      W: 0.5,
      neck: [0.82, 0.86],
      thick: 1.16,
      head: 0.6,
      dip: 0.86,
      coat: 0x7c4426,
      belly: 0x6e3a1e,
      throat: 0x7a4020,
      sock: 0x17100c,
      nose: 0x2a1c16,
      mane: 0x1a120e,
      forelock: true,
      solid: true,
      withers: 0.035,
      ear: 0.17,
      flop: 0.28,
      tail: [0.86, 0.17, 0x1a120e],
      graze: 1.75,
      seed: 3,
      mark: {
        /* dapples on the quarters */
        body: (s, h) => [
          0xa8623a,
          0.35 * edge(Math.sin(s * 46 + Math.sin(h * 20) * 1.4) * Math.sin(h * 24 + s * 9), 0.25, 0.8) * edge(s, 0.05, 0.3)
        ],
        face: (t, up, side) => (up > 0.4 && side < 0.2 + 0.08 * Math.sin(t * 14) && t > 0.18 && t < 0.86 ? [0xf2e8dc, 0.95] : null),
        shank: (k, front, hind) => (hind && k < 0.24 ? [0xeee4d6, 0.85] : null)
      }
    }),
  camel: () =>
    beast({
      H: 1.22,
      L: 1.72,
      D: 0.66,
      W: 0.6,
      neck: [1, 0.72],
      head: 0.5,
      dip: 0.12,
      coat: 0xc79d68,
      belly: 0xa9814f,
      throat: 0x8a6238,
      sock: 0xb08a58,
      nose: 0x9a7450,
      muzzle: 0.7,
      tail: [0.5, 0.05, 0x8a6238, 0x4a321e],
      hump: 0.8,
      thick: 0.76,
      leg: 1.08,
      knee: 1.32,
      pad: 1.3,
      hoof: 0x7a5c3c,
      ear: 0.1,
      beard: 0.2,
      lean: 0.6,
      spine: 0.9,
      graze: 1.6,
      load: cargo,
      seed: 5,
      mark: { shank: (k) => (k > 0.47 && k < 0.57 ? [0x7a5a38, 0.7] : null) }
    }),
  deer: () =>
    beast({
      H: 0.74,
      L: 1.24,
      D: 0.46,
      W: 0.36,
      neck: [0.52, 1.02],
      head: 0.36,
      dip: 0.55,
      coat: 0x9a6034,
      belly: 0xe6d2b2,
      throat: 0xeadcc4,
      sock: 0xc29a68,
      nose: 0x15100e,
      horn: curl.stag,
      ear: 0.2,
      flop: 0.95,
      tail: [0.2, 0.065, 0xf0e6d6],
      graze: 1.75,
      fine: true,
      seed: 7,
      mark: {
        body: (s, h, up) => (s > 0.47 ? [0xf2e8d8, 0.8] : [0xf6ead2, spots(s, h) * (up > -0.6 ? 0.92 : 0)]),
        face: (t, up, side) => (t > 0.66 && t < 0.88 ? [0x4a2c18, 0.5] : side > 0.6 && up < 0.1 ? [0xeadcc4, 0.5] : null)
      }
    }),
  /* fawn above, white below, a dark band between; white rump and striped face */
  gazelle: () =>
    beast({
      H: 0.62,
      L: 0.98,
      D: 0.36,
      W: 0.29,
      neck: [0.44, 1.08],
      head: 0.28,
      dip: 0.55,
      coat: 0xcf9455,
      belly: 0xfbf3e4,
      throat: 0xf7ecd8,
      sock: 0xe8cfa6,
      nose: 0x241812,
      horn: { ...curl.oryx, r: 0.02, ring: 0.2, rings: 70, pts: curl.oryx.pts.map((q) => q.map((v) => v * 0.45)) },
      ear: 0.16,
      flop: 0.7,
      tail: [0.2, 0.04, 0x1c1410],
      graze: 1.8,
      fine: true,
      seed: 9,
      mark: {
        body: (s, h) =>
          s > 0.45
            ? [0xfbf3e4, 0.95]
            : h > 0.26 && h < 0.43 - s * 0.08 && s < 0.4
              ? [0x3a2114, 0.9]
              : h > 0.43 && h < 0.52
                ? [0xe8bf8a, 0.6]
                : null,
        face: (t, up, side) =>
          side > 0.36 && side < 0.66 && up > -0.2 && t > 0.26
            ? [0x3a2114, 0.8]
            : side >= 0.66 || (up > 0.6 && t < 0.4)
              ? [0xfaf0de, 0.8]
              : null
      }
    }),
  /* near white, chocolate legs, black mask */
  oryx: () =>
    beast({
      H: 0.78,
      L: 1.3,
      D: 0.54,
      W: 0.42,
      neck: [0.52, 0.86],
      head: 0.42,
      dip: 0.7,
      coat: 0xe4d9c4,
      belly: 0xf4eee0,
      throat: 0xc9a47c,
      spine: 0.25,
      sock: 0x4a2e1e,
      nose: 0xe8ddca,
      horn: curl.oryx,
      withers: 0.05,
      ear: 0.17,
      flop: 0.8,
      tail: [0.52, 0.05, 0xd8c9ae, 0x1c1410],
      graze: 1.6,
      seed: 11,
      mark: {
        body: (s, h) => (h > 0.15 && h < 0.26 && s < 0.36 ? [0x5a3a26, 0.75] : null),
        neck: (k, up) => (up < -0.8 ? [0x3a2418, 0.85] : null),
        face: (t, up, side) =>
          (up > 0.35 && side < 0.44 && t > 0.1 && t < 0.72) || (side > 0.5 && up > -0.2 && t > 0.2 && t < 0.58) ? [0x1c130e, 0.95] : null
      }
    }),
  ibex: () =>
    beast({
      H: 0.6,
      L: 1.12,
      D: 0.52,
      W: 0.42,
      neck: [0.36, 0.85],
      head: 0.34,
      dip: 0.6,
      coat: 0x94795a,
      belly: 0xcab89a,
      throat: 0x7a6248,
      spine: 1,
      sock: 0x2c2018,
      nose: 0x2a201a,
      horn: curl.ibex,
      ear: 0.13,
      flop: 0.9,
      tail: [0.16, 0.05, 0x241a14],
      thick: 1.15,
      leg: 1.2,
      knee: 1.12,
      beard: 0.11,
      graze: 1.6,
      seed: 13,
      mark: {
        body: (s, h) => (s < -0.3 && h < 0.75 ? [0x4a3626, 0.55 * edge(-s, 0.3, 0.46)] : h > 0.2 && h < 0.3 ? [0x3a2a1e, 0.6] : null),
        shank: (k, front) => (k < 0.62 && !front ? [0xe6dac4, 0.6] : null)
      }
    }),
  /* a red fox: black stockings, white bib, white tip to the brush */
  fox: () =>
    beast({
      H: 0.28,
      L: 0.62,
      D: 0.2,
      W: 0.185,
      neck: [0.18, 0.5],
      head: 0.23,
      dip: 0.2,
      coat: 0xa9562a,
      belly: 0xf0e8dc,
      throat: 0xf6efe4,
      sock: 0x1d1512,
      nose: 0x120d0b,
      ear: 0.11,
      flop: 0.35,
      tip: 0x1a1210,
      tail: [0.32, 0.12, 0xa9562a, 0xf6f0e6],
      thick: 1.25,
      leg: 1.12,
      lean: 0.6,
      hoof: 0x15100e,
      graze: 1.2,
      seed: 15,
      mark: { face: (t, up, side) => (up < -0.15 || (side > 0.55 && t > 0.3) ? [0xf8f2ea, 0.9] : null) }
    }),
  /* the Shadow Panther of the bamboo: black on black, and two lamps for eyes */
  panther: () =>
    beast({
      H: 0.44,
      L: 1.2,
      D: 0.36,
      W: 0.3,
      neck: [0.28, 0.42],
      head: 0.27,
      skull: 0.2,
      dip: 0.3,
      coat: 0x24222e,
      belly: 0x1a1820,
      throat: 0x1e1c26,
      sock: 0x131218,
      nose: 0x0a090c,
      spine: 0.3,
      ear: 0.085,
      flop: 0.55,
      tail: [0.92, 0.055, 0x1c1a24],
      thick: 1.35,
      leg: 1.4,
      knee: 1.05,
      pad: 1.25,
      hoof: 0x0e0d12,
      lean: 1.25,
      withers: 0.05,
      graze: 1.2,
      lamp: 0xffd23a,
      fine: true,
      seed: 31,
      mark: {
        /* rosettes that only show where light lies on them */
        body: (s, h, up) => {
          const a = s * 15 + Math.sin(h * 9) * 0.6,
            b = h * 6 + (Math.round(a) % 2) * 0.5,
            d = Math.hypot(a - Math.round(a), b - Math.round(b));
          return up > -0.7 && h > 0.2 && d > 0.2 && d < 0.4 ? [0x0c0b10, 0.85] : d <= 0.2 ? [0x3a3548, 0.5] : null;
        },
        shank: (k) => (Math.sin(k * 40) > 0.5 ? [0x0c0b10, 0.5] : null)
      },
      load: (H, D, W, L, { head, at, hw }) => {
        /* whiskers, and teeth that show */
        const a = [];
        for (const k of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            const [z, y] = at(0.88 - i * 0.05, -hw * 0.04),
              g = new THREE.CylinderGeometry(0.0012, 0.003, 0.17, 3).toNonIndexed();
            g.rotateZ((Math.PI / 2) * 0.92 + i * 0.09);
            if (k > 0) g.scale(-1, 1, 1);
            g.translate(k * (hw * 0.25 + 0.085), y - i * 0.006, z + 0.02);
            a.push(head(solid(g, 0xc8c4d8)));
          }
          const [z, y] = at(0.93, -hw * 0.3),
            f = new THREE.ConeGeometry(0.0085, 0.05, 5).rotateX(Math.PI).toNonIndexed();
          f.translate(k * hw * 0.16, y, z);
          a.push(head(solid(f, 0xf4ecd8)));
        }
        return a;
      }
    }),
  /* the Ancient Frost Beast: something between an aurochs and a mammoth, older than the ice that has grown on it */
  frost: () =>
    beast({
      H: 0.92,
      L: 1.95,
      D: 1.08,
      W: 0.98,
      neck: [0.62, 0.16],
      head: 0.78,
      skull: 0.46,
      dip: 0.72,
      coat: 0xb4c8de,
      belly: 0x5f7a9a,
      throat: 0x6f8aaa,
      sock: 0x4a6080,
      nose: 0x26303e,
      spine: 0.15,
      hump: 0.55,
      withers: 0.14,
      ear: 0.2,
      flop: 1.1,
      horn: {
        r: 0.13,
        col: 0x4a5a74,
        end: 0xdcf2ff,
        ring: 0.14,
        rings: 60,
        pts: [
          [0.06, -0.02, 0.05],
          [0.46, 0.12, 0.12],
          [0.78, 0.02, -0.14],
          [0.82, -0.28, -0.46],
          [0.56, -0.36, -0.74],
          [0.4, -0.18, -0.86]
        ]
      },
      tail: [0.6, 0.12, 0x8fa8c4],
      thick: 1.12,
      leg: 2.1,
      knee: 1.1,
      pad: 1.2,
      hoof: 0x2c3a4e,
      lean: 0.4,
      beard: 0.5,
      mane: 0xa8bcd4,
      graze: 1.1,
      lamp: 0x7ff0ff,
      seed: 41,
      mark: {
        body: (s, h) => (h > 0.86 ? [0xf2f9ff, 0.8] : Math.sin(s * 60 + h * 9) > 0.72 && h < 0.55 ? [0x46607e, 0.55] : null),
        face: (t, up) => (up > 0.45 && t < 0.5 ? [0xeef7ff, 0.75] : null)
      },
      load: (H, D, W, L, { body }) => {
        /* blades of ice along its back, and a fringe of frozen hair under it */
        const a = [],
          q = seeded(43);
        for (let i = 0; i < 19; i++) {
          const t = i / 18,
            h = 0.28 + 0.5 * Math.sin(t * 3.1) * (0.7 + q() * 0.5),
            g = new THREE.ConeGeometry(0.07 + q() * 0.06, h, 5).toNonIndexed();
          g.computeVertexNormals();
          g.rotateX(0.55 + q() * 0.3);
          g.rotateZ((q() - 0.5) * 0.8);
          g.translate((q() - 0.5) * W * 0.5, H + D * (1.02 + 0.2 * Math.sin((1 - t) * 2.4)) + h * 0.22, (-0.42 + t * 0.84) * L);
          const s = solid(g, i % 3 ? 0xbfe6ff : 0x7fc4ff);
          s.attributes.aGlow.array.fill(0.28);
          a.push(body(s));
        }
        for (let i = 0; i < 40; i++) {
          const k = i % 2 ? 1 : -1,
            t = i / 39,
            h = 0.3 + q() * 0.36,
            g = new THREE.ConeGeometry(0.05, h, 4).rotateX(Math.PI).toNonIndexed();
          g.translate(k * W * (0.36 + q() * 0.1), H + D * 0.12 - h * 0.35, (-0.4 + t * 0.8) * L);
          a.push(body(solid(g, i % 3 ? 0x8fa8c4 : 0xdcecfa)));
        }
        return a;
      }
    }),
  walkerA: () => walker(0xd8ccb4, 0xa33a2c, 0x5a3a26, 0x9a6846, 21),
  walkerB: () => walker(0x3f5568, 0xe8e0cc, 0xb07a3a, 0x7a4e34, 23)
};
/* both copies share one set of corners; the first `fine` entries of the index draw the full animal, the rest the plain one */
const made = {};
export function animalGeometry(k) {
  if (made[k]) return made[k];
  const full = SPECIES[k]();
  light = true;
  const plain = SPECIES[k]();
  light = false;
  const g = mergeGeometries([full, plain]);
  g.userData = { fine: full.index.count, plain: plain.index.count };
  return (made[k] = g);
}
const LIVING = { rough: 0.94, ao: 0, mask: false, sway: GAIT, pars: GAIT_PARS };
/* hair for the animals, woven cloth for the people who walk with them */
export const animalMat = (cloth) => {
  const m = stdMat(cloth ? 'weave' : 'fur', Object.assign({ lift: cloth ? 1.9 : 1.42 }, LIVING));
  m.roughnessMap = null;
  m.normalScale.set(cloth ? 0.5 : 0.85, cloth ? 0.5 : 0.85);
  return m;
};
export function animalDepth() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = { value: 0 };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; ${GAIT_PARS}`)
      .replace('#include <begin_vertex>', `vec3 transformed=position; ${GAIT}`);
  };
  return m;
}
/* n animals of one kind in one draw call. far: the plain copy, without a shadow */
export function animalMesh(k, n, mat, depth, far) {
  const src = animalGeometry(k),
    { fine, plain } = src.userData,
    g = new THREE.BufferGeometry();
  for (const a in src.attributes) g.setAttribute(a, src.attributes[a]);
  g.setIndex(src.index);
  g.setDrawRange(far ? fine : 0, far ? plain : fine);
  const gait = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  gait.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aG', gait);
  const m = new THREE.InstancedMesh(g, mat, n);
  m.frustumCulled = false;
  m.userData.gait = gait;
  if (!far) {
    m.customDepthMaterial = depth;
    m.castShadow = true;
    m.onBeforeShadow = () => g.setDrawRange(fine, plain);
    m.onAfterShadow = () => g.setDrawRange(0, fine);
  }
  return m;
}
