import * as THREE from 'three';
import { U, stage } from '../render/stage.js';

export const _p = new THREE.Vector3();
/* Verlet cloth in world space: gravity, headwind, stretch limits, body collision */
export class Cloth {
  /* pleat(u, v): folds pressed into the picture of the cloth, in metres; with it the cloth is also drawn twice as fine */
  constructor(cols, rows, len, width, pins, mat, pleat) {
    const n = cols * rows;
    Object.assign(this, {
      cols,
      rows,
      pins,
      seg: len / (rows - 1),
      width,
      P: new Float32Array(n * 3),
      Q: new Float32Array(n * 3),
      pdt: 0.016,
      fresh: true
    });
    this.pleat = pleat;
    const fine = pleat ? 2 : 1;
    this.geo = new THREE.PlaneGeometry(1, 1, (cols - 1) * fine, (rows - 1) * fine);
    if (pleat) {
      const w = (cols - 1) * 2 + 1,
        h = (rows - 1) * 2 + 1;
      this.fold = new Float32Array(w * h);
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) this.fold[r * w + c] = pleat(c / (w - 1), r / (h - 1));
    }
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;
    stage.scene.add(this.mesh);
  }
  link(i, j, rest, a, b) {
    const P = this.P,
      dx = P[j] - P[i],
      dy = P[j + 1] - P[i + 1],
      dz = P[j + 2] - P[i + 2],
      d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5,
      k = (d - rest) / d / (a + b || 1);
    P[i] += dx * k * a;
    P[i + 1] += dy * k * a;
    P[i + 2] += dz * k * a;
    P[j] -= dx * k * b;
    P[j + 1] -= dy * k * b;
    P[j + 2] -= dz * k * b;
  }
  step(dt, frame, wind, balls) {
    const { cols: C, rows: R, P, Q } = this,
      t = U.uTime.value;
    const pin = () => {
      for (let c = 0; c < C; c++) {
        _p.copy(this.pins[c]).applyMatrix4(frame);
        P[c * 3] = _p.x;
        P[c * 3 + 1] = _p.y;
        P[c * 3 + 2] = _p.z;
      }
    };
    const ox = P[0],
      oy = P[1],
      oz = P[2];
    pin();
    {
      const my = (P[1] - oy) * 0.86,
        mx = (P[0] - ox) * 0.9;
      if (Math.abs(my) < 1)
        for (let i = C * 3; i < P.length; i += 3) {
          P[i] += mx;
          Q[i] += mx;
          P[i + 1] += my;
          Q[i + 1] += my;
        }
    } // cloth rides with the body, so a jump cannot turn it inside out
    if (this.fresh || Math.abs(P[0] - ox) + Math.abs(P[1] - oy) > 1.4) {
      this.fresh = false;
      for (let r = 1; r < R; r++)
        for (let c = 0; c < C; c++) {
          const i = (r * C + c) * 3,
            k = c * 3;
          P[i] = P[k];
          P[i + 1] = P[k + 1] - r * this.seg * 0.75;
          P[i + 2] = P[k + 2] + r * this.seg * 0.6;
        }
      Q.set(P);
    }
    const f = Math.pow(0.972, dt * 60) * Math.min(1.5, dt / this.pdt),
      h2 = dt * dt;
    this.pdt = dt;
    for (let r = 1; r < R; r++)
      for (let c = 0; c < C; c++) {
        const i = (r * C + c) * 3,
          x = P[i],
          y = P[i + 1],
          z = P[i + 2],
          q = r / R,
          gz = Math.sin(t * 6.1 - y * 3 + c * 0.5) * 0.3 + Math.sin(t * 9.1 - y * 5 - c * 0.6) * 0.09;
        const fx_ = Math.sin(t * 4.3 + r * 0.7) * wind * 0.1 + Math.sin(t * 7.7 - r * 0.8 + c * 0.6) * wind * 0.04,
          fy = -10.5 + Math.sin(t * 8.2 - r * 0.9 + c * 0.4) * wind * 0.16,
          fz = wind * (0.72 + gz) * (0.7 + q * 0.4);
        P[i] = x + (x - Q[i]) * f + fx_ * h2;
        P[i + 1] = y + (y - Q[i + 1]) * f + fy * h2;
        P[i + 2] = z + (z - Q[i + 2]) * f + fz * h2;
        Q[i] = x;
        Q[i + 1] = y;
        Q[i + 2] = z;
      }
    {
      const L = P[0],
        Rr = P[(C - 1) * 3],
        mid = (L + Rr) / 2,
        sg = Math.sign(Rr - L) || 1,
        k = 1 - Math.exp(-5.5 * dt);
      for (let r = 1; r < R; r++) {
        const half = (this.width(r / (R - 1)) / 2) * sg;
        for (let c = 0; c < C; c++) {
          const i = (r * C + c) * 3,
            tx = mid + ((c / (C - 1)) * 2 - 1) * half;
          P[i] += (tx - P[i]) * k * 0.3;
        }
      }
    }
    for (let it = 0; it < 5; it++) {
      for (let r = 1; r < R; r++) {
        const w = this.width(r / (R - 1)) / (C - 1);
        for (let c = 0; c < C; c++) {
          const i = (r * C + c) * 3;
          this.link(i - C * 3, i, this.seg, r === 1 ? 0 : 1, 1);
          if (c) this.link(i - 3, i, w, 1, 1);
        }
      }
      for (let i = C * 3; i < P.length; i += 3) {
        for (const b of balls) {
          const dx = P[i] - b[0],
            dy = P[i + 1] - b[1],
            dz = P[i + 2] - b[2],
            d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < b[3] * b[3]) {
            const k = b[3] / (Math.sqrt(d2) || 1e-4);
            P[i] = b[0] + dx * k;
            P[i + 1] = b[1] + dy * k;
            P[i + 2] = b[2] + dz * k;
          }
        }
        if (P[i + 1] < 0.04) P[i + 1] = 0.04;
        if (P[i + 1] > P[1] + 0.06) P[i + 1] = P[1] + 0.06;
      }
    }
    const out = this.geo.attributes.position;
    if (this.pleat) this.refine(out);
    else out.array.set(P);
    out.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
  /* a point between every two, on the curve through its neighbours; then the pleats, pushed out along the cloth's own normal */
  refine(out) {
    const { cols: C, rows: R, P, fold } = this,
      W = (C - 1) * 2 + 1,
      H = (R - 1) * 2 + 1,
      O = out.array,
      mid = (i0, i1, i2, i3, to, A) => {
        for (let k = 0; k < 3; k++) A[to + k] = (9 * (A[i1 + k] + A[i2 + k]) - A[i0 + k] - A[i3 + k]) / 16;
      };
    for (let r = 0; r < R; r++) {
      const row = r * 2 * W;
      for (let c = 0; c < C; c++) for (let k = 0; k < 3; k++) O[(row + c * 2) * 3 + k] = P[(r * C + c) * 3 + k];
      for (let c = 0; c < C - 1; c++) {
        const at = (q) => (row + Math.max(0, Math.min(C - 1, q)) * 2) * 3;
        mid(at(c - 1), at(c), at(c + 1), at(c + 2), (row + c * 2 + 1) * 3, O);
      }
    }
    for (let r = 0; r < R - 1; r++)
      for (let c = 0; c < W; c++) {
        const at = (q) => (Math.max(0, Math.min(R - 1, q)) * 2 * W + c) * 3;
        mid(at(r - 1), at(r), at(r + 1), at(r + 2), ((r * 2 + 1) * W + c) * 3, O);
      }
    this.geo.computeVertexNormals();
    const N = this.geo.attributes.normal.array;
    for (let i = 0; i < W * H; i++) {
      const f = fold[i];
      O[i * 3] += N[i * 3] * f;
      O[i * 3 + 1] += N[i * 3 + 1] * f;
      O[i * 3 + 2] += N[i * 3 + 2] * f;
    }
  }
}
