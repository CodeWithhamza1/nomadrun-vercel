import { lerp } from '../core/helpers.js';
import { SAVE, persist } from '../core/save.js';
import { ATTACKS } from '../data/jinn.js';
import { p } from './state.js';

export const mind = {
  row: Array.from({ length: 9 }, () => [1, 1, 1]),
  last: 1,
  prev: 1,
  rate: 0.5,
  since: 0,
  cue: null,
  load() {
    const m = SAVE.mind,
      ok = (a) => Array.isArray(a) && a.length === 2 && a.every((v) => Number.isFinite(v) && v >= 0 && v < 1e4);
    this.dodge = ok(m.dodge) ? m.dodge : [1, 1];
    this.stat = {};
    for (const k of ATTACKS) this.stat[k] = m.stat && ok(m.stat[k]) ? m.stat[k] : [2, 1];
  },
  store() {
    SAVE.mind = { dodge: this.dodge, stat: this.stat };
    persist();
  },
  watch(dt) {
    this.since += dt;
    if (p.lane === this.last) return;
    const r = this.row[this.prev * 3 + this.last];
    for (let i = 0; i < 3; i++) r[i] *= 0.9;
    r[p.lane] += 1;
    this.rate = lerp(this.rate, 1 / Math.max(0.25, this.since), 0.25);
    this.since = 0;
    if (this.cue && this.cue.lane === this.last && this.last === 1) {
      const d = p.lane > this.last ? 1 : 0;
      this.dodge[0] *= 0.94;
      this.dodge[1] *= 0.94;
      this.dodge[d] += 1;
    }
    this.prev = this.last;
    this.last = p.lane;
  },
  /* chance of the player being in each lane T seconds from now; "threat" = the lane being warned about */
  predict(T, threat = -1) {
    const c = p.lane,
      r = this.row[this.prev * 3 + c],
      sum = r[0] + r[1] + r[2],
      move = threat === c ? 0.9 : 1 - Math.exp(-this.rate * T * 0.6),
      q = [0, 0, 0];
    let w = 0;
    for (let i = 0; i < 3; i++)
      if (i !== c) {
        q[i] = (r[i] / sum) * (Math.abs(i - c) === 1 ? 1 : 0.35);
        if (threat === c && c === 1) q[i] *= (this.dodge[i === 2 ? 1 : 0] / (this.dodge[0] + this.dodge[1])) * 2;
        if (i === threat) q[i] *= 0.15;
        w += q[i];
      }
    for (let i = 0; i < 3; i++) q[i] = i === c ? 1 - move : w ? (q[i] / w) * move : 0;
    return q;
  },
  likely(q) {
    return q.indexOf(Math.max(...q));
  },
  weakness(k) {
    return this.stat[k][1] / this.stat[k][0];
  },
  result(k, hit) {
    const s = this.stat[k];
    s[0] = s[0] * 0.93 + 1;
    s[1] = s[1] * 0.93 + (hit ? 1 : 0);
  }
};
