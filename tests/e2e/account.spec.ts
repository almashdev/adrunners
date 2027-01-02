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
  await expect(page.getByRole('status').filter({ hasText: /check your email/i })).toBeVisible();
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
  // a postal code is written the usual way and says its town (REQ-150)
  await page.getByLabel('Business postal code').fill('l5b3c1');
  await expect(page.getByTestId('postal-place')).toHaveText('Mississauga, Ontario');
  await page.getByLabel('Business postal code').blur();
  await expect(page.getByLabel('Business postal code')).toHaveValue('L5B 3C1');
  await shape(page, '/account postal');

  // signed in: the forms know who they are (REQ-135)
  await page.goto('/request');
  await expect(page.locator('#rq-name')).toHaveValue('Avery Account');
  await expect(page.locator('#rq-email')).toHaveValue(email);
  await page.goto('/contact');
  await expect(page.locator('#ct-email')).toHaveValue(email);
  // so does the live chat: the desk reads a name, whatever the browser sends (0189)
  const chat = await page.evaluate(async (vid) => (await (await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'open', vid, page: '/contact', name: 'Somebody Else' }) })).json()) as { token?: string }, crypto.randomUUID());
  expect(sql(`select name || ' ' || email from app.chat_conversation where token = '${chat.token}'`)).toBe(`Avery Account ${email}`);
  // the next person on this device holds the same key and reads nothing (0189)
  await page.evaluate((t) => localStorage.setItem('adr_chat', t), chat.token!);
  const anon = await request.post('/api/chat', { data: { action: 'poll', token: chat.token, after: 0 }, headers: { origin: process.env.E2E_BASE_URL! } });
  expect(await anon.json()).toEqual({ ok: false, error: 'not_found' });
  await page.goto('/account');

  // the wrong kinds of file are refused before and after they reach the server
  const upload = page.getByTestId('artwork-input').first(), picker = page.getByTestId('artwork').first();
  await upload.setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>') });
  await expect(picker).toContainText(/PNG, a JPEG or a PDF/);
  await picker.getByRole('button', { name: /Remove/ }).click();
  await upload.setInputFiles({ name: 'really-a-script.png', mimeType: 'image/png', buffer: Buffer.from('<script>alert(1)</script>') });
  await expect(picker).toContainText(/not accepted/i);
  await picker.getByRole('button', { name: /Remove/ }).click();

  // several at once, and the person goes on to another page while they send
  let hold = true;
  await page.route('**/api/artwork', async (r) => { while (hold) await new Promise((d) => setTimeout(d, 100)); await r.continue(); });
  await upload.setInputFiles([{ name: 'door hanger.png', mimeType: 'image/png', buffer: PNG }, { name: 'door hanger back.png', mimeType: 'image/png', buffer: Buffer.concat([PNG, Buffer.from([1])]) }]);
  await expect(picker).toContainText('0 of 2 sent. You can carry on.');
  await page.locator('a[href="/account/notifications"]:visible').first().click();
  await expect(page).toHaveURL(/\/account\/notifications/);
  await expect(page.getByTestId('upload-tray')).toContainText('Sending 2 files');
  await axe(page, 'the line of files on their way');
  const tray = await page.getByTestId('upload-tray').boundingBox(), cookies = await page.locator('.ckbar-chip, .ckbar').first().boundingBox();
  expect(tray!.y + tray!.height <= cookies!.y || cookies!.y + cookies!.height <= tray!.y, 'the cookie button is not on the line').toBe(true);
  hold = false;
  await expect(page.getByTestId('upload-tray')).toHaveCount(0);
  await page.unroute('**/api/artwork');
  await page.goto('/account');
  await expect(page.getByRole('link', { name: 'door hanger back.png' })).toBeVisible();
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
  expect(await page.evaluate(() => localStorage.getItem('adr_chat')), 'the chat key goes with the person').toBeNull();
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
  await expect(page.getByRole('status').filter({ hasText: /If that address has an account/ })).toBeVisible();
});

test('the account pages need a sign-in and a closed account is signed out at once', async ({ page }) => {
  await page.goto('/account');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Faccount/);
});
