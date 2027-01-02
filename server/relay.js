/* Asks Cloudflare for a key to its relay (Realtime, TURN Server). The long-lived key that is needed for that never leaves the server. */
const RELAY = process.env.TURN_API_URL || 'https://rtc.live.cloudflare.com/v1/turn/keys/';

export async function relayKeys({ id, token }, seconds) {
  const res = await fetch(RELAY + encodeURIComponent(id) + '/credentials/generate-ice-servers', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ttl: seconds }),
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) throw Object.assign(new Error('relay ' + res.status), { status: res.status });
  /* only the relay itself: the phones never look for a direct way to each other. Browsers do not allow port 53 */
  const servers = [(await res.json()).iceServers]
    .flat()
    .filter((s) => s && s.username && s.credential)
    .map((s) => ({
      urls: [s.urls].flat().filter((u) => /^turns?:/.test(u) && !/:53\b/.test(u)),
      username: s.username,
      credential: s.credential
    }))
    .filter((s) => s.urls.length);
  if (!servers.length) throw Object.assign(new Error('relay without addresses'), { status: 200 });
  return servers;
}
