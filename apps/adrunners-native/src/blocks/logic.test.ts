import test from 'node:test';
import assert from 'node:assert/strict';
import { isHere, LOGO, splitHref, STREET, WORDMARK } from './logic.ts';

test('splitHref', () => {
  assert.deepEqual(splitHref('/#areas'), { path: '/', id: 'areas' });
  assert.deepEqual(splitHref('#how-it-works'), { path: '', id: 'how-it-works' });
  assert.deepEqual(splitHref('/pricing'), { path: '/pricing', id: '' });
});
test('isHere only for a section on the open page', () => {
  assert.equal(isHere('#areas', '/'), true);
  assert.equal(isHere('/#areas', '/'), true);
  assert.equal(isHere('/#areas', '/pricing'), false);
  assert.equal(isHere('/pricing', '/'), false);
});
test('street keyframes line up', () => {
  for (const k of ['dropY', 'turn', 'fade'] as const) assert.equal(STREET[k].length, STREET.input.length);
  assert.equal(STREET.input[0], 0); assert.equal(STREET.input.at(-1), 1);
});
test('wordmark spells the brand', () => { assert.equal(WORDMARK.map((l) => l[0]).join(''), 'AdRunners'); assert.ok(LOGO.stepMs > 0); });
