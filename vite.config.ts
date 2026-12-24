import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vite';
import { headers } from './server/headers.ts';

/** The version without a server, see scripts/public.ts. */
const LOCAL = process.env.LOCAL === '1';
const HOME = process.env.HOME_ADDRESS ?? '';

/** In development the page is on its own port, and these paths go on to the Worker. */
const api = `http://localhost:${process.env.API ?? 8801}`;
// changeOrigin: Pages takes its own address from the Host header, and the server only accepts changes from itself
const toWorker = { target: api, changeOrigin: true, headers: { origin: api } };

/** What the app needs without internet. The font licence and the login page are not in it. */
const PUBLIC = readdirSync('public', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(woff2|png|webp|svg|webmanifest)$/.test(f));
/** Writes the list of files and a version into the service worker. */
const files = (): Plugin => ({
  name: 'hisab-files',
  enforce: 'post',
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      const sw = bundle['sw.js'];
      if (sw?.type !== 'chunk') throw new Error('sw.js is missing');
      const built = Object.keys(bundle).filter((f) => f.startsWith('assets/'));
      const hash = createHash('sha256').update(sw.code);
      for (const f of built.toSorted()) hash.update(f);
      for (const f of PUBLIC) hash.update(readFileSync(`public/${f}`));
      hash.update(readFileSync('index.html'));
      sw.code = sw.code
        .replace('__FILES__', JSON.stringify(['/', ...[...built, ...PUBLIC].map((f) => `/${f}`)]))
        .replace('__VERSION__', JSON.stringify(hash.digest('hex').slice(0, 10)));
    },
  },
});

/** The version without a server is open to everybody: a title and a picture for shared links, and its rules as a file for Cloudflare. */
const TITLE = 'Hisab: know what is safe to spend today';
const WORDS = 'A free money app. Every feature open, no ads, no sign-up. Open it and start. What you type stays on your phone.';
const open = (): Plugin => ({
  name: 'hisab-open',
  transformIndexHtml: (html) =>
    html.replace(/<title>.*<\/title>/, `<title>${TITLE}</title>`).replace(
      /<meta name="robots"[^>]*>/,
      [
        `<meta name="description" content="${WORDS}">`,
        // Cloudflare gives a second address. This one is the real one
        ...(HOME ? [`<link rel="canonical" href="https://${HOME}/">`] : []),
        ...Object.entries({ title: TITLE, description: WORDS, type: 'website', ...(HOME ? { url: `https://${HOME}/`, image: `https://${HOME}/share.png` } : {}) }).map(
          ([k, v]) => `<meta property="og:${k}" content="${v}">`,
        ),
        '<meta name="twitter:card" content="summary_large_image">',
      ].join('\n    '),
    ),
  generateBundle() {
    const rules = (list: Record<string, string>): string =>
      Object.entries(list)
        .map(([k, v]) => `  ${k}: ${v}`)
        .join('\n');
    // no-transform: Cloudflare can put its own analytics script into a page on the way. Files in assets take the line back first
    const source = `/*\n${rules({ ...headers({ framed: true }), 'x-hisab': 'app', 'cache-control': 'public, max-age=0, must-revalidate, no-transform' })}\n/assets/*\n  ! cache-control\n${rules({ 'cache-control': 'public, max-age=31536000, immutable' })}\n`;
    this.emitFile({ type: 'asset', fileName: '_headers', source });
    if (existsSync('web/share.png')) this.emitFile({ type: 'asset', fileName: 'share.png', source: readFileSync('web/share.png') });
  },
});

export default defineConfig({
  cacheDir: `node_modules/.vite-${process.env.PAGE ?? 5200}`,
  plugins: [preact(), files(), ...(LOCAL ? [open()] : [])],
  define: { __BUILT__: JSON.stringify(new Date().toISOString().slice(0, 16)), __LOCAL__: String(LOCAL), __COUNTED__: JSON.stringify(process.env.COUNTED_HOST ?? '') },
  build: {
    outDir: LOCAL ? '.public/dist' : 'dist',
    emptyOutDir: true,
    target: 'safari18',
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: { app: 'index.html', sw: 'src/sw.ts' },
      output: { entryFileNames: (c) => (c.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js') },
    },
  },
  server: { proxy: { '/api': toWorker, '/login': toWorker, '/logout': toWorker } },
});
