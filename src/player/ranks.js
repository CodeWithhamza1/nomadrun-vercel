import { request, rpc } from '../account/api.js';
import { session } from '../account/session.js';
import { cloud } from './cloud.js';

/* Leaderboard data. Boards come from the game's own server, which caches them; a board that was opened in the last
   minute is not asked for again. The player's own place is always live. */
const FRESH = 60e3;
const boards = new Map();
const address = (board, land) => `/api/leaderboard?board=${board}${board === 'country' || board === 'racesland' ? '&country=' + land : ''}`;

export const ranks = {
  me: null,
  meAt: 0,
  race: null,
  raceAt: 0,

  /* what is known now, however old */
  known(board, land) {
    return boards.get(address(board, land));
  },
  async board(board, land) {
    const path = address(board, land);
    const old = boards.get(path);
    if (old && Date.now() - old.at < FRESH) return old;
    const { rows } = await request(path, { method: 'GET' });
    const fresh = { rows, at: Date.now() };
    boards.set(path, fresh);
    return fresh;
  },
  /* the last run is saved first, so the place shown already counts it */
  async mine() {
    if (!cloud.signedIn || cloud.expired) return (this.me = null);
    if (cloud.unsaved) await cloud.sync().catch(() => {});
    if (this.me && this.meAt > (cloud.link ? cloud.link.at : 0) && Date.now() - this.meAt < FRESH) return this.me;
    this.me = await rpc('my_rank', {}, { token: await session.token() });
    this.meAt = Date.now();
    return this.me;
  },
  async show(on) {
    await rpc('set_listed', { show: on }, { token: await session.token() });
    this.meAt = 0;
    boards.clear();
  },
  /* a race has just given out points */
  stale() {
    this.raceAt = 0;
    for (const k of [...boards.keys()]) if (k.includes('races')) boards.delete(k);
  },
  /* his place among the racers */
  async racer() {
    if (!cloud.signedIn || cloud.expired) return (this.race = null);
    if (this.race && Date.now() - this.raceAt < FRESH) return this.race;
    this.race = await rpc('my_race_rank', {}, { token: await session.token() });
    this.raceAt = Date.now();
    return this.race;
  },
  forget() {
    this.race = null;
    this.raceAt = 0;
    this.me = null;
    this.meAt = 0;
  }
};
