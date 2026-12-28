import { levels, planes } from './photo-planes.js';

/* rooms the pictures were in come back when their pixels are on the graphics chip, and are used again */
const spare = [];
function room(n) {
  const i = spare.findIndex((b) => b.byteLength === n);
  return new Uint8Array(i < 0 ? n : spare.splice(i, 1)[0]);
}
self.onmessage = async (e) => {
  const q = e.data;
  if (q.back) {
    if (spare.length < 4) spare.push(q.back);
    return;
  }
  try {
    const r = q.levels ? await levels(q.blob, q.colour, q.half, null, room) : await planes(q.blob, q.half);
    self.postMessage({ id: q.id, ...r }, [r.d.buffer]);
  } catch (err) {
    self.postMessage({ id: q.id, error: String(err) });
  }
};
