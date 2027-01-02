import { env, missing } from '../server/env.js';
import { testMail } from '../server/mail.js';
import { relayKeys } from '../server/relay.js';
import { rpc } from '../server/supabase.js';

/* Open /api/health after deploying: it says what is ready and what still needs a value. It never shows a value. */
let last = null;
export async function GET(request) {
  if (new URL(request.url).search) return new Response('Open /api/health without anything after it.\n', { status: 400 });
  if (!last || last.until < Date.now()) last = { until: Date.now() + 15000, text: check() };
  return new Response(await last.text, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=15' }
  });
}

async function check() {
  const lines = ["Nomad's Run setup", ''],
    extra = [],
    { voice } = env();
  const todo = missing();
  for (const m of todo) lines.push('MISSING  ' + m);
  if (!todo.some((m) => !m.startsWith('MAIL_'))) {
    try {
      const rows = await rpc('leaderboard', { board: 'world', land: null });
      lines.push(
        Array.isArray(rows) ? 'OK       Supabase answers and the SQL files are in place' : 'CHECK    Supabase gave an unexpected answer'
      );
      /* the older version of this function answers with nothing when it is asked for races */
      const races = await rpc('leaderboard', { board: 'races', land: null }).catch(() => null);
      extra.push(
        Array.isArray(races)
          ? 'OK       Races with friends are ready'
          : 'LATER    Races with friends: run supabase/migrations/20261231000004_races.sql in the Supabase SQL editor'
      );
    } catch (e) {
      lines.push(
        e.status === 404 || e.code === 'PGRST202'
          ? 'CHECK    Supabase answers, but the SQL is missing. Run both files in supabase/migrations, in order'
          : e.status === 401 || e.status === 403
            ? 'CHECK    Supabase refused the key. Check SUPABASE_SECRET_KEY'
            : 'CHECK    Supabase did not answer. Check VITE_SUPABASE_URL'
      );
    }
  }
  if (!todo.some((m) => m.startsWith('MAIL_'))) {
    try {
      await testMail();
      lines.push('OK       The mail service accepted the sign-in');
    } catch (e) {
      lines.push(
        e.code === 'EAUTH'
          ? 'CHECK    The mail service refused the sign-in. Check MAIL_USER and MAIL_PASSWORD'
          : 'CHECK    The mail service did not answer. Check MAIL_SERVICE'
      );
    }
  }
  try {
    const { devices, asked } = await rpc('push_state', {});
    extra.push(
      asked === null || asked > 3600
        ? 'CHECK    Notifications: the clock in the database does not call. In Supabase open Database, Extensions, turn on pg_cron and pg_net, then run supabase/migrations/20270101000005_notifications.sql again (on a new setup wait 15 minutes first)'
        : `OK       Notifications are ready: ${devices} ${devices === 1 ? 'device' : 'devices'}, last look ${Math.round(asked / 60)} min ago`
    );
  } catch {
    extra.push('LATER    Notifications: run supabase/migrations/20270101000005_notifications.sql in the Supabase SQL editor');
  }
  const ready = lines.filter((l) => l.startsWith('OK')).length === 2;
  if (!voice.id || !voice.token)
    extra.push('LATER    Voice chat in races: add TURN_KEY_ID and TURN_KEY_API_TOKEN (Cloudflare, Realtime, TURN Server)');
  else {
    try {
      /* a real key, good for a minute: only that shows that the two values are right */
      await relayKeys(voice, 60);
      extra.push('OK       Voice chat in races: the relay accepted the keys');
    } catch (e) {
      /* 404: no TURN key has this ID. 401: the ID was not even looked up, because the token is not one */
      const wrong = {
        404: 'Cloudflare has no TURN key with this TURN_KEY_ID',
        401: 'Cloudflare refused TURN_KEY_API_TOKEN'
      };
      extra.push(
        e.status
          ? `CHECK    Voice chat cannot connect: ${wrong[e.status] || 'Cloudflare refused the TURN key'} (answer ${e.status}). Create a TURN key under Realtime, TURN Server (not an SFU app), put its ID and its secret into Vercel and redeploy`
          : 'CHECK    Voice chat: the relay service did not answer. Open this page again in a minute'
      );
    }
  }
  lines.push(...extra);
  const open = lines.some((l) => l.startsWith('CHECK'));
  lines.push('', ready && !open ? 'Everything is ready.' : 'After changing a value in Vercel, redeploy and open this page again.');
  return lines.join('\n') + '\n';
}
