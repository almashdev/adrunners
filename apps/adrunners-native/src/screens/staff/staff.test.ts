import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createStaffApi, guardPath, movedTopics } from './api.ts';
import { b64u, readReturn, startUrl, verifierFrom, verifierFresh, VERIFIER_TTL_MS } from '@almash/kit/native-app/signin';
import { afterSave, fieldProblem, formValues, matches, newestFirst, whatIsMissing } from './form.ts';
import { day, dollars, isStepUp, SSO_DENIED, STATUS_WORD, statusTone } from './words.ts';

const site = (p: string): string => readFileSync(new URL(`../../../../../${p}`, import.meta.url).pathname, 'utf8');

test('the verifier is 43 base64url characters and its S256 challenge matches the server', () => {
  const bytes = randomBytes(32);
  const v = verifierFrom(new Uint8Array(bytes));
  assert.equal(v, bytes.toString('base64url'));
  assert.match(v, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(b64u(createHash('sha256').update(v).digest('base64')), createHash('sha256').update(v).digest('base64url'));
  assert.throws(() => verifierFrom(new Uint8Array(16)));
});

test('only our own return address is read, and a bad code is a refusal', () => {
  const code = 'a'.repeat(43);
  assert.deepEqual(readReturn(`https://adrunners.example.test/app/staff-callback?code=${code}`, 'https://adrunners.example.test'), { code });
  assert.deepEqual(readReturn('https://adrunners.example.test/app/staff-callback?error=second_step', 'https://adrunners.example.test'), { error: 'second_step' });
  assert.deepEqual(readReturn('https://adrunners.example.test/app/staff-callback?code=short', 'https://adrunners.example.test'), { error: 'token' });
  assert.deepEqual(readReturn('https://adrunners.example.test/app/staff-callback?error=<script>', 'https://adrunners.example.test'), { error: 'token' });
  assert.equal(readReturn(`adrunners://staff-sso?code=${code}`, 'https://adrunners.example.test'), null); // the old scheme is not accepted
  assert.equal(readReturn(`https://evil.example.test/app/staff-callback?code=${code}`, 'https://adrunners.example.test'), null);
  assert.equal(readReturn(`https://adrunners.example.test/account?code=${code}`, 'https://adrunners.example.test'), null);
  assert.equal(startUrl('https://example.test', 'x-y_z'), 'https://example.test/sso/start?app=1&challenge=x-y_z');
});

test('a kept verifier lives 10 minutes', () => {
  assert.ok(verifierFresh(1000, 1000 + VERIFIER_TTL_MS - 1));
  assert.ok(!verifierFresh(1000, 1000 + VERIFIER_TTL_MS));
  assert.ok(!verifierFresh(5000, 1000));
});

test('the staff API calls the server routes with the token getter of its client', async () => {
  const calls: Array<[string, string, unknown]> = [];
  const api = createStaffApi({ get: async (p: string) => { calls.push(['GET', p, null]); return { ok: true, data: {} } as never; }, post: async (p: string, b: unknown) => { calls.push(['POST', p, b]); return { ok: true, data: {} } as never; } } as never);
  await api.me(); await api.home(); await api.live(); await api.seen('/staff/runs'); await api.read('leads', { status: 'new' }); await api.act('todo_close', { id: 'x' }); await api.signIn('c', 'v', 'ios', 'Phone'); await api.signOut();
  assert.deepEqual(calls.map((c) => `${c[0]} ${c[1]}`), ['GET /staff/me', 'GET /staff/overview', 'GET /staff/live', 'POST /staff/seen', 'POST /staff/read', 'POST /staff/do', 'POST /staff/sign-in', 'POST /staff/sign-out']);
  assert.deepEqual(calls[4]![2], { name: 'leads', p: { status: 'new' } });
  assert.deepEqual(calls[5]![2], { name: 'todo_close', p: { id: 'x' } });
});

test('live refresh fires only when a watched topic moved', () => {
  assert.equal(movedTopics(null, { leads: 2 }, ['leads']), false);
  assert.equal(movedTopics({ leads: 1 }, { leads: 2 }, ['leads']), true);
  assert.equal(movedTopics({ leads: 1, runs: 1 }, { leads: 1, runs: 5 }, ['leads']), false);
});

test('Admin-only pages are closed to other roles, as the site layout', () => {
  const me = { role: 'sales' as const, admin_paths: ['/staff/settings', '/staff/terms'] };
  assert.equal(guardPath(me, '/staff/settings'), '/staff');
  assert.equal(guardPath(me, '/staff/terms/2'), '/staff');
  assert.equal(guardPath(me, '/staff/termsx'), null);
  assert.equal(guardPath(me, '/staff/leads'), null);
  assert.equal(guardPath({ ...me, role: 'admin' }, '/staff/settings'), null);
});

test('forms list what is missing and send what the site sends', () => {
  const f = [{ name: 'title', label: 'Title', required: true }, { name: 'amount', label: 'Amount', kind: 'money' as const }, { name: 'due', label: 'Due', kind: 'date' as const }];
  assert.equal(whatIsMissing(f, {}), 'Add title.');
  assert.equal(whatIsMissing(f, { title: 'x', amount: '12.345', due: '2026-13-01' }), 'Add amount as dollars, like 120.50 and due as a date, like 2026-12-15.');
  assert.equal(whatIsMissing(f, { title: 'x', amount: '$1,200.50', due: '2026-12-15' }), '');
  assert.deepEqual(formValues(f, { title: ' x ', amount: '$1,200.50' }), { title: 'x', amount: '1200.50' });
  assert.equal(fieldProblem({ name: 's', label: 'S', kind: 'select', options: [{ value: 'a', label: 'A' }] }, 'b'), 'select');
});

test('a saved form is ready for the next one, and a saved value is never blanked', () => {
  const f = [{ name: 'doors', label: 'Doors' }, { name: 'rate', label: 'Rate' }, { name: 'source', label: 'Source' }, { name: 'who', label: 'Who', kind: 'select' as const }, { name: 'anyway', label: 'Anyway', kind: 'switch' as const }];
  assert.deepEqual(afterSave(f, { rate: '70', source: '' }, { doors: '2500', rate: '80', source: 'Census', who: 'a', anyway: 'true' }), { doors: '', rate: '80', source: 'Census', who: 'a', anyway: '' });
});

test('lists are newest first and search ignores case and accents', () => {
  const rows = [{ id: 1, created_at: '2026-01-01T00:00:00Z' }, { id: 2, created_at: '2026-03-01T00:00:00Z' }, { id: 3 }];
  assert.deepEqual(newestFirst(rows).map((r) => r.id), [2, 1, 3]);
  assert.ok(matches({ name: 'Café Ray' }, 'cafe'));
  assert.ok(!matches({ name: 'Café Ray' }, 'tea'));
});

test('staff words and formats match the site', () => {
  const ui = site('src/features/staff/ui.tsx');
  for (const [k, v] of Object.entries(STATUS_WORD)) assert.ok(ui.includes(`${k}: '${v}'`), `STATUS_WORD ${k} drifted from the site`);
  assert.equal((ui.match(/STATUS_WORD: Record<string, string> = \{([^}]*)\}/)![1]!.match(/:/g) ?? []).length, Object.keys(STATUS_WORD).length);
  const words = site('src/features/staff/sso-words.ts');
  for (const [k, v] of Object.entries(SSO_DENIED)) assert.ok(words.includes(`${k}: '${v}'`), `SSO_DENIED ${k} drifted from the site`);
  assert.equal(day('2026-11-15'), 'Nov 15, 2026');
  assert.equal(day('2026-12-27T02:00:00+00:00'), 'Dec 26, 2026'); // 9 p.m. in Toronto
  assert.equal(day(null), ''); assert.equal(day('not a date'), '');
  assert.equal(dollars(123400), '$1,234');
  assert.equal(statusTone('requested'), 'warn');
  assert.equal(statusTone('delivered'), 'ok');
});

test('a money refusal with the site\'s own code offers the second step, any other refusal does not', () => {
  assert.equal(isStepUp('step_up'), true);
  for (const c of ['refused', 'auth', 'offline']) assert.equal(isStepUp(c), false);
  assert.ok(site('src/server/mobile/staff.ts').includes("r.stepUp ? ctx.fail(r.message, 'step_up', 403)"));
  assert.ok(site('src/app/sso/start/route.ts').includes("q.get('fresh') === '1'"));
});
test('an amount with a comma is read as written: 12,50 is 12.50 and $1,250 is 1250 (REQ-120)', () => {
  const f = [{ name: 'a', label: 'A', kind: 'money' as const }, { name: 'b', label: 'B', kind: 'money' as const }];
  assert.deepEqual(formValues(f, { a: '12,50', b: '$1,250' }), { a: '12.50', b: '1250' });
  assert.equal(whatIsMissing(f, { a: '12,50', b: '$1,250' }), '');
});
