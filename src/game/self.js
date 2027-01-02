/* The runner (p) and the run he is on (G). They stand in a file of their own, which needs nothing else, so that lists of facts
   such as src/data/biomes.js can read them without waiting for the whole game. Everybody else takes them from game/state.js */
export const p = {};
export const G = { dist: 0, start: 0, score: 0, run: 0 };
