/* One lost thing in every land, found only in locked chambers and at the end of riddles. Numbered like the lands. */
export const ARTEFACTS = [
  ['Brass astrolabe', 'A caravan guide measured the stars with it, until the dunes moved.'],
  ['Mushroom-spore lamp', 'Still glows. Nobody has filled it for a hundred years.'],
  ['Frozen compass', 'Its needle points at whoever holds it.'],
  ['Obsidian mirror', 'Shows the road behind, never the face in front.'],
  ['Clay tablet', 'A shopping list, four thousand years old: dates, rope, two goats.'],
  ['Singing crystal', 'Hums one note lower every winter.'],
  ['Lightning-struck quill', 'Writes on its own when the wind is up.'],
  ["Pearl diver's knife", 'The handle is worn to the shape of a small hand.'],
  ['Cedar flute', 'Cut from a tree that was old when the road was new.'],
  ["Horse archer's ring", 'Two sizes too big. He borrowed it from his brother.'],
  ["Mountain guide's bell", 'Hung on the last mule, so the first man knew they were all there.'],
  ["Snow leopard's collar", 'Red wool, chewed through from the inside.'],
  ["King Cobra's diadem", 'Won, not found. The stone in it is still warm.'],
  ['Ice-bound horn', 'Somebody blew it once to warn a village. The note is still inside, frozen.'],
  ['Drowned king’s seal', 'The crabs had it for six hundred years and took good care of it.'],
  ['Roc egg shard', 'Thick as a door. The inside is painted with clouds by nobody.'],
  ['Gatekeeper’s ring of keys', 'Forty keys. The gate they belong to has never been locked.'],
  ['Bamboo scroll', 'A map of every path in the forest. All of them are crossed out.']
].map(([name, about], land) => ({ k: 'art_' + land, land, name, about }));
/* how many it takes, and what that opens for good */
export const COLLECTION = [
  [3, 'One more power slot'],
  [6, 'Every run starts with a key'],
  [9, 'A jinn stays open a second longer'],
  [12, 'The first continue of each run is free']
];
