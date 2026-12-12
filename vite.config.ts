import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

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
  return { base: './', build: { chunkSizeWarningLimit: 2000 } };
});
