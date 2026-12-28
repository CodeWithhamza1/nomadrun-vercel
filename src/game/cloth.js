import * as THREE from 'three';
import { clamp, smooth } from '../core/helpers.js';
import { U, stage } from '../render/stage.js';

/* Everything on the runner that is made of cloth and moves by itself: the cloak, the scarf, the tunic or robe.

   The body is a set of capsules, one for each limb and each piece of gear. Cloth never asks a capsule "how do I get out of
   you by the shortest way", because the shortest way out of a leg is often through the front of it. Each thread of the cloak
   has one direction that is outward, and is kept on that side of everything he is made of, and on the inner side of
   everything he wears over it. So it cannot slip through a limb, however fast that moves. */

const _p = new THREE.Vector3(),
  _q = new THREE.Vector3(),
  SIZE = 14;

/* tapered capsules in world space */
export class Shapes {
  constructor(max = 48) {
    this.D = new Float32Array(max * SIZE);
    this.E = new Float32Array(16 * SIZE);
    this.db = new Float32Array(5); // the box around all of them
    this.eb = new Float32Array(5);
    this.n = this.m = 0;
    this.back = new Float32Array(3); // straight out of his back: the way in which what he carries presses on the cloak
  }
  reset() {
    this.n = this.m = 0;
    for (const b of [this.db, this.eb]) {
      b[0] = b[2] = 99;
      b[1] = b[3] = b[4] = -99;
    }
  }
  /* from a to b in the space of a joint, with a radius at each end. over: worn on top of the cloak */
  add(joint, ax, ay, az, bx, by, bz, ra, rb, over = false) {
    const D = over ? this.E : this.D,
      o = (over ? this.m++ : this.n++) * SIZE,
      m = joint.matrixWorld,
      s = m.getMaxScaleOnAxis();
    _p.set(ax, ay, az).applyMatrix4(m);
    _q.set(bx, by, bz).applyMatrix4(m);
    ra *= s;
    rb *= s;
    D[o] = _p.x;
    D[o + 1] = _p.y;
    D[o + 2] = _p.z;
    D[o + 3] = _q.x - _p.x;
    D[o + 4] = _q.y - _p.y;
    D[o + 5] = _q.z - _p.z;
    D[o + 6] = ra;
    D[o + 7] = rb - ra;
    const r = Math.max(ra, rb) * 1.2 + 0.03;
    D[o + 9] = Math.min(_p.x, _q.x) - r;
    D[o + 10] = Math.max(_p.x, _q.x) + r;
    D[o + 11] = Math.min(_p.y, _q.y) - r;
    D[o + 12] = Math.max(_p.y, _q.y) + r;
    D[o + 13] = over ? 99 : Math.max(_p.z, _q.z) + r; // behind this there is nothing of him
    const b = over ? this.eb : this.db;
    b[0] = Math.min(b[0], D[o + 9]);
    b[1] = Math.max(b[1], D[o + 10]);
    b[2] = Math.min(b[2], D[o + 11]);
    b[3] = Math.max(b[3], D[o + 12]);
    b[4] = Math.max(b[4], D[o + 13]);
  }
}
/* How far a point must move along h to clear all capsules in D. side 1: out of the body, along the outward direction of its
   thread. side -1: in under what he wears over the cloak.
   Around each shape the demand falls off along a slope, as cloth does over a knee, instead of ending in a step. */
let near = 0; // whether the last point was close to anything
/* This is asked thousands of times in every picture. Numbers that are handed over or given back one by one become objects,
   which have to be cleared away again and make the game hesitate, so points and directions are given as places in a list, and
   the gap and the answer lie here */
const io = new Float64Array(2),
  GAP = 0,
  MOVE = 1,
  way = new Float32Array(3);
/* the point at A[a], the direction at H[b] */
function clear(D, n, box, side, A, a, H, b) {
  near = 0;
  io[MOVE] = 0;
  const x = A[a],
    y = A[a + 1],
    z = A[a + 2];
  if (z > box[4] || x < box[0] || x > box[1] || y < box[2] || y > box[3]) return;
  const end = n * SIZE,
    hx = H[b],
    hy = H[b + 1],
    hz = H[b + 2],
    gap = io[GAP];
  let move = 0;
  for (let o = 0; o < end; o += SIZE) {
    const px = x + hx * move,
      py = y + hy * move;
    if (z > D[o + 13] || px < D[o + 9] || px > D[o + 10] || py < D[o + 11] || py > D[o + 12]) continue;
    near = 1;
    const wx = px - D[o],
      wy = py - D[o + 1],
      wz = z + hz * move - D[o + 2],
      dx = D[o + 3],
      dy = D[o + 4],
      dz = D[o + 5],
      wh = wx * hx + wy * hy + wz * hz,
      dh = dx * hx + dy * hy + dz * hz,
      /* seen along h */
      ux = dx - dh * hx,
      uy = dy - dh * hy,
      uz = dz - dh * hz,
      vx = wx - wh * hx,
      vy = wy - wh * hy,
      vz = wz - wh * hz,
      uu = ux * ux + uy * uy + uz * uz;
    let s = uu > 1e-6 ? (vx * ux + vy * uy + vz * uz) / uu : dh > 0 === side > 0 ? 1 : 0;
    s = s < 0 ? 0 : s > 1 ? 1 : s;
    const r = D[o + 6] + D[o + 7] * s + gap,
      ex = vx - ux * s,
      ey = vy - uy * s,
      ez = vz - uz * s,
      e2 = ex * ex + ey * ey + ez * ez,
      R = r * 1.2;
    if (e2 >= R * R) continue;
    const e = Math.sqrt(e2),
      t = (e / r - 0.82) / 0.38,
      dome = (e < r ? Math.sqrt(r * r - e2) : 0) - (t > 0 ? t * t * 0.3 : 0),
      need = s * dh + side * dome - wh;
    if (need * side > 0) move += need;
  }
  io[MOVE] = move;
}

/* A sheet of cloth hung from a row of points.
   Forces: gravity on its weight, the air it is dragged through (by the area each piece turns to it), and the pull of a body
   that speeds up under it. Limits: threads that do not stretch, a cross weave that resists shear, and a stiffness that keeps
   folds round. */
export class Cloth {
  /* wide(v): width of the cut at v (0 top, 1 hem); fold(u, v): height of the small pleats pressed into it, in metres;
     weight: kg per square metre; stiff: 0 silk, 1 felt; out(t): outward direction of the thread at t (-1..1), in body space */
  constructor(o) {
    const { cols: C, rows: R, len, wide } = o,
      n = C * R;
    Object.assign(this, o, { n, fresh: true, P: new Float32Array(n * 3), V: new Float32Array(n * 3), Q: new Float32Array(n * 3) });
    this.N = new Float32Array(n * 3);
    this.H = new Float32Array(C * 3);
    this.seg = len / (R - 1);
    this.across = Array.from({ length: R }, (_, r) => wide(r / (R - 1)) / (C - 1));
    this.half = Array.from({ length: R }, (_, r) => o.natural(r / (R - 1)) / 2);
    this.scale = 1;
    this.edge = new Float32Array(3); // where the first pin was
    /* links: i, j, rest, how firmly. The rest shape is the flat cut of the cloth */
    const L = [],
      X = (r, c) => (c / (C - 1) - 0.5) * wide(r / (R - 1)),
      link = (r, c, q, d, k) => {
        if (q >= R || d < 0 || d >= C) return;
        L.push(r * C + c, q * C + d, Math.hypot(X(r, c) - X(q, d), (q - r) * this.seg), k);
      };
    for (let r = 0; r < R; r++)
      for (let c = 0; c < C; c++) {
        link(r, c, r + 1, c, 1);
        if (r) link(r, c, r, c + 1, -0.9); // the cross threads give way when pushed together: that is where folds come from
        link(r, c, r + 1, c + 1, 0.35);
        link(r, c, r + 1, c - 1, 0.35);
      }
    this.links = new Float32Array(L);
    /* the drawn cloth has a point between every two */
    const f = o.fine === false ? 1 : 2,
      W = (C - 1) * f + 1,
      Hh = (R - 1) * f + 1;
    this.W = W;
    this.Hh = Hh;
    this.f = f;
    this.geo = new THREE.PlaneGeometry(1, 1, W - 1, Hh - 1);
    this.geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
    this.geo.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    /* sewn pleats, and the pattern in which loose cloth folds */
    this.pleat = new Float32Array(W * Hh);
    this.wave = new Float32Array(W * Hh);
    this.slack = new Float32Array(n);
    this.near = new Uint8Array(n); // points close to something
    this.at = new Int16Array(n).fill(-1); // where on the cloth below it this point lies
    this.turn = 0;
    this.held = 0; // rows that lie under straps
    this.wrap = 0; // 1: wrapped tight round him, in a roll
    this.gust = new Float32Array(n * 3);
    this.T = new Float32Array(n * 3); // the threads as they are drawn
    for (let r = 0; r < Hh; r++)
      for (let c = 0; c < W; c++) {
        const u = c / (W - 1),
          v = r / (Hh - 1);
        if (o.fold) this.pleat[r * W + c] = o.fold(u, v);
        if (o.folds) this.wave[r * W + c] = 0.5 + 0.5 * Math.cos(u * 6.28318 * o.folds + Math.sin(v * 3.2 + u * 5) * 0.55 + 0.4);
      }
    this.mesh = new THREE.Mesh(this.geo, o.mat);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false; // its box changes with every frame
    stage.scene.add(this.mesh);
  }
  /* outward directions of the threads, turned with the chest. When he lies on his back or slides, "outward" is not into the ground */
  aim(m) {
    const e = m.elements,
      C = this.cols,
      s = 1 / (Math.hypot(e[8], e[9], e[10]) || 1);
    this.scale = Math.hypot(e[4], e[5], e[6]);
    for (let c = 0; c < C; c++) {
      const o = this.out((c / (C - 1)) * 2 - 1);
      let x = (e[0] * o[0] + e[8] * o[1]) * s,
        y = (e[1] * o[0] + e[9] * o[1]) * s,
        z = (e[2] * o[0] + e[10] * o[1]) * s;
      if (y < 0) {
        const low = clamp((-y - 0.3) / 0.5, 0, 1);
        y *= 1 - 0.3 * low;
        z += 0.2 * low;
      } else y *= 0.35; // he leans forward, but cloth is not to be lifted off his back
      const l = 1 / (Math.hypot(x, y, z) || 1);
      this.H[c * 3] = x * l;
      this.H[c * 3 + 1] = y * l;
      this.H[c * 3 + 2] = z * l;
    }
  }
  hang(m) {
    const { cols: C, rows: R, P, H, V } = this;
    for (let c = 0; c < C; c++) {
      _p.copy(this.pins[c]).applyMatrix4(m);
      for (let r = 0; r < R; r++) {
        const i = (r * C + c) * 3,
          d = r * this.seg * this.scale,
          w = (c / (C - 1) - 0.5) * (this.across[r] - this.across[0]) * (C - 1) * 0.6;
        P[i] = _p.x + H[c * 3] * d * 0.3 + w;
        P[i + 1] = Math.max(0.04, _p.y - d * 0.9);
        P[i + 2] = _p.z + H[c * 3 + 2] * d * 0.32;
      }
    }
    V.fill(0);
    this.edge.set(P.subarray(0, 3));
  }
  /* m: matrix of the chest; air: speed of the wind he runs into (m/s); push: [x, z] pull of his own speeding up and slowing down (m/s2);
     S: the shapes; steps: how finely time is cut */
  /* how much the hem is moving, for the sound of it */
  stir() {
    const C = this.cols,
      V = this.V;
    let s = 0;
    for (let c = 0, i = (this.n - C) * 3; c < C; c++, i += 3) s += Math.abs(V[i]) + Math.abs(V[i + 1]) + Math.abs(V[i + 2]);
    return s / C;
  }
  step(dt, m, air, push, S, steps = 2) {
    const { cols: C, rows: R, n, P, V, Q, N, H, links, stiff } = this,
      t = U.uTime.value;
    this.aim(m);
    let still = this.fresh; // hung anew: nothing to follow
    if (this.fresh) {
      this.hang(m);
      this.fresh = false;
      steps = 8;
    }
    const K = this.scale;
    _p.copy(this.pins[0]).applyMatrix4(m);
    const mx = _p.x - this.edge[0],
      my = _p.y - this.edge[1];
    if (Math.abs(mx) + Math.abs(my) > 1.2) {
      still = true;
      this.hang(m);
      steps = 8;
    }
    /* most of a quick step to the side, or of a jump, is taken along by the air around him; the rest the cloth has to catch up.
       It moves with its collar in the same small parts, or the collar would kick it the wrong way */
    const jump = Math.abs(mx) + Math.abs(my) > 1.2,
      cx = jump ? 0 : (mx * this.carry) / steps,
      cy = jump ? 0 : (my * (0.48 + this.carry * 0.4)) / steps;
    const h = Math.min(dt / Math.min(steps, 8), 0.017),
      inv = 1 / h,
      drag = (0.62 / this.weight) * h, // half the density of air times the drag of a flat sheet, by weight
      calm = Math.exp(-0.55 * h),
      GU = this.gust;
    /* gusts run down the cloth */
    for (let r = 1; r < R; r++)
      for (let c = 0; c < C; c++) {
        const v = r / (R - 1),
          i = (r * C + c) * 3;
        GU[i] = Math.sin(t * 4.1 - v * 4 + c * 0.3) * 0.08 * air;
        GU[i + 1] = Math.sin(t * 5.4 - v * 4.6 - c * 0.5) * 0.08 * air;
        /* he shields the middle of his own back */
        GU[i + 2] =
          air *
          (1 - 0.45 * (1 - v) * (1 - Math.abs((c / (C - 1)) * 2 - 1))) *
          (1 + 0.2 * Math.sin(t * 6.1 - v * 5.2 + c * 0.42) + 0.12 * Math.sin(t * 10.3 - v * 8 - c * 0.77));
      }
    /* sideways across his chest: the cloth falls back to the width in which it hangs best */
    const e = m.elements,
      ex = e[0] / K,
      ez = e[2] / K,
      mid = ((C >> 1) * 3) | 0;
    for (let k = 0; k < steps; k++) {
      const part = 1 / (steps - k);
      for (let i = C * 3; i < n * 3; i += 3) {
        P[i] += cx;
        P[i + 1] += cy;
      }
      this.normals(P, N, C, R);
      for (let r = 1; r < R; r++)
        for (let c = 0; c < C; c++) {
          const i = (r * C + c) * 3,
            ax = GU[i] - V[i],
            ay = GU[i + 1] - V[i + 1],
            az = GU[i + 2] - V[i + 2],
            nx = N[i],
            ny = N[i + 1],
            nz = N[i + 2],
            f = ax * nx + ay * ny + az * nz,
            /* the square of the air speed across the cloth, and a little friction along it; never more than would stop it */
            q = clamp(f * Math.min(Math.abs(f), 14) * drag * (C > 3 && r > R - 3 ? 0.6 : 1), -Math.abs(f) * 0.8, Math.abs(f) * 0.8),
            s = 0.05 * drag * Math.min(6, Math.abs(az));
          const w = (((c / (C - 1)) * 2 - 1) * this.half[r] * K - ((P[i] - P[mid]) * ex + (P[i + 2] - P[mid + 2]) * ez)) * this.gather * h;
          V[i] = (V[i] + nx * q + ax * s + (push[0] * h + w * ex)) * calm;
          V[i + 1] = (V[i + 1] + ny * q + ay * s - 9.81 * h) * calm;
          V[i + 2] = (V[i + 2] + nz * q + az * s + push[1] * h + w * ez) * calm;
        }
      Q.set(P);
      for (let i = C * 3; i < n * 3; i++) P[i] += V[i] * h;
      for (let c = 0; c < C; c++) {
        _p.copy(this.pins[c]).applyMatrix4(m);
        const i = c * 3;
        P[i] += (_p.x - P[i]) * part;
        P[i + 1] += (_p.y - P[i + 1]) * part;
        P[i + 2] += (_p.z - P[i + 2]) * part;
      }
      for (let it = 0; it < 3; it++) {
        for (let q = 0; q < links.length; q += 4) {
          const a = links[q],
            i = a * 3,
            j = links[q + 1] * 3,
            dx = P[j] - P[i],
            dy = P[j + 1] - P[i + 1],
            dz = P[j + 2] - P[i + 2],
            d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5,
            e = d - links[q + 2] * K,
            w = links[q + 3];
          /* cloth resists being pulled far more than being pushed together */
          const f =
            ((e > 0 ? Math.abs(w) : w < 0 ? 0.03 : w === 1 ? 0.45 + 0.6 * stiff : w * (0.22 + 0.4 * stiff)) * e) / d / (a < C ? 1 : 2);
          if (a >= C) {
            P[i] += dx * f;
            P[i + 1] += dy * f;
            P[i + 2] += dz * f;
          }
          P[j] -= dx * f;
          P[j + 1] -= dy * f;
          P[j + 2] -= dz * f;
        }
      }
      /* what is strapped or draped over the top of it keeps it against his back */
      const held = Math.max(this.held, this.wrap * (R - 1));
      if (held)
        for (let r = 1; r <= Math.ceil(held); r++) {
          const q = Math.min(1, held - r + 1) * (r < 2 ? 0.6 : 0.45);
          for (let c = 0; c < C; c++) {
            const u = (c / (C - 1)) * 2 - 1;
            const f = q * (1 - 0.9 * (1 - this.wrap) * smooth(clamp((Math.abs(u) - 0.5) / 0.4, 0, 1))); // not where the arms swing
            _p.copy(this.pins[c]);
            _p.x += u * (this.across[r] - this.across[0]) * (C - 1) * 0.4;
            _p.y -= r * this.seg * 0.98;
            _p.z += 0.004;
            _p.applyMatrix4(m);
            const i = (r * C + c) * 3;
            P[i] += (_p.x - P[i]) * f;
            P[i + 1] += (_p.y - P[i + 1]) * f;
            P[i + 2] += (_p.z - P[i + 2]) * f;
          }
        }
      /* stiffness: every point is drawn a little towards the line between its neighbours */
      const b = 0.1 + 0.32 * stiff;
      for (let r = 1; r < R; r++)
        for (let c = 0; c < C; c++) {
          const i = (r * C + c) * 3;
          if (r < R - 1) for (let a = 0; a < 3; a++) P[i + a] += (0.5 * (P[i - C * 3 + a] + P[i + C * 3 + a]) - P[i + a]) * b;
          if (c && c < C - 1) for (let a = 0; a < 3; a++) P[i + a] += (0.5 * (P[i - 3 + a] + P[i + 3 + a]) - P[i + a]) * b * 0.55;
        }
      /* the cloth does not fold through itself: seen from behind, its threads keep their order */
      if (C > 3)
        for (let r = 1; r < R; r++) {
          const min = this.across[r] * K * 0.16;
          for (let c = 0; c < C - 1; c++) {
            const i = (r * C + c) * 3,
              d = (P[i + 3] - P[i]) * ex + (P[i + 5] - P[i + 2]) * ez;
            if (d < min) {
              const q = (min - d) * 0.5;
              P[i] -= ex * q;
              P[i + 2] -= ez * q;
              P[i + 3] += ex * q;
              P[i + 5] += ez * q;
            }
          }
        }
      /* heavy cloth with a braided border does not turn over: it can stream out level, and hardly higher */
      if (C > 3) {
        const most = 0.22 * this.seg * K;
        for (let r = 1; r < R; r++)
          for (let c = 0; c < C; c++) {
            const i = (r * C + c) * 3,
              d = P[i + 1] - P[i + 1 - C * 3] - most;
            if (d > 0) P[i + 1] -= d * 0.5;
          }
      }
      /* and what is strapped down cannot blow up over his shoulders */
      if (this.held)
        for (let r = 1; r < R; r++) {
          const most = this.pins[C >> 1].y - 0.25 * r * this.seg;
          for (let c = 0; c < C; c++) {
            const i = (r * C + c) * 3,
              d = ((P[i] - e[12]) * e[4] + (P[i + 1] - e[13]) * e[5] + (P[i + 2] - e[14]) * e[6]) / (K * K) - most;
            if (d > 0)
              for (let k = 0; k < 3; k++) {
                P[i + k] -= e[4 + k] * d * 0.7;
                Q[i + k] -= e[4 + k] * d * 0.5;
              }
          }
        }
      for (let r = 1; r < R; r++)
        for (let c = 0; c < C; c++) {
          const i = (r * C + c) * 3,
            hx = H[c * 3],
            hy = H[c * 3 + 1],
            hz = H[c * 3 + 2];
          /* no thread is longer than it was cut */
          const j = c * 3,
            dx = P[i] - P[j],
            dy = P[i + 1] - P[j + 1],
            dz = P[i + 2] - P[j + 2],
            far = Math.sqrt(dx * dx + dy * dy + dz * dz),
            most = r * this.seg * K * 1.04;
          if (far > most) {
            const q = most / far;
            P[i] = P[j] + dx * q;
            P[i + 1] = P[j + 1] + dy * q;
            P[i + 2] = P[j + 2] + dz * q;
          }
          let by = 0;
          if (!this.top && S.m) {
            io[GAP] = this.gap;
            clear(S.E, S.m, S.eb, -1, P, i, S.back, 0);
            let b = io[MOVE];
            /* cloth that has blown out far behind is not under it; what is, slips in, it does not jump */
            if (b < -0.05) b = -0.05 * clamp((0.26 + b) / 0.12, 0, 1);
            if (b) {
              P[i] += S.back[0] * b;
              P[i + 1] += S.back[1] * b;
              P[i + 2] += S.back[2] * b;
              Q[i + 2] += S.back[2] * b * 0.8;
            }
            by |= near;
          }
          io[GAP] = this.gap;
          clear(S.D, S.n, S.db, 1, P, i, H, c * 3);
          let a = io[MOVE];
          by |= near;
          if (this.top) {
            clear(S.E, S.m, S.eb, 1, P, i, H, c * 3);
            if (io[MOVE] > a) a = io[MOVE];
            by |= near;
          }
          if (S.skirt) {
            io[GAP] = this.gap + 0.01;
            S.skirt.clear(S.inv, P, i, H, c * 3);
            if (io[MOVE] > a) a = io[MOVE];
            if (S.skirt.close) by = 1;
          }
          this.near[r * C + c] = by;
          if (this.below && k === steps - 1)
            this.at[r * C + c] = this.below.lift(P, i, 0.026, this.at[r * C + c], (r * C + c + this.turn) % 6 === 0);
          const room = r * this.seg * K; // it cannot go further than it hangs down
          if (a > room) a = room;
          if (a) {
            P[i] += hx * a;
            P[i + 1] += hy * a;
            P[i + 2] += hz * a;
            /* being pushed aside does not throw it: only as much speed as a limb has */
            const x = Math.max(0, Math.abs(a) - 2.5 * h) * (a < 0 ? -1 : 1);
            Q[i] += hx * x;
            Q[i + 1] += hy * x;
            Q[i + 2] += hz * x;
          }
          if (P[i + 1] < 0.035) {
            P[i + 1] = 0.035;
            P[i] += (Q[i] - P[i]) * 0.4;
          }
        }
      for (let i = C * 3; i < n * 3; i++) {
        const v = (P[i] - Q[i]) * inv;
        V[i] = v > 16 ? 16 : v < -16 ? -16 : v;
      }
    }
    this.turn++;
    this.edge.set(P.subarray(0, 3));
    if (!(P[n * 3 - 1] > -99)) this.fresh = true; // never let a broken number stay
    /* What is seen follows a breath behind what is worked out, moving along with him: a thread that is caught between two
       limbs for a moment does not flicker */
    const T = this.T,
      soft = still ? 1 : 1 - Math.exp(-46 * dt);
    for (let i = 0; i < n * 3; i += 3) {
      const f = i < C * 3 ? 1 : soft;
      T[i] += mx + (P[i] - T[i] - mx) * f;
      T[i + 1] += my + (P[i + 1] - T[i + 1] - my) * f;
      T[i + 2] += (P[i + 2] - T[i + 2]) * f;
    }
    this.draw(S);
  }
  /* normals of a grid from the differences of its neighbours; they point outward */
  normals(A, N, C, R) {
    for (let r = 0; r < R; r++) {
      const u = r ? -C * 3 : 0,
        d = r < R - 1 ? C * 3 : 0;
      for (let c = 0; c < C; c++) {
        const i = (r * C + c) * 3,
          a = i + (c ? -3 : 0),
          b = i + (c < C - 1 ? 3 : 0),
          p = i + u,
          q = i + d,
          x1 = A[b] - A[a],
          y1 = A[b + 1] - A[a + 1],
          z1 = A[b + 2] - A[a + 2],
          x2 = A[q] - A[p],
          y2 = A[q + 1] - A[p + 1],
          z2 = A[q + 2] - A[p + 2],
          x = y2 * z1 - z2 * y1,
          y = z2 * x1 - x2 * z1,
          z = x2 * y1 - y2 * x1,
          l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
        N[i] = x * l;
        N[i + 1] = y * l;
        N[i + 2] = z * l;
      }
    }
  }
  /* The cloth that is drawn: a smooth curve through the threads, the pleats on its outside, and then once more, point by point,
     the check that nothing of him is outside it. What is drawn is what was checked. */
  draw(S) {
    const { cols: C, rows: R, W, Hh, T: P, H, pleat, f } = this,
      O = this.geo.attributes.position.array,
      N = this.geo.attributes.normal.array;
    if (f === 1) O.set(P);
    else {
      for (let r = 0; r < R; r++) {
        const row = r * 2 * W * 3;
        for (let c = 0; c < C; c++) {
          const i = (r * C + c) * 3,
            o = row + c * 6;
          O[o] = P[i];
          O[o + 1] = P[i + 1];
          O[o + 2] = P[i + 2];
          if (c < C - 1) {
            const a = c ? i - 3 : i,
              e = c < C - 2 ? i + 6 : i + 3;
            O[o + 3] = (9 * (P[i] + P[i + 3]) - P[a] - P[e]) * 0.0625;
            O[o + 4] = (9 * (P[i + 1] + P[i + 4]) - P[a + 1] - P[e + 1]) * 0.0625;
            O[o + 5] = (9 * (P[i + 2] + P[i + 5]) - P[a + 2] - P[e + 2]) * 0.0625;
          }
        }
      }
      const w = W * 6;
      for (let r = 0; r < R - 1; r++)
        for (let c = 0; c < W; c++) {
          const i = r * w + c * 3,
            a = r ? i - w : i,
            e = r < R - 2 ? i + w * 2 : i + w,
            o = i + W * 3;
          O[o] = (9 * (O[i] + O[i + w]) - O[a] - O[e]) * 0.0625;
          O[o + 1] = (9 * (O[i + 1] + O[i + w + 1]) - O[a + 1] - O[e + 1]) * 0.0625;
          O[o + 2] = (9 * (O[i + 2] + O[i + w + 2]) - O[a + 2] - O[e + 2]) * 0.0625;
        }
    }
    /* where the threads lie closer together than they were cut, the cloth between them stands up in a fold */
    const F = this.slack,
      wave = this.wave;
    if (this.folds)
      for (let r = 1; r < R; r++) {
        const cut = this.across[r] * this.scale,
          long = (cut * (C - 1)) / this.folds;
        for (let c = 0; c < C; c++) {
          const i = (r * C + c) * 3,
            a = c ? i - 3 : i,
            b = c < C - 1 ? i + 3 : i,
            dx = P[b] - P[a],
            dy = P[b + 1] - P[a + 1],
            dz = P[b + 2] - P[a + 2],
            q = Math.min(1, Math.sqrt(dx * dx + dy * dy + dz * dz) / ((b - a) / 3) / cut),
            to = Math.min(0.052, long * 0.42 * Math.sqrt(Math.max(0, 1 / (q * q + 0.02) - 1)));
          F[r * C + c] += (to - F[r * C + c]) * 0.35;
        }
      }
    this.normals(O, N, W, Hh);
    const G = this.near;
    for (let r = 1; r < Hh; r++)
      for (let c = 0; c < W; c++) {
        const i = (r * W + c) * 3,
          a = (c / f) | 0,
          b = Math.min(C - 1, a + (c % f)),
          ra = ((r / f) | 0) * C,
          rb = Math.min(R - 1, ((r / f) | 0) + (r % f)) * C,
          l = pleat[r * W + c] + wave[r * W + c] * 0.25 * (F[ra + a] + F[ra + b] + F[rb + a] + F[rb + b]);
        if (l) {
          O[i] += N[i] * l;
          O[i + 1] += N[i + 1] * l;
          O[i + 2] += N[i + 2] * l;
        }
        /* only where one of the threads beside it was close to something */
        if (G[ra + a] | G[ra + b] | G[rb + a] | G[rb + b]) {
          const hx = (way[0] = (H[a * 3] + H[b * 3]) / 2),
            hy = (way[1] = (H[a * 3 + 1] + H[b * 3 + 1]) / 2),
            hz = (way[2] = (H[a * 3 + 2] + H[b * 3 + 2]) / 2);
          io[GAP] = this.skin;
          if (!this.top && S.m) {
            clear(S.E, S.m, S.eb, -1, O, i, S.back, 0);
            let q = io[MOVE];
            if (q) {
              q *= clamp((0.13 + q) / 0.09, 0, 1);
              O[i] += S.back[0] * q;
              O[i + 1] += S.back[1] * q;
              O[i + 2] += S.back[2] * q;
            }
          }
          clear(S.D, S.n, S.db, 1, O, i, way, 0);
          let q = io[MOVE];
          if (this.top) {
            clear(S.E, S.m, S.eb, 1, O, i, way, 0);
            if (io[MOVE] > q) q = io[MOVE];
          }
          if (S.skirt) {
            io[GAP] = this.skin * 2.4;
            S.skirt.clear(S.inv, O, i, way, 0);
            if (io[MOVE] > q) q = io[MOVE];
          }
          if (q > 0.1) q = 0.1;
          if (q) {
            O[i] += hx * q;
            O[i + 1] += hy * q;
            O[i + 2] += hz * q;
          }
        }
        if (this.below) this.below.lift(O, i, 0.016, this.at[ra + a], false);
        if (O[i + 1] < 0.02) O[i + 1] = 0.02;
      }
    this.normals(O, N, W, Hh);
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
  /* Lift point i of A out of this sheet, as it is drawn, onto its outer side. at: the thread it lay on before, so that only the
     cloth around it has to be looked at; all: look everywhere. Gives the thread it lies on now, -1 for none */
  lift(A, i, gap, at, all) {
    const { W, f, cols: C, rows: R } = this,
      O = this.geo.attributes.position.array,
      N = this.geo.attributes.normal.array;
    if (at < 0 && !all) return -1;
    const r0 = (at / C) | 0,
      c0 = at - r0 * C,
      ra = all ? 1 : Math.max(1, r0 - 2),
      rb = all ? R - 1 : Math.min(R - 1, r0 + 2),
      ca = all ? 0 : Math.max(0, c0 - 2),
      cb = all ? C - 1 : Math.min(C - 1, c0 + 2);
    let best = -1,
      on = -1,
      near = 0.02;
    for (let r = ra; r <= rb; r++)
      for (let c = ca; c <= cb; c++) {
        const q = (r * W + c) * f * 3,
          a = O[q] - A[i],
          b = O[q + 1] - A[i + 1],
          e = O[q + 2] - A[i + 2],
          d = a * a + b * b + e * e;
        if (d < near) {
          near = d;
          best = q;
          on = r * C + c;
        }
      }
    if (best < 0) return -1;
    const d = (A[i] - O[best]) * N[best] + (A[i + 1] - O[best + 1]) * N[best + 1] + (A[i + 2] - O[best + 2]) * N[best + 2],
      side = near - d * d; // how far beside that point
    if (d >= gap || side > 0.0064) return on;
    const q = gap - d;
    A[i] += N[best] * q;
    A[i + 1] += N[best + 1] * q;
    A[i + 2] += N[best + 2] * q;
    return on;
  }
}

/* The body is drawn with bones, these skirts are not. If both wore the very same material, three.js would change its shader back
   and forth in every picture, and work out each time which one it needs. This is the same material, colour and all, that the
   renderer remembers as one of its own */
const alike = (mat) => Object.create(mat),
  shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });

/* A tunic or a robe: rings of cloth round the hips. Seen from above, each ring is stretched round the legs inside it like a
   band, so a knee that comes forward carries the cloth with it, and between the knees it spans. Along its length the cloth
   keeps its length: where a knee lifts it, the hem comes up. It swings after his movements and streams back in the wind. */
export class Skirt {
  /* prof: [radius, height] from waist to hem; flat: depth compared to width; n pleats of height amp; trim: height of the border */
  constructor(o) {
    const seg = o.seg || 44,
      R = o.prof.length;
    Object.assign(this, o, { seg, R });
    this.r = new Float32Array(seg * R);
    this.v = new Float32Array(seg * R);
    this.y = new Float32Array(seg * R);
    this.need = new Float32Array(seg * R);
    this.far = new Float32Array(seg * R); // as drawn
    this.low = -9;
    this.sin = new Float32Array(seg);
    this.cos = new Float32Array(seg);
    this.wave = new Float32Array(seg);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * 6.28318530718;
      this.sin[i] = Math.sin(a);
      this.cos[i] = Math.cos(a); // 1 at the back
      this.wave[i] = Math.cos(a * o.n) + 0.35 * Math.cos(a * (o.n * 2 - 3) + 1);
    }
    this.L = o.prof.map((q, j) => (j ? Math.hypot(q[0] - o.prof[j - 1][0], q[1] - o.prof[j - 1][1]) : 0));
    this.rest = new Float32Array(seg * R);
    this.next = Int16Array.from({ length: seg }, (_, i) => (i + 1) % seg);
    this.last = Int16Array.from({ length: seg }, (_, i) => (i + seg - 1) % seg);
    for (let j = 0; j < R; j++)
      for (let i = 0; i < seg; i++) this.rest[j * seg + i] = o.prof[j][0] / Math.hypot(this.sin[i], this.cos[i] / o.flat);
    for (let j = 0; j < R; j++)
      for (let i = 0; i < seg; i++) {
        this.r[j * seg + i] = this.rest[j * seg + i];
        this.y[j * seg + i] = o.prof[j][1];
      }
    /* the points are shared by the cloth and its border; the border is the last ring again, a finger outside */
    const W = seg + 1,
      n = W * (R + 2),
      idx = [],
      tdx = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const uv = new Float32Array(n * 2);
    let len = 0;
    for (let j = 0; j < R; j++) {
      len += this.L[j];
      for (let i = 0; i < W; i++) {
        uv[(j * W + i) * 2] = (i / seg) * Math.round(o.prof[R - 1][0] * 6.28 * 5.2);
        uv[(j * W + i) * 2 + 1] = -len * 5.2;
      }
    }
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < W; i++) {
        uv[((R + k) * W + i) * 2] = (i / seg) * o.motif;
        uv[((R + k) * W + i) * 2 + 1] = 1 - k;
      }
    const strip = (to, a) => {
      for (let i = 0; i < seg; i++) to.push(a + i, a + i + W, a + i + 1, a + i + 1, a + i + W, a + i + W + 1);
    };
    for (let j = 0; j < R - 1; j++) strip(idx, j * W);
    strip(tdx, R * W);
    this.group = new THREE.Group();
    [
      [idx, alike(o.mat)],
      [tdx, alike(o.border)]
    ].forEach(([ix, mat]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', this.pos);
      g.setAttribute('normal', this.nor);
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(ix);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true;
      m.customDepthMaterial = shade;
      m.frustumCulled = false;
      m.userData.live = true; // not to be fused with the stiff parts
      this.group.add(m);
    });
    this.balls = new Float32Array(30 * 6); // x, y, z, r, bottom, top
    this.nb = 0;
    this.strips = [];
    this.W = W;
  }
  /* a ribbon that lies on this cloth: at angle a (0 at the back), w wide, down to ring n */
  strip(a, w, n, mat) {
    const rows = Math.ceil(n) + 1,
      q = rows * 3,
      g = new THREE.BufferGeometry(),
      uv = new Float32Array(q * 2),
      ix = [];
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < 3; i++) {
        uv[(j * 3 + i) * 2] = i * 0.25;
        uv[(j * 3 + i) * 2 + 1] = -j * 0.35;
        if (i < 2 && j < rows - 1) {
          const o = j * 3 + i;
          ix.push(o, o + 3, o + 1, o + 1, o + 3, o + 4);
        }
      }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(q * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(q * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(ix);
    const m = new THREE.Mesh(g, alike(mat));
    m.frustumCulled = false;
    m.userData.live = true;
    this.group.add(m);
    this.strips.push({ m, a, w, n, rows });
    return m;
  }
  lay() {
    const { seg, R, W } = this,
      P = this.pos.array,
      N = this.nor.array,
      t = U.uTime.value;
    for (const { m, a, w, n, rows } of this.strips) {
      if (!m.visible) continue;
      const O = m.geometry.attributes.position.array,
        M = m.geometry.attributes.normal.array;
      for (let j = 0; j < rows; j++) {
        const jj = Math.min(n, j),
          j0 = Math.min(R - 2, Math.floor(jj)),
          fj = jj - j0,
          mid = (((a / 6.28318530718 + 2) % 1) * seg) % seg,
          rad = Math.max(0.12, this.far[j0 * seg + (Math.round(mid) % seg)]);
        for (let i = 0; i < 3; i++) {
          let u = mid + (((i - 1) * w) / 2 / rad / 6.28318530718) * seg;
          if (u < 0) u += seg;
          if (u >= seg) u -= seg;
          const i0 = Math.floor(u),
            fi = u - i0,
            q = (j * 3 + i) * 3,
            /* it lies flat at the belt and lifts a little towards its end */
            up = 0.007 + (jj > 1 ? 0.004 * (jj - 1) * (0.7 + 0.5 * Math.sin(t * 9 - j * 1.1 + a * 3)) : 0);
          for (let k = 0; k < 3; k++) {
            const A = (j0 * W + i0) * 3 + k,
              B = A + W * 3,
              v = (P[A] * (1 - fi) + P[A + 3] * fi) * (1 - fj) + (P[B] * (1 - fi) + P[B + 3] * fi) * fj,
              nn = (N[A] * (1 - fi) + N[A + 3] * fi) * (1 - fj) + (N[B] * (1 - fi) + N[B + 3] * fi) * fj;
            O[q + k] = v + nn * up;
            M[q + k] = nn;
          }
        }
      }
      m.geometry.attributes.position.needsUpdate = m.geometry.attributes.normal.needsUpdate = true;
    }
  }
  /* how far out the cloth is at angle a and height Y, in the space of the hips; 0 above and below it */
  radius(a, Y) {
    const { seg, R, y, far } = this;
    let u = (((a / 6.28318530718 + 2) % 1) * seg) % seg;
    const i = Math.floor(u) % seg,
      i2 = (i + 1) % seg,
      f = u - Math.floor(u);
    let hi = y[i];
    if (Y > hi) return 0;
    for (let j = 1; j < R; j++) {
      const lo = y[j * seg + i] * (1 - f) + y[j * seg + i2] * f;
      if (Y >= lo) {
        const g = (hi - Y) / (hi - lo || 1),
          r = (k) => far[k * seg + i] * (1 - f) + far[k * seg + i2] * f;
        return r(j - 1) + (r(j) - r(j - 1)) * g;
      }
      hi = Math.min(hi, lo);
    }
    return 0;
  }
  /* legs, as spheres along each bone, in the space of the hips */
  reset() {
    this.nb = 0;
  }
  limb(inv, joint, ax, ay, az, bx, by, bz, ra, rb, k) {
    _p.set(ax, ay, az).applyMatrix4(joint.matrixWorld).applyMatrix4(inv);
    _q.set(bx, by, bz).applyMatrix4(joint.matrixWorld).applyMatrix4(inv);
    for (let i = 0; i <= k; i++) {
      const t = i / k,
        b = this.balls,
        o = this.nb++ * 6,
        r = ra + (rb - ra) * t;
      b[o] = _p.x + (_q.x - _p.x) * t;
      b[o + 1] = _p.y + (_q.y - _p.y) * t;
      b[o + 2] = _p.z + (_q.z - _p.z) * t;
      b[o + 3] = r;
      b[o + 4] = b[o + 1] - r;
      b[o + 5] = b[o + 1] + r;
    }
  }
  /* how far out the body reaches at height y in direction i */
  reach(i, y) {
    const s = this.sin[i],
      c = this.cos[i],
      B = this.balls,
      end = this.nb * 6;
    let far = 0;
    for (let o = 0; o < end; o += 6) {
      if (B[o + 4] > y || B[o + 5] < y) continue;
      const dy = B[o + 1] - y,
        rr = B[o + 3] * B[o + 3] - dy * dy,
        a = B[o] * s + B[o + 2] * c,
        d2 = B[o] * B[o] + B[o + 2] * B[o + 2] - a * a;
      if (d2 >= rr) continue;
      const t = a + Math.sqrt(rr - d2);
      if (t > far) far = t;
    }
    return far;
  }
  /* m: matrix of the hips; wind: 0..1 how hard the air presses on him; ax, ay: how he is thrown sideways and up (m/s2); press(i, y): something worn over it */
  step(dt, wind, ax, ay, sway, press, m) {
    const { seg, R, r, v, y, need, L, cos, sin, rest, next, last } = this,
      t = U.uTime.value,
      h = Math.min(dt, 0.022),
      /* which way is down for it, when he leans, slides or falls: it lies on his legs above and sags towards the ground below */
      e = m.elements,
      gx = -e[1],
      gz = -e[9],
      floor = e[13] - 0.022;
    /* where it wants to hang, ring by ring from the waist down */
    for (let j = 1; j < R; j++) {
      const row = j * seg,
        up = row - seg,
        q = j / (R - 1);
      for (let i = 0; i < seg; i++) {
        const o = row + i,
          pr = r[up + i],
          py = y[up + i],
          back = cos[i];
        let base = rest[o] * (1 + q * wind * (back > 0 ? 0.55 * back * back : 0.16 * back));
        base += q * q * (Math.sin(t * 8.2 - q * 3 + i * 0.5) * 0.012 * wind + sin[i] * sway * 0.05);
        const lie = (sin[i] * gx + back * gz) * q;
        base *= lie < 0 ? Math.max(0.45, 1 + lie * 0.75) : 1 + lie * 0.35;
        /* below something that holds it out, it falls straight */
        base = Math.max(base, pr - L[j] * (lie < 0 ? 0.35 - lie * 0.5 : 0.35));
        const out = clamp(base - pr, -L[j] * 0.94, L[j] * 0.94);
        const yy = py - Math.sqrt(L[j] * L[j] - out * out);
        need[o] = this.reach(i, yy) + this.gap;
        /* spring towards it; thrown about by his own movement, more the lower it hangs */
        const push =
          clamp(-clamp(ax, -40, 40) * sin[i] * 0.011 - clamp(Math.min(0, ay) * 0.009, -0.16, 0) - Math.max(0, ay) * 0.004, -0.4, 0.4) * q;
        v[o] += ((base - r[o]) * 95 - 11 * v[o] + push * 60) * h;
        r[o] += clamp(v[o], -3, 3) * h;
      }
      /* the band: nowhere inside a leg, and drawn straight between the places that hold it out */
      for (let i = 0; i < seg; i++) if (r[row + i] < need[row + i]) r[row + i] = need[row + i];
      for (let k = 0; k < 4; k++)
        for (let e = 0; e < 2; e++)
          for (let i = e; i < seg; i += 2) {
            const a = 0.5 * (r[row + last[i]] + r[row + next[i]]) - 0.0025;
            if (r[row + i] < a) r[row + i] = a;
          }
      for (let i = 0; i < seg; i++) {
        const o = row + i,
          pr = r[up + i];
        if (press) {
          const m = press(i, y[up + i] - L[j] * 0.5);
          if (r[o] > m) r[o] = Math.max(m, need[o]);
        }
        const dip = e[1] * sin[i] + e[9] * cos[i];
        if (dip < -0.05) r[o] = Math.min(r[o], Math.max(need[o], (floor + e[5] * y[up + i]) / -dip));
        /* cloth cannot jump further out than its own length */
        r[o] = clamp(r[o], pr - L[j] * 0.96, pr + L[j] * 0.96);
        const d = r[o] - pr;
        y[o] = y[up + i] - Math.sqrt(Math.max(0.0004, L[j] * L[j] - d * d));
        /* a knee that comes up higher than the cloth can fall over it takes the cloth up with it */
        if (need[o] > this.gap && this.reach(i, y[o]) + this.gap * 0.5 > r[o])
          for (let e = 0.2; e > -0.85; e -= 0.15) {
            const rr = pr + L[j] * Math.cos(e),
              yy = y[up + i] - L[j] * Math.sin(e);
            r[o] = rr;
            y[o] = yy;
            if (this.reach(i, yy) + this.gap * 0.5 <= rr) break;
          }
        if (v[o] < 0 && r[o] <= need[o] + 0.001) v[o] = 0;
      }
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < seg; i++) {
          const a = 0.5 * (y[row + last[i]] + y[row + next[i]]) - 0.012;
          if (y[row + i] < a) y[row + i] = a;
        }
    }
    this.draw();
  }
  /* For the cloak: how far a point in the world must move along h to lie outside this cloth as it is drawn.
     inv: from the world to the hips. Points, directions and the answer as in clear() above */
  clear(inv, A, at, H, on) {
    this.close = 0;
    io[MOVE] = 0;
    const e = inv.elements,
      gap = io[GAP],
      x = A[at],
      y = A[at + 1],
      z = A[at + 2],
      hx = H[on],
      hy = H[on + 1],
      hz = H[on + 2],
      Y = e[1] * x + e[5] * y + e[9] * z + e[13];
    if (Y > this.y[0] || Y < this.low - 0.09) return;
    const { seg, R, far, y: Y0 } = this,
      X = e[0] * x + e[4] * y + e[8] * z + e[12],
      Z = e[2] * x + e[6] * y + e[10] * z + e[14],
      ax = e[0] * hx + e[4] * hy + e[8] * hz,
      ay = e[1] * hx + e[5] * hy + e[9] * hz,
      az = e[2] * hx + e[6] * hy + e[10] * hz,
      aa = ax * ax + az * az;
    if (aa < 0.05) return;
    const b = (X * ax + Z * az) / aa,
      c2 = X * X + Z * Z;
    if (b > 0 && c2 > (this.wide + gap) * (this.wide + gap)) return;
    this.close = 1;
    let q = 0,
      fade = 1;
    for (let k = 0; k < 2; k++) {
      const px = X + ax * q,
        pz = Z + az * q,
        py = Y + ay * q;
      let u = (Math.atan2(px, pz) / 6.28318530718) * seg;
      if (u < 0) u += seg;
      const i = Math.floor(u) % seg,
        i2 = (i + 1) % seg,
        f = u - Math.floor(u);
      /* down the rings until the height of the point is reached; ya and yb are the heights above and below it, ja and jb their rings */
      let rr = 0,
        ja = 0,
        ya = Y0[i] + (Y0[i2] - Y0[i]) * f;
      if (py > ya) return;
      for (let j = 1; j < R; j++) {
        const jb = j * seg,
          yb = Y0[jb + i] + (Y0[jb + i2] - Y0[jb + i]) * f;
        if (py >= yb) {
          const ra = far[ja + i] + (far[ja + i2] - far[ja + i]) * f,
            rb = far[jb + i] + (far[jb + i2] - far[jb + i]) * f;
          rr = ra + ((rb - ra) * (ya - py)) / (ya - yb || 1);
          break;
        }
        ya = yb;
        ja = jb;
      }
      /* just under the hem it slides off the edge */
      if (!rr && py > ya - 0.09) {
        rr = far[ja + i] + (far[ja + i2] - far[ja + i]) * f - (ya - py) * 0.4;
        fade = 1 - (ya - py) / 0.09; // and lets go of the cloth little by little
      }
      if (!rr) break;
      rr += gap;
      const d = b * b - (c2 - rr * rr) / aa;
      if (d <= 0) break;
      const to = Math.sqrt(d) - b;
      if (to <= 0) return;
      q = to;
    }
    io[MOVE] = q * fade;
  }
  draw() {
    const { seg, R, r, y, wave, sin, cos, amp } = this,
      P = this.pos.array,
      W = seg + 1;
    for (let j = 0; j < R; j++) {
      const q = j / (R - 1);
      for (let i = 0; i < W; i++) {
        const k = i % seg,
          o = j * seg + k,
          taut = clamp((r[o] / this.rest[o] - 1) * 4, 0, 1),
          a = r[o] * (1 + amp * q * (1 + wave[k]) * 0.5 * (1 - 0.7 * taut)),
          p = (j * W + i) * 3;
        this.far[o] = a + (j > R - 3 ? 0.007 : 0);
        P[p] = sin[k] * a;
        P[p + 1] = y[o];
        P[p + 2] = cos[k] * a;
      }
    }
    let low = 9,
      wide = 0;
    for (let i = 0; i < seg; i++) low = Math.min(low, y[(R - 1) * seg + i]);
    for (let i = 0; i < seg * R; i++) if (this.far[i] > wide) wide = this.far[i];
    this.low = low;
    this.wide = wide;
    this.normals(0, R);
    /* the border follows the last ring, a finger outside of it */
    const N = this.nor.array,
      last = (R - 1) * W,
      prev = (R - 2) * W;
    for (let i = 0; i < W; i++) {
      const a = (last + i) * 3,
        b = (prev + i) * 3,
        f = Math.min(1, this.trim / this.L[R - 1]);
      for (let k = 0; k < 2; k++) {
        const p = ((R + k) * W + i) * 3,
          g = k ? -0.06 : f;
        for (let c = 0; c < 3; c++) {
          P[p + c] = P[a + c] + (P[b + c] - P[a + c]) * g + N[a + c] * 0.006;
          N[p + c] = N[a + c];
        }
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
    this.lay();
  }
  normals(from, R) {
    const P = this.pos.array,
      N = this.nor.array,
      { seg } = this,
      W = seg + 1;
    for (let j = from; j < R; j++) {
      const u = j ? -W * 3 : 0,
        d = j < R - 1 ? W * 3 : 0;
      for (let i = 0; i < W; i++) {
        const o = (j * W + i) * 3,
          a = (j * W + (i ? i - 1 : seg - 1)) * 3,
          b = (j * W + (i < seg ? i + 1 : 1)) * 3,
          x1 = P[b] - P[a],
          y1 = P[b + 1] - P[a + 1],
          z1 = P[b + 2] - P[a + 2],
          x2 = P[o + d] - P[o + u],
          y2 = P[o + d + 1] - P[o + u + 1],
          z2 = P[o + d + 2] - P[o + u + 2],
          x = y2 * z1 - z2 * y1,
          yy = z2 * x1 - x2 * z1,
          z = x2 * y1 - y2 * x1,
          l = 1 / (Math.sqrt(x * x + yy * yy + z * z) || 1);
        N[o] = x * l;
        N[o + 1] = yy * l;
        N[o + 2] = z * l;
      }
    }
  }
}
