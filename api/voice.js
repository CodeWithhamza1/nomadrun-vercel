import { env } from '../server/env.js';
import { failed, json, ownPage } from '../server/http.js';
import { ServerError, supabase } from '../server/supabase.js';

/* Keys for the relay that voice chat runs over (Cloudflare Realtime TURN). The long-lived key stays here; a player gets one that
   is good for two hours, and only while the database says he is in a room. */
const LIFE = 7200;
const RELAY = process.env.TURN_API_URL || 'https://rtc.live.cloudflare.com/v1/turn/keys/';

export function GET() {
  const { voice } = env();
  return json({ on: !!(voice.id && voice.token) }, 200, { 'Cache-Control': 'public, max-age=60, s-maxage=300' });
}

export async function POST(request) {
  try {
    ownPage(request);
    const { voice } = env();
    if (!voice.id || !voice.token) throw new ServerError('setup', 503);
    const token = (request.headers.get('authorization') || '').replace(/^Bearer /i, '');
    if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) throw new ServerError('signed_out', 401);
    const text = await request.text();
    let room;
    try {
      room = text.length < 200 && JSON.parse(text).room;
    } catch {
      room = '';
    }
    if (!/^[A-Z]{6}$/.test(room || '')) throw new ServerError('bad_request', 400);
    /* the database checks the token and the room, and counts how many keys he has had */
    if ((await supabase('/rest/v1/rpc/race_voice', { room }, { player: token })) !== true) throw new ServerError('not_here', 403);

    let answer;
    try {
      const res = await fetch(RELAY + encodeURIComponent(voice.id) + '/credentials/generate-ice-servers', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + voice.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl: LIFE }),
        signal: AbortSignal.timeout(8000)
      });
      if (!res.ok) throw new Error('relay ' + res.status);
      answer = await res.json();
    } catch (e) {
      console.error('voice:', e.message);
      throw new ServerError('relay', 502);
    }
    /* only the relay itself: the phones never look for a direct way to each other. Browsers do not allow port 53 */
    const iceServers = [answer.iceServers]
      .flat()
      .filter((s) => s && s.username && s.credential)
      .map((s) => ({
        urls: [s.urls].flat().filter((u) => /^turns?:/.test(u) && !/:53\b/.test(u)),
        username: s.username,
        credential: s.credential
      }))
      .filter((s) => s.urls.length);
    if (!iceServers.length) throw new ServerError('relay', 502);
    return json({ iceServers });
  } catch (e) {
    return failed(e);
  }
}
