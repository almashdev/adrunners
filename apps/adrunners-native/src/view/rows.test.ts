import test from 'node:test';
import assert from 'node:assert/strict';
import { chunk, rowIndex, rowsOf, fitWidths, tableWidths } from './rows.ts';

const card = (id?: string) => ({ t: 'card', blocks: [], ...(id ? { id } : {}) });
test('cards in a row share one grid, anchors still find them, the breadcrumb goes', () => {
  const rows = rowsOf([{ t: 'rich', parts: [{ text: 'Home', to: '/' }, { text: ' / ' }, { text: 'FAQ' }] }, { t: 'h2', text: 'A' }, card(), card('b'), { t: 'p', text: 'x', id: 'x' }, card()]);
  assert.deepEqual(rows.map((r) => r.cards?.length ?? r.block?.t), ['h2', 2, 'p', 1]);
  assert.equal(rowIndex(rows, 'b'), 1); assert.equal(rowIndex(rows, 'x'), 2); assert.equal(rowIndex(rows, 'no'), -1);
  assert.equal(new Set(rows.map((r) => r.key)).size, rows.length);
});
test('odd data draws nothing instead of failing', () => { for (const x of [null, undefined, 'a', {}, [null, 3, {}]]) assert.deepEqual(rowsOf(x), []); });
test('grid rows and wide tables', () => { assert.deepEqual(chunk([1, 2, 3], 2), [[1, 2], [3]]); assert.deepEqual(tableWidths(['A', 'Name'], [['1000', 'x'.repeat(80)]]), [64, 210]); assert.deepEqual(tableWidths(['A'], []), [64]); });
test('a table gives way in its words, never in its amounts', () => {
  assert.deepEqual(fitWidths([210, 90, 90], [1, 2], 400), [210, 90, 90]);
  assert.deepEqual(fitWidths([210, 90, 90], [1, 2], 340), [160, 90, 90]);
  assert.equal(fitWidths([210, 90, 90], [1, 2], 280), null);
});
