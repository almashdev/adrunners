import test from 'node:test';
import assert from 'node:assert/strict';
import { LOGO, pickRun, requestPath, STREET, WORDMARK } from './logic.ts';

test('street keyframes line up', () => {
  for (const k of ['dropY', 'turn', 'fade'] as const) assert.equal(STREET[k].length, STREET.input.length);
  assert.equal(STREET.input[0], 0); assert.equal(STREET.input.at(-1), 1);
});
test('wordmark spells the brand', () => { assert.equal(WORDMARK.map((l) => l[0]).join(''), 'AdRunners'); assert.ok(LOGO.stepMs > 0); });

test('quick start skips a full run and a taken industry, and carries the choices', () => {
  const run = (id: string, open: number, taken: string[]) => ({ id, day: id, open, capacity: 8, taken });
  const a = { slug: 'x', name: 'X', price: 1, runs: [run('r1', 0, []), run('r2', 3, ['dental']), run('r3', 8, [])] };
  assert.equal(pickRun(a, '')?.id, 'r2'); assert.equal(pickRun(a, 'dental')?.id, 'r3'); assert.equal(pickRun({ ...a, runs: [] }, ''), undefined);
  assert.equal(requestPath('x', 'r3', 'dental', 2500), '/request?area=x&run=r3&industry=dental&qty=2500'); assert.equal(requestPath('x', undefined, '', 2500), '/request?area=x&qty=2500');
});
