import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onTab, setTabs, takeTab, wantTab } from './tabs.ts';

test('a page that is a tab switches to it, once; any other page does not', () => {
  setTabs(['/', '/pricing']);
  assert.equal(wantTab('/pricing?area=oakville'), false);
  assert.equal(wantTab('/faq'), false);
  assert.equal(takeTab(), null);
  // asked for before the tabs are drawn: it waits
  assert.equal(wantTab('/pricing'), true);
  assert.equal(takeTab(), '/pricing');
  assert.equal(takeTab(), null);
  let told = 0;
  const off = onTab(() => { told++; });
  wantTab('/'); off(); wantTab('/');
  assert.equal(told, 1);
});
