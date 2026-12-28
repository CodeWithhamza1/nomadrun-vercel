/* The daily streak: one small challenge a day, seven that follow each other. They are meant to be done in a run or two.
   need: in the first week, in the second, from the third on */
const D = (text, key, need, coins, gems = 0) => ({ text, key, need, coins, gems });
export const STREAK = [
  D('Run # m today', 'dist', [400, 600, 800], 12),
  D('Collect # coins today', 'coins', [15, 25, 35], 16),
  D('Jump # times today', 'jump', [25, 35, 45], 8, 1),
  D('# near misses today', 'near', [6, 9, 12], 24),
  D('Pick up # power-ups today', 'power', [3, 5, 7], 30),
  D('Run # m today', 'dist', [1500, 2000, 2500], 12, 1),
  D('Finish # level goals today', 'goals', [2, 3, 4], 70, 2)
];
export const challengeOf = (day) => {
  const c = STREAK[day % STREAK.length],
    need = c.need[Math.min(c.need.length - 1, Math.floor(day / STREAK.length))];
  return { ...c, need, text: c.text.replace('#', need.toLocaleString('en')) };
};
/* A missed day does not end the streak while there is a rest day left. One to begin with, one more for every full week */
export const REST_START = 1;
export const REST_MAX = 2;
