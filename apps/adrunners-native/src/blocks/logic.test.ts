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

import { mapRegion } from './logic.ts';
test('the map region fits the width asked for, wider in longitude as the latitude goes north', () => {
  const r = mapRegion({ lat: 43.6, lng: -79.6 }, 20);
  assert.ok(Math.abs(r.latitudeDelta - 20 / 111) < 1e-9);
  assert.ok(r.longitudeDelta > r.latitudeDelta);
  assert.equal(mapRegion({ lat: 0, lng: 0 }, 0).latitudeDelta, 2 / 111);
});
