/* Is a race on? The rest of the game asks here and hands over: input (game/rules.js), the state of the game (game/state.js) and
   the main loop. It knows nothing about the race itself, so that nothing of it has to be loaded to ask. */
export const mode = {
  on: false,
  act: null, // what a swipe does
  go: null, // what Pause and Back do
  quit: null // he really wants to leave
};
