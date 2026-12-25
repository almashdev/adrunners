import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as site from '../../../../../src/features/routes/model.ts';
import { scatter as siteScatter } from '../../../../../src/features/routes/scatter.ts';
import { dueLine, EVENT, PROBLEM, ROUTE_WORD, scatter, SHOW, shown, type Show } from './ops/routes.ts';

test('route words, filters and dots are the site\'s', () => {
  assert.deepEqual(ROUTE_WORD, site.STAFF_WORD); assert.deepEqual(PROBLEM, site.PROBLEM); assert.deepEqual(EVENT, site.EVENT); assert.deepEqual(SHOW, site.SHOW);
  const p: Array<[number, number]> = [[43.59, -79.64], [43.6, -79.65], [43.595, -79.6]];
  assert.deepEqual(scatter(p), siteScatter(p)); assert.deepEqual(scatter([]), []);
  for (const status of Object.keys(ROUTE_WORD)) for (const late of [true, false]) for (const due of ['2026-12-20', '2026-12-24', '2026-12-28']) {
    const r = { status, late, due_from: due, due_to: due };
    for (const s of Object.keys(SHOW) as Show[]) assert.equal(shown(r, s, '2026-12-24'), site.shown(r as never, s, '2026-12-24'), `${status} ${s}`);
  }
  assert.equal(dueLine({ due_from: '2026-12-24', due_to: '2026-12-26' }), site.dueWords('2026-12-24', '2026-12-26'));
});
