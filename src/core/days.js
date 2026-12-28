/* Calendar days as the player's own clock shows them */
const pad = (n) => String(n).padStart(2, '0');
const keyFor = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
  numberFor = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
/* asked for many times in every picture while he runs, so today is worked out once a second */
let at = NaN,
  key = '',
  number = 0;
function today() {
  const s = Math.floor(Date.now() / 1000);
  if (s === at) return;
  at = s;
  const d = new Date();
  key = keyFor(d);
  number = numberFor(d);
}
export const dayKey = (d) => (d ? keyFor(d) : (today(), key));
export const dayNumber = (d) => (d ? numberFor(d) : (today(), number));
/* '2026-12-28' -> its number, or 0 */
export const numberOf = (key) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(key || '');
  return m ? Math.round(Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5) : 0;
};
export const keyOf = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
