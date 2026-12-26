/* Two powers used within a few seconds of each other do something neither does alone. The order does not matter. */
export const COMBO_WINDOW = 6;
export const COMBOS = [
  { k: 'c_storm', of: ['fire', 'gust'], name: 'Firestorm', tip: 'Burns the road clear for two seconds and scorches a jinn' },
  { k: 'c_still', of: ['fire', 'slow'], name: 'Still flame', tip: 'The dagger needs no rest for eight seconds' },
  { k: 'c_bronze', of: ['shield', 'horn'], name: 'Bronze thunder', tip: 'The shield takes one hit more' },
  { k: 'c_leaf', of: ['feather', 'slow'], name: 'Falling leaf', tip: 'Jump again in mid-air while the feather lasts' },
  { k: 'c_wind', of: ['carpet', 'gust'], name: 'Tailwind', tip: 'The carpet flies half as long again' },
  { k: 'c_midas', of: ['magnet', 'gold'], name: 'Midas road', tip: 'What the golden touch breaks turns to silver' },
  { k: 'c_monsoon', of: ['tide', 'gust'], name: 'Monsoon', tip: 'Throws the storm all the way back' },
  { k: 'c_hearth', of: ['ember', 'cedar'], name: 'Hearth', tip: 'Fills your stamina and fills the lucky charm' },
  { k: 'c_ghosts', of: ['mirage', 'rush'], name: 'Phantom flight', tip: 'A third twin joins the two' }
];
export const comboOf = (a, b) => COMBOS.find((c) => c.of.includes(a) && c.of.includes(b) && a !== b);
/* the one power each jinn can not stand */
export const FEARS = {
  ghul: 'fire',
  silat: 'slow',
  marid: 'gust',
  ifrit: 'tide',
  shiqq: 'cedar',
  khinzab: 'horn',
  qareen: 'mirage',
  ghawwas: 'ember'
};
