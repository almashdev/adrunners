import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missingLead } from './screens/seo/lead.ts';

test('the place-lead form says what is still needed, as the website does', () => {
  assert.equal(missingLead('', ''), 'Still needed: your name, a valid email address.');
  assert.equal(missingLead('Ana Test', 'ana'), 'Still needed: a valid email address.');
  assert.equal(missingLead('Ana Test', 'ana@example.test'), null);
});
