// Films the jobs of jobs.mjs on one booted Simulator, one film per role (app-films.yml):   UDID=... DATABASE_URL=... node drive.mjs <folder of plan.json and the photos> <out>
// entry.jsx in the app asks this script what to do next. The run fails when a button is missing, the app reports an error or the job is not in the database.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import postgres from 'postgres';
import { JOBS } from './jobs.mjs';

const [dir, out] = process.argv.slice(2), { UDID, DATABASE_URL, ONLY } = process.env, { people, ids } = JSON.parse(fs.readFileSync(`${dir}/plan.json`, 'utf8')), BUNDLE = 'ca.adrunners.app';
fs.mkdirSync(out, { recursive: true }); const db = postgres(DATABASE_URL, { max: 1, onnotice() {} });
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); }), sim = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8', timeout: 120_000, stdio: ['ignore', 'pipe', 'pipe'] });
let next = null, id = 0, now = null, faults = 0, photo = 0;
const fault = (s) => { faults++; console.log(`::error::${s}`); }, say = (s) => console.log(`${new Date().toISOString().slice(11, 19)} ${s}`);
http.createServer((q, r) => {
  if (q.url === '/photo.jpg') { r.setHeader('content-type', 'image/jpeg'); r.end(fs.readFileSync(`${dir}/photo${photo++ % 5}.jpg`)); return; }
  let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { if (q.url === '/poll') { now = { ...JSON.parse(b), at: Date.now() }; now.errors.forEach((e) => fault(`the app says: ${e}`)); r.end(JSON.stringify(next)); } else { fault(`the app reports: ${b.slice(0, 600)}`); r.end('{}'); } });
}).listen(3499);
const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < ms; await wait(80)) if (f()) return true; return false; };
/** Nothing loads any more, seen twice. */
const quiet = async () => { let n = 0, seen = 0; await until(() => { if (now && now.at !== seen) { seen = now.at; n = now.busy ? 0 : n + 1; } return n >= 2; }, 20_000); };
const tell = async (c) => { next = { id: ++id, ...c }; if (!(await until(() => now?.done === id, 60_000))) fault(`no answer to ${JSON.stringify(c).slice(0, 80)}`); await quiet(); return now?.answer; };
const start = async () => { next = null; now = null; sim('launch', '--terminate-running-process', UDID, BUNDLE); if (!(await until(() => now, 120_000))) fault('the app did not start'); await wait(2500); await quiet(); };
const shot = (name) => sim('io', UDID, 'screenshot', `${out}/${name}.png`);

await start();
for (const [role, job] of Object.entries(JOBS).filter(([r]) => !ONLY || ONLY.split(',').includes(r))) {
  say(role);
  // the hub that checks a staff sign-in every few minutes is not on this Mac
  await db.unsafe("update app.staff_mobile_session set checked_at = now(), sfa = extract(epoch from now()), expires_at = now() + interval '12 hours'"); const { portal, keys } = people[role];
  await tell({ keys: { ...keys, 'adrunners.portal': portal } }); await start(); // sign-ins are read once, at the start
  const film = spawn('xcrun', ['simctl', 'io', UDID, 'recordVideo', '--codec', 'h264', '--force', `${out}/${role}.mp4`], { stdio: ['ignore', 'ignore', 'pipe'] }), gone = new Promise((ok) => { film.once('exit', ok); });
  let why = ''; film.stderr.on('data', (d) => { why += d; }); await until(() => why.includes('Recording started'), 30_000); const t = Date.now(); await wait(2000);
  for (const [n, s] of job.steps.entries()) {
    await db.unsafe('delete from app.rate_limit_hits');
    if (s.wait) { await wait(s.wait); continue; }
    const no = await tell(s); if (no) { fault(`${role}, step ${n + 1}: ${no}`); shot(`${role}-stopped`); break; }
    await wait(s.press ? 900 : 1200);
  }
  await wait(4000); // the recorder is behind on a busy Mac: without this the last steps are not in the film
  film.kill('SIGINT'); await Promise.race([gone, wait(30_000)]); shot(role); say(`${role}: ${Math.round((Date.now() - t) / 1000)} s`);
  const done = Number(Object.values((await db.unsafe(job.done.replace(/\$(\w+)/g, (_, k) => ids[k])))[0])[0]);
  if (!done) fault(`${role}: the job is not in the database`); if (!fs.existsSync(`${out}/${role}.mp4`)) fault(`no film of ${role}: ${why.slice(-300)}`);
}
await db.end(); process.exit(faults ? 1 : 0);
