/* Everything about money in one place. Coins are for finding, not for sweeping up: a plain kilometre of trail pays little,
   the dangerous side of a fork pays well, and rewards are paid once and never doubled. */
export const COIN = [0, 1, 3, 8]; // bronze, silver, gold
export const COIN_NAME = ['', 'Bronze', 'Silver', 'Gold'];
/* the first continue is cheap enough for anyone; each one after it hurts a good deal more */
export const REVIVE = [40, 150, 450, 1200, 3000, 7000];
export const PAY = {
  level: 1,
  goal: (level) => 2 + Math.min(6, Math.floor(level / 5)),
  jinn: (met) => 8 + 3 * Math.min(6, met),
  crossing: 3,
  pearl: 12,
  wood: (level) => 6 + Math.min(12, level),
  iron: (level) => 30 + Math.min(40, level * 2),
  riddle: 12
};
export const KEYS_MAX = 3;
