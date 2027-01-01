import { failed, json, siteOf } from '../server/http.js';
import { sendPush } from '../server/push.js';
import { ServerError, rpc } from '../server/supabase.js';
import { reminder } from '../server/words.js';

/* Every fifteen minutes the clock in the database asks for this. The database also decides what is due for whom and remembers what has
   been sent; here it is only put into words and posted. Nobody else can set it off: the pass is known to the database alone. */
const MOST = 240, // at a time
  SIDE = 30, // side by side
  TIME = 13000;

export async function POST(request) {
  try {
    const raw = await request.text();
    let pass = '';
    try {
      pass = (raw.length < 300 && JSON.parse(raw).pass) || '';
    } catch {
      /* not from the clock */
    }
    if (!/^[0-9a-f]{64}$/.test(pass)) throw new ServerError('not_here', 403);
    const from = Date.now(),
      count = { sent: 0, gone: 0, failed: 0 },
      site = siteOf(request);
    for (let more = true; more && Date.now() - from < TIME;) {
      const due = await rpc('push_due', { pass, most: MOST }),
        gone = [];
      more = due.length === MOST;
      const work = async () => {
        for (let d; (d = due.pop());) {
          const event = !!d.title,
            r = await sendPush(d, event ? { title: d.title, body: d.body } : reminder(d), { site, hours: event ? 8 : 4 });
          count[r]++;
          if (r === 'gone') gone.push(d.endpoint);
        }
      };
      await Promise.all(Array.from({ length: SIDE }, work));
      if (gone.length) await rpc('push_drop', { addresses: gone });
    }
    return json(count);
  } catch (e) {
    return failed(e);
  }
}
