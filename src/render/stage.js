import * as THREE from 'three';
import { bend } from '../world/path.js';

/* A light that stops casting a shadow makes three.js build every lit shader again, which freezes a phone for seconds. So the
   sun always counts as casting; the radius of its shadow (0 to 3) also says how dark it is, and at 0 no texture is read. */
const chunk = THREE.ShaderChunk,
  soft = chunk.shadowmap_pars_fragment
    .replace('float shadow = 1.0;', 'float shadow = 1.0; if ( shadowRadius < 0.01 ) return shadow;')
    .replace('return shadow;\n\t}\n\tvec2 cubeToUV', 'return mix( 1.0, shadow, min( shadowRadius / 3.0, 1.0 ) );\n\t}\n\tvec2 cubeToUV');
chunk.shadowmap_pars_fragment = soft;

/* Objects that many files read and a few replace while the game starts or runs: renderer, scene, camera, effects. */
export const stage = {
  maxAniso: 4,
  renderer: null,
  scene: null,
  camera: null,
  hemi: null,
  sun: null,
  fill: null,
  W: 1,
  H: 1,
  stormSides: [],
  sky: null,
  weather: [],
  wisps: null,
  stormWall: null,
  fx: null,
  shafts: null,
  mist: null,
  nomad: null,
  viewBack: -1,
  camT: 0,
  shake: 0,
  flash: 0,
  nextFlash: 3,
  pits: 0,
  rain: null,
  last: 0,
  fresh: true // something changed: draw even a picture that stands still
};

export const U = {
  // uniforms shared by every patched material
  uTime: { value: 0 },
  ...bend,
  uMix: { value: 0 },
  uBd: { value: 0 },
  uCalm: { value: 1 },
  uPathB: { value: new THREE.Color() },
  uStrCB: { value: new THREE.Color() },
  uDustB: { value: new THREE.Color() },
  uRipB: { value: new THREE.Vector2() },
  uKA: { value: new THREE.Vector4() },
  uKB: { value: new THREE.Vector4() },
  uMA: { value: new THREE.Vector4() },
  uMB: { value: new THREE.Vector4() },
  /* average colour of the two ground textures */
  uMeanA: { value: new THREE.Color(1, 1, 1) },
  uMeanB: { value: new THREE.Color(1, 1, 1) },
  uVerge: { value: new THREE.Color(1, 1, 1) },
  uVergeB: { value: new THREE.Color(1, 1, 1) },
  uDirtA: { value: 0 },
  uDirtB: { value: 0 },
  uSnowA: { value: 1e4 },
  uSnowB: { value: 1e4 },
  uRiv: { value: new THREE.Vector4(0, 6, 0, 0) },
  /* the runner's feet and how hard he stirs the air: plants lean away from him */
  uFoot: { value: new THREE.Vector4() },
  /* his last step into a puddle: x, track distance (mod 512), seconds ago */
  uSplash: { value: new THREE.Vector3(0, 0, 9) },
  /* last frame at half size, mirrored in water */
  uScr: { value: null },
  uScrK: { value: 0 },
  uScrS: { value: new THREE.Vector2(1, 1) },
  uOA: { value: new THREE.Vector2() },
  uOB: { value: new THREE.Vector2() },
  uBase: { value: 0 },
  uUvS: { value: 0 },
  uGlowA: { value: new THREE.Color() },
  uGlowB: { value: new THREE.Color() },
  uPath: { value: new THREE.Color() },
  uRefl: { value: new THREE.Color() },
  uIce: { value: 0 },
  uLavaA: { value: 0 },
  uLavaB: { value: 0 },
  uWatA: { value: 0 },
  uWatB: { value: 0 },
  uSunW: { value: new THREE.Vector3(0, 0.3, -1) },
  uSunC: { value: new THREE.Color() },
  uTopC: { value: new THREE.Color() },
  uHazeC: { value: new THREE.Color() },
  uFogD: { value: 0.01 },
  uRim: { value: new THREE.Color() },
  uNoise: { value: null },
  uGrit: { value: null },
  uGritN: { value: null },
  uDet: { value: 1 },
  uRip: { value: new THREE.Vector2() },
  uDustC: { value: new THREE.Color() },
  uStrata: { value: null },
  uStrC: { value: new THREE.Color() },
  uWet: { value: 0 },
  uRefK: { value: 1 },
  uWind: { value: 0 },
  uMapB: { value: null },
  uNrmB: { value: null },
  uOrmB: { value: null },
  uDim: { value: 1 },
  /* holes in the road: track distance (mod 512), half length, centre x, half width */
  uPits: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -1, 0, 0)) }
};
export const _white = new THREE.Color(1, 1, 1);
