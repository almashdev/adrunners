import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src'), 'server-only': path.resolve(__dirname, 'tests/stubs/server-only.ts') } },
  esbuild: { tsconfigRaw: '{}' },
  // tests/db needs a database with the site's migrations: scripts/smoke.ts runs it on its own
  test: { include: [process.env.TEST_DB_ADMIN ? 'tests/db/**/*.test.ts' : 'tests/unit/**/*.test.ts'], environment: 'node', server: { deps: { inline: [/@almash\/kit/] } } }
});
