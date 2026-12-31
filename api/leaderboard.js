import { failed, json } from '../server/http.js';
import { ServerError, rpc } from '../server/supabase.js';

/* Seconds a board stays in Vercel's network. After that the old copy is still served while a new one is fetched,
   so no player ever waits for the database. */
const FRESH = { world: 60, country: 60, week: 60, countries: 300, races: 30, racesland: 30, racesnations: 300 };
const BY_LAND = ['country', 'racesland'];
const memory = new Map();

export async function GET(request) {
  try {
    const query = new URL(request.url).searchParams;
    const board = query.get('board') || '';
    const land = query.get('country');
    /* anything unexpected in the address is refused, or it could be used to get around the cache */
    const expected = BY_LAND.includes(board) ? 2 : 1;
    if (!Object.hasOwn(FRESH, board) || [...query].length !== expected || (expected === 2 && !/^[A-Z]{2}$/.test(land || '')))
      throw new ServerError('bad_request', 400);

    const name = board + (land || '');
    let hit = memory.get(name);
    if (!hit || hit.until < Date.now()) {
      const rows = rpc('leaderboard', { board, land });
      hit = { until: Date.now() + (FRESH[board] * 1000) / 2, rows };
      memory.set(name, hit);
      rows.catch(() => memory.delete(name));
    }
    const rows = await hit.rows;
    const seconds = FRESH[board];
    return json({ rows }, 200, { 'Cache-Control': `public, max-age=20, s-maxage=${seconds}, stale-while-revalidate=${seconds * 10}` });
  } catch (e) {
    return failed(e);
  }
}
