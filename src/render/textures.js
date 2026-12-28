import * as THREE from 'three';
import { clamp, lerp, seeded, smooth } from '../core/helpers.js';
import { stage } from './stage.js';
import { TABLE, bake, fbm, tnoise } from './surfaces.js';

export { TABLE, fbm, tnoise };
export function canvasOf(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
export const TEX = {};
/* name, size, depth of relief */
export const TEX_JOBS = [
  ['granite', 512, 4],
  ['strata', 512, 3],
  ['bark', 512, 3.2],
  ['grit', 512, 3],
  ['weave', 256, 2.2],
  ['fur', 256, 2.4],
  ['leather', 256, 1.6]
];
function put(name, size, data) {
  const old = TEX[name],
    t = data.map((d, i) => {
      const q = old ? old[['map', 'normal', 'orm'][i]] : new THREE.DataTexture(d, size, size);
      if (old) {
        q.dispose();
        q.image = { data: d, width: size, height: size };
      }
      q.wrapS = q.wrapT = THREE.RepeatWrapping;
      q.minFilter = THREE.LinearMipmapLinearFilter;
      q.magFilter = THREE.LinearFilter;
      q.generateMipmaps = q.flipY = q.needsUpdate = true;
      q.anisotropy = stage.maxAniso;
      if (i === 0) q.colorSpace = THREE.SRGBColorSpace;
      return q;
    });
  if (old) return;
  const mean = new THREE.Color(0, 0, 0),
    c = new THREE.Color(),
    d = data[0];
  let n = 0;
  for (let i = 0; i < d.length; i += 4 * 37, n++) {
    c.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace);
    mean.r += c.r;
    mean.g += c.g;
    mean.b += c.b;
  }
  mean.multiplyScalar(1 / n);
  TEX[name] = { map: t[0], normal: t[1], orm: t[2], mean };
}
/* a few workers share the list; whatever they can not do, the page does itself */
const cores = navigator.hardwareConcurrency || 2;
function crew(n, jobs, done) {
  return new Promise((resolve) => {
    const list = [...jobs],
      left = new Set(jobs);
    let live = n;
    const end = () => {
      for (const j of left) done(j, bake(...j));
      left.clear();
      resolve();
    };
    const hire = () => {
      let w;
      try {
        w = new Worker(new URL('./surface-worker.js', import.meta.url), { type: 'module' });
      } catch (e) {
        if (!--live) end();
        return;
      }
      let job = null;
      const next = () => {
          job = list.shift();
          if (job) w.postMessage(job);
          else leave();
        },
        leave = () => {
          w.terminate();
          if (!--live) end();
        };
      w.onmessage = (e) => {
        left.delete(job);
        done(job, e.data);
        next();
      };
      w.onerror = leave;
      next();
    };
    for (let i = 0; i < n; i++) hire();
  });
}
export function buildTextures(progress) {
  let n = 0;
  return crew(clamp(cores, 1, 4), TEX_JOBS, ([name, size], data) => {
    put(name, size, data);
    progress(++n / TEX_JOBS.length);
  });
}
/* more textures while the game is already running: one worker, so that the picture does not stutter */
export function bakeMore(jobs) {
  const list = jobs.filter(([name]) => !TEX[name]);
  return list.length ? crew(1, list, ([name, size], data) => put(name, size, data)) : Promise.resolve();
}
/* tileable RGB cloud noise shared by wet patches, cloud shadows, mist and lava flow */
export function noiseTexture() {
  const S = 256,
    c = canvasOf(S),
    g = c.getContext('2d'),
    im = g.createImageData(S, S),
    sharp = (v) => clamp((v - 0.5) * 2.1 + 0.5, 0, 1) * 255;
  for (let y = 0, k = 0; y < S; y++)
    for (let x = 0; x < S; x++, k += 4) {
      const u = x / S,
        v = y / S;
      im.data[k] = sharp(fbm(u, v, 4, 5, 201));
      im.data[k + 1] = sharp(fbm(u, v, 5, 5, 211));
      im.data[k + 2] = sharp(fbm(u, v, 9, 4, 221));
      im.data[k + 3] = 255;
    }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/* embroidered ribbon for hems, cuffs and collars: light motifs over a mid tone, tinted by whatever wears it */
export function brocadeTexture() {
  const c = canvasOf(256, 64),
    g = c.getContext('2d');
  g.fillStyle = '#7d7468';
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#fff8e8';
  g.fillRect(0, 3, 256, 4);
  g.fillRect(0, 57, 256, 4);
  g.fillStyle = '#3f372e';
  g.fillRect(0, 9, 256, 2);
  g.fillRect(0, 53, 256, 2);
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(i * 64 + 32, 32);
    g.fillStyle = '#fff8e8';
    for (let k = 0; k < 2; k++) {
      g.rotate(Math.PI / 4);
      g.fillRect(-10, -10, 20, 20);
    }
    g.fillStyle = '#4a4034';
    g.beginPath();
    g.arc(0, 0, 7.5, 0, 7);
    g.fill();
    g.fillStyle = '#ffe9a8';
    g.beginPath();
    g.arc(0, 0, 3.6, 0, 7);
    g.fill();
    g.restore();
    g.save();
    g.translate(i * 64, 32);
    g.fillStyle = '#ffe9a8';
    g.beginPath();
    g.moveTo(0, -15);
    g.lineTo(9, 0);
    g.lineTo(0, 15);
    g.lineTo(-9, 0);
    g.fill();
    g.fillStyle = '#4a4034';
    g.beginPath();
    g.moveTo(0, -7);
    g.lineTo(4, 0);
    g.lineTo(0, 7);
    g.lineTo(-4, 0);
    g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/* Distant silhouettes: R = body, G = glow, tileable in x */
export function silhouette(kind, layer) {
  const W = 1024,
    H = 256,
    c = canvasOf(W, H),
    g = c.getContext('2d'),
    r = seeded(kind * 97 + layer * 13 + 5);
  const wrap = (f) => {
    for (const o of [-W, 0, W]) {
      g.save();
      g.translate(o, 0);
      f();
      g.restore();
    }
  };
  const body = '#ff0000',
    shade = '#a80000',
    glow = '#ffff00',
    s = layer ? 1 : 0.62;
  g.fillStyle = body;
  if (kind === 0) {
    for (let k = 0; k < 2; k++) {
      g.fillStyle = k ? shade : body;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += 4) {
        const a = (x / W) * Math.PI * 2;
        const y = Math.abs(Math.sin(a * (2 + k) + layer * 2 + k)) * 62 + Math.abs(Math.sin(a * (5 + k) + 1.3)) * 26 + 14;
        g.lineTo(x, H - y * s - (k ? 0 : 26));
      }
      g.lineTo(W, H);
      g.fill();
    }
    if (layer)
      for (let i = 0; i < 4; i++) {
        const x = r() * W,
          h = 80 + r() * 60;
        wrap(() => {
          g.fillStyle = body;
          g.beginPath();
          g.moveTo(x - 58, H);
          g.quadraticCurveTo(x - 30, H - h * 0.5, x - 26, H - h * 0.92);
          g.quadraticCurveTo(x - 24, H - h, x - 12, H - h * 0.98);
          g.lineTo(x + 14, H - h * 1.03);
          g.quadraticCurveTo(x + 27, H - h, x + 27, H - h * 0.86);
          g.quadraticCurveTo(x + 32, H - h * 0.45, x + 62, H);
          g.fill();
        });
      }
  } else if (kind === 1) {
    for (let i = 0; i < (layer ? 13 : 22); i++) {
      const x = r() * W,
        h = (90 + r() * 130) * s,
        cw = h * (0.32 + r() * 0.22),
        lean = (r() - 0.5) * 26,
        dots = Array.from({ length: 5 }, () => [r() * 2 - 1, r()]);
      wrap(() => {
        g.fillStyle = i % 3 ? body : shade;
        g.beginPath();
        g.moveTo(x - h * 0.07, H);
        g.quadraticCurveTo(x, H - h * 0.5, x + lean - 5, H - h);
        g.lineTo(x + lean + 5, H - h);
        g.quadraticCurveTo(x + h * 0.06, H - h * 0.5, x + h * 0.08, H);
        g.fill();
        g.beginPath();
        g.ellipse(x + lean, H - h, cw, cw * 0.62, 0, Math.PI, 0);
        g.quadraticCurveTo(x + lean, H - h + cw * 0.22, x + lean - cw, H - h);
        g.fill();
        g.fillStyle = glow;
        for (const d of dots) {
          g.beginPath();
          g.ellipse(x + lean + d[0] * cw * 0.7, H - h - cw * 0.42 * d[1] * (1 - d[0] * d[0] * 0.6), 3 * s + 1, 2 * s + 1, 0, 0, 7);
          g.fill();
        }
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 16, W, 16);
  } else if (kind === 2) {
    for (let i = 0; i < (layer ? 9 : 15); i++) {
      const x = r() * W,
        w = 60 + r() * 90,
        h = (90 + r() * 130) * s,
        a = r() * 0.5 + 0.2,
        b = r();
      wrap(() => {
        g.fillStyle = body;
        g.beginPath();
        g.moveTo(x - w, H);
        g.lineTo(x - w * 0.6, H - h * 0.55);
        g.lineTo(x - w * 0.3, H - h * 0.62);
        g.lineTo(x - w * 0.1 + a * 20, H - h);
        g.lineTo(x + w * 0.25, H - h * (0.6 + b * 0.2));
        g.lineTo(x + w * 0.55, H - h * 0.4);
        g.lineTo(x + w, H);
        g.fill();
        g.fillStyle = shade;
        g.beginPath();
        g.moveTo(x - w * 0.1 + a * 20, H - h);
        g.lineTo(x + w * 0.25, H - h * (0.6 + b * 0.2));
        g.lineTo(x + w * 0.55, H - h * 0.4);
        g.lineTo(x + w, H);
        g.lineTo(x + w * 0.1, H);
        g.lineTo(x + w * 0.02, H - h * 0.5);
        g.fill();
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 12, W, 12);
  } else if (kind === 4) {
    // palms, domes and broken colonnades
    for (let i = 0; i < (layer ? 6 : 9); i++) {
      const x = r() * W,
        h = (70 + r() * 70) * s,
        t = i % 3;
      wrap(() => {
        g.fillStyle = i % 2 ? shade : body;
        if (t === 0) {
          g.fillRect(x - h * 0.4, H - h * 0.6, h * 0.8, h * 0.6);
          g.beginPath();
          g.arc(x, H - h * 0.6, h * 0.38, Math.PI, 0);
          g.fill();
          g.fillRect(x - 1.5, H - h * 1.18, 3, h * 0.25);
        } else if (t === 1) for (let c = 0; c < 4; c++) g.fillRect(x + c * h * 0.24, H - h * (1 - ((c * 37) % 10) * 0.06), h * 0.09, h);
        else {
          g.lineWidth = 5 * s;
          g.strokeStyle = g.fillStyle;
          g.beginPath();
          g.moveTo(x, H);
          g.quadraticCurveTo(x + 6, H - h * 0.7, x + 18 * s, H - h * 1.3);
          g.stroke();
          for (let a = 0; a < 8; a++) {
            const A = (a / 7) * Math.PI;
            g.lineWidth = 4 * s;
            g.beginPath();
            g.moveTo(x + 18 * s, H - h * 1.3);
            g.quadraticCurveTo(
              x + 18 * s - Math.cos(A) * 34 * s,
              H - h * 1.3 - Math.sin(A) * 26 * s,
              x + 18 * s - Math.cos(A) * 58 * s,
              H - h * 1.3 + 16 * s
            );
            g.stroke();
          }
        }
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 14, W, 14);
  } else if (kind === 5) {
    // forest of leaning crystals
    for (let i = 0; i < (layer ? 16 : 28); i++) {
      const x = r() * W,
        h = (70 + r() * 150) * s,
        w = h * (0.09 + r() * 0.08),
        l = (r() - 0.5) * h * 0.7;
      wrap(() => {
        g.fillStyle = body;
        g.beginPath();
        g.moveTo(x - w, H);
        g.lineTo(x + l - w, H - h * 0.82);
        g.lineTo(x + l, H - h);
        g.lineTo(x + l + w, H - h * 0.8);
        g.lineTo(x + w, H);
        g.fill();
        g.fillStyle = shade;
        g.beginPath();
        g.moveTo(x, H);
        g.lineTo(x + l, H - h);
        g.lineTo(x + l + w, H - h * 0.8);
        g.lineTo(x + w, H);
        g.fill();
        if (i % 3 === 0) {
          g.strokeStyle = glow;
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(x, H);
          g.lineTo(x + l, H - h);
          g.stroke();
        }
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 12, W, 12);
  } else if (kind === 6) {
    // mesas and lightning masts
    for (let i = 0; i < (layer ? 5 : 8); i++) {
      const x = ((i + r() * 0.7) * W) / (layer ? 5 : 8),
        h = (60 + r() * 90) * s,
        w = h * (0.5 + r() * 0.7);
      wrap(() => {
        g.fillStyle = i % 2 ? shade : body;
        g.beginPath();
        g.moveTo(x - w * 1.25, H);
        g.lineTo(x - w, H - h * 0.8);
        g.lineTo(x - w * 0.92, H - h);
        g.lineTo(x + w * 0.8, H - h * 0.97);
        g.lineTo(x + w, H - h * 0.7);
        g.lineTo(x + w * 1.2, H);
        g.fill();
        if (i % 2) {
          g.fillRect(x - 2, H - h * 1.7, 4, h);
          g.fillStyle = glow;
          g.fillRect(x - 3, H - h * 1.72, 6, 7);
        }
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 14, W, 14);
  } else if (kind > 7) {
    /* the high ranges: sharp ridges with snow on the crown; the near row is wooded in the forest and rolling on the steppe */
    const soft = kind === 9,
      woods = kind === 8 && layer;
    for (let row = 0; row < 2; row++) {
      g.fillStyle = row ? body : shade;
      const top = [],
        n = 96,
        A = H * (layer ? 0.42 : 0.74) * (row ? 0.78 : 1) * (soft ? 0.5 : 1);
      for (let i = 0; i <= n; i++) {
        const u = (i % n) / n,
          a = tnoise(u, row * 0.31 + layer * 0.17, 6, 601 + kind + row),
          b = tnoise(u, 0.4, 16, 611 + kind + row),
          c = tnoise(u, 0.7, 48, 617 + row),
          f = (x) => (soft ? x : 1 - Math.abs(2 * x - 1));
        top.push(H - A * (0.12 + f(a) * 0.62 + f(b) * 0.2 * f(a) + c * (soft ? 0.02 : 0.07)));
      }
      g.beginPath();
      g.moveTo(0, H);
      top.forEach((y, i) => g.lineTo((i / n) * W, y));
      g.lineTo(W, H);
      g.fill();
      if (woods && row)
        for (let i = 0; i < 260; i++) {
          const x = r() * W,
            y = top[Math.min(n, Math.round((x / W) * n))] + 4,
            h = 14 + r() * 20;
          g.beginPath();
          g.moveTo(x - h * 0.24, y);
          g.lineTo(x, y - h);
          g.lineTo(x + h * 0.24, y);
          g.fill();
        }
      else if (!soft)
        /* snow lies in the light on one side of every ridge, breaking into streaks lower down */
        for (let i = 0; i < n; i++) {
          const k = (H - top[i]) / A;
          if (k < 0.3) continue;
          const x = (i / n) * W,
            w = W / n,
            down = top[i + 1] > top[i];
          for (let j = 0; j < 5; j++) {
            const d = A * (k - 0.26) * (0.25 + r() * 0.7) * (down ? 1 : 0.55),
              x0 = x + (w * j) / 5,
              y0 = lerp(top[i], top[i + 1], j / 5);
            g.fillStyle = `rgba(${down ? 255 : 190},${down ? 255 : 190},${down ? 255 : 190},${row ? 0.95 : 0.7})`;
            g.beginPath();
            g.moveTo(x0, y0);
            g.lineTo(x0 + w / 5 + 1, lerp(top[i], top[i + 1], (j + 1) / 5));
            g.lineTo(x0 + (down ? 3 : -2) + d * 0.22 * (down ? 1 : -1), y0 + d);
            g.fill();
          }
        }
    }
  } else if (kind === 7) {
    // low islands with palms, a lighthouse, and lateen sails on the horizon
    for (let i = 0; i < (layer ? 5 : 9); i++) {
      const x = ((i + r() * 0.7) * W) / (layer ? 5 : 9),
        h = (34 + r() * 40) * s,
        w = h * (1.6 + r() * 1.6),
        t = i % 3;
      wrap(() => {
        g.fillStyle = i % 2 ? shade : body;
        if (t === 1) {
          /* sail and hull */
          g.beginPath();
          g.moveTo(x - h * 0.7, H - 12);
          g.quadraticCurveTo(x, H + 6, x + h * 0.8, H - 18);
          g.lineTo(x + h * 0.6, H);
          g.lineTo(x - h * 0.5, H);
          g.fill();
          g.beginPath();
          g.moveTo(x - h * 0.55, H - 14);
          g.quadraticCurveTo(x + h * 0.1, H - h * 0.7, x + h * 0.45, H - h * 1.9);
          g.lineTo(x + h * 0.55, H - 16);
          g.fill();
          return;
        }
        g.beginPath();
        g.moveTo(x - w, H);
        g.quadraticCurveTo(x - w * 0.4, H - h, x, H - h * 0.9);
        g.quadraticCurveTo(x + w * 0.5, H - h * 0.8, x + w, H);
        g.fill();
        if (t === 2) {
          g.fillRect(x - 6 * s, H - h * 2.6, 12 * s, h * 2);
          g.fillRect(x - 9 * s, H - h * 2.75, 18 * s, 8 * s);
          return;
        }
        for (const [ox, k] of [
          [-0.2, 1],
          [0.15, 1.35]
        ]) {
          const px = x + ox * w,
            py = H - h * 0.8,
            top = py - 46 * s * k;
          g.lineWidth = 4 * s;
          g.strokeStyle = g.fillStyle;
          g.beginPath();
          g.moveTo(px, py + 8);
          g.quadraticCurveTo(px + 4, py - 20 * s, px + 12 * s, top);
          g.stroke();
          for (let a = 0; a < 7; a++) {
            const A = (a / 6) * Math.PI;
            g.beginPath();
            g.moveTo(px + 12 * s, top);
            g.quadraticCurveTo(
              px + 12 * s - Math.cos(A) * 18 * s,
              top - Math.sin(A) * 14 * s,
              px + 12 * s - Math.cos(A) * 32 * s,
              top + 9 * s
            );
            g.stroke();
          }
        }
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 8, W, 8);
  } else {
    for (let i = 0; i < (layer ? 4 : 7); i++) {
      const x = ((i + r() * 0.6) * W) / (layer ? 4 : 7),
        h = (120 + r() * 80) * s,
        w = h * (1.1 + r() * 0.5),
        m = h * 0.14,
        live = r() > 0.35;
      wrap(() => {
        g.fillStyle = i % 2 ? shade : body;
        g.beginPath();
        g.moveTo(x - w, H);
        g.quadraticCurveTo(x - w * 0.3, H - h * 0.35, x - m, H - h);
        g.lineTo(x - m * 0.3, H - h + 7);
        g.lineTo(x + m * 0.4, H - h + 5);
        g.lineTo(x + m, H - h);
        g.quadraticCurveTo(x + w * 0.35, H - h * 0.35, x + w, H);
        g.fill();
        if (live) {
          g.strokeStyle = glow;
          g.lineWidth = 2.5 * s;
          g.beginPath();
          g.moveTo(x - m * 0.8, H - h + 3);
          g.lineTo(x + m * 0.8, H - h + 3);
          g.moveTo(x, H - h + 5);
          g.quadraticCurveTo(x + 8, H - h * 0.8, x - 6, H - h * 0.62);
          g.quadraticCurveTo(x - 14, H - h * 0.5, x + 10, H - h * 0.34);
          g.stroke();
        }
      });
    }
    g.fillStyle = body;
    g.fillRect(0, H - 10, W, 10);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
/* The courier's own cloak: indigo wool, block-printed with eight-pointed stars, a border of lozenges between cream stripes */
function courierCloth(g, k, r) {
  const B = k.band,
    L = k.line,
    G = '#c08a3c',
    /* printed by hand: no two prints are quite alike, and the edge of every shape is a little rough */
    rough = (pts, fill, j = 0.16) => {
      g.fillStyle = fill;
      g.beginPath();
      for (const [x, y] of pts) g.lineTo(x + (r() - 0.5) * j, y + (r() - 0.5) * j);
      g.fill();
    },
    star = (x, y, q, inner, fill, n = 8, turn = 0) =>
      rough(
        Array.from({ length: n * 2 }, (_, i) => {
          const a = (i / n) * Math.PI + turn,
            d = i % 2 ? q * inner : q;
          return [x + Math.cos(a) * d, y + Math.sin(a) * d];
        }),
        fill
      ),
    dia = (x, y, w, h, fill) =>
      rough(
        [
          [x, y - h],
          [x + w, y],
          [x, y + h],
          [x - w, y]
        ],
        fill
      ),
    band = (y, h, fill) => {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= 128; x += 4) g.lineTo(x, y + (r() - 0.5) * 0.35);
      for (let x = 128; x >= 0; x -= 4) g.lineTo(x, y + h + (r() - 0.5) * 0.35);
      g.fill();
    };
  const D = 25.6;
  for (let row = 0; row * 19.6 < 196; row++)
    for (let c = -1; c < 6; c++) {
      const x = c * D + (row % 2 ? D / 2 : 0) + D / 2,
        y = row * 19.6 + 10;
      if (y > 194) continue;
      const q = 8.1 + (r() - 0.5) * 0.5,
        a = r() * 0.12;
      star(x, y, q, 0.5, row % 2 ? B : '#dcc49c', 8, a);
      star(x, y, q * 0.74, 0.52, L, 8, a);
      star(x, y, q * 0.34, 0.6, row % 2 ? k.base : B, 8, a);
      for (const [ox, oy] of [
        [D / 2, 0],
        [D / 4, 9.8],
        [-D / 4, 9.8]
      ])
        dia(x + ox, y + oy, 1, 1.2, row % 3 ? G : B);
    }
  /* the border */
  band(200, 56, k.base);
  band(200.5, 2.3, B);
  band(204, 1, L);
  band(206.6, 1.7, B);
  for (let i = 0; i < 8; i++) {
    dia(i * 16 + 8, 220.5, 7, 9.6, B);
    dia(i * 16 + 8, 220.5, 4.1, 5.7, '#d8c5a2');
    dia(i * 16 + 8, 220.5, 1.6, 2.3, L);
    dia(i * 16, 213.4, 2, 2.8, L);
    dia(i * 16, 227.6, 2, 2.8, L);
  }
  band(233, 1.7, B);
  band(236.4, 1, L);
  band(239, 2.6, B);
  band(244.6, 3.4, B);
}
function embroideredCloth(g, k, r) {
  g.fillStyle = k.band;
  g.fillRect(0, 196, 128, 5);
  g.fillRect(0, 240, 128, 9);
  g.fillStyle = k.line;
  g.fillRect(0, 206, 128, 28);
  if (!k.pat) {
    g.fillStyle = k.band;
    for (let i = 0; i < 8; i++) {
      const x = i * 16 + 8;
      g.beginPath();
      g.moveTo(x, 208);
      g.lineTo(x + 7, 220);
      g.lineTo(x, 232);
      g.lineTo(x - 7, 220);
      g.fill();
    }
    g.fillRect(0, 60, 128, 3);
    g.fillRect(0, 68, 128, 2);
  } else {
    const B = k.band,
      L = k.line,
      dia = (x, y, w, h, f) => {
        g.fillStyle = f;
        g.beginPath();
        g.moveTo(x, y - h);
        g.lineTo(x + w, y);
        g.lineTo(x, y + h);
        g.lineTo(x - w, y);
        g.fill();
      },
      star = (x, y, q, f, n = 8) => {
        g.fillStyle = f;
        g.beginPath();
        for (let i = 0; i < n * 2; i++) {
          const a = (i / n) * Math.PI,
            d = i % 2 ? q * 0.52 : q;
          g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
        }
        g.fill();
      },
      dot = (x, y, q, f) => {
        g.fillStyle = f;
        g.beginPath();
        g.arc(x, y, q, 0, 7);
        g.fill();
      };
    if (k.pat === 'ajrak')
      for (let y = 0; y < 6; y++)
        for (let x = 0; x < 4; x++) {
          const X = x * 32 + 16,
            Y = y * 32 + 18;
          g.strokeStyle = L;
          g.lineWidth = 5;
          g.strokeRect(X - 14, Y - 14, 28, 28);
          star(X, Y, 11, B);
          star(X, Y, 7, L);
          dot(X, Y, 2.5, B);
        }
    if (k.pat === 'tile')
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 5; x++) {
          const X = x * 32 + (y % 2 ? 0 : 16),
            Y = y * 25 + 12;
          dia(X, Y, 15, 13, L);
          dia(X, Y, 10, 8, B);
          dia(X, Y, 5, 4, k.base);
        }
    if (k.pat === 'stripe')
      for (let x = 0; x < 128; x += 32) {
        g.fillStyle = L;
        g.fillRect(x, 0, 12, 196);
        g.fillStyle = B;
        g.fillRect(x + 4, 0, 4, 196);
        g.fillRect(x + 21, 0, 2, 196);
      }
    if (k.pat === 'mirror')
      for (let y = 0; y < 7; y++)
        for (let x = 0; x < 5; x++) {
          const X = x * 32 + (y % 2 ? 0 : 16),
            Y = y * 28 + 14;
          star(X, Y, 12, y % 3 ? B : L, 6);
          dot(X, Y, 5, '#eaf6ff');
        }
    if (k.pat === 'stars') {
      for (let i = 0; i < 90; i++) dot(r() * 128, r() * 196, r() * 1.6 + 0.4, B);
      for (let i = 0; i < 9; i++) star(r() * 116 + 6, r() * 170 + 10, 5 + r() * 4, B, 4);
      g.fillStyle = B;
      g.beginPath();
      g.arc(64, 90, 22, 0, 7);
      g.fill();
      g.fillStyle = k.base;
      g.beginPath();
      g.arc(73, 84, 19, 0, 7);
      g.fill();
    }
    if (k.pat === 'brocade')
      for (let y = 0; y < 5; y++)
        for (let x = 0; x < 3; x++) {
          const X = x * 64 + (y % 2 ? 0 : 32),
            Y = y * 40 + 20;
          g.strokeStyle = B;
          g.lineWidth = 2.5;
          g.beginPath();
          g.ellipse(X, Y, 25, 18, 0, 0, 7);
          g.stroke();
          star(X, Y, 13, B, 6);
          dot(X, Y, 4, L);
        }
    if (k.pat === 'bolt')
      for (let i = 0; i < 5; i++) {
        const X = i * 28 + 8;
        g.strokeStyle = B;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(X, 0);
        for (let y = 1; y < 9; y++) g.lineTo(X + (y % 2 ? 9 : -7) + r() * 5, y * 24);
        g.stroke();
      }
    g.fillStyle = L;
    g.fillRect(0, 196, 128, 60);
    g.fillStyle = B;
    g.fillRect(0, 196, 128, 4);
    g.fillRect(0, 240, 128, 9);
    for (let i = 0; i < 8; i++) dia(i * 16 + 8, 220, 6, 11, B);
  }
  /* needlework: running stitches along every band, chain stitch down both edges, a medallion between the shoulders */
  {
    const B = k.band,
      L = k.line;
    g.strokeStyle = B;
    g.lineWidth = 0.9;
    g.setLineDash([2.4, 1.8]);
    for (const y of [193.5, 203.5, 236.5]) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(128, y);
      g.stroke();
    }
    g.setLineDash([]);
    for (const x of [4, 124])
      for (let y = 2; y < 192; y += 5) {
        g.strokeStyle = y % 2 ? B : L;
        g.beginPath();
        g.ellipse(x, y, 1.5, 2.6, 0, 0, 7);
        g.stroke();
      }
    g.save();
    g.translate(64, 34);
    g.fillStyle = L;
    g.beginPath();
    g.arc(0, 0, 21, 0, 7);
    g.fill();
    g.strokeStyle = B;
    g.lineWidth = 1.4;
    for (const q of [20, 17]) {
      g.beginPath();
      g.arc(0, 0, q, 0, 7);
      g.stroke();
    }
    for (let i = 0; i < 2; i++) {
      g.rotate(Math.PI / 4);
      g.strokeRect(-10.5, -10.5, 21, 21);
    }
    for (let i = 0; i < 8; i++) {
      g.rotate(Math.PI / 4);
      g.fillStyle = B;
      g.beginPath();
      g.ellipse(0, -7, 1.8, 4.4, 0, 0, 7);
      g.fill();
    }
    g.beginPath();
    g.arc(0, 0, 2.6, 0, 7);
    g.fill();
    g.restore();
    for (let i = 0; i < 16; i++) {
      g.fillStyle = B;
      g.beginPath();
      g.arc(i * 8 + 4, 203.5 + (i % 2) * 33, 1.3, 0, 7);
      g.fill();
    }
  }
}
/* q: 1 = as it is worn, less = a small picture of it */
export function cloakPicture(k, q = 1) {
  const c = canvasOf(Math.round(512 * q), Math.round(1024 * q)),
    g = c.getContext('2d'),
    r = seeded(11);
  g.scale(4 * q, 4 * q);
  g.fillStyle = k.base;
  g.fillRect(0, 0, 128, 256);
  if (k.pat === 'courier') courierCloth(g, k, r);
  else embroideredCloth(g, k, r);
  /* woven folds and light, then a knotted fringe cut out of the last strip */
  for (let i = 0; i < 7; i++) {
    const x = i * 18.3 + 4,
      q = g.createLinearGradient(x, 0, x + 18, 0);
    q.addColorStop(0, 'rgba(0,0,0,0)');
    q.addColorStop(0.5, 'rgba(0,0,0,.17)');
    q.addColorStop(1, 'rgba(255,255,255,.06)');
    g.fillStyle = q;
    g.fillRect(x, 0, 18, 256);
  }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 22; i++) g.fillRect(i * 5.9 + 3.6, 250 - (i % 2), 2.3, 8);
  g.globalCompositeOperation = 'source-over';
  /* threads, a little uneven in dye; faded along the folds */
  g.globalAlpha = 0.13;
  for (let i = 0; i < 9000 * q; i++) {
    g.fillStyle = r() > 0.5 ? '#000' : '#fff';
    if (i & 1) g.fillRect(r() * 128, r() * 250, 0.5, 3 + r() * 5);
    else g.fillRect(r() * 128, r() * 250, 2 + r() * 6, 0.5);
  }
  return c;
}
export function cloakTexture(k) {
  const t = new THREE.CanvasTexture(cloakPicture(k));
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
