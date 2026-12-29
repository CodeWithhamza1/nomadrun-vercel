import { failed, json, ownPage } from '../server/http.js';
import { ServerError, supabase } from '../server/supabase.js';

/* Deletes the account of the player who asks, and never anyone else's.
   The game sends no name, id or email. It sends the token Supabase gave out for a code that was just emailed to the player, and
   Supabase itself says whose token that is. A phone that was left signed in is not enough: its token is older than the code.

   Deleting the sign-in takes everything else with it. Every table that holds something about a player points at auth.users
   with "on delete cascade": players, runs, weekly and changes (supabase/migrations). */
const FRESH = 15 * 60; // seconds after the code was entered

/* Supabase has checked the signature before this is read */
function codeJustEntered(token) {
  try {
    const { amr } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    return amr.some((a) => a.method === 'otp' && a.timestamp > Date.now() / 1000 - FRESH);
  } catch {
    return false;
  }
}

export async function POST(request) {
  try {
    ownPage(request);
    const token = (request.headers.get('authorization') || '').replace(/^Bearer /i, '');
    if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) throw new ServerError('signed_out', 401);

    let player;
    try {
      player = await supabase('/auth/v1/user', null, { method: 'GET', player: token });
    } catch (e) {
      /* a genuine token whose account no longer exists: the first answer got lost on the way */
      if (e.code === 'user_not_found') return json({ ok: true });
      throw e.status >= 400 && e.status < 500 && e.status !== 429 ? new ServerError('signed_out', 401) : e;
    }
    if (!/^[0-9a-f-]{36}$/.test(player.id || '')) throw new ServerError('server', 502);
    if (!codeJustEntered(token)) throw new ServerError('confirm_first', 403);

    try {
      await supabase('/auth/v1/admin/users/' + player.id, { should_soft_delete: false }, { method: 'DELETE' });
    } catch (e) {
      if (e.code !== 'user_not_found') throw e;
    }
    return json({ ok: true });
  } catch (e) {
    return failed(e);
  }
}
