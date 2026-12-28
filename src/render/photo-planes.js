/* Turns the picture files into pixels, away from the running game (photo-worker.js), or, where a browser has no workers for this,
   in small helpings between two frames: `rest` is awaited every few rows. */
function canvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
async function pixels(blob, half, rest) {
  const b = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }),
    w = half ? b.width >> 1 : b.width,
    h = half ? b.height >> 1 : b.height,
    g = canvas(w, h).getContext('2d', { willReadFrequently: true });
  g.drawImage(b, 0, 0, w, h);
  b.close();
  if (!rest) return [g.getImageData(0, 0, w, h).data, w, h];
  const out = new Uint8Array(w * h * 4),
    n = 64;
  for (let y = 0; y < h; y += n) {
    await rest();
    out.set(g.getImageData(0, y, w, Math.min(n, h - y)).data, y * w * 4);
  }
  return [out, w, h];
}
/* Four grey pictures stacked in one file (slope across, slope along, roughness, glow) become the four channels of one
   texture. As grey pictures they stay sharp where a colour picture of the same size would smear them. */
export async function planes(blob, half, rest, room) {
  const [s, w, h] = await pixels(blob, half, rest),
    n = w * h, // bytes of the finished picture: a quarter of the rows, four channels
    d = room ? room(n) : new Uint8Array(n);
  for (let k = 0; k < 4; k++) {
    if (rest) await rest();
    for (let i = 0, j = k * n; i < n; i += 4, j += 4) d[i + k] = s[j];
  }
  return { d, w };
}
/* The picture and all its smaller copies behind one another, ready to be handed to the graphics chip row by row. Made here,
   because many phones make the smaller copies on the processor, in the middle of a frame. */
const whole = (w) => ((4 * w * w - 1) / 3) * 4; // bytes of w*w + (w/2)*(w/2) + ... + 1
export async function levels(blob, colour, half, rest, room = (n) => new Uint8Array(n)) {
  let d, w;
  if (colour) {
    const [s, a] = await pixels(blob, half, rest);
    w = a;
    d = room(whole(w));
    d.set(s);
  } else ({ d, w } = await planes(blob, half, rest, () => room(whole(half ? 256 : 512))));
  return { d: await shrink(d, w, colour, rest), w };
}
/* light adds up, not the numbers that stand for it: colours are averaged as squares */
export async function shrink(d, w, colour, rest) {
  let from = 0,
    to = w * w * 4;
  for (let n = w >> 1; n >= 1; n >>= 1) {
    const row = n * 8;
    for (let y = 0; y < n; y++) {
      if (rest && !(y & 31)) await rest();
      for (let x = 0; x < n; x++) {
        const a = from + y * 2 * row + x * 8,
          b = a + row;
        for (let k = 0; k < 4; k++) {
          const p = d[a + k],
            q = d[a + 4 + k],
            r = d[b + k],
            s = d[b + 4 + k];
          d[to++] = colour ? Math.sqrt((p * p + q * q + r * r + s * s) / 4) + 0.5 : (p + q + r + s + 2) >> 2;
        }
      }
    }
    from += n * n * 16;
  }
  return d;
}
export const sizeOf = whole;
