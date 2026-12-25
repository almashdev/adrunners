import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { quickItems } from '@almash/kit/native-app/glance';
import { QUICK } from './quick.ts';
import { resolveRoute } from './routing.ts';

const parity = JSON.parse(readFileSync(new URL('../parity.json', import.meta.url).pathname, 'utf8')) as Record<string, string>;
test('every quick action opens a page of the app, at most four a role', () => {
  for (const [role, list] of QUICK) {
    assert.ok(list.length > 0 && list.length <= 4, role);
    for (const q of list) assert.ok(resolveRoute(q.path, parity).pattern, `${role}: ${q.path}`);
  }
});
test('a person with more than one sign-in gets the list of the first role, a visitor the public one', () => {
  assert.equal(quickItems(QUICK, ['public', 'advertiser', 'distributor'], 'ios')[0]!.params.path, '/my-routes');
  assert.equal(quickItems(QUICK, ['public', 'finance'], 'ios')[0]!.id, 'approvals');
  assert.equal(quickItems(QUICK, ['public'], 'android')[3]!.id, 'contact');
});
