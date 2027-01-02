/* Missions: three are active at a time, in this order. Add a row to add a mission; never change an id, because finished
   ones are remembered by it (online too).
   kind  run   counted inside one run
         sum   counted over as many runs as it takes
         free  metres in one run without doing something: hit, coin, power, or continue
   key   what is counted: dist, score, level, or any counter in player/profile.js */
const M = (id, text, kind, key, need, pay) => ({ id: 'm_' + id, text, kind, key, need, pay });

export const MISSIONS = [
  M('d500', 'Run 500 m in one run', 'run', 'dist', 500, 10),
  M('c50', 'Collect 50 coins in one run', 'run', 'coins', 50, 10),
  M('j15', 'Jump 15 times in one run', 'run', 'jump', 15, 10),
  M('p3', 'Pick up 3 power-ups in one run', 'run', 'power', 3, 10),
  M('t1', 'Use your lucky charm', 'sum', 'charm', 1, 10),
  M('hit500', 'Steady feet: 500 m without a stumble', 'free', 'hit', 500, 15),
  M('gap5', 'Leap 5 gaps in the road', 'sum', 'gap', 5, 15),
  M('s10k', 'Score 10,000 in one run', 'run', 'score', 10000, 20),
  M('n10', '10 near misses in one run', 'run', 'near', 10, 20),
  M('ch3', 'Open 3 chests', 'sum', 'chest', 3, 20),
  M('coin300', 'Allergic to gold: 300 m without a coin', 'free', 'coin', 300, 20),
  M('cr1', 'Finish a carpet crossing', 'sum', 'cross', 1, 20),
  M('tok5', 'Find 5 tokens of the outer realms', 'sum', 'token', 5, 20),
  M('d1500', 'Run 1,500 m in one run', 'run', 'dist', 1500, 20),
  M('fk5', 'Take the dangerous side of a fork 5 times', 'sum', 'fork', 5, 30),
  M('jinn3', 'Drive off 3 jinn', 'sum', 'jinnBeaten', 3, 25),
  M('roll10', 'Perfect rolls: swipe down just before landing, 10 times', 'sum', 'roll', 10, 25),
  M('sl40', 'Slide 40 times', 'sum', 'slide', 40, 20),
  M('pow800', 'Spartan: 800 m without a power-up', 'free', 'power', 800, 30),
  M('nt3', 'Come through 3 nights', 'sum', 'night', 3, 25),
  M('c500', 'Collect 300 coins', 'sum', 'coins', 300, 20),
  M('l10', 'Reach level 10', 'run', 'level', 10, 35),
  M('av4', 'Outrun 4 avalanches in the Frozen Highlands', 'sum', 'tr_avalanche', 4, 30),
  M('er1', 'Do what an outer realm asks of you', 'sum', 'errand', 1, 30),
  M('one2000', 'One life: 2,000 m without a continue', 'free', 'continue', 2000, 35),
  M('rl3', 'Find 3 relics', 'sum', 'relics', 3, 30),
  M('hit1500', 'Steady feet: 1,500 m without a stumble', 'free', 'hit', 1500, 40),
  M('fl4', 'Cross 4 floods in the Sunken Kingdom', 'sum', 'tr_flood', 4, 30),
  M('bo8', 'Dodge 8 lightning strikes on the Thunder Peaks', 'sum', 'tr_bolt', 8, 35),
  M('rn3', 'Come through 3 rainstorms', 'sum', 'rain', 3, 30),
  M('ds3', 'Come through 3 dust storms', 'sum', 'dust', 3, 30),
  M('gap40', 'Leap 40 gaps in the road', 'sum', 'gap', 40, 40),
  M('s50k', 'Score 50,000 in one run', 'run', 'score', 50000, 45),
  M('d3000', 'Run 3,000 m in one run', 'run', 'dist', 3000, 50),
  M('da8', 'Slide under 8 dart volleys in the Forgotten Citadel', 'sum', 'tr_darts', 8, 35),
  M('pn6', 'Escape 6 ambushes in the Bamboo Wilderness', 'sum', 'tr_pounce', 6, 40),
  M('sm25', 'Smash 25 obstacles', 'sum', 'smash', 25, 35),
  M('coin800', 'Allergic to gold: 800 m without a coin', 'free', 'coin', 800, 50),
  M('qk3', 'Come through 3 earthquakes', 'sum', 'quake', 3, 45),
  M('ti1', 'Defeat a monster of the outer realms', 'sum', 'titan', 1, 60),
  M('ts1', 'Find all five tokens of one realm', 'sum', 'tokens', 1, 50),
  M('t15', 'Use your lucky charm 15 times', 'sum', 'charm', 15, 45),
  M('l20', 'Reach level 20', 'run', 'level', 20, 65),
  M('jinn15', 'Drive off 15 jinn', 'sum', 'jinnBeaten', 15, 65),
  M('pow2000', 'Spartan: 2,000 m without a power-up', 'free', 'power', 2000, 75),
  M('er8', 'Do what the outer realms ask of you 8 times', 'sum', 'errand', 8, 70),
  M('cr10', 'Finish 10 carpet crossings', 'sum', 'cross', 10, 65),
  M('hit3000', 'Steady feet: 3,000 m without a stumble', 'free', 'hit', 3000, 85),
  M('d5000', 'Run 5,000 m in one run', 'run', 'dist', 5000, 85),
  M('roll60', 'Perfect rolls: swipe down just before landing, 60 times', 'sum', 'roll', 60, 75),
  M('l30', 'Reach level 30', 'run', 'level', 30, 105),
  M('one5000', 'One life: 5,000 m without a continue', 'free', 'continue', 5000, 90),
  M('ti5', 'Defeat 5 monsters of the outer realms', 'sum', 'titan', 5, 120),
  M('d42k', 'Run 42 km in total', 'sum', 'dist', 42000, 110),
  M('s200k', 'Score 200,000 in one run', 'run', 'score', 200000, 125),
  M('l40', 'Reach level 40', 'run', 'level', 40, 170),
  M('s500k', 'Score 500,000 in one run', 'run', 'score', 500000, 250)
];

/* one a day, the same for everyone on that date */
export const DAILY = [
  ['Collect 60 coins today', 'coins', 60],
  ['Run 3,000 m today', 'dist', 3000],
  ['Leap 8 gaps today', 'gap', 8],
  ['20 near misses today', 'near', 20],
  ['Pick up 10 power-ups today', 'power', 10],
  ['Open 2 chests today', 'chest', 2],
  ['Drive off 2 jinn today', 'jinnBeaten', 2],
  ['Jump 60 times today', 'jump', 60],
  ['Finish 6 level goals today', 'goals', 6],
  ['Slide 40 times today', 'slide', 40],
  ['Land 8 perfect rolls today', 'roll', 8]
].map(([text, key, need]) => ({ text, key, need }));
export const DAILY_PAY = 36;

export const WEEKLY = [
  ['Run 15 km this week', 'dist', 15000],
  ['Collect 300 coins this week', 'coins', 300],
  ['Drive off 8 jinn this week', 'jinnBeaten', 8],
  ['Leap 60 gaps this week', 'gap', 60]
].map(([text, key, need]) => ({ text, key, need, pay: 140 }));
