import { failed, json, ownPage, siteOf } from '../server/http.js';
import { goodAddress, pushKeys, sendPush } from '../server/push.js';
import { ServerError, rpc } from '../server/supabase.js';
import { WELCOME } from '../server/words.js';

/* A device turns notifications on or off, or says that the game is open on it. Works with and without an account: the address that
   the browser gives out is long and random, and whoever knows it is the device itself. */
const text = (v, n) => (typeof v === 'string' && v.length <= n ? v : '');

/* the public half of the key, without which a browser does not give out an address. Empty while the SQL file has not been run */
export async function GET() {
  try {
    return json({ key: (await pushKeys()).publicKey }, 200, { 'Cache-Control': 'public, max-age=300, s-maxage=3600' });
  } catch (e) {
    console.error('push:', e.code || e.message);
    return json({ key: '' }, 200, { 'Cache-Control': 'no-store' });
  }
}

export async function POST(request) {
  try {
    ownPage(request);
    const raw = await request.text();
    let q;
    try {
      q = (raw.length < 3000 && JSON.parse(raw)) || {};
    } catch {
      q = {};
    }
    if (!goodAddress(q.endpoint)) throw new ServerError('bad_request', 400);
    const streak = Number.isInteger(q.streak) ? Math.min(9999, Math.max(0, q.streak)) : 0;
    if (q.do === 'seen') return json({ known: await rpc('push_seen', { address: q.endpoint, streak }) });
    if (q.do === 'off') return json({ gone: await rpc('push_drop', { addresses: [q.endpoint] }) });
    if (q.do !== 'on') throw new ServerError('bad_request', 400);

    const device = {
      endpoint: q.endpoint,
      p256dh: text(q.p256dh, 100),
      auth: text(q.auth, 40),
      zone: text(q.zone, 60),
      land: /^[A-Z]{2}$/.test(q.land || '') ? q.land : '',
      reminders: q.reminders !== false,
      events: q.events !== false,
      streak
    };
    if (!/^[\w-]{80,100}$/.test(device.p256dh) || !/^[\w-]{16,40}$/.test(device.auth)) throw new ServerError('bad_request', 400);
    if (!(await rpc('push_save', { device }))) throw new ServerError('full', 429);
    /* the first one says that it works, and shows at once if it does not */
    const sent = q.hello === true ? await sendPush(device, { ...WELCOME, tag: 'hello' }, { site: siteOf(request), hours: 1 }) : '';
    if (sent === 'gone') await rpc('push_drop', { addresses: [q.endpoint] });
    return json({ ok: sent !== 'gone', sent });
  } catch (e) {
    return failed(e);
  }
}
