import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';

/* the game, and the pages Google Play asks for; vercel.json gives the last two their short addresses */
const PAGES = ['index.html', 'privacy.html', 'delete-account.html'];

/* Writes sw.js after each build with the exact list of files that build produced. */
const serviceWorker = () => ({
  name: 'nomadsrun-service-worker',
  apply: 'build',
  /* last of all: Vite drops the empty scripts of pages without code first, and a file that is listed but missing would stop the
     game from being saved for offline play */
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      /* recordings and photographs are not saved on a first visit. An installed game keeps the photographs, effects and landscapes;
         music is saved as it is played */
      const media = Object.keys(bundle).filter((f) => /\.(mp3|webp|bin)$/.test(f));
      const files = [
        ...Object.keys(bundle).filter((f) => f.startsWith('assets/') && !f.endsWith('.map') && !media.includes(f)),
        /* pictures for the install window and .well-known (read by Android, not by the game) are not kept */
        ...readdirSync('public').filter((f) => !f.startsWith('shot-') && !f.startsWith('.'))
      ].map((f) => '/' + f);
      const page = JSON.stringify(files) + PAGES.map((f) => readFileSync(f, 'utf8')).join('');
      const version = createHash('sha256').update(page).digest('hex').slice(0, 10);
      const source = readFileSync('src/pwa/sw.js', 'utf8')
        .replace("__VERSION__'", version + "'")
        .replace('= __FILES__', '= ' + JSON.stringify(files))
        .replace('= __MEDIA__', '= ' + JSON.stringify(media.map((f) => '/' + f)));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    }
  }
});

/* The site only runs scripts it knows. The one script written straight into index.html (the Google tag) is known by its
   fingerprint, and a browser would silently refuse it if the two did not match, so the build stops instead. */
const inlineScripts = () => ({
  name: 'nomadsrun-inline-scripts',
  apply: 'build',
  writeBundle(_, bundle) {
    const rules = readFileSync('vercel.json', 'utf8');
    for (const f of PAGES)
      for (const [, code] of String(bundle[f].source).matchAll(/<script>([\s\S]*?)<\/script>/g)) {
        const print = `'sha256-${createHash('sha256').update(code.replace(/\r\n?/g, '\n')).digest('base64')}'`;
        if (!rules.includes(print)) throw new Error(`${f}: put ${print} into script-src in vercel.json, in place of the old sha256.`);
      }
  }
});

/* VITE_ values end up inside the public game file. A secret key there would hand the database to everyone, so the build stops. */
function refuseSecretKey(key = '') {
  let role = '';
  try {
    role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role;
  } catch {
    /* not a signed key */
  }
  if (key.startsWith('sb_secret_') || role === 'service_role')
    throw new Error(
      'VITE_SUPABASE_KEY holds a SECRET key. Put the publishable (or anon) key there and the secret one in SUPABASE_SECRET_KEY.'
    );
}

export default defineConfig(({ mode }) => {
  refuseSecretKey(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_KEY);
  return {
    plugins: [serviceWorker(), inlineScripts()],
    build: {
      target: 'es2020',
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 1200,
      /* three.js rarely changes: in its own file, players do not download it again with every game update */
      rollupOptions: { input: PAGES, output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined) } }
    }
  };
});
