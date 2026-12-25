import { expect, test, type Page } from '@playwright/test';
import { clearVisitorLimit, alertOf, axe, emailLink, shape, sql, staffSignIn, unique } from './helpers';

test.beforeEach(clearVisitorLimit);

/** Who the fake hub signs in with Almash next, or why it sends them back. */
const customer = (page: Page, email: string, refusal?: string) => page.request.post(`${process.env.E2E_CONTROL_URL}/customer`, { data: { email, refusal } });

// One Almash login for advertisers (REQ-114): the hub proves the address, AdRunners opens its own session for it.
test('sign in with Almash opens the account of that address, new or known', async ({ page }) => {
  const email = `${unique('almash')}@example.test`;
  await customer(page, email);
  await page.goto('/sign-in');
  await page.getByTestId('almash-sign-in').click();
  await expect(page).toHaveURL(/\/account$/);
  await shape(page, '/account');
  expect(sql(`select count(*) from app.advertiser where email = '${email}'`)).toBe('1');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByTestId('almash-sign-in').click();
  await expect(page).toHaveURL(/\/account$/);
  expect(sql(`select count(*) from app.advertiser where email = '${email}'`)).toBe('1');
});

test('someone else signed up with the address first: only the person with the mailbox chooses the password', async ({ page }) => {
  const email = `${unique('taken')}@example.test`;
  for (const name of ['Someone Else', 'The Owner']) {
    await page.goto('/sign-up');
    await expect(page.getByLabel(/^Password/)).toHaveCount(0);
    await page.getByLabel('Your name').fill(name);
    await page.getByLabel('Email address').fill(email);
    await page.getByRole('button', { name: 'Create my account' }).click();
    await expect(page.getByRole('status')).toContainText(/check your email/i);
  }
  await customer(page, email);
  await page.goto('/sign-in');
  await page.getByTestId('almash-sign-in').click();
  await expect(page).toHaveURL(/\/account$/);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.goto(emailLink(email, 'account_confirm_email'));
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await page.getByLabel(/^Password/).fill('chosen-by-the-owner');
  await page.getByRole('button', { name: 'Save my password' }).click();
  await expect(page).toHaveURL(/\/account\?saved=password$/);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('chosen-by-the-owner');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
});

test('a closed account and a person who changed their mind come back with words', async ({ page }) => {
  const email = `${unique('closed')}@example.test`;
  await customer(page, email);
  await page.goto('/sign-in');
  await page.getByTestId('almash-sign-in').click();
  await expect(page).toHaveURL(/\/account$/);
  sql(`update app.advertiser set blocked = true where email = '${email}'`);
  await page.goto('/sign-in');
  await page.getByTestId('almash-sign-in').click();
  await expect(page.getByTestId('almash-notice')).toContainText(/is closed/);
  await shape(page, '/sign-in?almash=closed');
  await axe(page, '/sign-in?almash=closed');
  await customer(page, email, 'cancelled');
  await page.getByTestId('almash-sign-in').click();
  await expect(page.getByTestId('almash-notice')).toContainText(/nothing changed/);
  await customer(page, email);
});

test('the app gets a one-time code for its own key, and the page behind the link is a plain one', async ({ page, request }) => {
  await customer(page, `${unique('app')}@example.test`);
  const verifier = 'v'.repeat(43), challenge = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))).toString('base64url');
  await page.goto(`/account/almash/start?app=1&challenge=${challenge}`);
  await expect(page).toHaveURL(/\/app\/account-callback\?code=/);
  await shape(page, '/app/account-callback');
  const code = new URL(page.url()).searchParams.get('code')!;
  const finish = (v: string) => request.post('/api/m/v1/auth/almash', { data: { code, verifier: v, platform: 'ios', device: 'Test phone' } });
  expect((await finish('w'.repeat(43))).ok()).toBe(false);
  await page.goto(`/account/almash/start?app=1&challenge=${challenge}`);
  const next = new URL(page.url()).searchParams.get('code')!;
  const r = await request.post('/api/m/v1/auth/almash', { data: { code: next, verifier, platform: 'ios', device: 'Test phone' } });
  expect(r.ok(), await r.text()).toBe(true);
  expect(JSON.stringify(await r.json())).toMatch(/token/);
});

test('the menu leads to the designer and to delivery work, and both legal pages name the company', async ({ page }, info) => {
  await page.goto('/');
  const hrefs = await page.evaluate(() => [...document.querySelectorAll('header a, nav a, [role="dialog"] a')].map((a) => a.getAttribute('href')));
  if (info.project.name === 'desktop-1440') { expect(hrefs).toContain('/design'); expect(hrefs).toContain('/deliver'); }
  for (const p of ['/terms', '/privacy']) { await page.goto(p); await expect(page.getByText('AdRunners is run by Almash Corp, Toronto, Ontario, Canada.').first()).toBeVisible(); }
});

test('area cards show drawn icons, never emoji', async ({ page }) => {
  for (const p of ['/', '/areas']) { await page.goto(p); expect((await page.locator('main').innerText()).match(/\p{Emoji_Presentation}/gu), p).toBeNull(); }
});

test('a role sees the downloads it may use', async ({ page, request }) => {
  await request.post('/api/lead', { data: { kind: 'slot_request', name: 'Robin Export', email: `${unique('export')}@example.test`, area: 'mississauga' }, headers: { origin: process.env.E2E_BASE_URL! } });
  await staffSignIn(page, 'sales');
  await page.goto('/staff/leads');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-leads').click()]);
  expect(file.suggestedFilename()).toBe('adrunners-leads.csv');
  await page.context().clearCookies();
  await staffSignIn(page, 'operations');
  await page.goto('/staff/bookings');
  await expect(page.getByTestId('export-bookings')).toBeVisible();
  await page.goto('/staff/leads');
  await expect(page.getByTestId('export-leads')).toHaveCount(0);
});
