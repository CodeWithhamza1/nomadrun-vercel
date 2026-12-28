/* What coins are for. Training is kept for good (as counters in the profile, so it follows the account);
   tickets last one run; lucky charms open as missions are finished. */
export const TRAINING = [
  { k: 'long', name: 'Longer powers', tip: 'Powers last 10% longer' },
  { k: 'often', name: 'More powers', tip: 'Powers appear 6% more often' },
  { k: 'charge', name: 'Faster lucky charm', tip: 'Needs 8% fewer coins to fill' },
  { k: 'rich', name: 'Better coins', tip: 'Silver and gold coins appear 12% sooner' },
  { k: 'grit', name: 'More diamonds', tip: 'Diamonds appear 10% more often' }
];
export const TRAIN_COST = [450, 1000, 2000, 4000, 8000];
export const TRAIN_MAX = TRAIN_COST.length;

export const TICKETS = [
  { k: 'mirage', name: 'Two helpers', tip: 'Each one takes a hit for you', cost: 300 },
  { k: 'start', name: 'Head start', tip: 'Fly through the first stretch', cost: 225 },
  { k: 'pact', name: 'Double score', tip: 'You run 20% faster and score twice as much', cost: 550 }
];

/* need = finished missions */
export const CHARMS = [
  { k: 'shield', need: 0 },
  { k: 'magnet', need: 2 },
  { k: 'gust', need: 4 },
  { k: 'mirage', need: 7 },
  { k: 'feather', need: 10 },
  { k: 'rush', need: 14 },
  { k: 'gold', need: 18 }
];
export const CHARM_COINS = 18;
