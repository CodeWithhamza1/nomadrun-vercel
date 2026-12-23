/* Both values come from the Vercel project settings (or a local .env file, see .env.example).
   They are made to be public: what a player may do is decided by the database rules, not by this key.
   While they are missing the game runs as before and shows no account screens. */
const url = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const key = import.meta.env.VITE_SUPABASE_KEY || '';

export const config = { url, key, on: !!(url && key) };
