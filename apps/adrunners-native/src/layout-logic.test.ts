import test from 'node:test';
import assert from 'node:assert/strict';
import { foldHalf, liftFor, listWidth, pageSize, placeCards, samePlace, sightAt, wholeOnes } from './layout-logic.ts';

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
  const tops = (x: { at: Array<{ top: number; side: number }> } | null) => x!.at.map((p) => [p.side, p.top]);
  const t = placeCards([100, 40, 50, 50, 20, 30, 10], [false, false, false, false, true, false, false], 10)!;
  assert.deepEqual(tops(t), [[0, 0], [1, 0], [1, 50], [0, 110], [0, 170], [0, 200], [1, 200]]);
  assert.equal(t.height, 230);
  const none = placeCards([0, 100, 40, 0, 50], [false, false, false, false, false], 10)!; // a card that shows nothing leaves no hole
  assert.deepEqual(tops(none).filter((_, i) => i !== 0 && i !== 3), [[0, 0], [1, 0], [1, 50]]);
  // a long card leaves no empty column beside it, and one that grows later moves nothing to the other side
  assert.deepEqual(tops(placeCards([800, 90, 300], [false, false, false], 10)), [[0, 0], [1, 0], [1, 100]]);
  assert.deepEqual(tops(placeCards([800, 900, 300], [false, false, false], 10, [0, 1, 1])), [[0, 0], [1, 0], [1, 910]]);
  assert.deepEqual(wholeOnes([true, false, false, true], [false, true, false, false]), [true, false, true, true]);
  assert.equal(placeCards([10, undefined], [false, false], 10), null);
  assert.deepEqual(placeCards([], [], 10), { at: [], height: 0 });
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
test('the field somebody types in stands clear of the keyboard', () => {
  const free = { top: 82, bottom: 404 }; // an iPhone Duo open, wide, with the keyboard up
  assert.equal(liftFor({ y: 200, height: 48 }, free), 0); // in sight: nothing moves
  assert.equal(liftFor({ y: 428, height: 104 }, free), 140); // the box of Dec 26, wholly under the keyboard
  assert.equal(liftFor({ y: 356, height: 48 }, free), 12); // its edge on the keyboard
  assert.equal(liftFor({ y: 300, height: 600 }, free), 182); // taller than the free part: its label and first lines
});

test('an answer out of sight is scrolled to, one in sight stays put', () => {
  assert.equal(sightAt(40, 60, 900, 700), 28);
  assert.equal(sightAt(1700, 60, 900, 700), 1688);
  assert.equal(sightAt(1000, 60, 900, 700), null);
  assert.equal(sightAt(0, 60, 0, 700), null);
});
