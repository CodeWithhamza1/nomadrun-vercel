/* What coins are for. Training is kept for good (as counters in the profile, so it follows the account);
   tickets last one run; talismans open as missions are finished. */
export const TRAINING = [
  { k: 'long', name: 'Long blessing', tip: 'Power-ups last 10% longer' },
  { k: 'often', name: 'Keen eye', tip: 'Power-ups appear 6% more often' },
  { k: 'charge', name: 'Quick charge', tip: 'Talisman needs 8% fewer coins' },
  { k: 'rich', name: 'Rich road', tip: 'Blue and red coins appear 12% sooner' },
  { k: 'grit', name: 'Hard bargain', tip: 'Continuing a run costs 10% less' }
];
export const TRAIN_COST = [120, 260, 520, 1000, 2000];
export const TRAIN_MAX = TRAIN_COST.length;

export const TICKETS = [
  { k: 'mirage', name: 'Mirage twins', tip: 'Start with two twins. Each takes one hit for you', cost: 80 },
  { k: 'start', name: 'Head start', tip: 'Set off on a Simurgh rush', cost: 60 },
  { k: 'pact', name: 'Storm pact', tip: 'Run 20% faster for double score', cost: 150 }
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
export const CHARM_COINS = 45;
