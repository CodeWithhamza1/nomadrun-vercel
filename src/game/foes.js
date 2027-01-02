import { cobra } from './cobra.js';
import { warden } from './jinn.js';
import { titan } from './titans.js';

/* whoever the runner is up against: the King Cobra when it is awake, a monster of the outer realms, otherwise the jinn */
export const foe = () => (cobra.on ? cobra : titan.on ? titan : warden);
/* is this stretch of road taken by something that is fighting, or about to appear? */
export const taken = (run) => cobra.holds(run) || titan.holds(run);
export const fighting = () => {
  const w = foe();
  return w.on && !['leave', 'away', 'die'].includes(w.st);
};
