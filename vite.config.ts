import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { SIM_VERSION } from './src/sim/version';

const PHASER_CDN = 'https://cdn.jsdelivr.net/npm/phaser@4.2.1/dist/phaser.min.js';

export default defineConfig(({ mode }) => {
  // `vite build --mode artifact` makes a small build that loads Phaser from a CDN.
  if (mode === 'artifact') {
    return {
      base: './',
      resolve: { alias: { phaser: fileURLToPath(new URL('./src/phaser-global.ts', import.meta.url)) } },
      build: { outDir: 'dist-artifact' },
      plugins: [{
        name: 'phaser-cdn',
        transformIndexHtml: (html: string) => html.replace('<script type="module"', `<script src="${PHASER_CDN}"></script>\n    <script type="module"`),
      }],
    };
  }
  return {
    base: './',
    build: {
      chunkSizeWarningLimit: 1500,
      // Phaser (most of the download) changes only when we upgrade it: keep it in its own chunk, so
      // an update to the game downloads just the game's own code.
      rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'phaser', test: /node_modules[\\/]phaser[\\/]/ }, { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ }] } } },
    },
    // The rules version this build plays, so an open tab can tell a newer real version from a faked one (#23).
    plugins: [{
      name: 'rules-version',
      generateBundle(this: { emitFile: (f: { type: 'asset'; fileName: string; source: string }) => string }) {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ sim: SIM_VERSION }) });
      },
    }, {
      // Install like an app: a service worker that caches this exact build (scripts/sw.js).
      name: 'service-worker',
      enforce: 'post',
      generateBundle(this: { emitFile: (f: { type: 'asset'; fileName: string; source: string }) => string }, _o: unknown, bundle: Record<string, unknown>) {
        const still = ['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
        const files = ['./', ...Object.keys(bundle).filter((f) => f !== 'version.json' && f !== 'index.html' && !f.endsWith('.map')), ...still].sort();
        // The names of the built files say what is in them. The page and the files in public/ keep theirs, so those are read.
        const hash = createHash('sha256').update(files.join('\n')).update((bundle['index.html'] as { source: string }).source);
        for (const f of still) hash.update(readFileSync(fileURLToPath(new URL(`./public/${f}`, import.meta.url))));
        const cache = 'holdout-' + hash.digest('hex').slice(0, 12);
        const body = readFileSync(fileURLToPath(new URL('./scripts/sw.js', import.meta.url)), 'utf8');
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const CACHE = ${JSON.stringify(cache)};\nconst FILES = ${JSON.stringify(files)};\n${body}` });
      },
    }],
  };
});
