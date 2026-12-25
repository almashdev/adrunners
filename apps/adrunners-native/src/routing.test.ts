import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isList, outside, recordOf, resolveRoute, statePath, type Table } from './routing.ts';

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

const json = (f: string) => JSON.parse(String(readFileSync(new URL(f, import.meta.url).pathname)));
test('every link the app claims opens its page, with its token kept', () => {
  const site = { ...json('../parity.json'), '/investor/in/[token]': 'InvestorLink' } as Record<string, string>;
  // /app is the staff sign-in's return, /area-map is a picture of an area page
  const none = ['app', 'area-map'];
  for (const p of json('../brand.json').linkPrefixes as string[]) {
    if (none.includes(p)) continue;
    const route = Object.keys(site).find((k) => k === `/${p}` || k.startsWith(`/${p}/`));
    assert.ok(route, `/${p} has no screen`);
    const link = route!.replace(/\[\[?(\.\.\.)?\w+\]\]?/g, 'abc123');
    assert.notEqual(resolveRoute(statePath(`${link}?x=1`)!, site).pattern, '', link);
  }
  assert.deepEqual(resolveRoute(statePath('/investor/in/tok_1-2')!, site).params, { token: 'tok_1-2' });
  assert.equal(statePath('/app/staff-callback?code=x'), null);
  assert.equal(statePath('/app/account-callback?error=closed'), null);
  assert.equal(statePath('/'), null);
});
test('a staff list keeps its own records beside it, and nothing else', () => {
  const T: Table = { '/staff': 'A', '/staff/bookings': 'B', '/staff/bookings/[id]': 'C', '/staff/leads': 'D', '/staff/print': 'E', '/staff/print/[id]': 'F', '/staff/print/partners': 'G', '/areas': 'PageScreen', '/areas/[slug]': 'PageScreen', '/staff/todos': 'H' };
  assert.deepEqual(['/staff', '/staff/bookings', '/staff/bookings?status=booked', '/staff/bookings/1', '/staff/leads', '/staff/leads?id=1', '/staff/todos', '/areas'].map((p) => isList(p, T)), [false, true, true, false, true, false, false, false]);
  assert.equal(recordOf('/staff/bookings', '/staff/bookings/1', T), true);
  assert.equal(recordOf('/staff/leads', '/staff/leads?id=1', T), true);
  assert.equal(recordOf('/staff/print', '/staff/print/partners', T), false);
  assert.equal(recordOf('/staff/bookings', '/staff/bookings?status=booked', T), false);
});
