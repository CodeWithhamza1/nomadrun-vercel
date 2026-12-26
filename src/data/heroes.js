import { SAVE } from '../core/save.js';

/* Everything here is data first: add a row to extend the game. */
export const HEROES = [
  {
    name: 'Zayan',
    kit: 'courier',
    role: 'Courier',
    cost: 0,
    power: 'Long breath: sprinting uses 30% less stamina',
    fit: [0x39408f, 0x4d57b8, 0x5b5068, 0xd39a3f],
    skin: 0x9a6242,
    head: 'turban',
    veil: 1,
    goggles: 1,
    drain: 0.7
  },
  {
    name: 'Layla',
    kit: 'falconer',
    role: 'Falconer',
    cost: 400,
    power: 'Falcon: fetches coins and orbs from the next lane',
    fit: [0x1f7f78, 0xf0e2c4, 0x3f5a58, 0xc9472f],
    skin: 0xb77a55,
    head: 'scarf',
    dress: 1,
    falcon: 1,
    pull: 3.1
  },
  {
    name: 'Tariq',
    kit: 'blades',
    role: 'Bladesman',
    cost: 700,
    power: 'Two daggers: double dagger damage, faster recharge',
    fit: [0x7a1f2b, 0x23232c, 0x2c2a34, 0xb9b9c4],
    skin: 0x85522f,
    head: 'turban',
    veil: 1,
    blades: 1,
    dmg: 2,
    haste: 0.6
  },
  {
    name: 'Sahar',
    kit: 'wind',
    role: 'Windrunner',
    cost: 900,
    power: 'Air step: jump again in mid-air',
    fit: [0xe8edf4, 0x57b7e6, 0x7f94b0, 0x2f6fb5],
    skin: 0xc08a63,
    head: 'hood',
    goggles: 1,
    air: 1
  },
  {
    name: 'Rafiq',
    kit: 'armour',
    beard: 1,
    role: 'Guardian',
    cost: 1200,
    power: 'Iron guard: starts shielded, shield returns every 40 s',
    fit: [0x5a4a2c, 0x8b7440, 0x3c3428, 0x9c2c22],
    skin: 0x7c4c2c,
    head: 'helm',
    armour: 1,
    guard: 40,
    size: 1.07
  },
  {
    name: 'Nura',
    kit: 'astro',
    role: 'Stargazer',
    cost: 1500,
    power: 'Star sense: power-ups last 50% longer and appear more often',
    fit: [0x2a1c5e, 0x4b2f92, 0x241a44, 0xe6c25a],
    skin: 0xa86d48,
    head: 'scarf',
    dress: 1,
    star: 1,
    often: 0.62,
    last: 1.5
  },
  {
    name: 'Zynep',
    kit: 'rose',
    role: 'Rose healer',
    cost: 1000,
    power: 'Second wind: gets up from the first crash of a run, free. Finds the Rose veil',
    fit: [0xb8476b, 0xf6e3dc, 0x5e7a4c, 0x7fa05a],
    skin: 0xc79470,
    head: 'scarf',
    dress: 1,
    rise: 1,
    own: 'veil'
  },
  {
    name: 'Humza',
    kit: 'rider',
    beard: 1,
    role: 'Storm rider',
    cost: 1300,
    power: 'Dash lasts longer, returns twice as fast and pays coins. Finds the War drum',
    fit: [0x1f3b57, 0xd8a23a, 0x2b2f38, 0xb5452a],
    skin: 0x8f5c3a,
    head: 'turban',
    dashMul: 1.35,
    coolMul: 0.5,
    loot: 1,
    own: 'drum'
  },
  {
    name: 'Mojtaba',
    kit: 'lamp',
    beard: 1,
    role: 'Lampbearer',
    cost: 1400,
    power: 'One more power slot, and a power in it at the start of every run. Finds the Dawn lamp',
    fit: [0x1f5040, 0xf0e6cf, 0x2c2a26, 0xd69a34],
    skin: 0x9c6a48,
    head: 'turban',
    pocket: 1,
    own: 'dawn'
  }
];
export const OUTFITS = [
  { name: "Hero's own", cost: 0 },
  { name: 'Sand and sky', cost: 120, fit: [0xd8b98a, 0x6fb0d6, 0x8a7355, 0x2f6d96] },
  { name: 'Pomegranate', cost: 180, fit: [0xa11d3a, 0xf0b9a0, 0x4b1824, 0xe8b64a] },
  { name: 'Oasis', cost: 220, fit: [0x2d7d4f, 0xe9e2c2, 0x35503a, 0xd9a13a] },
  { name: 'Saffron', cost: 260, fit: [0xe79a1f, 0x7a2f14, 0x5b3a22, 0xf5e3b0] },
  { name: 'Moonless', cost: 340, fit: [0x1d1f2b, 0x35394d, 0x16171f, 0x8f98b8] },
  { name: 'Pearl', cost: 450, fit: [0xf3efe6, 0xe0d6c4, 0xcfc4b2, 0xc79a4a] },
  { name: 'Rose garden', cost: 380, fit: [0xd9788f, 0xfff1ea, 0x6f8a5a, 0x9a2f4d] },
  { name: 'Night rider', cost: 420, fit: [0x141c2b, 0xc9973a, 0x232833, 0x7d1f1f] }
];
export const hero = () => HEROES[SAVE.hero] || HEROES[0];
