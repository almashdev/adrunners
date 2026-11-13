// The migration guard: names, unique numbers, and no migration that is on main changed or removed (kit rule).
// Also checks the generated guide file is current.
import { execFileSync } from 'node:child_process';
execFileSync('node', ['packages/kit/bin/check-migrations.mjs'], { stdio: 'inherit', env: { ...process.env, MIGRATIONS_DIR: 'db/migrations' } });
execFileSync('node', ['scripts/guide.mjs', '--check'], { stdio: 'inherit' });
