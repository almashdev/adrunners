import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEEP, STRIP } from './kept.ts';

const kept = (p: string) => KEEP.some((k) => k.test(p));
test('the site and my own slots stay on the phone', () => {
  for (const p of ['/v/', '/v?in=1', '/v/pricing?in=1', '/me', '/account', '/updates', '/bookings', '/bookings/AR-1001']) assert.ok(kept(p), p);
});
test('files, private links, investors and staff do not', () => {
  assert.ok(STRIP.test('url'));
  for (const p of ['/meta', '/account/export', '/artwork/1/file', '/receipt/AR-1/file', '/my-request/x', '/pay/x', `/v/my-request/${'0a'.repeat(32)}`, '/investor/home', '/partner/routes/1/map', '/staff/me', '/staff/overview', '/results/x', '/terms', '/choices']) assert.ok(!kept(p), p);
});
