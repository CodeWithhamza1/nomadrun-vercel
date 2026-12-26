import { bake } from './surfaces.js';
import './treasure-surfaces.js';

onmessage = (e) => {
  const d = bake(...e.data);
  postMessage(
    d,
    d.map((a) => a.buffer)
  );
};
