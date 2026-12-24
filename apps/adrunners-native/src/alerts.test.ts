import test from 'node:test';
import assert from 'node:assert/strict';
import { alertPath } from './alerts.ts';

const S = 'https://adrunners.ca';
test('an alert opens a page of ours and nothing else', () => {
  assert.equal(alertPath({ url: '/my-request/abc', tag: 'n-1' }, S)?.path, '/my-request/abc'); assert.equal(alertPath({ url: 'https://adrunners.ca/account' }, S)?.path, '/account');
  for (const url of ['https://evil.example.test/x', '//evil.example.test', 'javascript:alert(1)', 4, null, undefined, '/\\evil', 'https://adrunners.ca.evil.example.test/x']) assert.equal(alertPath({ url }, S), null);
  assert.equal(alertPath(null, S), null);
});
