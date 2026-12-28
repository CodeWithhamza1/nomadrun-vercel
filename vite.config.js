import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';

/* Writes sw.js after each build with the exact list of files that build produced. */
const serviceWorker = () => ({
  name: 'nomadsrun-service-worker',
  apply: 'build',
  generateBundle(_, bundle) {
    /* recordings and photographs are not saved on a first visit. An installed game keeps the photographs, effects and landscapes;
       music is saved as it is played */
    const media = Object.keys(bundle).filter((f) => /\.(mp3|webp|bin)$/.test(f));
    const files = [
      ...Object.keys(bundle).filter((f) => f.startsWith('assets/') && !f.endsWith('.map') && !media.includes(f)),
      ...readdirSync('public').filter((f) => !f.startsWith('shot-'))
    ].map((f) => '/' + f);
    const page = JSON.stringify(files) + readFileSync('index.html', 'utf8');
    const version = createHash('sha256').update(page).digest('hex').slice(0, 10);
    const source = readFileSync('src/pwa/sw.js', 'utf8')
      .replace("__VERSION__'", version + "'")
      .replace('= __FILES__', '= ' + JSON.stringify(files))
      .replace('= __MEDIA__', '= ' + JSON.stringify(media.map((f) => '/' + f)));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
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
    plugins: [serviceWorker()],
    build: {
      target: 'es2020',
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 1200,
      /* three.js rarely changes: in its own file, players do not download it again with every game update */
      rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined) } }
    }
  };
});
