import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { SIM_VERSION } from '../src/sim/version';

// (forward slashes on Windows too: with the other kind a file asked for both here and by its own name would be two files, each with its own canvas)
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url)).replace(/\\/g, '/');

/**
 * The 3D game is the 2D game's own rules (../src/sim), menus (../src/ui) and online play (../src/net)
 * with a different world on screen. Nothing in ../src changes for it: when the shared code asks for the
 * 2D world, its save slot, its opening cards or Phaser, this hands it the 3D ones instead.
 */
export function swapWorld(offline = false): Plugin {
  const swaps: [RegExp, string][] = [
    [/^\.\.\/game\/WorldScene$/, here('./src/World3D.ts')],
    [/^\.\.\/game\/view$/, here('./src/view3d.ts')],
    [/^\.\/save$/, here('./src/save3d.ts')],
    [/^\.\/intro$/, here('./src/intro3d.ts')],
    [/^phaser$/, here('./src/host.ts')],
  ];
  return {
    name: 'swap-world', enforce: 'pre',
    resolveId(id, from) {
      // The artifact page can't reach the online service, so that build offers practice runs only.
      if (offline && from && id === './config' && /[\\/]src[\\/]net[\\/]/.test(from)) return here('./src/offline.ts');
      if (!from || !/[\\/]src[\\/]ui[\\/]/.test(from)) return null;
      return swaps.find(([re]) => re.test(id))?.[1] ?? null;
    },
  };
}

export default defineConfig(({ mode }) => ({
  root: here('./'),
  base: './',
  resolve: { dedupe: ['three'] },
  assetsInclude: [/\.bin(\?|$)/],
  server: { fs: { allow: [here('../')] } },
  worker: { format: 'es' as const },
  build: {
    outDir: mode === 'artifact' ? 'dist-artifact' : 'dist',
    emptyOutDir: true,
    // The artifact page can't fetch, so there the packed shapes and sounds go into the script (src/packed.ts reads either).
    assetsInlineLimit: (file: string) => mode === 'artifact' && file.endsWith('.bin') ? true : undefined,
    chunkSizeWarningLimit: 1500,
    // three.js and Supabase ask that their licences go wherever they do.
    license: { fileName: 'licenses.md' },
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/](?!.*fflate)/ }, { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ }] } } },
  },
  plugins: [swapWorld(mode === 'artifact'), {
    // The rules version this build plays, for the replay check (../src/ui/verify.ts).
    name: 'rules-version',
    generateBundle(this: { emitFile: (f: { type: 'asset'; fileName: string; source: string }) => string }) {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ sim: SIM_VERSION }) });
      this.emitFile({ type: 'asset', fileName: '_headers', source: "/*\n  Content-Security-Policy: script-src 'self'; object-src 'none'; base-uri 'self'\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n" });
    },
  }, {
    // Hosts don't compress .bin files by themselves, so they're sent out compressed.
    name: 'zip-packed',
    generateBundle(_: unknown, bundle: Record<string, { type: string; source?: string | Uint8Array }>) {
      for (const [name, f] of Object.entries(bundle)) if (name.endsWith('.bin') && f.source) f.source = new Uint8Array(gzipSync(f.source, { level: 9 }));
    },
  }],
}));
