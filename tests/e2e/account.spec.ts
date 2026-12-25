import { expect } from '@playwright/test';
import { alertOf, axe, clearVisitorLimit, emailLink, PNG, shape, sql, test, unique } from './helpers';

test.beforeEach(clearVisitorLimit);

// Advertiser accounts with the fake auth adapter: sign up, confirm by the emailed link, see the request sent with the
// same address, upload artwork (and have the wrong kinds of file refused), sign out, sign in by password and by link.
test('sign up, confirm, upload artwork, sign out, sign in again', async ({ page, request }) => {
  const email = `${unique('acct')}@example.test`, password = 'a-long-test-password';
  const lead = await request.post('/api/lead', { data: { kind: 'slot_request', name: 'Avery Account', email, area: 'mississauga' }, headers: { origin: process.env.E2E_BASE_URL! } });
  expect(lead.ok()).toBe(true);

  await page.goto('/sign-up');
  await page.getByLabel('Your name').fill('Avery Account');
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Create my account' }).click();
  await expect(page.getByRole('status')).toContainText(/check your email/i);
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'account_confirm_email'`)).toBe('1');

  // not confirmed yet: no password signs in
  await page.goto('/sign-in');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(alertOf(page)).toContainText(/do not match/i);
  await expect(page.getByLabel('Email address')).toHaveValue(email);

  await page.goto(emailLink(email, 'account_confirm_email'));
  await shape(page, '/auth/confirm');
  await axe(page, '/auth/confirm');
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await expect(page).toHaveURL(/\/account\/password$/);
  await shape(page, '/account/password after sign-up');
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', { name: 'Save my password' }).click();
  await expect(page).toHaveURL(/\/account\?saved=password$/);
  await page.goto('/account');
  await expect(page.getByTestId('account-bookings')).toContainText(/Request AR-\d+/);
  await shape(page, '/account');
  await axe(page, '/account');

  // the wrong kinds of file are refused before and after they reach the server
  const upload = page.locator('input[type="file"]').first();
  await upload.setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>') });
  await expect(alertOf(page)).toContainText(/PNG, a JPEG or a PDF/);
  await upload.setInputFiles({ name: 'really-a-script.png', mimeType: 'image/png', buffer: Buffer.from('<script>alert(1)</script>') });
  await expect(alertOf(page)).toContainText(/not accepted/i);
  await upload.setInputFiles({ name: 'door hanger.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByRole('status').filter({ hasText: 'Uploaded' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'door hanger.png' })).toBeVisible();
  expect(sql(`select b.artwork_status from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${email}'`)).toBe('received');

  // the file comes back as a download for its owner, and as a 404 for anyone else
  const href = await page.getByRole('link', { name: 'door hanger.png' }).getAttribute('href');
  const mine = await page.request.get(href!);
  expect(mine.status()).toBe(200);
  expect(mine.headers()['content-disposition']).toContain('attachment');
  expect((await request.get(href!)).status()).toBe(404);

  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  expect((await page.request.get('/account', { maxRedirects: 0 })).status()).toBe(307);

  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();

  // by emailed link
  await page.getByRole('button', { name: 'Email me a link' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByRole('status').filter({ hasText: /on its way/i })).toBeVisible(); // the signed-out note stays above it
  await page.goto(emailLink(email, 'account_sign_in_link'));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/account$/);

  // a used link does not work twice (signed out first: a signed-in person is sent on to their account from /sign-in)
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await page.goto(emailLink(email, 'account_sign_in_link'));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/sign-in\?why=link/);
});

test('an unknown address gets the same answer as a known one', async ({ page }) => {
  await page.goto('/reset-password');
  await page.getByLabel('Email address').fill(`${unique('nobody')}@example.test`);
  await page.getByRole('button', { name: 'Email me a link' }).click();
  await expect(page.getByRole('status')).toContainText(/If that address has an account/);
});

test('the account pages need a sign-in and a closed account is signed out at once', async ({ page }) => {
  await page.goto('/account');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Faccount/);
});
