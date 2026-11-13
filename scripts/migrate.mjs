// Applies db/migrations in number order to DATABASE_URL (psql on PATH). Each file runs in one transaction and is
// recorded in app_migrations, so a second run applies only what is new.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = process.env.DATABASE_ADMIN_URL || process.env.DATABASE_URL;
if (!url) { console.error('Set DATABASE_ADMIN_URL (or DATABASE_URL).'); process.exit(2); }
const psql = (args, input) => execFileSync('psql', [url, '-v', 'ON_ERROR_STOP=1', '-qAt', ...args], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] });
psql(['-c', 'create table if not exists public.app_migrations (name text primary key, applied_at timestamptz not null default now()); alter table public.app_migrations enable row level security; revoke all on public.app_migrations from public;']);
const done = new Set(psql(['-c', 'select name from public.app_migrations']).split('\n').filter(Boolean));
const files = fs.readdirSync(path.join(root, 'db/migrations')).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
let n = 0;
for (const f of files) {
  if (done.has(f)) continue;
  const sql = fs.readFileSync(path.join(root, 'db/migrations', f), 'utf8');
  psql(['-1', '-f', '-'], `${sql}\ninsert into public.app_migrations (name) values ('${f}');\n`);
  console.log('applied', f); n++;
}
console.log(n ? `${n} applied` : 'up to date');
