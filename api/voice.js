import { env } from '../server/env.js';
import { failed, json, ownPage } from '../server/http.js';
import { relayKeys } from '../server/relay.js';
import { ServerError, supabase } from '../server/supabase.js';

/* Keys for the relay that voice chat runs over (Cloudflare Realtime TURN). The long-lived key stays here; a player gets one that
   is good for two hours, and only while the database says he is in a room. */
const LIFE = 7200;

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

    let iceServers;
    try {
      iceServers = await relayKeys(voice, LIFE);
    } catch (e) {
      console.error('voice:', e.message);
      throw new ServerError('relay', 502);
    }
    return json({ iceServers });
  } catch (e) {
    return failed(e);
  }
}
