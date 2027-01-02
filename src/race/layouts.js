/* The race: 2,000 metres of the same road for everyone. Between calm stretches lie five parts, and it is only there that a
   race is won or lost. A few roads are written down here; which one is run is drawn when the race starts.

   strips  one lane letter (l, c, r) for each speed strip, 27 m apart
   trail   the lane of the tokens, a letter for every knot of five tokens
   gates   how many hammers swing in each gate, and where they are in their swing when the race starts
   hard    the side of the short way; hurdles: j = jump, s = slide
   safe    the lane of a few tokens on the long way */
export const LENGTH = 2000;
export const PARTS = [
  { k: 'strips', from: 200, to: 500, name: 'Speed strips', tip: 'Run over the glowing strips' },
  { k: 'trail', from: 600, to: 900, name: 'Token trail', tip: 'Ten in a row give a boost' },
  { k: 'gates', from: 1000, to: 1300, name: 'Swinging gates', tip: 'Pick the lane that will be clear' },
  { k: 'ways', from: 1400, to: 1650, name: 'Two ways', tip: '' },
  { k: 'sprint', from: 1750, to: 2000, name: 'Final sprint', tip: 'Hold to run on your energy' }
];
const ROADS = [
  { strips: 'lcrcllrcrclr', trail: 'ccrrclclrrcl', gates: '1121222', swing: [0, 2.1, 0.8, 4, 1.7, 5.2, 3], hard: 0, hurdles: 'jsjjsjsj' },
  {
    strips: 'rclrrclcrlcr',
    trail: 'llcrrcrclcrr',
    gates: '1211222',
    swing: [3.4, 0.6, 5, 1.2, 2.6, 0.2, 4.4],
    hard: 2,
    hurdles: 'sjsjjsjs'
  },
  {
    strips: 'crllcrlcrrcl',
    trail: 'rclcrrcllclr',
    gates: '1112222',
    swing: [1.5, 4.6, 2.9, 0.4, 5.6, 3.7, 1],
    hard: 0,
    hurdles: 'jjsjssjs'
  },
  {
    strips: 'lrccrlcrlrcl',
    trail: 'clrclccrrclc',
    gates: '1121222',
    swing: [5.4, 1.9, 3.5, 2.3, 0.9, 4.8, 0],
    hard: 2,
    hurdles: 'sjjsjsjs'
  }
];
const at = (c) => 'lcr'.indexOf(c);
export const ROOM = LENGTH; // metres from the start line to the finish
export const LAYOUTS = ROADS.map((R) => {
  const tokens = [];
  [...R.trail].forEach((c, k) => {
    for (let i = 0; i < 5; i++) tokens.push({ s: 606 + k * 25 + i * 3.6, lane: at(c) });
  });
  return {
    strips: [...R.strips].map((c, i) => ({ s: 203 + i * 27, lane: at(c) })),
    tokens,
    gates: [...R.gates].map((n, i) => ({ s: 1004 + i * 48, n: +n, ph: R.swing[i] })),
    hard: R.hard,
    hurdles: [...R.hurdles].map((c, i) => ({ s: 1424 + i * 28, kind: c === 'j' ? 'low' : 'over' })),
    /* on the long way: a little energy for whoever chose to be careful */
    crumbs: Array.from({ length: 8 }, (_, i) => ({ s: 1420 + i * 28, lane: 1 + (R.hard ? -1 : 1) * (i % 4 > 1 ? 1 : 0) }))
  };
});
