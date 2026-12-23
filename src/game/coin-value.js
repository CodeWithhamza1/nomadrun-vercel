import { train } from './train.js';

/* Coins get better the further a run goes: blue ones count twice, red ones three times. */
export const BLUE_FROM = 1000,
  RED_FROM = 2500;
export function coinValue(run) {
  const k = 1 - 0.12 * train('rich'),
    r = Math.random();
  if (run > RED_FROM * k && r < 0.16) return 3;
  if (run > BLUE_FROM * k && r < 0.42) return 2;
  return 1;
}
