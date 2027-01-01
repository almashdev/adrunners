// The made-up business on the Mac: the roles, the database and the dump.
//   node restore.mjs postgresql://postgres@127.0.0.1:5433 site.sql
import { readFileSync } from 'node:fs';
import postgres from 'postgres';
const [server, file] = process.argv.slice(2); if (!/@127\.0\.0\.1:/.test(server ?? '')) throw new Error('A local test database only.');
const on = (name) => postgres(`${server}/${name}`, { max: 1, onnotice() {} }), top = on('postgres');
// every role that the dump gives something to
const roles = new Set(['service_role', ...[...readFileSync(file, 'utf8').matchAll(/^(?:GRANT|REVOKE|ALTER DEFAULT|CREATE POLICY|ALTER .* OWNER).*?\b(?:TO|FROM) ([\w, ]+?)(?: USING.*| WITH.*)?;?$/gm)].flatMap((m) => m[1].split(',').map((r) => r.trim()))]);
for (const r of ['postgres', 'adr_web', 'PUBLIC', 'public']) roles.delete(r);
for (const r of roles) await top.unsafe(`create role ${r} nologin`);
await top.unsafe('create role adr_web login in role service_role'); await top.unsafe('create database adrunners_film');
await top.end(); const sql = on('adrunners_film'); await sql.file(file).simple(); await sql.unsafe('reset all');
console.log('bookings:', (await sql.unsafe('select count(*)::int n from app.slot_booking'))[0].n); await sql.end();
