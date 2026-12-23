import { config } from './config.js';

const TIMEOUT = 8000;

/* One error type for everything that can go wrong; `code` is what the screens translate into words. */
export class ApiError extends Error {
  constructor(code, status = 0, seconds = 0) {
    super(code);
    this.code = code;
    this.status = status;
    this.seconds = seconds;
  }
}

export async function request(path, { method = 'POST', body, token, keepalive = false, timeout = TIMEOUT } = {}) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeout);
  const own = path.startsWith('/api/'); // the game's own server functions
  const headers = { 'Content-Type': 'application/json' };
  if (!own) headers.apikey = config.key;
  if (token) headers.Authorization = 'Bearer ' + token;
  try {
    const res = await fetch((own ? '' : config.url) + path, {
      method,
      headers,
      body: body && JSON.stringify(body),
      signal: stop.signal,
      keepalive
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      /* a proxy's error page, not our server */
    }
    if (!res.ok) throw new ApiError((data && (data.error_code || data.code)) || 'server', res.status, data && data.seconds);
    if (data === null) throw new ApiError('server', res.status);
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('offline');
  } finally {
    clearTimeout(timer);
  }
}

export const rpc = (name, args, options) => request('/rest/v1/rpc/' + name, { ...options, body: args });
