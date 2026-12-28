/* Rewards after a run. A finished challenge puts its coins into the reward chest and gives experience; experience raises the
   player's level; every level adds to the points of every later run, and points are what the leaderboard ranks by. */

/* experience. The same sums stand in supabase/migrations/20261226000003_levels.sql: change both */
export const XP = { metre: 0.1, goal: 15, jinn: 60, near: 2, badge: 80, daily: 60, weekly: 250, streak: 40 };
export const levelOfXp = (x) => 1 + Math.floor(Math.sqrt(Math.max(0, x) / 60));
export const xpOfLevel = (n) => 60 * (n - 1) * (n - 1);

/* how much a finished challenge adds to the chest */
export const WORTH = { mission: 1, badge: 1, daily: 2, weekly: 4, streak: 2 };
/* from this much on it is this chest; `coins` and `gems` lie in it on top of what the challenges pay */
export const CHESTS = [
  { at: 0, name: 'Cedar chest', coins: 0, gems: 0 },
  { at: 3, name: 'Bronze chest', coins: 10, gems: 0 },
  { at: 6, name: 'Golden chest', coins: 20, gems: 1 }
];
export const chestOf = (worth) => CHESTS.reduce((g, c, i) => (worth >= c.at ? i : g), 0);

/* titles by level, and the metal of the medallion that goes with each */
export const TITLES = [
  { at: 1, name: 'Wanderer', metal: 0x9a5a3a, gem: 0x000000 },
  { at: 3, name: 'Traveller', metal: 0xb9733c, gem: 0x000000 },
  { at: 6, name: 'Pathfinder', metal: 0xb98a4c, gem: 0x2f8fa8 },
  { at: 10, name: 'Caravan guard', metal: 0x9fa9b4, gem: 0x2f6fc8 },
  { at: 15, name: 'Dune runner', metal: 0xd3dae0, gem: 0xd9822b },
  { at: 21, name: 'Storm walker', metal: 0xe2b04a, gem: 0x3f7be0 },
  { at: 28, name: 'Keeper of roads', metal: 0xf0bf4c, gem: 0x1fae72 },
  { at: 36, name: 'Legend of the wilds', metal: 0xffcf5a, gem: 0xe0304a }
];
export const titleOf = (n) => TITLES.reduce((t, q, i) => (n >= q.at ? i : t), 0);
/* a new title is rare, so it comes with something rare */
export const TITLE_GIFT = { coins: 25, gems: 2 };

/* points: one percent more for every level, up to forty */
export const bonusOf = (n) => Math.min(0.4, Math.max(0, n - 1) * 0.01);
/* what the server accepts for a run of this length (run_ok in the first migration): the bonus never lifts a run past it */
export const mostPoints = (dist) => 4000 + dist * 45 + 130 * Math.pow(dist / 250, 2);
