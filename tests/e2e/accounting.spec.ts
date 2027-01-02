import { expect } from '@playwright/test';
import { alertOf, axe, clearVisitorLimit, shape, staffSignIn, test } from './helpers';

test.beforeEach(clearVisitorLimit);

const VIEWS = ['tb', 'pl', 'bs', 'gl', 'tax', 'payouts', 'journal'];

test.describe('accounting (the in-house ledger)', () => {
  test('Finance reads every view, fits the screen, passes axe, and downloads CSV and PDF', async ({ page }, info) => {
    await staffSignIn(page, 'finance');
    // on a phone the staff menu is closed behind a button
    if (info.project.name.startsWith('phone')) await page.getByText('Menu', { exact: true }).click();
    await page.getByRole('navigation', { name: 'Staff' }).getByRole('button', { name: 'Money' }).click();
    await expect(page.getByRole('navigation', { name: 'Staff' }).getByRole('link', { name: 'Accounting' })).toBeVisible();
    for (const v of VIEWS) {
      const res = await page.goto(`/staff/accounting?view=${v}`);
      expect(res?.status(), v).toBe(200);
      await expect(page.getByRole('heading', { level: 1, name: 'Accounting' })).toBeVisible();
      await shape(page, `accounting ${v}`);
      await axe(page, `accounting ${v}`);
    }
    const csv = await page.request.get('/staff/accounting/export?view=tb&format=csv');
    expect(csv.status()).toBe(200);
    expect(csv.headers()['content-type']).toContain('text/csv');
    const pdf = await page.request.get('/staff/accounting/export?view=pl&format=pdf');
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0, 4).toString()).toBe('%PDF');
  });

  test('a manual entry must balance, and posts once it does', async ({ page }) => {
    await staffSignIn(page, 'finance');
    await page.goto('/staff/accounting?view=journal');
    await page.getByLabel('What it is for').fill('Bank fee for the e2e run');
    await page.getByLabel('Account 1').selectOption({ label: '5000 Card processing fees' });
    await page.getByLabel('Debit 1').fill('12.00');
    await page.getByLabel('Account 2').selectOption({ label: '1010 Bank account' });
    await page.getByLabel('Credit 2').fill('11.00');
    await page.getByRole('button', { name: 'Post the entry' }).click();
    await expect(alertOf(page)).toContainText('must be equal');
    await page.getByLabel('Credit 2').fill('12.00');
    await page.getByRole('button', { name: 'Post the entry' }).click();
    await expect(page.getByText('Saved.')).toBeVisible();
  });

  test('Sales has no Accounting link and cannot read the books', async ({ page }) => {
    await staffSignIn(page, 'sales');
    // counted in the page itself, so a link inside a closed menu group is found too
    await expect(page.locator('a[href="/staff/accounting"]')).toHaveCount(0);
    const res = await page.request.get('/staff/accounting/export?view=tb&format=csv');
    expect(res.status()).toBe(422);
  });
});
