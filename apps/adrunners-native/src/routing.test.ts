import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outside, resolveRoute } from './routing.ts';

const t = { '/': 'Home', '/areas': 'Areas', '/areas/[slug]': 'Area', '/advertise/[...slug]': 'Grid', '/staff/bookings': 'StaffList', '/staff/bookings/[id]': 'StaffBooking', '/old': 'none: redirect only to the home page', '/pay/[token]': 'Pay' };

test('static routes, one-segment params and catch-alls resolve with their params', () => {
  assert.deepEqual(resolveRoute('/', t), { screen: 'Home', pattern: '/', params: {} });
  assert.deepEqual(resolveRoute('/areas/', t), { screen: 'Areas', pattern: '/areas', params: {} });
  assert.deepEqual(resolveRoute('/areas/mississauga?x=1', t).params, { slug: 'mississauga' });
  assert.deepEqual(resolveRoute('/advertise/flyers/toronto/x', t).params, { slug: 'flyers/toronto/x' });
  assert.equal(resolveRoute('/staff/bookings/abc', t).screen, 'StaffBooking');
});
test('a catch-all needs at least one segment, and unknown or none: pages fall back to PageScreen', () => {
  assert.equal(resolveRoute('/advertise', t).screen, 'PageScreen');
  assert.equal(resolveRoute('/old', t).screen, 'PageScreen');
  assert.equal(resolveRoute('/nope/nothing', t).screen, 'PageScreen');
});
test('outside addresses leave the app, site paths stay', () => {
  assert.equal(outside('https://example.test/x'), 'https://example.test/x');
  assert.equal(outside('tel:+15555550100'), 'tel:+15555550100');
  assert.equal(outside('/pricing'), null);
});
