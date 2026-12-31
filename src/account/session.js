import { ApiError, request } from './api.js';

const KEY = 'nomads-run.session.v1';
const EARLY = 60; // seconds before the end at which a token is renewed

const read = () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    return s && s.refresh && s.uid ? s : null;
  } catch {
    return null;
  }
};

/* Who is signed in on this device. Tokens last an hour and are renewed on demand, so a player stays signed in
   until they sign out. `expired` means the server no longer accepts the renewal and the password is needed again. */
export const session = {
  now: null,
  renewing: null,

  load() {
    this.now = read();
  },
  store(s) {
    this.now = s;
    try {
      if (s) localStorage.setItem(KEY, JSON.stringify(s));
      else localStorage.removeItem(KEY);
    } catch {
      /* private mode: signed in until the tab closes */
    }
  },
  from(r) {
    if (!r.access_token || !r.user) throw new ApiError('server');
    return {
      access: r.access_token,
      refresh: r.refresh_token,
      until: Date.now() / 1000 + (r.expires_in || 3600),
      uid: r.user.id,
      email: r.user.email,
      expired: false
    };
  },

  async token(force = false) {
    if (!this.now || this.now.expired) throw new ApiError('signed_out', 401);
    if (!force && this.now.until - EARLY > Date.now() / 1000) return this.now.access;
    this.renewing ||= this.renew().finally(() => (this.renewing = null));
    await this.renewing;
    return this.now.access;
  },
  /* a renewal token works once, so two open tabs take turns and the second one picks up what the first one got */
  renew() {
    const used = this.now.refresh;
    const work = async () => {
      const saved = read();
      if (saved && saved.uid === this.now.uid && saved.refresh !== used && !saved.expired) {
        this.now = saved;
        return;
      }
      try {
        const r = await request('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: used } });
        this.store(this.from(r));
      } catch (e) {
        if (e.status >= 400 && e.status < 500 && e.status !== 429) this.store({ ...this.now, expired: true });
        throw e;
      }
    };
    return navigator.locks ? navigator.locks.request('nomads-run.session', work) : work();
  },

  signIn: (email, password) => request('/auth/v1/token?grant_type=password', { body: { email, password } }),
  /* these ask the game's own server to email a code; see api/account.js */
  signUp: (email, username, country) => request('/api/account', { body: { action: 'signup', email, username, country }, timeout: 20000 }),
  forgot: (email) => request('/api/account', { body: { action: 'forgot', email }, timeout: 20000 }),
  forDelete: (email) => request('/api/account', { body: { action: 'delete', email }, timeout: 20000 }),
  confirm: (email, token) => request('/auth/v1/verify', { body: { type: 'signup', email, token } }),
  redeem: (email, token) => request('/auth/v1/verify', { body: { type: 'recovery', email, token } }),
  async setPassword(password, access) {
    await request('/auth/v1/user', { method: 'PUT', body: { password }, token: access });
    /* whoever knew the old password is signed out everywhere else */
    request('/auth/v1/logout?scope=others', { token: access }).catch(() => {});
  },
  /* `access` comes from redeem(): the server deletes the account the emailed code belongs to; see api/delete-account.js */
  remove: (access) => request('/api/delete-account', { body: {}, token: access, timeout: 20000 }),
  end() {
    const s = this.now;
    this.store(null);
    if (s && !s.expired) request('/auth/v1/logout?scope=local', { token: s.access }).catch(() => {});
  }
};
