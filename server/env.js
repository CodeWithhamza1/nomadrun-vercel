/* Everything the server functions read from the Vercel settings, in one place.
   Names that start with VITE_ are also built into the game and are public. The others never leave the server. */
const read = (name) => (process.env[name] || '').trim();

/* host, port and the number of emails a day each service's free plan allows, with a little kept back */
const SERVICES = {
  gmail: { host: 'smtp.gmail.com', port: 465, daily: 450 },
  resend: { host: 'smtp.resend.com', port: 465, daily: 95, user: 'resend' },
  brevo: { host: 'smtp-relay.brevo.com', port: 465, daily: 290 },
  hostinger: { host: 'smtp.hostinger.com', port: 465, daily: 90 }
};

export function env() {
  const service = read('MAIL_SERVICE').toLowerCase();
  const known = SERVICES[service] || {};
  const user = read('MAIL_USER') || known.user || '';
  const from = read('MAIL_FROM') || (user.includes('@') ? user : '');
  return {
    url: read('VITE_SUPABASE_URL').replace(/\/+$/, ''),
    key: read('VITE_SUPABASE_KEY'),
    secret: read('SUPABASE_SECRET_KEY'),
    /* the relay for voice chat in races: a TURN key made at Cloudflare, Realtime, TURN Server. Without it there is no voice chat */
    voice: { id: read('TURN_KEY_ID'), token: read('TURN_KEY_API_TOKEN') },
    mail: {
      service,
      host: read('MAIL_HOST') || known.host || '',
      port: +read('MAIL_PORT') || known.port || 465,
      user,
      /* Google shows its app passwords in groups of four with spaces */
      password: service === 'gmail' ? read('MAIL_PASSWORD').replace(/\s/g, '') : read('MAIL_PASSWORD'),
      from: from.includes('<') || !from ? from : `Nomad's Run <${from}>`,
      daily: +read('MAIL_DAILY_LIMIT') || known.daily || 200
    }
  };
}

/* what is still missing, in words the /api/health page can show */
export function missing() {
  const e = env();
  const list = [];
  if (!/^https?:\/\/.+/.test(e.url)) list.push('VITE_SUPABASE_URL: the Project URL, for example https://abcd.supabase.co');
  if (!e.key) list.push('VITE_SUPABASE_KEY: the publishable (or anon) key');
  if (!e.secret) list.push('SUPABASE_SECRET_KEY: the secret (or service_role) key');
  if (e.secret && e.secret === e.key) list.push('SUPABASE_SECRET_KEY: this is the public key. Use the secret one here');
  if (!e.mail.host) list.push(`MAIL_SERVICE: one of ${Object.keys(SERVICES).join(', ')}`);
  if (!e.mail.user) list.push('MAIL_USER: the sign-in name of the mail service, usually an email address');
  if (!e.mail.password) list.push('MAIL_PASSWORD: the app password, SMTP key or API key of the mail service');
  if (!e.mail.from) list.push('MAIL_FROM: the address the emails come from');
  return list;
}
