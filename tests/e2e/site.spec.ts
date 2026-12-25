import { expect, test } from '@playwright/test';
import { axe, clearVisitorLimit, shape, sql, unique } from './helpers';

// The main journey of a visitor: two choices in the hero, a filled request form, a sent request. Runs at both widths.
test.beforeEach(clearVisitorLimit);

test('hero quick start to a sent slot request, with the choices and the price carried along', async ({ page }) => {
  const email = `${unique('quick')}@example.test`;
  await page.goto('/');
  const quick = page.getByTestId('quick-start');
  await quick.getByLabel('Your area').selectOption('oakville');
  await quick.getByLabel('Your industry').selectOption({ index: 2 });
  const industry = await quick.getByLabel('Your industry').inputValue();
  await expect(quick).toContainText(/\d+ of \d+ slots open/);
  const price = (await quick.innerText()).match(/\$[\d,]+/)![0];
  await quick.getByRole('button', { name: 'Request this slot' }).click();

  await expect(page).toHaveURL(/\/request\?.*area=oakville/);
  await expect(page.getByLabel('Area', { exact: true })).toHaveValue('oakville');
  await expect(page.getByLabel('Your industry')).toHaveValue(industry);
  await expect(page.getByLabel('Run date')).not.toHaveValue('');
  // the summary beside the form shows the price the hero showed, and follows the number of doors
  const summary = page.getByTestId('request-summary');
  await expect(summary).toContainText(price);
  await page.getByLabel('How many doors').fill('5000');
  await expect(summary).not.toContainText(price);
  await expect(summary).toContainText('Printing 5,000 pieces');

  await page.getByRole('button', { name: 'Send slot request' }).click();
  await expect(page.getByTestId('request-form').getByText('Still needed:')).toBeVisible();
  await page.getByLabel('Your name').fill('Quinn Example');
  await page.getByLabel('Business name').fill('Example Landscaping');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await axe(page, '/request from the hero');
  await page.getByRole('button', { name: 'Send slot request' }).click();
  await expect(page).toHaveURL(/\/my-request\/[0-9a-f]{64}/);
  await expect(page.getByTestId('my-request')).toContainText(/AR-\d+/);
  expect(sql(`select quantity from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${email}'`)).toBe('5000');
});

test('the calculator, the open runs and the questions are on the home page, and nothing runs off the side', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('live-runs').getByRole('listitem').first()).toContainText(/of \d+ open/);
  await expect(page.getByTestId('sizes')).toBeAttached();
  for (const id of ['areas', 'how-it-works', 'why-adrunners', 'calculator', 'contact']) await expect(page.locator(`#${id}`)).toHaveCount(1);
  for (const path of ['/', '/bundles', '/partners', '/notes', '/advertise', '/schedule', '/compare', '/for', '/in', '/campaign', '/in/canada-ontario-mississauga', '/in/canada-nova-scotia-halifax']) { await page.goto(path); await shape(page, path); }
});

test('the prize game: a door opens, the email field keeps the focus while typing, the sound switch stays off', async ({ page }) => {
  await page.goto('/faq?game=show&kind=doors');
  const game = page.getByTestId('game');
  await expect(game.getByTestId('fx-mute').filter({ visible: true })).toHaveCount(1);
  const sound = game.getByTestId('fx-mute').first();
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await game.getByRole('button', { name: 'Open door 2 of 3' }).click();
  const field = game.getByRole('textbox', { name: 'Email' });
  await field.click();
  await field.pressSequentially('visitor@example.test');
  await expect(field).toHaveValue('visitor@example.test');
  await axe(page, 'game form');
  await page.reload();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
});

test('on a phone the action bar never covers the chat button or the cookie bar', async ({ page }) => {
  if ((page.viewportSize()?.width ?? 0) > 640) return; // the bar is for phones
  await page.goto('/pricing');
  await page.mouse.wheel(0, 1400);
  const bar = page.getByTestId('action-bar');
  await expect(bar).toHaveAttribute('data-on', 'true');
  await page.waitForTimeout(400);
  const top = (await bar.boundingBox())!.y;
  for (const other of [page.locator('.ckbar'), page.locator('[data-ak-float]').first()]) {
    if (!(await other.isVisible().catch(() => false))) continue;
    const b = (await other.boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(top + 1);
  }
});
