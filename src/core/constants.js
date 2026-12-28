export const LANE = 2.5;
// metres between lane centres
export const LANE_EASE = 0.15;
// seconds for a swipe lane change
export const LEVEL_LEN = 250;
// metres per level: speed, density and hazards step up
export const BIOME_LEN = 800;
// metres per biome
export const BIOME_FADE = 9;
// seconds for one biome's music to melt into the next
export const DASH_TIME = 1.8,
  DASH_COOLDOWN = 12;
export const RELIC_COST = 15;
export const SAVE_KEY = 'nomads-run.v1';
/* How biomes meet: the border is a place on the road, not a moment in time. Ground, terrain and scenery interleave
   over BAND metres either side of it; sky, light, fog, weather and music drift across a longer stretch. */
export const BAND = 60,
  LOOK_IN = 190,
  LOOK_OUT = 130;
/* every moving hazard has made up its mind this many seconds before the runner arrives */
export const SETTLE = 1.3;
