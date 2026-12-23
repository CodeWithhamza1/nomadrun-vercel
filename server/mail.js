import nodemailer from 'nodemailer';
import { env, missing } from './env.js';
import { ServerError } from './supabase.js';

let saved = null;

/* the connection is kept between requests, so a second email goes out faster */
function transport() {
  const { mail } = env();
  if (missing().some((m) => m.startsWith('MAIL_'))) throw new ServerError('mail_setup', 503);
  const id = JSON.stringify(mail);
  if (!saved || saved.id !== id) {
    const secure = mail.port === 465;
    saved = {
      id,
      out: nodemailer.createTransport({
        host: mail.host,
        port: mail.port,
        secure,
        requireTLS: !secure && mail.host !== 'localhost',
        auth: { user: mail.user, pass: mail.password },
        connectionTimeout: 7000,
        greetingTimeout: 7000,
        socketTimeout: 10000
      })
    };
  }
  return saved.out;
}

export async function send(to, { subject, html, text }) {
  const out = transport();
  try {
    await out.sendMail({ from: env().mail.from, to: { name: '', address: to }, subject, html, text });
  } catch (e) {
    console.error('mail failed:', e.code || '', e.responseCode || '', (e.response || e.message || '').replaceAll(to, '[player]'));
    throw new ServerError('mail_down', 502);
  }
}

/* signs in to the mail service without sending anything */
export const testMail = () => transport().verify();
