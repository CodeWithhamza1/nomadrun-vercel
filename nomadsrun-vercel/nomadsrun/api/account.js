import { createHash, randomBytes } from 'node:crypto';
import { confirmEmail, existingEmail, resetEmail } from '../server/emails.js';
import { env } from '../server/env.js';
import { failed, json } from '../server/http.js';
import { send } from '../server/mail.js';
import { ServerError, rpc, supabase } from '../server/supabase.js';

/* Creates the codes for a new account and for a forgotten password, and emails them.
   Passwords never pass through here: the game sets the password with Supabase itself, after the code proved that the
   email belongs to the player. A stranger who signs up with someone else's email first gains nothing by it.
   The answer is the same whether or not the email has an account. */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const scramble = (text) => createHash('sha256').update(`${env().secret}:${text}`).digest('hex').slice(0, 32);

export async function POST(request) {
  try {
    const origin = request.headers.get('origin');
    if (origin && new URL(origin).host !== request.headers.get('host')) throw new ServerError('bad_request', 403);
    const text = await request.text();
    if (text.length > 2000) throw new ServerError('bad_request', 400);
    let input;
    try {
      input = JSON.parse(text) || {};
    } catch {
      throw new ServerError('bad_request', 400);
    }
    const { action } = input;
    const email = String(input.email || '')
      .trim()
      .toLowerCase();
    if (!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email) || email.length > 254) throw new ServerError('email_address_invalid', 400);
    if (action !== 'signup' && action !== 'forgot') throw new ServerError('bad_request', 400);

    /* name and country are missing when a new code is asked for; the account keeps the first ones */
    let details;
    if (action === 'signup' && input.username !== undefined) {
      const state = await rpc('check_username', { name: String(input.username) });
      if (state !== 'free') throw new ServerError(state, 409);
      if (!/^[A-Z]{2}$/.test(input.country || '')) throw new ServerError('country', 400);
      details = { username: input.username, country: input.country };
    }

    const network = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for') || '';
    const seconds = await rpc('allow_mail', { who: scramble(email), place: scramble(network.split(',')[0]), daily: env().mail.daily });
    if (seconds < 0) throw new ServerError('mail_full', 429);
    if (seconds > 0) throw new ServerError('mail_wait', 429, { seconds });

    let message = null;
    try {
      const link = await supabase(
        '/auth/v1/admin/generate_link',
        action === 'signup'
          ? { type: 'signup', email, password: randomBytes(24).toString('base64url') + 'aA1!', data: details }
          : { type: 'recovery', email }
      );
      message = (action === 'signup' ? confirmEmail : resetEmail)(link.email_otp);
    } catch (e) {
      if (e.code === 'email_exists' || e.code === 'user_already_exists') message = existingEmail();
      else if (e.code !== 'user_not_found') throw e;
    }
    if (message) await send(email, message);
    else await wait(600 + Math.random() * 900); // as long as sending would take
    return json({ ok: true });
  } catch (e) {
    return failed(e);
  }
}
