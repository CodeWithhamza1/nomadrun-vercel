import { env } from './env.js';

export class ServerError extends Error {
  constructor(code, status = 500, extra = {}) {
    super(code);
    this.code = code;
    this.status = status;
    this.extra = extra;
  }
}

/* A call to Supabase with the secret key. Only server functions may import this file. */
export async function supabase(path, body) {
  const { url, secret } = env();
  if (!url || !secret) throw new ServerError('setup', 503);
  const headers = { apikey: secret, 'Content-Type': 'application/json' };
  /* older keys are signed tokens and go in both headers; the newer sb_secret_ keys only in the first */
  if (secret.startsWith('eyJ')) headers.Authorization = 'Bearer ' + secret;
  let res;
  let data;
  try {
    res = await fetch(url + path, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(6000) });
    data = await res.json();
  } catch {
    throw new ServerError('server', 502);
  }
  if (!res.ok) throw new ServerError((data && (data.error_code || data.code)) || 'server', res.status);
  return data;
}

export const rpc = (name, args) => supabase('/rest/v1/rpc/' + name, args);
