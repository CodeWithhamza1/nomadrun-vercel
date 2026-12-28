/* mind    learns how this player moves (lane habits, dodge side, weak spots) and keeps it between runs
   warden  steering body + state machine; a planner scores attacks and only fires ones that can be answered */
/* Names, meanings and references follow the Qur'an, hadith and classical Arabic lore. Bodies are smokeless flame;
   the texts give no physical portrait, so silhouettes are invented. The Muslim jinn named in tafsir are not used as enemies. */
export const JINN = [
  {
    id: 'ghul',
    name: 'Ghul',
    ar: 'غول',
    core: 0x1a0a33,
    hot: 0x9a45ff,
    tip: 0xffd08a,
    foe: 0xb04dff,
    scale: 1.05,
    likes: 'orb',
    about:
      'In Arabic lore, a shape-shifter that preys on desert travellers. The hadith itself says there is no ghul; the narrator Abu az-Zubayr explains the word as that which kills travellers.',
    ref: 'Sahih Muslim 2222; pre-Islamic and later Arabic lore'
  },
  {
    id: 'silat',
    name: "Si'lat",
    ar: 'سعلاة',
    core: 0x26041c,
    hot: 0xff3f8e,
    tip: 0xffd9ea,
    foe: 0xff4f9e,
    scale: 1.05,
    likes: 'wave',
    about: 'A shape-changing jinniyah of the wilderness, treated in Arabic lore as the female counterpart of the ghul.',
    ref: "Classical Arabic lore, not a Qur'anic name"
  },
  {
    id: 'marid',
    name: 'Marid',
    ar: 'مارد',
    core: 0x04163a,
    hot: 0x2f86ff,
    tip: 0xffe6a0,
    foe: 0xffa01f,
    scale: 1.4,
    likes: 'bolt',
    about:
      "The rebellious one. The Qur'an speaks of heaven being guarded against every rebellious devil. A hadith tells of jinn who have wings and fly.",
    ref: "Qur'an 37:7; at-Tahawi, Mushkil al-Athar 4/95 (three kinds of jinn)"
  },
  {
    id: 'ifrit',
    name: 'Ifrit',
    ar: 'عفريت',
    core: 0x2a0500,
    hot: 0xff5a12,
    tip: 0xfff2a8,
    foe: 0x5fe4ff,
    scale: 1.28,
    likes: 'charge',
    about:
      'A powerful one among the jinn, who told Prophet Sulayman (peace be upon him) that he was strong enough to bring the throne before he rose from his place.',
    ref: "Qur'an 27:39"
  },
  {
    id: 'shiqq',
    name: 'Shiqq',
    ar: 'شق',
    core: 0x04261a,
    hot: 0x2fe07a,
    tip: 0xf2ffb0,
    foe: 0xff6a3a,
    scale: 1.12,
    likes: 'orb',
    about:
      'A lesser jinn of Arabic lore. The old books call him half formed, half a body and half a face. Here the two halves stand together, held by a burning seam.',
    ref: "Al-Qazwini, 'Aja'ib al-Makhluqat; Bedouin lore"
  },
  {
    id: 'khinzab',
    name: 'Khinzab',
    ar: 'خنزب',
    core: 0x12062e,
    hot: 0x6a4dff,
    tip: 0x9ffff0,
    foe: 0x4dffd8,
    scale: 1.15,
    likes: 'wave',
    about: 'The devil who whispers to people in prayer and muddles their recitation. The hadith teaches seeking refuge in Allah from him.',
    ref: 'Sahih Muslim 2203'
  },
  {
    id: 'qareen',
    name: 'Qareen',
    ar: 'قرين',
    core: 0x05070c,
    hot: 0x5f7f9f,
    tip: 0xeaf6ff,
    foe: 0xffd24a,
    scale: 1.02,
    likes: 'charge',
    about: "The unseen companion assigned to each person, which urges them toward wrong. Here it takes the runner's own shape.",
    ref: "Qur'an 50:27; Sahih Muslim 2814"
  },
  {
    id: 'ghawwas',
    name: 'Ghawwas',
    ar: 'غواص',
    core: 0x02222e,
    hot: 0x1fc4d8,
    tip: 0xf0fff4,
    foe: 0xff8a4a,
    scale: 1.25,
    likes: 'wave',
    about:
      "The diver. The Qur'an tells that among the devils made to serve Prophet Sulayman (peace be upon him) were builders and divers, who went down into the sea for him.",
    ref: "Qur'an 21:82 and 38:37"
  }
];
export const ATTACKS = ['bolt', 'wave', 'orb', 'charge', 'wall'];
