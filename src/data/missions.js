/* Missions: three are active at a time, in this order. Add a row to add a mission; never change an id, because finished
   ones are remembered by it (online too).
   kind  run   counted inside one run
         sum   counted over as many runs as it takes
         free  metres in one run without doing something: hit, coin, power, or continue
   key   what is counted: dist, score, level, or any counter in player/profile.js */
const M = (id, text, kind, key, need, pay) => ({ id: 'm_' + id, text, kind, key, need, pay });

export const MISSIONS = [
  M('d500', 'Run 500 m in one run', 'run', 'dist', 500, 30),
  M('c50', 'Collect 50 coins in one run', 'run', 'coins', 50, 30),
  M('j15', 'Jump 15 times in one run', 'run', 'jump', 15, 30),
  M('p3', 'Pick up 3 power-ups in one run', 'run', 'power', 3, 40),
  M('t1', 'Use your talisman', 'sum', 'charm', 1, 40),
  M('hit500', 'Steady feet: 500 m without a stumble', 'free', 'hit', 500, 50),
  M('gap5', 'Leap 5 gaps in the road', 'sum', 'gap', 5, 50),
  M('s10k', 'Score 10,000 in one run', 'run', 'score', 10000, 60),
  M('n10', '10 near misses in one run', 'run', 'near', 10, 60),
  M('coin300', 'Allergic to gold: 300 m without a coin', 'free', 'coin', 300, 70),
  M('cr1', 'Finish a carpet crossing', 'sum', 'cross', 1, 70),
  M('d1500', 'Run 1,500 m in one run', 'run', 'dist', 1500, 80),
  M('jinn3', 'Drive off 3 jinn', 'sum', 'jinnBeaten', 3, 90),
  M('roll10', 'Perfect rolls: swipe down just before landing, 10 times', 'sum', 'roll', 10, 90),
  M('sl40', 'Slide 40 times', 'sum', 'slide', 40, 60),
  M('pow800', 'Spartan: 800 m without a power-up', 'free', 'power', 800, 100),
  M('nt3', 'Come through 3 nights', 'sum', 'night', 3, 90),
  M('c500', 'Collect 500 coins', 'sum', 'coins', 500, 80),
  M('l10', 'Reach level 10', 'run', 'level', 10, 120),
  M('one2000', 'One life: 2,000 m without a continue', 'free', 'continue', 2000, 130),
  M('rl3', 'Find 3 relic shards', 'sum', 'relics', 3, 100),
  M('hit1500', 'Steady feet: 1,500 m without a stumble', 'free', 'hit', 1500, 150),
  M('rn3', 'Come through 3 rainstorms', 'sum', 'rain', 3, 100),
  M('ds3', 'Come through 3 dust storms', 'sum', 'dust', 3, 110),
  M('gap40', 'Leap 40 gaps in the road', 'sum', 'gap', 40, 140),
  M('s50k', 'Score 50,000 in one run', 'run', 'score', 50000, 160),
  M('d3000', 'Run 3,000 m in one run', 'run', 'dist', 3000, 180),
  M('sm25', 'Smash 25 obstacles', 'sum', 'smash', 25, 120),
  M('coin800', 'Allergic to gold: 800 m without a coin', 'free', 'coin', 800, 180),
  M('qk3', 'Come through 3 earthquakes', 'sum', 'quake', 3, 160),
  M('t15', 'Use your talisman 15 times', 'sum', 'charm', 15, 160),
  M('l20', 'Reach level 20', 'run', 'level', 20, 220),
  M('jinn15', 'Drive off 15 jinn', 'sum', 'jinnBeaten', 15, 240),
  M('pow2000', 'Spartan: 2,000 m without a power-up', 'free', 'power', 2000, 260),
  M('cr10', 'Finish 10 carpet crossings', 'sum', 'cross', 10, 220),
  M('hit3000', 'Steady feet: 3,000 m without a stumble', 'free', 'hit', 3000, 300),
  M('d5000', 'Run 5,000 m in one run', 'run', 'dist', 5000, 300),
  M('roll60', 'Perfect rolls: swipe down just before landing, 60 times', 'sum', 'roll', 60, 260),
  M('l30', 'Reach level 30', 'run', 'level', 30, 380),
  M('one5000', 'One life: 5,000 m without a continue', 'free', 'continue', 5000, 320),
  M('d42k', 'Run 42 km in total', 'sum', 'dist', 42000, 400),
  M('s200k', 'Score 200,000 in one run', 'run', 'score', 200000, 450),
  M('l40', 'Reach level 40', 'run', 'level', 40, 600),
  M('s500k', 'Score 500,000 in one run', 'run', 'score', 500000, 900)
];

/* one a day, the same for everyone on that date; the reward grows with the streak */
export const DAILY = [
  ['Collect 120 coins today', 'coins', 120],
  ['Run 3,000 m today', 'dist', 3000],
  ['Leap 8 gaps today', 'gap', 8],
  ['20 near misses today', 'near', 20],
  ['Pick up 10 power-ups today', 'power', 10],
  ['Drive off 2 jinn today', 'jinnBeaten', 2],
  ['Jump 60 times today', 'jump', 60],
  ['Finish 6 level goals today', 'goals', 6],
  ['Slide 40 times today', 'slide', 40],
  ['Land 8 perfect rolls today', 'roll', 8]
].map(([text, key, need]) => ({ text, key, need }));
export const dailyPay = (streak) => 50 + 20 * Math.min(7, Math.max(1, streak));

export const WEEKLY = [
  ['Run 15 km this week', 'dist', 15000],
  ['Collect 700 coins this week', 'coins', 700],
  ['Drive off 8 jinn this week', 'jinnBeaten', 8],
  ['Leap 60 gaps this week', 'gap', 60]
].map(([text, key, need]) => ({ text, key, need, pay: 400 }));
