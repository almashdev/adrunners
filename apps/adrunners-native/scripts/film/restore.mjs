// The made-up business on the Mac: the roles, the database and the dump.
//   node restore.mjs postgresql://postgres@127.0.0.1:5433 site.sql
import postgres from 'postgres';
const [server, file] = process.argv.slice(2); if (!/@127\.0\.0\.1:/.test(server ?? '')) throw new Error('A local test database only.');
const on = (name) => postgres(`${server}/${name}`, { max: 1, onnotice() {} }), top = on('postgres');
for (const s of ['create role anon nologin', 'create role authenticated nologin', 'create role service_role nologin', 'create role adr_web login in role service_role', 'create database adrunners_film']) await top.unsafe(s);
await top.end(); const sql = on('adrunners_film'); await sql.file(file).simple(); await sql.unsafe('reset all');
console.log('bookings:', (await sql.unsafe('select count(*)::int n from app.slot_booking'))[0].n); await sql.end();
