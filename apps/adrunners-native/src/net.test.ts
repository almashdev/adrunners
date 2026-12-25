import test from 'node:test';
import assert from 'node:assert/strict';
import { isOffline, onBack, setOffline, steadyFetch } from './net.ts';

const yes = { status: 200, json: async () => ({ ok: true }) };
test('a read is tried twice, a write once, and the app knows when it is offline and back', async () => {
  let n = 0, up = false, back = 0;
  const stop = onBack(() => { back++; });
  const f = steadyFetch(async () => { n++; if (!up) throw new Error('down'); return yes; }, { pause: 1 });
  await assert.rejects(f('x', { method: 'POST', headers: {} })); assert.equal(n, 1); assert.equal(isOffline(), true);
  await assert.rejects(f('x', { method: 'GET', headers: {} })); assert.equal(n, 3);
  up = true;
  await f('x', { method: 'GET', headers: {} }); assert.equal(isOffline(), false); assert.equal(back, 1);
  stop();
});
test('a request that hangs ends at the time limit', async () => {
  const f = steadyFetch((_u, init) => new Promise((_r, no) => { init.signal!.addEventListener('abort', () => no(new Error('aborted'))); }), { timeout: 10, pause: 1 });
  await assert.rejects(f('x', { method: 'POST', headers: {} })); setOffline(false);
});
