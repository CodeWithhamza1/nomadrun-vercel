import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { LANE } from '../core/constants.js';
import { buzz, clamp } from '../core/helpers.js';
import { GLYPHS } from '../data/glyphs.js';
import { hoard } from './hoard.js';
import { OBMAT, give, take } from './obstacles.js';
import { G, p } from './state.js';
import { stage } from '../render/stage.js';
import { canvasOf } from '../render/textures.js';
import { ui } from '../ui/ui.js';

/* The talking stones. Three signs are shown at the top of the screen; then three rows of glowing signs lie across the trail.
   Run over them in the order shown and the stones give up a key. Early on the order stays in view; later it has to be
   remembered. Nothing here can end a run: a wrong sign only makes the stones go quiet. */
export const ROWS = 3;
let mats = null;
function material(n) {
  if (!mats)
    mats = GLYPHS.map((q) => {
      const c = canvasOf(256, 256),
        g = c.getContext('2d');
      g.strokeStyle = '#fff';
      g.lineWidth = 9;
      g.beginPath();
      g.arc(128, 128, 112, 0, 7);
      g.stroke();
      g.globalAlpha = 0.2;
      g.fillStyle = '#fff';
      g.fill();
      g.globalAlpha = 1;
      g.translate(38, 38);
      g.scale(3, 3);
      g.fill(new Path2D(q.d), 'evenodd');
      return OBMAT.soft(q.col, 0.95, true, new THREE.CanvasTexture(c));
    });
  return mats[n];
}
export const riddle = {
  now: null,
  build() {
    GLYPHS.forEach((_, n) => material(n));
  },
  plate(n) {
    return take('glyph' + n, () => {
      const o = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2), material(n));
      o.frustumCulled = false;
      o.renderOrder = 3;
      stage.scene.add(o);
      return o;
    });
  },
  /* lays the rows out from s and returns the length of trail they take */
  lay(s, v) {
    const step = v * 1.45,
      order = [],
      rows = [];
    for (let i = 0; i < ROWS; i++) {
      const signs = [0, 1, 2, 3].sort(() => Math.random() - 0.5).slice(0, 3),
        /* never the same lane twice in a row, so standing still can not solve it */
        lane = i ? (rows[i - 1].lane + 1 + Math.floor(Math.random() * 2)) % 3 : Math.floor(Math.random() * 3),
        far = i && Math.abs(lane - rows[i - 1].lane) > 1 ? 1 : 0;
      rows.push({ s: s + v * 0.9 + i * step + far * v * 0.1, signs, lane, o: signs.map((n) => this.plate(n)) });
      order.push(signs[lane]);
    }
    this.now = { rows, order, at: 0, from: s - v * 2.9, right: 0 };
    return v * 0.9 + step * ROWS + v * 0.3;
  },
  clear() {
    if (this.now) for (const r of this.now.rows) r.o.forEach(give);
    this.now = null;
    ui.riddle(null);
  },
  update(dist) {
    const q = this.now;
    if (!q) return;
    for (const r of q.rows)
      r.o.forEach((o, l) => {
        const z = dist - r.s;
        o.visible = z < 6 && z > -120;
        o.position.set((l - 1) * LANE, 0.07, z);
        o.scale.setScalar(r.hit === l ? 1 + clamp(z / 6, 0, 1) * 0.5 : 1);
      });
    if (dist < q.from) return;
    /* from level 10 on the order is gone once the first sign is reached */
    ui.riddle(q.order, q.at, G.level > 9 && q.at > 0, q.failed);
    const r = q.rows[q.at];
    if (r && dist >= r.s) {
      const lane = clamp(Math.round(p.x / LANE) + 1, 0, 2),
        ok = lane === r.lane && p.y < 1.2 && !q.failed;
      r.hit = lane;
      q.at++;
      if (ok) {
        q.right++;
        audio.play('chime', 4 + q.at * 3);
        buzz(20);
        stage.fx.burst(p.x, 0.4, 0, 16, GLYPHS[r.signs[lane]].col, 3.4, 0.1, 0.8, 0);
      } else if (!q.failed) {
        q.failed = true;
        audio.play('thud', 0, { rate: 0.8 });
        ui.toast('The stones fall silent', 'warn');
      }
      if (q.at === ROWS && q.right === ROWS) hoard.riddle();
    }
    if (dist > q.rows[ROWS - 1].s + 8) this.clear();
  }
};
