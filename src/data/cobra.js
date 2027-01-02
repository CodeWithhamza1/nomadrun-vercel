/* The King Cobra, ruler of the Deep Jungle, and the three powers that lie on the road in the land before it. They are kept for
   the fight and work by themselves: nothing has to be tapped. Whoever comes without them can still win, but the snake is
   quicker, daggers hardly get through its scales, and a third bite ends the run. */
export const COBRA = {
  id: 'cobra',
  king: true,
  name: 'King Cobra',
  ar: 'ملك الكوبرا',
  core: 0x1a1a20,
  hot: 0xffb43a,
  tip: 0x7ff0e6,
  foe: 0xffa83a,
  scale: 1,
  about:
    'It wears the crown of a city that drowned long ago, and it does not share the jungle. The way in leads through the Deodar Forest and is not often found. Until you beat it once, it rises as soon as you set foot there. After that it only lies far off between the ruins, and leaves you alone as long as you are quiet.',
  loud: 'Dash, breaking things, the thunder horn, hitting something, hard landings and long sprints wake it.'
};
export const ARMS = [
  {
    k: 'talwar',
    name: 'Talwar of light',
    tip: 'Your dagger cuts through its scales',
    col: 0x45e6da,
    icon: 'M13 49l4-4c11-3 25-14 31-33 1 21-12 34-27 37l-4 4zM12 38l10 10-2 2-10-10zM9 47l4 4-4 4-4-4z'
  },
  {
    k: 'aegis',
    name: 'Golden shield',
    tip: 'Stops two bites and stuns it',
    col: 0xffb43a,
    icon: 'M30 7a23 23 0 1 0 0 46a23 23 0 1 0 0-46zM30 12a18 18 0 1 1 0 36a18 18 0 1 1 0-36zM30 15l4 9 10-3-5 9 9 5-10 2 1 10-9-6-9 6 1-10-10-2 9-5-5-9 10 3z'
  },
  {
    k: 'wind',
    name: 'Wind dash',
    tip: 'Dash is ready three times sooner',
    col: 0x6fe6ff,
    icon: 'M8 20h27a6 6 0 1 0-6-6h-5a11 11 0 1 1 11 11H8zM5 30h36v5H5zM12 40h27a8 8 0 1 1-8 8h5a3 3 0 1 0 3-3H12z'
  }
];
export const armOf = (k) => ARMS.find((q) => q.k === k);
/* bites it takes to end a run, by how fierce the jinn are set (off, easy, normal, hard) */
export const BITES = [9, 4, 3, 3];
/* its strength, likewise */
export const HEART = [42, 40, 56, 66];
export const PRIZE = { first: 80, again: 30 };
