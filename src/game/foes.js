import { cobra } from './cobra.js';
import { warden } from './jinn.js';

/* whoever the runner is up against: the King Cobra when it is awake, otherwise the jinn */
export const foe = () => (cobra.on ? cobra : warden);
export const fighting = () => {
  const w = foe();
  return w.on && !['leave', 'away', 'die'].includes(w.st);
};
