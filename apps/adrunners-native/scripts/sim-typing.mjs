// A finger types whole sentences in the request form on the Simulator, and on an iPhone Duo the phone is opened and folded three times with the
// form on screen: every word must still be there and the app must still be the same run of it (.github/workflows/app-typing.yml, REQ-120).
//   TOOLS=<almash checkout> node scripts/sim-typing.mjs iphone|duo <App.app> <out>     with saved-site.mjs serve running
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const [kind, app, out] = process.argv.slice(2), { TOOLS, DUOCTL } = process.env, BUNDLE = 'ca.adrunners.app', SCHEME = 'adrunners';
const { device, say, sh, sim, sleep, start } = await import(join(TOOLS, 'scripts/sim.mjs'));
const WORDS = { 'Your name': 'Avery Lund the second of Port Credit', 'Business name': 'A quiet place near the lake', 'Phone (optional)': '9055550112', 'Anything we should know': 'Please bring the hangers to the back door and ring twice.' };
let faults = 0;
const fault = (m) => { faults++; console.log(`::error::${kind}: ${m}`); };
const id = device(kind);
// just after its start the Duo can answer "no display is active" for some seconds
const duo = async (...a) => { for (let i = 0; ; i++) { try { return sh('python3', [DUOCTL, '-d', id, ...a]); } catch (e) { if (i === 5 || !`${e.stdout}${e.stderr}`.includes('no display is active')) throw e; await sleep(5000); } } };
const hand = (steps, opened) => { const r = spawnSync('node', [join(TOOLS, 'packages/kit/bin/sim-hand.mjs'), '--id', id, '--bundle', BUNDLE, '--out', out, ...(opened ? ['--opened'] : []), JSON.stringify(steps)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }); console.log(r.stdout); return r.status === 0; };
const pid = () => new RegExp(`^(\\d+)\\s.*${BUNDLE.replaceAll('.', '\\.')}`, 'm').exec(sim('spawn', id, 'launchctl', 'list'))?.[1];
const launch = async () => { sim('launch', '--terminate-running-process', id, BUNDLE); await sleep(9000); };

await start(id, app, BUNDLE, SCHEME); if (kind === 'duo') await duo('close');
await launch(); if (!pid()) await launch(); // a first start on a busy Mac can be cut off once
sim('openurl', id, `${SCHEME}://request`); await sleep(6000);
const first = pid(); if (!first) fault('the app does not run');
// each field twice over is the kit's own test; here every kind of field of the form once, one letter after the other as fast as the phone takes them
if (!hand(Object.entries(WORDS).map(([field, words], i) => ['type', field, words, `${i + 1}-${field.split(' ')[0].toLowerCase()}`]), false)) fault('typing stopped');
if (kind === 'duo') for (const [n, how] of ['open', 'close', 'open', 'close', 'open', 'close'].entries()) {
  await duo(how, '--duration', '1'); await sleep(4000); const name = `fold-${n + 1}-${how}`;
  if (pid() !== first) { fault(`the app stopped at ${name}`); break; }
  if (!hand([['shot', name]], how === 'open')) { fault(`${name}: no picture`); continue; }
  const page = readFileSync(join(out, `${name}.txt`), 'utf8'); // what the phone says is on the page, with the start of each field's words
  // the phone's own list shows the first 18 letters of a value and then "..."; the hand has compared every letter when it typed them
  const lost = Object.values(WORDS).filter((w) => !page.includes(`value: ${w.length > 20 ? `${w.slice(0, 18)}...` : w}`)); if (lost.length) fault(`${name}: gone from the form: ${lost.join(' | ')}`); else say(`${name}: every word is there`);
}
if (pid() !== first) fault('the app is not the same run any more');
const logs = join(homedir(), 'Library/Logs/DiagnosticReports'); let left = []; try { left = readdirSync(logs).filter((f) => f.startsWith('AdRunners') && f.endsWith('.ips')); } catch { /* none was ever written */ }
if (left.length) fault(`crash reports: ${left.join(', ')}`);
say(`${faults} faults`); process.exit(faults ? 1 : 0);
