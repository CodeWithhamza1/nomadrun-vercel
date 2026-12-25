import { train } from './train.js';

/* Which coin lies here: 1 bronze, 2 silver, 3 gold (data/economy.js says what they are worth).
   risk 0 on the open trail, 1 beside or over a danger, 2 on the dangerous side of a fork. */
export const SILVER_FROM = 700,
  GOLD_FROM = 2500;
const SILVER = [0.07, 0.3, 0.52],
  GOLD = [0.004, 0.04, 0.12];
export function coinValue(run, risk = 0) {
  const k = 1 - 0.12 * train('rich'),
    r = Math.random();
  if ((risk > 1 || run > GOLD_FROM * k) && r < GOLD[risk]) return 3;
  if ((risk > 0 || run > SILVER_FROM * k) && r < GOLD[risk] + SILVER[risk]) return 2;
  return 1;
}
