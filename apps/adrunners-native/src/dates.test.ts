import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { addMonth, dayTime, longDate, monthDay, readDate, shortDate, today, weeks } from './dates.ts';

test('months, leap days and week rows', () => {
  assert.deepEqual(addMonth(2026, 12, 1), { y: 2027, m: 1 }); assert.deepEqual(addMonth(2026, 1, -1), { y: 2025, m: 12 });
  assert.equal(readDate('2027-02-29'), null); assert.ok(readDate('2028-02-29')); assert.equal(readDate('soon'), null);
  const w = weeks(2026, 12); assert.ok(w.every((r) => r.length === 7)); assert.equal(w.flat().filter(Boolean).length, 31); assert.equal(w[0]!.indexOf(1), 2); // December 1, 2026 is a Tuesday
});
test('a date in words, and today in Toronto', () => {
  assert.equal(shortDate('2026-12-24'), 'Dec 24, 2026'); assert.equal(shortDate('odd'), 'odd'); assert.equal(shortDate(null), '');
  assert.equal(today(new Date('2026-12-25T03:00:00Z')), '2026-12-24');
});
test('the same words on every phone, and the day it is in Toronto', () => {
  assert.equal(longDate('2026-12-15'), 'December 15, 2026'); assert.equal(longDate('2026-12-16T03:30:00Z'), 'December 15, 2026'); assert.equal(longDate(null), ''); assert.equal(longDate('odd'), '');
  assert.equal(monthDay('2026-12-16T03:30:00Z'), 'December 15'); assert.equal(monthDay('2026-12-15', true), 'Dec 15'); assert.equal(dayTime('2026-12-15T20:05:00Z'), 'December 15 at 3:05 p.m.');
});
test('no screen writes a date with the phone\'s own words', () => {
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(`${d}/${f.name}`) : /\.tsx?$/.test(f.name) && !f.name.endsWith('.test.ts') ? [`${d}/${f.name}`] : []));
  const bad = walk(new URL('.', import.meta.url).pathname.replace(/\/$/, '')).filter((f) => /toLocaleDateString|toLocaleTimeString|DateTimeFormat|new Date\([^)]*\)\.toLocaleString/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad, []);
});
