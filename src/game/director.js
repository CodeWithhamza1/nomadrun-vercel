import { clamp, lerp } from '../core/helpers.js';
import { SAVE } from '../core/save.js';
import { tune } from '../data/levels.js';
import { profile } from '../player/profile.js';

/* Smart difficulty. Before a run it sets a challenge from 1 to 10 out of three things the profile already knows:
   the best level ever reached, the player's rank, and how the last few runs went. During the run it leans a little
   further either way: a clean stretch tightens the road, a stumble opens it up again.

   It also finds the speed that suits this player. `flow` is his own pace, kept from run to run: it creeps up while he
   answers every danger in good time, and drops when he is late, is hit, or falls early. `soft` is a short breather on
   top of that, given after a hit, after a continue and when a danger turns up that he has never met. */
export const FLOW_MIN = 0.78,
  FLOW_MAX = 1.1;
const grow = (v, k) => 1 - Math.exp(-Math.max(0, v - 1) / k);

export const director = {
  skill: 0,
  heat: 0,
  calm: 0,
  soft: 0,

  measure() {
    const runs = profile.data.runs.filter((r) => r.time > 8).slice(0, 5),
      best = runs
        .map((r) => r.level)
        .sort((a, b) => b - a)
        .slice(0, 3),
      form = best.length ? best.reduce((a, b) => a + b, 0) / best.length : 1;
    /* a bad week counts more than old glory */
    const slump = best.length > 1 ? lerp(0.62, 1, clamp(form / (SAVE.bestLevel * 0.45), 0, 1)) : 1;
    return clamp(slump * (0.4 * grow(SAVE.bestLevel, 16) + 0.25 * grow(profile.rank.n, 14) + 0.35 * grow(form, 12)), 0, 1);
  },
  get tier() {
    return 1 + Math.round(this.skill * 9);
  },
  begin() {
    const on = SAVE.smart;
    this.skill = on ? this.measure() : 0;
    this.heat = this.calm = this.soft = 0;
    tune.lift = Math.round(this.skill * 7);
    tune.warm = this.skill * 3;
    tune.pace = on ? SAVE.flow : 1;
    tune.pact = 1;
  },
  update(dt) {
    this.calm = Math.max(0, this.calm - dt);
    this.soft = Math.max(0, this.soft - dt * 0.022);
    if (SAVE.smart) {
      this.heat = Math.min(1, this.heat + dt * 0.011);
      if (this.calm <= 0) this.lean(dt * 0.0007);
    }
    tune.pace = (SAVE.smart ? SAVE.flow : 1) * (1 - this.soft);
  },
  lean(d) {
    if (SAVE.smart) SAVE.flow = clamp(SAVE.flow + d, FLOW_MIN, FLOW_MAX);
  },
  breath(k) {
    this.soft = Math.max(this.soft, k);
  },
  /* he got away at the very last moment: this is as fast as he can read the road */
  late() {
    this.lean(-0.005);
  },
  /* the run is over. An early end for this player means the road came at him too fast */
  end(dist) {
    const past = profile.data.runs.filter((r) => r.time > 8).slice(0, 6),
      usual = past.length > 2 ? past.map((r) => r.dist).sort((a, b) => a - b)[past.length >> 1] : 900;
    this.lean(dist < 350 ? -0.05 : dist < usual * 0.6 ? -0.035 : dist < usual ? -0.012 : dist > usual * 1.4 ? 0.02 : 0);
  },
  /* a near miss or a goal: he has this under control */
  good(n = 1) {
    if (SAVE.smart) this.heat = Math.min(1, this.heat + 0.035 * n);
  },
  bad(n = 1) {
    this.breath(0.13);
    if (!SAVE.smart) return;
    this.heat = Math.max(-1, this.heat - 0.4 * n);
    this.calm = 4;
    this.lean(-0.018 * n);
  },
  /* time between patterns */
  get gap() {
    const rest = 1 + this.soft * 1.2;
    if (!SAVE.smart) return rest;
    return (
      lerp(1.08, 0.94, this.skill) *
      (1 - 0.06 * this.heat) *
      (this.calm > 0 ? 1.2 : 1) *
      lerp(1.12, 1, (SAVE.flow - FLOW_MIN) / (1 - FLOW_MIN)) *
      rest
    );
  },
  get storm() {
    return SAVE.smart ? lerp(0.75, 1.15, this.skill) * (1 + 0.15 * this.heat) : 1;
  },
  /* time between power-ups: help comes sooner when it is needed */
  get help() {
    return SAVE.smart ? clamp(lerp(0.85, 1.08, this.skill) * (1 + 0.2 * this.heat), 0.7, 1.25) : 1;
  },
  /* a harder road pays more */
  get bonus() {
    return 1 + 0.2 * this.skill;
  }
};
