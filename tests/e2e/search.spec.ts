import { expect, test } from '@playwright/test';
import { axe, clearVisitorLimit } from './helpers';

test.beforeEach(clearVisitorLimit);

test.describe('on-site search', () => {
  test('the button opens the dialog, typing finds a page, Enter opens it, axe is clean', async ({ page }) => {
    await page.goto('/faq');
    await page.getByTestId('site-search').click();
    await expect(page.getByTestId('site-search-dialog')).toBeVisible();
    await axe(page, 'the search dialog');
    await page.getByTestId('site-search-input').fill('pricing');
    await expect(page.getByTestId('site-search-results').getByText('Pricing').first()).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/pricing$/);
  });
  test('the slash key opens it and Escape closes it', async ({ page }) => {
    await page.goto('/about', { waitUntil: 'networkidle' });
    await expect(async () => {
      await page.keyboard.press('/');
      await expect(page.getByTestId('site-search-dialog')).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 8000 });
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('site-search-dialog')).toBeHidden();
  });
});
