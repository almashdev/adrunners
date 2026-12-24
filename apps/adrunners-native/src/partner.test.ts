import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPartnerApi } from './screens/partner/api.ts';
import { bankErrors, limitSections, pdfName, readPasted, SIGN_IN } from './screens/partner/logic.ts';

const T43 = 'B'.repeat(43), T64 = 'c'.repeat(64);

test('a pasted link or token is told apart', () => {
  assert.deepEqual(readPasted(` https://example.test/investor/in/${T43} `), { kind: 'investor', link: T43 });
  assert.deepEqual(readPasted(`https://example.test/my-partner/${T64}`), { kind: 'partner', token: T64 });
  assert.deepEqual(readPasted(`https://example.test/my-statement/${T64}?bank=saved`), { kind: 'partner', token: T64 });
  assert.deepEqual(readPasted(`https://example.test/print-job/${T64}`), { kind: 'partner', token: T64 });
  assert.deepEqual(readPasted(`https://example.test/my-routes/${T64}`), { kind: 'partner', token: T64 });
  assert.deepEqual(readPasted(T64), { kind: 'partner', token: T64 });
  assert.deepEqual(readPasted(T43), { kind: 'investor', link: T43 });
  assert.equal(readPasted('hello'), null);
  assert.equal(readPasted(`https://example.test/investor/in/${T43}x`), null);
});

test('the dashboard shows the first documents across sections and drops an empty section', () => {
  const s = [{ key: 'a', label: 'A', items: [{ id: '1' }, { id: '2' }, { id: '3' }] }, { key: 'b', label: 'B', items: [{ id: '4' }, { id: '5' }] }, { key: 'c', label: 'C', items: [{ id: '6' }] }];
  const out = limitSections(s, 4);
  assert.deepEqual(out.map((x) => x.items.length), [3, 1]);
  assert.deepEqual(limitSections(s, 0), []);
});

test('bank hints use the database words', () => {
  assert.deepEqual(bankErrors({ holder: 'Sam Test', institution_no: '004', transit_no: '12345', account_no: '1234 5678' }), {});
  const e = bankErrors({ holder: '', institution_no: '04', transit_no: '1234', account_no: '123' });
  assert.equal(e.holder, 'Type the name on the bank account.');
  assert.equal(e.institution_no, 'The institution number is 3 digits.');
  assert.equal(e.transit_no, 'The transit number is 5 digits.');
  assert.equal(e.account_no, 'Type the account number (7 to 12 digits).');
});

test('a PDF is saved under a safe name', () => {
  assert.equal(pdfName('Business-plan-v2.pdf'), 'Business-plan-v2.pdf');
  assert.equal(pdfName('../../etc/passwd'), 'etc-passwd.pdf');
  assert.equal(pdfName(null), 'document.pdf');
});

test('the sign-in words are the website\'s (kit investor ui)', () => {
  const kit = readFileSync(new URL('../node_modules/@almash/kit/src/investor/ui.tsx', import.meta.url).pathname, 'utf8').replace(/&apos;/g, "'");
  for (const w of [SIGN_IN.sent, SIGN_IN.out, SIGN_IN.linkBad, SIGN_IN.emailBad, SIGN_IN.send, SIGN_IN.note, SIGN_IN.email]) assert.ok(kit.includes(w), w);
  assert.ok(kit.includes('investor portal'));
  assert.equal(SIGN_IN.title('AdRunners'), 'AdRunners investor portal');
});

test('the api sends the investor token as bearer and a partner link in the body, never in the address', async () => {
  const seen: Array<{ url: string; auth?: string; body?: string }> = [];
  const f = async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => { seen.push({ url, auth: init.headers.authorization, body: init.body }); return { status: 200, json: async () => ({ ok: true, data: {} }) }; };
  const api = createPartnerApi('https://example.test/api/m/v1', 3, 'x-test-build', async () => 'INVESTOR', f);
  await api.investorHome();
  await api.openDocument('doc-1');
  await api.referral(T64);
  await api.saveBank(T64, { holder: 'Sam Test', institution_no: '004', transit_no: '12345', account_no: '1234567' });
  await api.investorLink('ada@example.test');
  assert.deepEqual(seen.map((s) => s.url), ['https://example.test/api/m/v1/investor/home', 'https://example.test/api/m/v1/investor/open', 'https://example.test/api/m/v1/partner/referral', 'https://example.test/api/m/v1/partner/distributor/bank', 'https://example.test/api/m/v1/investor/link']);
  assert.equal(seen[0]!.auth, 'Bearer INVESTOR');
  assert.equal(seen[2]!.auth, undefined);
  assert.ok(seen[2]!.body!.includes(T64) && !seen[2]!.url.includes(T64));
  assert.equal(seen[4]!.auth, undefined);
});
