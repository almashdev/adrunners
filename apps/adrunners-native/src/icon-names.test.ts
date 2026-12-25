import test from 'node:test';
import assert from 'node:assert/strict';
import { iconOf, pathIcon } from './icon-names.ts';

test('a glyph, a lucide name and an unknown glyph', () => {
  assert.equal(iconOf('🗺️'), 'map'); assert.equal(iconOf('truck'), 'truck'); assert.equal(iconOf('🦄'), null); assert.equal(iconOf(undefined), null);
});
test('a path takes its own icon, not one that only shares its first letters', () => {
  assert.equal(pathIcon('/staff/academy-setup'), 'wrench'); assert.equal(pathIcon('/staff/academy/intro'), 'graduation-cap'); assert.equal(pathIcon('/staff/bookings/1?x=1'), 'calendar-days');
  assert.equal(pathIcon('/staff/anything-new'), 'layout-grid'); assert.equal(pathIcon('/investors'), null); assert.equal(pathIcon('tel:+1'), 'phone');
});
