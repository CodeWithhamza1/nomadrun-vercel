/* Everything about money in one place. Coins are for finding, not for sweeping up: a plain kilometre of trail pays little,
   the dangerous side of a fork pays well, and rewards are paid once and never doubled. */
export const COIN = [0, 1, 3, 8]; // bronze, silver, gold
export const COIN_NAME = ['', 'Bronze', 'Silver', 'Gold'];
/* Continuing a run is paid in diamonds and stays cheap: the price never goes past the last number */
export const REVIVE = [1, 1, 2, 2, 3];
/* everybody starts with a few. They are found only in the forests, the jungle, the lava and crystal lands and the outer realms, about one per visit */
export const GEMS_FREE = 3;
export const GEM_LANDS = [1, 3, 5, 8, 12, 13, 14, 15, 16, 17];
export const GEM_EVERY = [850, 1350]; // metres
export const PAY = {
  level: 1,
  goal: (level) => 2 + Math.min(6, Math.floor(level / 5)),
  jinn: (met) => 8 + 3 * Math.min(6, met),
  crossing: 3,
  pearl: 12,
  wood: (level) => 6 + Math.min(12, level),
  iron: (level) => 30 + Math.min(40, level * 2),
  riddle: 12,
  errand: 12, // what a land asked of him, done
  tokens: 30 // all five of its tokens
};
export const KEYS_MAX = 3;
