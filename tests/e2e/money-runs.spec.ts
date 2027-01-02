import { randomBytes } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { whitePng } from '../fixtures/png';
import { axe, shape, sql, staffSignIn, test, unique } from './helpers';

// 0202 to 0205 (almash REQ-150): monthly statements, the payout run, expenses with a receipt, and the margin.
const fine = async (page: Page, what: string) => { await shape(page, what); await axe(page, what); };

test('a statement is approved and read by the distributor; the payout run is approved once', async ({ page }, info) => {
  test.setTimeout(180_000);
  const who = unique('pay'), email = `${who}@example.test`;
  const id = sql(`insert into app.distributor (name, email, rate_per_1000_cents) values ('Morgan ${who}', '${email}', 8500) returning id`);
  sql(`insert into app.distributor_drop (distributor_id, drop_on, doors, rate_per_1000_cents, proof, status, confirmed_at) values ('${id}', (date_trunc('month', app.today()) - interval '10 days')::date, 2000, 8500, 'Photos', 'confirmed', now())`);
  sql(`select app.job_distributor_statements()`);
  const st = sql(`select id from app.distributor_statement where distributor_id = '${id}'`), url = sql(`select url from app.todo where kind = 'distributor_statement' and subject_id = '${st}'`);
  await staffSignIn(page, 'finance');
  await page.goto(url);
  const row = page.locator(`#row-${st}`);
  await expect(row).toContainText('2,000 doors at $85.00 per 1,000');
  expect((await page.request.get(`/api/month-statement?id=${st}`)).headers()['content-type']).toBe('application/pdf');
  await fine(page, 'statements');
  await row.screenshot({ path: info.outputPath('statement-row.png') });
  await row.getByRole('button', { name: 'Approve and send' }).click();
  await expect(row).toContainText('and emailed.');
  await expect.poll(() => sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'distributor_statement_ready'`)).toBe('1');

  await page.goto('/staff/payout-run');
  const due = page.getByTestId('payout-due').locator('li', { hasText: who });
  await expect(due).toContainText('$170.00');
  await due.getByRole('button', { name: 'Leave for later' }).click();
  await due.getByRole('button', { name: 'Put back' }).click();
  await expect(due.getByRole('button', { name: 'Leave for later' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Approve/ })).toHaveCount(0);
  await fine(page, 'payout run');
  await page.screenshot({ path: info.outputPath('payout-run.png'), fullPage: true });

  const mail = /\/my-statement\/([0-9a-f]{64})\?month=\d{4}-\d{2}#monthly/.exec(sql(`select html from app.notification_outbox where to_address = '${email}' and code = 'distributor_statement_ready'`))!;
  await page.goto(mail[0]);
  const months = page.getByTestId('my-months');
  await expect(months).toContainText('Still to pay at the end of the month');
  const own = (await months.getByRole('link', { name: 'Open the PDF' }).getAttribute('href'))!;
  expect((await page.request.get(own)).headers()['content-type']).toBe('application/pdf');
  await page.context().clearCookies();
  expect((await page.request.get(own.replace(mail[1]!, 'b'.repeat(64)))).status()).toBe(404);
  expect((await page.request.get(`/api/month-statement?id=${st}`)).status()).toBe(404);
  await fine(page, 'my statement with months');
  await page.screenshot({ path: info.outputPath('my-months.png'), fullPage: true });

  await staffSignIn(page, 'admin');
  await page.goto('/staff/payout-run');
  await page.getByRole('button', { name: /^Approve \$/ }).click();
  await expect(page.getByText(/^PR-\d+: \$/).first()).toBeVisible();
  expect(sql(`select status from app.distributor_payout where distributor_id = '${id}'`)).toBe('prepared');
  await fine(page, 'an approved payout run');
  await page.screenshot({ path: info.outputPath('payout-run-approved.png'), fullPage: true });
});

test('an expense with a receipt, paid back by an Admin; the margin page', async ({ page }, info) => {
  test.setTimeout(150_000);
  const shop = `Sample ${unique('shop')}`;
  await staffSignIn(page, 'finance');
  await page.goto('/staff/expenses');
  const fill = async () => {
    await page.getByLabel('Who was paid').fill(shop);
    await page.getByLabel('What it was for').selectOption({ label: 'Office and supplies' });
    await page.getByLabel(/^Amount with HST/).fill('22.60');
    await page.getByLabel(/^HST in it/).fill('2.60');
  };
  await fill();
  await page.getByLabel('Pay this person back').check();
  await page.getByRole('button', { name: 'Record it', exact: true }).click();
  await expect(page.getByText(/The company paid it/)).toBeVisible();
  await expect(page.getByLabel('Who was paid')).toHaveValue(shop);
  await page.getByLabel('Who paid', { exact: true }).selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Record it', exact: true }).click();
  const id = await expect.poll(() => sql(`select count(*) from app.expense where supplier = '${shop}'`)).toBe('1').then(() => sql(`select id from app.expense where supplier = '${shop}'`));
  const row = page.locator(`#row-${id}`);
  await row.locator('input[type=file]').first().setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: whitePng(300, 400) });
  await expect(row.getByRole('link', { name: 'Open the receipt' })).toBeVisible({ timeout: 20_000 });
  expect((await page.request.get(`/api/expense-receipt/${id}`)).headers()['content-type']).toBe('image/jpeg');
  await fine(page, 'expenses');
  await page.screenshot({ path: info.outputPath('expenses.png'), fullPage: true });
  await page.context().clearCookies();
  expect((await page.request.get(`/api/expense-receipt/${id}`)).status()).toBe(404);

  await staffSignIn(page, 'admin');
  await page.goto(sql(`select url from app.todo where kind = 'expense_back' and subject_id = '${id}'`));
  await row.getByRole('button', { name: 'Record it' }).click();
  await expect(row).toContainText('Paid back on');
  sql(`select app.api_ledger_sweep('{"limit": 5000}')`);
  await page.goto('/staff/finance');
  await expect(page.getByRole('heading', { name: 'Each month' })).toBeVisible();
  await fine(page, 'money in and margin');
  await page.screenshot({ path: info.outputPath('finance.png'), fullPage: true });
});
