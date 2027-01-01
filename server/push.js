import { generateRequestDetails, generateVAPIDKeys } from 'web-push';
import { rpc } from './supabase.js';

/* Notifications (Web Push). Each browser maker runs a post office that delivers them; the message is encrypted for the one device
   it goes to and signed with the game's own keys. Nobody has to set those up: they are made the first time and kept in the database. */
const OFFICES = [
  /^fcm\.googleapis\.com$/, // Chrome, Samsung Internet, Opera, Brave, and Edge on Android
  /^jmt17\.google\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
  /\.push\.apple\.com$/
];
/* only these are ever written to: an address is something a stranger can send */
export function goodAddress(text) {
  try {
    const u = new URL(text);
    if (process.env.PUSH_HOSTS && process.env.PUSH_HOSTS.split(',').includes(u.hostname)) return text.length <= 800;
    return u.protocol === 'https:' && !u.port && !u.username && text.length <= 800 && OFFICES.some((o) => o.test(u.hostname));
  } catch {
    return false;
  }
}

let keys = null;
export async function pushKeys() {
  return (keys ||= (await rpc('push_keys', { fresh: null })) || (await rpc('push_keys', { fresh: generateVAPIDKeys() })));
}

/* 'sent', 'gone' (the device has said no or no longer exists) or 'failed' */
export async function sendPush(device, message, { site, hours = 6 }) {
  const { publicKey, privateKey } = await pushKeys();
  try {
    const q = generateRequestDetails(
        { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
        JSON.stringify(message),
        { vapidDetails: { subject: site, publicKey, privateKey }, TTL: hours * 3600, urgency: 'normal', topic: 'nomad' }
      ),
      r = await fetch(q.endpoint, {
        method: 'POST',
        headers: q.headers,
        body: q.body,
        signal: AbortSignal.timeout(7000),
        redirect: 'error'
      });
    if (r.ok) return 'sent';
    if (r.status === 404 || r.status === 410) return 'gone';
    console.error('push:', new URL(q.endpoint).hostname, r.status, (await r.text()).slice(0, 200));
  } catch (e) {
    console.error('push:', e.message);
  }
  return 'failed';
}
