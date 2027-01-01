/* everything the game keeps in the browser has a name that starts with this */
const MINE = 'nomads-run.';

/* removes all of it: progress, settings and the sign-in */
export function forgetDevice() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(MINE)) localStorage.removeItem(k);
  } catch {
    /* private mode: nothing was kept */
  }
}
/* the account whose progress is on this device, if any */
export function deviceAccount() {
  try {
    return JSON.parse(localStorage.getItem(MINE + 'link.v1')).uid || '';
  } catch {
    return '';
  }
}
/* this device gets no more notifications: the server forgets its address, and so does the browser */
export async function forgetPush() {
  const r = 'serviceWorker' in navigator && (await navigator.serviceWorker.getRegistration('/')),
    s = r && r.pushManager && (await r.pushManager.getSubscription());
  if (!s) return;
  const body = JSON.stringify({ do: 'off', endpoint: s.endpoint });
  await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  await s.unsubscribe();
}
