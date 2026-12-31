import { env, missing } from '../server/env.js';
import { testMail } from '../server/mail.js';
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
  const ready = lines.filter((l) => l.startsWith('OK')).length === 2;
  extra.push(
    voice.id && voice.token
      ? 'OK       Voice chat in races has its relay keys'
      : 'LATER    Voice chat in races: add TURN_KEY_ID and TURN_KEY_API_TOKEN (Cloudflare, Realtime, TURN Server)'
  );
  lines.push(...extra);
  lines.push('', ready ? 'Everything is ready.' : 'After changing a value in Vercel, redeploy and open this page again.');
  return lines.join('\n') + '\n';
}
