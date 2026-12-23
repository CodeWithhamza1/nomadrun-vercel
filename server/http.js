import { ServerError } from './supabase.js';

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

export function failed(e) {
  if (e instanceof ServerError) return json({ code: e.code, ...e.extra }, e.status);
  console.error(e);
  return json({ code: 'server' }, 500);
}
