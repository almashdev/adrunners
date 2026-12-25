import test from 'node:test';
import assert from 'node:assert/strict';
import { gained, tabOf } from './shell-logic.ts';

const site = { id: 'site', role: 'public', tabs: [{ id: 'home' }, { id: 'menu' }] }, mine = { id: 'advertiser', role: 'advertiser', tabs: [{ id: 'slots' }] };
test('a portal opens on the tab it was left on, or its first', () => { assert.equal(tabOf(site, 'menu')?.id, 'menu'); assert.equal(tabOf(site, 'gone')?.id, 'home'); assert.equal(tabOf({ ...site, tabs: [] }, 'x'), undefined); });
test('signing in opens the new portal, signing out opens none', () => { assert.equal(gained(['public'], ['public', 'advertiser'], [site, mine]), 'advertiser'); assert.equal(gained(['public', 'advertiser'], ['public'], [site, mine]), null); });
