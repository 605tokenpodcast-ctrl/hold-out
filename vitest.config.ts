import { defineConfig } from 'vitest/config';

// CI machines are a few times slower than a laptop, and the bot runs are long.
export default defineConfig({ test: { testTimeout: 30_000 } });
