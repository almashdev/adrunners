// The migration guard: names, unique numbers, and no migration that is on main changed or removed (kit rule).
import { execFileSync } from 'node:child_process';
execFileSync('node', ['node_modules/@almash/kit/bin/check-migrations.mjs'], { stdio: 'inherit', env: { ...process.env, MIGRATIONS_DIR: 'db/migrations' } });
