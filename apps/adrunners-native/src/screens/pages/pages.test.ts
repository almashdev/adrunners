import test from 'node:test';
import assert from 'node:assert/strict';
import { draftOf, draftProblem, handleOf, keepRef, mineApi, personApi, planLine, readRef, typedHandle } from './model.ts';

test('the api builds the routes the server lists', async () => {
  const calls: string[] = [], c = { get: async (p: string) => { calls.push(`GET ${p}`); return { ok: true as const, data: {} as never }; }, post: async (p: string) => { calls.push(`POST ${p}`); return { ok: true as const, data: {} as never }; } };
  await personApi(c).page('../staff'); await personApi(c).write('sky-sales', { name: 'A', email: '', phone: '', message: '' }); await mineApi(c).read(); await mineApi(c).act({ do: 'publish' });
  assert.deepEqual(calls, ['GET /page/..%2Fstaff', 'POST /page/sky-sales', 'GET /staff/my-page', 'POST /staff/my-page']);
});
test('an address is letters, digits and single dashes', () => {
  assert.equal(handleOf('  Zoé St. Cloud! '), 'zoe-st-cloud'); assert.equal(typedHandle('sky-'), 'sky-'); assert.equal(typedHandle('a'.repeat(40)).length, 30);
});
test('the editor starts from what was saved, without a run that is over', () => {
  const mine = { on: true, item_limit: 2, own_domain: false, badge: true, page: null }, choices = [{ id: 'area:oakville', title: 'Oakville' }];
  assert.equal(draftOf({ name: 'Sky Sales', mine, choices }).handle, 'sky-sales');
  const page = { handle: 'sky', name: 'Sky', headline: null, bio: null, items: ['area:oakville', 'run:gone'], status: 'draft' as const, live: false, taken_down: false, taken_down_reason: null, domain: null };
  const f = draftOf({ name: 'x', mine: { ...mine, page }, choices });
  assert.deepEqual(f.items, ['area:oakville']); assert.equal(draftProblem(f, 2), null);
  assert.match(draftProblem({ ...f, items: ['a', 'b', 'c'] }, 2) ?? '', /Take off 1/); assert.equal(draftProblem({ ...f, items: ['a', 'b', 'c'] }, null), null); assert.match(draftProblem({ ...f, handle: 'a' }, null) ?? '', /address/);
});
test('a visit counts until its last day', () => {
  const v = keepRef('sky-sales', 30, 0);
  assert.equal(readRef(v, 29 * 86_400_000), 'sky-sales'); assert.equal(readRef(v, 31 * 86_400_000), undefined); assert.equal(readRef(null), undefined); assert.equal(readRef('{'), undefined);
});
test('the plan of a person in words', () => {
  const r = { plan: 'pro', source: 'card' as const, status: 'active', period_end: 'x', ending: false, note: null }, day = () => 'Jan 1, 2027';
  assert.equal(planLine(r, day), 'Pro, renews Jan 1, 2027'); assert.equal(planLine({ ...r, ending: true }, day), 'Pro, ends Jan 1, 2027'); assert.equal(planLine({ ...r, plan: 'free' }, day), 'Free');
  assert.equal(planLine({ ...r, source: 'granted', period_end: null, note: 'First year' }, day), 'Pro, included. First year');
});
