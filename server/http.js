import { ServerError } from './supabase.js';

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

/* only the game's own pages may ask: a form on another website is turned away */
export function ownPage(request) {
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== request.headers.get('host')) throw new ServerError('bad_request', 403);
}

export function failed(e) {
  if (e instanceof ServerError) return json({ code: e.code, ...e.extra }, e.status);
  console.error(e);
  return json({ code: 'server' }, 500);
}

/* the address players know; the push services want to see it with https */
export const siteOf = (request) => 'https://' + new URL(request.url).host;
