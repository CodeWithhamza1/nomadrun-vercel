import { BAMBOO, CITADEL, HIGHLANDS, KINGDOM, PEAKS } from './biomes.js';
/* The five monsters of the outer realms. Each belongs to one land and never leaves it, and whether one is met at all is
   settled before the run (game/omens.js). How they fight is in game/titans.js.

   moves   [which, how often]. Every kind has the same four, so that what was learned from one helps against the next:
             claw  a blow at one marked lane: leave it          low   something across the road, knee high: jump
             high  something across the road, head high: slide  two   two lanes closed: take the clean one
   scale   its size against the model it is drawn from          need  dodges until it is dazed
   ends    what the results card says when it has ended the run */
export const TITANS = [
  {
    id: 'frost',
    badge: 'Thaw',
    land: HIGHLANDS,
    name: 'Ancient Frost Beast',
    ar: 'وحش الصقيع',
    line: 'It was old before the ice',
    omen: 'The snow has stopped falling\nsomething breathes',
    about:
      'It sleeps inside the glacier for years at a time. When it wakes it leaps at the lane you run in, stamps ridges of ice out of the ground and breathes frost over half the road.',
    core: 0xeaf4ff,
    hot: 0x8fe0ff,
    tip: 0xbfeaff,
    foe: 0x8fdcff,
    scale: 2.15,
    need: 2,
    moves: [
      ['claw', 1.5],
      ['low', 1.1],
      ['two', 1]
    ],
    ends: 'Caught by the Ancient Frost Beast',
    teach: { claw: 'Leap: leave the marked lane', low: 'Ice ridge: jump it', two: 'Frost breath: take the clear lane' },
    spark: 0xd8f2ff
  },
  {
    id: 'leviathan',
    badge: 'Low tide',
    land: KINGDOM,
    name: 'Abyssal Leviathan',
    ar: 'لوياثان',
    line: 'The deep has come up to look',
    omen: 'The water is going out\nit will come back',
    about:
      'The sea took the kingdom and it took the sea. It rises beside the causeway, bites at one lane, throws waves over the stones and swings its tail across the road.',
    core: 0x123a3c,
    hot: 0x49f0d0,
    tip: 0x9ffbe8,
    foe: 0x56ecd2,
    scale: 1.3,
    need: 2,
    moves: [
      ['claw', 1.4],
      ['low', 1],
      ['high', 1],
      ['two', 0.8]
    ],
    ends: 'Dragged under by the Leviathan',
    teach: {
      claw: 'Bite: leave the marked lane',
      low: 'Wave: jump over the crest',
      high: 'Tail above: slide under it',
      two: 'Water jets: take the clear lane'
    },
    spark: 0xcffbf0
  },
  {
    id: 'roc',
    badge: 'Clear skies',
    land: PEAKS,
    name: 'Thunder Roc',
    ar: 'الرخ',
    line: 'It carries the storm in its wings',
    omen: 'A shadow passes over the road\ntoo large for a cloud',
    about:
      'Sailors told of a bird that lifts elephants. It circles above the peaks, dives at one lane with its claws open, sweeps low across the road and calls lightning down on two lanes at once.',
    core: 0x3a3048,
    hot: 0xffc46a,
    tip: 0xbfe0ff,
    foe: 0xffc870,
    scale: 2.5,
    need: 2,
    moves: [
      ['claw', 1.5],
      ['high', 1.1],
      ['two', 1]
    ],
    ends: 'Carried off by the Thunder Roc',
    teach: { claw: 'Dive: leave the marked lane', high: 'Low pass: slide under it', two: 'Lightning: take the clear lane' },
    spark: 0xbfe0ff
  },
  {
    id: 'guardian',
    badge: 'Relieved of duty',
    land: CITADEL,
    name: 'Cursed Stone Guardian',
    ar: 'حارس القلعة',
    line: 'Its oath outlived its king',
    omen: 'Stone grinds on stone\na statue is missing',
    about:
      'A king had himself carved so that his watch would never end. The stone took the order seriously. Its sword falls on one lane, sweeps at the knees or at the head, and brings pillars down.',
    core: 0xb89a70,
    hot: 0xff9a3c,
    tip: 0xffd08a,
    foe: 0xffa850,
    scale: 1,
    need: 3,
    moves: [
      ['claw', 1.3],
      ['low', 1],
      ['high', 1],
      ['two', 0.8]
    ],
    ends: 'Struck down by the Stone Guardian',
    teach: {
      claw: 'Sword: leave the marked lane',
      low: 'Low sweep: jump it',
      high: 'High sweep: slide under it',
      two: 'Falling pillars: take the clear lane'
    },
    spark: 0xffc880
  },
  {
    id: 'panther',
    badge: 'Nine lives, one less',
    land: BAMBOO,
    name: 'Shadow Panther',
    ar: 'نمر الظل',
    line: 'You will see it once it wants you to',
    omen: 'No bird is singing\nthe bamboo is watching',
    about:
      'Hunters in the bamboo never find its tracks, only their own with others laid on top. It springs at one lane, runs low across the road, and sometimes there are two of it.',
    core: 0x14121a,
    hot: 0xd8ff6a,
    tip: 0xe8ffa8,
    foe: 0xc6f060,
    scale: 2.05,
    need: 2,
    moves: [
      ['claw', 1.6],
      ['low', 1],
      ['two', 1]
    ],
    ends: 'Taken by the Shadow Panther',
    teach: { claw: 'Pounce: leave the marked lane', low: 'It runs across: jump', two: 'Two of it: take the clear lane' },
    spark: 0xe0ff9a
  }
];
for (const t of TITANS) t.king = true;
export const titanOf = (id) => TITANS.find((t) => t.id === id);
export const titanIn = (b) => TITANS.find((t) => t.land === b);
/* strength and the blows it takes to end a run, by how fierce the monsters are set (off, easy, normal, hard) */
export const HEARTS = [22, 22, 30, 38];
export const BLOWS = [9, 4, 3, 3];
export const SPOILS = { first: 60, again: 25 };
