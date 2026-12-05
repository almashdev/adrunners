import { expect, test } from '@playwright/test';
import { axe, clearVisitorLimit, sql, staffSignIn } from './helpers';

test.beforeEach(() => { clearVisitorLimit(); sql(`delete from app.rate_limit_hits where key like 'chat:%'`); });

test.describe('live chat', () => {
  test('a visitor asks about price, asks for a person, and Sales sees the waiting chat', async ({ page, browser }) => {
    // the staff member exists before the chat waits, so the alert reaches them
    const sales = await (await browser.newContext()).newPage();
    await staffSignIn(sales, 'sales');
    await page.goto('/faq', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /^Chat/ }).click();
    const dialog = page.getByRole('dialog', { name: /Chat with AdRunners/ });
    await expect(dialog).toBeVisible();
    await axe(page, 'the chat panel');
    await dialog.getByLabel('Your message').fill('How much does it cost?');
    await dialog.getByRole('button', { name: 'Send' }).click();
    // the price question is answered from the facts, with no price stated: it points to the pricing page
    await expect(dialog.getByText('/pricing').first()).toBeVisible();
    await dialog.getByRole('button', { name: 'Talk to a person' }).click();
    await expect(dialog.getByText('A team member will join soon.')).toBeVisible();

    await sales.goto('/staff/chat');
    await expect(sales.getByRole('heading', { name: 'Live chat' })).toBeVisible();
    await sales.getByRole('button', { name: /Waiting for a person/ }).first().click();
    await expect(sales.getByText(/How much does it cost/).first()).toBeVisible();
    expect(Number(sql(`select count(*) from app.alert where code = 'chat_waiting'`))).toBeGreaterThan(0);
    await axe(sales, 'the staff chat inbox');
  });
});
