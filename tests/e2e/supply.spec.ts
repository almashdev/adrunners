import { randomBytes } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { alertOf, axe, shape, sql, staffSignIn, test, unique } from './helpers';

// 0197 to 0199 (almash REQ-150): a call before the first email or quote, the documents of a distributor, and the outreach list.
const fine = async (page: Page, what: string) => { await shape(page, what); await axe(page, what); };
const PDF = (n: string) => ({ name: 'insurance.pdf', mimeType: 'application/pdf', buffer: Buffer.from(`%PDF-1.4\n% ${n}\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n`) });
const inDays = (n: number) => sql(`select app.today() + ${n}`);

test('a distributor sends a document, Operations send it back, then approve the next one', async ({ page }, info) => {
  test.setTimeout(150_000);
  const who = unique('docs'), email = `${who}@example.test`, key = randomBytes(32).toString('hex');
  const id = sql(`insert into app.distributor (name, email, rate_per_1000_cents) values ('Robin ${who}', '${email}', 7000) returning id`);
  sql(`update app.distributor set link_hash = encode(sha256('${key}'), 'hex') where id = '${id}'`);
  const mine = page.getByTestId('my-documents'), form = page.getByTestId('document-form');
  await page.goto(`/my-statement/${key}#documents`);
  await form.getByLabel('Which document').selectOption({ label: 'Insurance' });
  await form.getByLabel('The day it ends').fill(inDays(200));
  await form.getByLabel(/^The file/).setInputFiles({ name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('<html>no</html>') });
  await form.getByRole('button', { name: 'Send the document' }).click();
  await expect(alertOf(page)).toContainText('That file type is not accepted');
  await form.getByLabel(/^The file/).setInputFiles(PDF(who));
  await form.getByRole('button', { name: 'Send the document' }).click();
  await expect(mine).toContainText('We are checking it');
  await expect(form.getByRole('status')).toContainText('Sent.');
  await fine(page, 'my documents');
  await page.screenshot({ path: info.outputPath('my-documents.png'), fullPage: true });
  const own = (await mine.getByRole('link').getAttribute('href'))!;
  expect((await page.request.get(own)).headers()['content-type']).toBe('application/pdf');
  expect((await page.request.get(own.replace(key, 'b'.repeat(64)))).status()).toBe(404);

  await staffSignIn(page, 'operations');
  const doc = sql(`select id from app.distributor_doc where distributor_id = '${id}'`), url = sql(`select url from app.todo where kind = 'distributor_document' and subject_id = '${doc}'`);
  await page.goto(url);
  const row = page.locator(`#doc-${doc}`);
  await expect(row).toBeInViewport();
  expect((await page.request.get(`/api/distributor-document/${doc}`)).status()).toBe(200);
  await fine(page, 'documents of a distributor');
  await row.screenshot({ path: info.outputPath('staff-document.png') });
  await row.getByLabel('What is missing (they read it)').fill('The end date is cut off.');
  await row.getByRole('button', { name: 'Send it back' }).click();
  await expect(row).toContainText('Sent back');
  await expect(row).toContainText('Opened 1 time by our team');
  await expect.poll(() => sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'distributor_document_returned'`)).toBe('1');
  // the email carries a link that opens their page at the documents
  const mail = /\/my-statement\/[0-9a-f]{64}#documents/.exec(sql(`select html from app.notification_outbox where to_address = '${email}' and code = 'distributor_document_returned'`))![0];
  await page.goto(mail);
  await expect(mine).toContainText('Send it again: The end date is cut off.');
  await form.getByLabel('The day it ends').fill(inDays(210));
  await form.getByLabel(/^The file/).setInputFiles(PDF(`${who} 2`));
  await form.getByRole('button', { name: 'Send the document' }).click();
  await expect(mine).toContainText('We are checking it');
  await page.goto(`/staff/distributors/${id}`);
  await page.getByTestId('distributor-documents').getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByTestId('distributor-documents')).toContainText('Approved, good until');
  await page.getByText(/^Documents we ask for/).click();
  await expect(page.getByLabel('A new document')).toBeVisible();
  await page.screenshot({ path: info.outputPath('distributor.png'), fullPage: true });
  // Finance pays them and does not read their documents
  await page.context().clearCookies();
  await staffSignIn(page, 'finance');
  await page.goto(`/staff/distributors/${id}`);
  await expect(page.getByTestId('distributor-documents')).toHaveCount(0);
  expect((await page.request.get(`/api/distributor-document/${doc}`)).status()).toBe(404);
});

test('the outreach list: Operations add, an Admin approves and switches sending on', async ({ page }, info) => {
  test.setTimeout(120_000);
  const tag = unique('reach'), list = page.getByTestId('outreach-rows');
  sql(`update app.setting set value = 'false' where key = 'recruit_mail_on'`);
  await staffSignIn(page, 'operations');
  await page.goto('/staff/outreach');
  await expect(page.getByTestId('outreach-sending')).toContainText('Sending is off');
  await page.getByLabel('One on each line, or paste a list').fill(`Ann ${tag}, ann-${tag}@example.test, Oakville\nFast ${tag}, +1 555 555 ${String(Date.now()).slice(-4)}`);
  await page.getByLabel('Where the address is published').fill('The contact page of their website');
  await page.getByLabel(/^They publish it for business contact/).check();
  await page.getByRole('button', { name: 'Add to the list' }).click();
  const ann = list.locator('li').filter({ hasText: `Ann ${tag}` }), fast = list.locator('li').filter({ hasText: `Fast ${tag}` });
  await expect(ann).toContainText('waits for an Admin to approve it');
  await expect(ann.getByRole('button', { name: 'Approve this message' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Switch sending/ })).toHaveCount(0);
  await fast.getByRole('button', { name: 'I called them' }).click();
  await expect(fast).toHaveCount(0);
  await page.context().clearCookies();
  await staffSignIn(page, 'admin');
  await page.goto(`/staff/outreach?id=${sql(`select id from app.recruit_prospect where email = 'ann-${tag}@example.test'`)}`);
  await expect(ann.getByLabel('Message')).toHaveValue(new RegExp(`^Hello Ann ${tag},`));
  await fine(page, 'outreach');
  await page.screenshot({ path: info.outputPath('outreach.png'), fullPage: true });
  await ann.getByLabel('Subject').fill('Paid routes in Oakville');
  await ann.getByRole('button', { name: 'Approve this message' }).click();
  await expect(ann).toContainText('It waits until an Admin switches sending on.');
  await page.getByRole('button', { name: 'Switch sending on' }).click();
  await expect(page.getByRole('button', { name: 'Switch sending off' })).toBeVisible();
  expect(sql(`select value from app.setting where key = 'recruit_mail_on'`)).toBe('true');
  // an on/off button answers every press: off, on, off, each as soon as the last one is in, and a double press counts once
  for (const [w, next, kept] of [['off', 'on', 'false'], ['on', 'off', 'true'], ['off', 'on', 'false']] as const) {
    await page.getByRole('button', { name: `Switch sending ${w}` }).click();
    await expect(page.getByRole('button', { name: `Switch sending ${next}` })).toBeVisible();
    expect(sql(`select value from app.setting where key = 'recruit_mail_on'`)).toBe(kept);
  }
  await page.getByRole('button', { name: 'Switch sending on' }).dblclick();
  await expect(page.getByRole('button', { name: 'Switch sending off' })).toBeEnabled();
  expect(sql(`select value from app.setting where key = 'recruit_mail_on'`)).toBe('true');
  await page.getByRole('button', { name: 'Switch sending off' }).click();
  await expect.poll(() => sql(`select value from app.setting where key = 'recruit_mail_on'`)).toBe('false');
  await expect(page.getByTestId('outreach-sending')).toContainText('Sending is off');
  await ann.getByRole('button', { name: 'Do not contact' }).click();
  await expect(ann.getByRole('button')).toHaveCount(0);   // that is the end: nothing can be set or sent any more
  expect(sql(`select count(*) from app.email_suppression where address = 'ann-${tag}@example.test'`)).toBe('1');
});

test('a lead with a phone number is called before the first email', async ({ page }, info) => {
  test.setTimeout(120_000);
  const tag = unique('call'), id = sql(`insert into app.lead (kind, name, email, phone, source, status) values ('contact', 'Cal ${tag}', '${tag}@example.test', '+1 555 555 0177', 'contact', 'new') returning id`);
  await staffSignIn(page, 'sales');
  await page.goto(`/staff/leads?id=${id}`);
  const row = page.locator(`#lead-${id}`), gate = row.getByTestId('call-first');
  await expect(gate).toBeVisible();
  await row.screenshot({ path: info.outputPath('call-first.png') });
  await fine(page, 'a lead to call first');
  await gate.getByRole('button', { name: 'Take it' }).click();
  await expect(gate.getByRole('button', { name: 'They asked us not to call' })).toBeVisible();
  await row.screenshot({ path: info.outputPath('call-first-mine.png') });
  await gate.getByRole('button', { name: 'They asked us not to call' }).click();
  await expect(gate).toHaveCount(0);
});
