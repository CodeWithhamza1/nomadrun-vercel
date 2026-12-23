export const ICON = {
  magnet: 'M16 13v19a14 14 0 0 0 28 0V13h-9v19a5 5 0 0 1-10 0V13zM16 13h9v6h-9zM35 13h9v6h-9z',
  shield: 'M30 9l18 6v15c0 11-8 17-18 21-10-4-18-10-18-21V15z',
  carpet: 'M7 33c8-9 14 3 23-3s15-4 23 1l-4 11c-8-5-12 3-20 2s-13 2-19-2zM9 45l-3 5M17 46l-2 5M44 43l3 5M36 45l2 5',
  slow: 'M17 9h26v6c0 8-9 10-9 15s9 7 9 15v6H17v-6c0-8 9-10 9-15s-9-7-9-15z',
  double: 'M23 17a13 13 0 1 0 0 26a13 13 0 1 0 0-26zM39 17a13 13 0 0 1 0 26c7-7 7-19 0-26z',
  gust: 'M7 24h29a6 6 0 1 0-6-6h-5a11 11 0 1 1 11 11H7zM7 34h35a8 8 0 1 1-8 8h5a3 3 0 1 0 3-3H7z',
  veil: 'M30 30c-9-3-12-13-5-18 2-2 5-1 5 2 0-3 3-4 5-2 7 5 4 15-5 18zM30 30c-3 9-13 12-18 5-2-2-1-5 2-5-3 0-4-3-2-5 5-7 15-4 18 5zM30 30c9-3 18 4 15 12-1 3-4 3-6 1 1 3-1 5-4 5-8 0-11-10-5-18zM31 29c-2-9 5-17 13-14 3 1 3 4 1 6 3-1 5 1 5 4 0 8-10 11-19 4z',
  drum: 'M10 22c0-5 9-9 20-9s20 4 20 9v16c0 5-9 9-20 9s-20-4-20-9zM10 22c0 5 9 9 20 9s20-4 20-9M16 29l6 16M30 31v16M44 29l-6 16',
  fire: 'M31 7c3 10 14 15 14 28a15 15 0 0 1-30 0c0-7 4-10 6-15 3 3 4 5 5 8 4-5 6-11 5-21z',
  horn: 'M9 28c14 0 20-4 31-15v34C31 38 25 36 18 36l2 11h-6l-3-11H9zM45 22c4 5 4 11 0 16M50 17c7 8 7 18 0 26'
};
/* sec 0 = instant */
export const POWERS = [
  { k: 'magnet', name: 'Magnet', tip: 'Coins fly to you', sec: 10, col: 0xff5a4a, w: 1.3 },
  { k: 'shield', name: 'Amulet shield', tip: 'Takes one hit for you', sec: 25, col: 0xffc93f, w: 1.2 },
  { k: 'carpet', name: 'Flying carpet', tip: 'Rise above everything', sec: 6, col: 0xc64bff, w: 0.7 },
  { k: 'slow', name: 'Hourglass', tip: 'Time runs slow', sec: 5, col: 0x58d0ff, w: 0.9 },
  { k: 'double', name: 'Double coins', tip: 'Coins and score count twice', sec: 12, col: 0xffa51f, w: 1.1 },
  { k: 'gust', name: 'Storm breaker', tip: 'Throws the storm back', sec: 0, col: 0x8fe0c8, w: 0.9 },
  { k: 'fire', name: 'Fire khanjar', tip: 'Daggers burn and recharge fast', sec: 9, col: 0xff6a1f, w: 0.9 },
  { k: 'horn', name: 'Thunder horn', tip: 'Shatters the road ahead', sec: 0, col: 0xf4e7c6, w: 0.8 },
  /* signature powers: only their own hero ever finds these */
  { k: 'veil', name: 'Rose veil', tip: 'Pass through anything', sec: 7, col: 0xff7fa6, w: 2.6, only: 1 },
  { k: 'drum', name: 'War drum', tip: 'Every beat breaks what is ahead', sec: 8, col: 0xe8973a, w: 2.6, only: 1 }
];
export const powerOf = (k) => POWERS.find((q) => q.k === k);
