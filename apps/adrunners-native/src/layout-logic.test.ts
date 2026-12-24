import test from 'node:test';
import assert from 'node:assert/strict';
import { foldHalf, listWidth, pageSize, samePlace, tighten, wholeOnes } from './layout-logic.ts';

test('the page size follows the room a screen really has', () => {
  assert.deepEqual(pageSize(466, 382), { cls: 'compact', columns: 1, max: undefined }); // iPhone Duo closed
  assert.deepEqual(pageSize(669, 669), { cls: 'medium', columns: 1, max: 760 }); // open, tall
  assert.deepEqual(pageSize(951, 771), { cls: 'medium', columns: 2, max: 760 }); // open, wide, beside the side bar
  assert.equal(pageSize(469, 469).columns, 1); // beside another app
  assert.equal(pageSize(1376, 1144).cls, 'expanded'); // iPad 13 on its side
  assert.ok(listWidth(771) >= 300 && 771 - listWidth(771) >= 400);
});
test('two columns close their gaps and a heading starts new ones', () => {
  // cards of 100 and 40, then 50 and 50, a heading of 20, then 30 and 10
  const t = tighten([100, 40, 50, 50, 20, 30, 10], [false, false, false, false, true, false, false], 10)!;
  assert.deepEqual(t.up, [0, 0, 0, -60, 0, 0, 0]);
  assert.equal(t.height, 160 + 10 + 20 + 10 + 30);
  const odd = tighten([100, 40, 50], [false, false, false], 10)!;
  assert.deepEqual(odd, { up: [0, 0, 0], height: 160 });
  const long = tighten([10, 200, 30, 5, 20], [false, false, false, false, true], 10)!;
  assert.deepEqual(long.up, [0, 0, -190, 0, -25]);
  assert.equal(tighten([10, undefined], [false, false], 10), null);
  assert.deepEqual(tighten([], [], 10), { up: [], height: 0 });
});
test('a card alone between headings takes the whole width', () => {
  assert.deepEqual(wholeOnes([true, false, true, false, false]), [true, true, true, false, false]);
  assert.deepEqual(wholeOnes([false]), [true]);
});
test('folding keeps the place on the page', () => {
  assert.equal(samePlace({ y: 0, content: 2000, view: 600 }, { content: 3000, view: 700 }), 0);
  assert.equal(samePlace({ y: 1000, content: 2000, view: 600 }, { content: 3000, view: 700 }), 1500);
  assert.equal(samePlace({ y: 1400, content: 2000, view: 600 }, { content: 3000, view: 700 }), 2300); // the end stays the end
  assert.equal(samePlace({ y: 1000, content: 2000, view: 600 }, { content: 500, view: 700 }), 0);
});
test('a pop-up goes to one half only while the phone is half open and the app fills it', () => {
  const s = { width: 669, height: 951 };
  assert.equal(foldHalf(true, { width: 951, height: 669 }, s), 'right');
  assert.equal(foldHalf(true, { width: 669, height: 951 }, s), 'bottom');
  assert.equal(foldHalf(true, { width: 469, height: 669 }, s), null);
  assert.equal(foldHalf(false, { width: 951, height: 669 }, s), null);
});
