import { expect, test } from '@playwright/test';
import { clearVisitorLimit } from './helpers';

test.beforeEach(clearVisitorLimit);

test.describe('on-site search', () => {
  test('the button opens the dialog, typing finds a page, Enter opens it', async ({ page }) => {
    await page.goto('/faq');
    await page.getByTestId('site-search').click();
    await expect(page.getByTestId('site-search-dialog')).toBeVisible();
    await page.getByTestId('site-search-input').fill('pricing');
    await expect(page.getByTestId('site-search-results').getByText('Pricing').first()).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/pricing$/);
  });
  test('the slash key opens it and Escape closes it', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'no keyboard on a phone');
    await page.goto('/about');
    await page.keyboard.press('/');
    await expect(page.getByTestId('site-search-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('site-search-dialog')).toBeHidden();
  });
});
