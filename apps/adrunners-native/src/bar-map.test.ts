import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { layBar, planFor, unnamed } from '@almash/kit/native-app/bar-map';
import { BAR_MAP, barLinks } from './bar-map.ts';

const pages = Object.keys(JSON.parse(String(readFileSync(new URL('../parity.json', import.meta.url).pathname))) as Record<string, string>);
test('every page of staff and every page behind a private link has buttons chosen for it', () => {
  const own = pages.filter((p) => /^\/(staff|account|investor|my-|pay|auth|print-job|sign-in|sign-up|notifications|waitlist|call|review(?!s)|unsubscribe|reset)/.test(p));
  assert.ok(own.length > 60);
  assert.deepEqual(unnamed(BAR_MAP, own), []);
});
test('staff see Alerts in sight, and nobody else is offered a staff page', () => {
  assert.deepEqual(layBar(planFor(BAR_MAP, { path: '/staff/runs/1' }), () => true, false), { lead: [], main: ['alerts'], more: ['todos', 'start', 'help'] });
  assert.deepEqual(barLinks('/staff/runs', ['public', 'ops']), { alerts: '/staff/alerts', todos: '/staff/todos', account: null, help: '/staff/guide' });
  assert.deepEqual(barLinks('/staff', ['public']), { alerts: null, todos: null, account: null, help: '/contact' });
  assert.equal(barLinks('/staff/alerts?x=1', ['admin']).alerts, null, 'a page never offers itself');
  assert.deepEqual(barLinks('/pricing', ['public', 'advertiser']).account, '/account');
});
