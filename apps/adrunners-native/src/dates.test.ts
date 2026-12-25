import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonth, readDate, shortDate, today, weeks } from './dates.ts';

test('months, leap days and week rows', () => {
  assert.deepEqual(addMonth(2026, 12, 1), { y: 2027, m: 1 }); assert.deepEqual(addMonth(2026, 1, -1), { y: 2025, m: 12 });
  assert.equal(readDate('2027-02-29'), null); assert.ok(readDate('2028-02-29')); assert.equal(readDate('soon'), null);
  const w = weeks(2026, 12); assert.ok(w.every((r) => r.length === 7)); assert.equal(w.flat().filter(Boolean).length, 31); assert.equal(w[0]!.indexOf(1), 2); // December 1, 2026 is a Tuesday
});
test('a date in words, and today in Toronto', () => {
  assert.equal(shortDate('2026-12-24'), 'Dec 24, 2026'); assert.equal(shortDate('odd'), 'odd'); assert.equal(shortDate(null), '');
  assert.equal(today(new Date('2026-12-25T03:00:00Z')), '2026-12-24');
});
