import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { createHash, randomBytes } from 'node:crypto';
import { shape, sql, staffSignIn } from './helpers';

// The phone app's own journey against the running site: what it reads and sends through /api/m/v1, and the staff sign-in it uses.
const API = '/api/m/v1';
const headers = (token?: string) => ({ 'x-adrunners-build': '1', ...(token ? { authorization: `Bearer ${token}` } : {}) });
const post = async (r: APIRequestContext, path: string, data: object, token?: string) => (await r.post(`${API}${path}`, { headers: headers(token), data })).json();

test.beforeEach(() => { sql('delete from app.rate_limit_hits'); });

/** The app's staff sign-in: the site sends the code back to the app's own link, the app trades it for a token. */
async function appToken(page: Page): Promise<string> {
  await staffSignIn(page, 'admin');
  const verifier = randomBytes(32).toString('base64url');
  // followed by hand: the last link belongs to the app and is never opened
  let url = `/sso/start?app=1&challenge=${createHash('sha256').update(verifier).digest('base64url')}`;
  for (let i = 0; i < 8 && !url.includes('/app/staff-callback'); i++) {
    const r = await page.request.get(url, { maxRedirects: 0 });
    url = new URL(r.headers().location ?? '/nowhere', r.url()).href;
  }
  expect(url).toContain('code=');
  const out = await post(page.request, '/staff/sign-in', { code: new URL(url).searchParams.get('code'), verifier, platform: 'ios', device: 'e2e' });
  expect(out.ok, JSON.stringify(out)).toBe(true);
  return out.data.token as string;
}

test('a visitor opens the app menu and joins the referral program', async ({ request }, info) => {
  const menu = await (await request.get(`${API}/v/__menu`, { headers: headers() })).json();
  expect(JSON.stringify(menu.data ?? menu)).toContain('/investor/sign-in');
  const email = `partner-${info.project.name}@example.test`;
  const out = await post(request, '/forms/lead', { kind: 'partner_signup', partner_kind: 'print_shop', business_name: 'Poole Printing', name: 'Alex Poole', email, phone: '', city: 'Oakville', message: '' });
  expect(out.ok, JSON.stringify(out)).toBe(true);
  expect(sql(`select status from app.referral_partner where email = '${email}'`)).toBe('pending');
});

test('staff report a problem from the app and it shows on the website', async ({ page }) => {
  const token = await appToken(page);
  const short = await post(page.request, '/staff/ops/bug-report-new', { happened: 'Broken', severity: 'annoying' }, token);
  expect(short.ok).toBe(false);
  const happened = `The photo button did nothing twice, ${Date.now()}`;
  const out = await post(page.request, '/staff/ops/bug-report-new', { happened, severity: 'annoying', screen: 'Slot request', platform: 'ios' }, token);
  expect(out.ok, JSON.stringify(out)).toBe(true);
  expect((await post(page.request, '/staff/ops/bug-report-new', { happened, severity: 'annoying' })).ok).toBe(false); // no token
  await page.goto('/staff/bug-reports');
  await expect(page.getByText(happened)).toBeVisible();
});

test('a list setting is edited on the site and keeps its form', async ({ page }) => {
  await staffSignIn(page, 'admin');
  await page.goto('/staff/settings');
  await shape(page, 'settings');
  const was = sql(`select value from app.setting where key = 'bundle_tiers'`);
  const row = page.locator('li', { has: page.locator('#s-bundle_tiers') });
  await row.locator('textarea').fill('[[2,500],[3]]');
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(row.getByText(/Keep the same form/)).toBeVisible();
  expect(sql(`select value from app.setting where key = 'bundle_tiers'`)).toBe(was);
  await row.locator('textarea').fill('[[2,500],[3,1100]]');
  await row.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => sql(`select value from app.setting where key = 'bundle_tiers'`)).toBe('[[2, 500], [3, 1100]]');
  await page.screenshot({ path: `test-results/settings-${test.info().project.name}.png` });
  sql(`update app.setting set value = '${was}' where key = 'bundle_tiers'`);
});
