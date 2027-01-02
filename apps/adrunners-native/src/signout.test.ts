import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addEnding, flushEndings, readEndings, type EndingStore } from './signout.ts';

const box = (v: string | null = null): EndingStore & { v: string | null } => ({ v, async read() { return this.v; }, async write(x) { this.v = x; } });

test('a sign-out with no signal waits and is sent on the next start', async () => {
  const s = box();
  await addEnding(s, { kind: 'member', token: 'a' }); await addEnding(s, { kind: 'staff', token: 'b' });
  assert.equal(await flushEndings(s, async () => ({ ok: false, code: 'offline' })), 2);
  assert.equal(await flushEndings(s, async () => { throw new Error('no network'); }), 2);
  const sent: string[] = [];
  assert.equal(await flushEndings(s, async (e) => { sent.push(e.token); return e.token === 'a' ? { ok: true } : { ok: false, code: 'server' }; }), 1);
  assert.deepEqual(sent, ['a', 'b']);
  assert.equal(await flushEndings(s, async () => ({ ok: false, code: 'auth' })), 0); // the server no longer knows it
  assert.equal(s.v, null);
});
test('every kind of sign-in waits the same way', async () => {
  const s = box();
  for (const kind of ['member', 'staff', 'investor'] as const) await addEnding(s, { kind, token: kind });
  const sent: string[] = [];
  assert.equal(await flushEndings(s, async (e) => { sent.push(e.kind); return { ok: true }; }), 0);
  assert.deepEqual(sent, ['member', 'staff', 'investor']);
});
test('a sign-out added while the list is being sent is kept', async () => {
  const s = box(JSON.stringify([{ kind: 'member', token: 'a' }]));
  assert.equal(await flushEndings(s, async () => { await addEnding(s, { kind: 'member', token: 'c' }); return { ok: true }; }), 1);
  assert.deepEqual(readEndings(s.v), [{ kind: 'member', token: 'c' }]);
});
test('a damaged list is an empty one, and it never grows past ten', async () => {
  assert.deepEqual(readEndings('junk'), []); assert.deepEqual(readEndings('[1,null,{"token":5}]'), []);
  const s = box();
  for (let i = 0; i < 15; i++) await addEnding(s, { kind: 'member', token: String(i) });
  assert.equal(readEndings(s.v).length, 10);
});
