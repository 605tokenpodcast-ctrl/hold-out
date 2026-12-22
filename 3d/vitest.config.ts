import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Named *.check.ts so the 2D game's own `npm test` in the folder above never picks them up.
export default defineConfig({ root: fileURLToPath(new URL('./', import.meta.url)), assetsInclude: [/\.bin(\?|$)/], test: { include: ['tests/*.check.ts'], setupFiles: ['tests/files.setup.ts'], testTimeout: 30_000 } });
