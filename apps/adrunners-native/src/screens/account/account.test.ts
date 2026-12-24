import test from 'node:test';
import assert from 'node:assert/strict';
import { accountApi } from './api.ts';
import { artworkProblem, queryOf, requestMissing, safeNext, signUpMissing } from './util.ts';

const calls: Array<[string, string, unknown]> = [];
const client = { get: async (p: string) => { calls.push(['GET', p, undefined]); return { ok: true as const, data: {} as never }; }, post: async (p: string, b: unknown) => { calls.push(['POST', p, b]); return { ok: true as const, data: {} as never }; } };

test('the api builds the routes the server lists', async () => {
  const a = accountApi(client as never);
  await a.myRequest('a'.repeat(64)); await a.promo('b'.repeat(64), 'SAVE10', false); await a.payView('Zz_-' + 'x'.repeat(20)); await a.signUp('Ada', 'ada@example.test', 'longenough1'); await a.unsubscribe('e', 's');
  assert.deepEqual(calls.map((c) => `${c[0]} ${c[1].replace(/[a-z]{64}/, ':token')}`), ['GET /my-request/:token', 'POST /my-request/:token/promo', 'GET /pay/Zz_-xxxxxxxxxxxxxxxxxxxx', 'POST /auth/sign-up', 'POST /unsubscribe']);
  assert.equal((calls[3]![2] as { website: string }).website, '');
});
test('a token with a slash cannot change the route', async () => {
  calls.length = 0; await accountApi(client as never).review('../me');
  assert.equal(calls[0]![1], '/review/..%2Fme');
});
test('queryOf reads a link query and drops broken pieces', () => {
  assert.deepEqual(queryOf('/auth/confirm?t=abc_-&k=signup&next=%2Faccount#x'), { t: 'abc_-', k: 'signup', next: '/account' });
  assert.deepEqual(queryOf('/x?a=%E0%A4%A&b=1'), { b: '1' });
  assert.deepEqual(queryOf('/x'), {});
});
test('safeNext keeps to site paths', () => {
  assert.equal(safeNext('/account/notifications'), '/account/notifications');
  assert.equal(safeNext('//evil.test'), '/account');
  assert.equal(safeNext('https://evil.test'), '/account');
  assert.equal(safeNext('/a/../b'), '/account');
  assert.equal(safeNext(undefined, '/request'), '/request');
});
test('sign-up and request lists use the website words', () => {
  assert.deepEqual(signUpMissing({ name: '', email: 'x', password: 'short' }), ['your name', 'a valid email address', 'a password of at least 10 characters']);
  assert.deepEqual(signUpMissing({ name: 'Ada', email: 'ada@example.test', password: 'longenough1' }), []);
  const base = { area: 'a', hasRuns: true, run: 'r', runFull: false, industry: 'x', taken: false, qty: 2500, qtyMin: 500, qtyMax: 25000, name: 'A', business: 'B', email: 'a@example.test' };
  assert.deepEqual(requestMissing(base), []);
  assert.deepEqual(requestMissing({ ...base, run: '', industry: '', qty: 100, email: '' }), ['Pick a run date', 'Pick your industry', 'Quantity between 500 and 25,000', 'A valid email address']);
});
test('artwork checks match the website', () => {
  assert.equal(artworkProblem('image/png', 1000, 25), null);
  assert.match(artworkProblem('image/svg+xml', 10, 25)!, /not accepted/);
  assert.match(artworkProblem('application/pdf', 26 * 1024 * 1024, 25)!, /larger than 25 MB/);
});

import { setReset, takeReset } from './reset.ts';
test('the new password key works once and for 15 minutes', () => {
  setReset('k'.repeat(30), 1000);
  assert.equal(takeReset(1000 + 14 * 60_000), 'k'.repeat(30));
  assert.equal(takeReset(1000 + 14 * 60_000), null);
  setReset('k'.repeat(30), 1000);
  assert.equal(takeReset(1000 + 16 * 60_000), null);
});

import { readReturn, startUrl } from '@almash/kit/native-app/signin';
import { ALMASH_WORDS, almashWords } from './almash-words.ts';
test('the Almash login goes to its own start page and comes back by its own link', async () => {
  const site = 'https://adrunners.example.test', code = 'c'.repeat(43);
  assert.equal(startUrl(site, 'x-y_z', '/account/almash/start'), `${site}/account/almash/start?app=1&challenge=x-y_z`);
  assert.deepEqual(readReturn(`${site}/app/account-callback?code=${code}`, site, '/app/account-callback'), { code });
  assert.equal(readReturn(`${site}/app/staff-callback?code=${code}`, site, '/app/account-callback'), null);
  calls.length = 0; await accountApi(client as never).almash(code, 'v'.repeat(43), 'ios', 'Phone');
  assert.deepEqual(calls[0], ['POST', '/auth/almash', { code, verifier: 'v'.repeat(43), platform: 'ios', device: 'Phone' }]);
});
test('every refusal has plain words, and an unknown one says to try again', () => {
  assert.equal(almashWords('closed'), ALMASH_WORDS.closed);
  assert.equal(almashWords('token'), ALMASH_WORDS.expired);
  assert.equal(almashWords('constructor'), ALMASH_WORDS.expired);
});
