import test from 'node:test';
import assert from 'node:assert/strict';
import { tooOld, watchAnswers } from './gate.ts';

const say = (j: unknown) => async () => ({ status: 200, json: async () => j });
const post = (h: Record<string, string> = {}) => ({ method: 'POST', headers: h });
test('a refused session ends once, only the one that was sent', async () => {
  let ended = 0, held: string | null = 'a';
  const f = watchAnswers(say({ ok: false, code: 'auth', error: 'x' }), { held: async () => held, ended: () => { ended++; held = null; }, old: () => {} });
  await (await f('u', post())).json(); assert.equal(ended, 0, 'a call with no session, such as a wrong password, ends nothing');
  await (await f('u', post({ authorization: 'Bearer old' }))).json(); assert.equal(ended, 0);
  await (await f('u', post({ authorization: 'Bearer a' }))).json(); await (await f('u', post({ authorization: 'Bearer a' }))).json(); assert.equal(ended, 1);
  held = 'a'; await (await f('https://x/api/m/v1/auth/sign-in', post({ authorization: 'Bearer a' }))).json(); assert.equal(ended, 1, 'a wrong password while signed in');
});
test('an old build is told so, by an answer or by the smallest build in meta', async () => {
  let old = 0;
  const f = watchAnswers(say({ ok: false, code: 'update_app', error: 'x' }), { held: async () => null, ended: () => {}, old: () => { old++; } });
  await (await f('u', post())).json(); assert.equal(old, 1);
  assert.equal(tooOld(3, 2), true); assert.equal(tooOld(2, 2), false); assert.equal(tooOld(undefined, 1), false);
});
