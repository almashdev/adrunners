// Browser tests (Playwright, 375 and 1440 wide, with axe) against the built standalone server on a fresh database:
//   E2E_LIVE=1 npm run e2e -- --project=phone-375 public account login site results chat   the same server with the live settings
//   npm run build && npm run e2e        (PGADMIN set; `npx playwright install --with-deps chromium` once)
// Starts the same stack as the smoke run (scripts/stack.ts), plus a small control port the specs use to switch the
// signed-in staff role and to run the minute tick. Written for CI: the e2e step of .github/workflows/ci.yml.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { startStack } from './stack.ts';

const S = await startStack({ port: Number(process.env.E2E_PORT ?? 3104), db: process.env.E2E_DB ?? 'adrunners_e2e' });
S.line.number = '+1 555 0100';
const control = createServer(async (req, res) => {
  const body = await new Promise<string>((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b)); });
  if (req.url === '/become') { S.become(String((JSON.parse(body || '{}') as { role?: string }).role ?? 'admin')); res.end('{}'); return; }
  if (req.url === '/customer') { const c = JSON.parse(body || '{}') as { email: string; refusal?: 'switched_off' | 'cancelled' }; S.customer(c.email, c.refusal); res.end('{}'); return; }
  if (req.url === '/tick') { for (const job of (JSON.parse(body || '{}') as { jobs?: string[] }).jobs ?? ['documents', 'notices', 'texts', 'outbox']) await fetch(`${S.BASE}/api/tick?job=${job}`, { method: 'POST', headers: { 'x-tick-secret': S.TICK } }); res.end('{}'); return; }
  res.statusCode = 404; res.end('{}');
});
// Node closes an idle connection after 5 seconds; a spec that called at that moment got "socket hang up". Keep it open.
control.keepAliveTimeout = 0;
await new Promise<void>((r) => control.listen(0, '127.0.0.1', () => r()));
const code = await new Promise<number>((resolve) => {
  const p = spawn('npx', ['playwright', 'test', ...process.argv.slice(2)], { stdio: 'inherit',
    env: { ...process.env, E2E_BASE_URL: S.BASE, E2E_DB_ADMIN_URL: S.DB_ADMIN, E2E_CONTROL_URL: `http://127.0.0.1:${(control.address() as AddressInfo).port}` } });
  p.on('exit', (c) => resolve(c ?? 1));
});
// No SEO page runs off the side of the screen (REQ-081, kit 0.14.0): same stack, must print 0 problems
// the page sweeps below look at both widths themselves: once, with the phone run (or with a run of both)
const LIVE = process.env.E2E_LIVE === '1' || process.argv.includes('--project=desktop-1440');
const overflow = code === 0 && !LIVE ? await new Promise<number>((resolve) => {
  const p = spawn('node', ['node_modules/@almash/kit/bin/seo-overflow.mjs', '--scope', '.vz-faq', '--max-files', '6', '--max-pages', '60'], { stdio: 'inherit', env: { ...process.env, BASE_URL: S.BASE } });
  p.on('exit', (c) => resolve(c ?? 1));
}) : code;
// Floating parts never overlap (REQ-086, kit 0.15.0): the game popup, the chat and the help card, at 375 and 1440
const floats = overflow === 0 && !LIVE ? await new Promise<number>((resolve) => {
  const p = spawn('node', ['node_modules/@almash/kit/bin/float-overlap.mjs', '--wait', '4'], { stdio: 'inherit', env: { ...process.env, BASE_URL: S.BASE } });
  p.on('exit', (c) => resolve(c ?? 1));
}) : overflow;
// No page scrolls sideways (REQ-089, kit 0.16.2): the home page and what it links to, at 375 and 1440
const widths = floats === 0 && !LIVE ? await new Promise<number>((resolve) => {
  const p = spawn('node', ['node_modules/@almash/kit/bin/page-width.mjs', '--max', '40'], { stdio: 'inherit', env: { ...process.env, BASE_URL: S.BASE } });
  p.on('exit', (c) => resolve(c ?? 1));
}) : floats;
control.close();
await S.stop();
process.exit(widths);
