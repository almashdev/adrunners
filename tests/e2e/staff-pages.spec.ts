import { expect, type Page } from '@playwright/test';
import { axe, clearVisitorLimit, PNG, shape, sql, staffSignIn, test, unique } from './helpers';

// A sales person's page (0088): made and published, a visitor writes and the lead is theirs, a booking after a visit is theirs,
// an Admin includes Pro and takes the page down, the own domain, and paying for Pro.
test.beforeEach(() => { clearVisitorLimit(); sql(`delete from app.rate_limit_hits where key ~ '^page_lead'`); });
const jobs = (page: Page, list: string[]) => page.request.post(`${process.env.E2E_CONTROL_URL}/tick`, { data: { jobs: list } });
const me = () => sql(`select id from app.staff where role = 'sales' and active order by last_sign_in_at desc nulls last limit 1`);
/** A clean start: each width makes its own page. */
const clear = () => sql(`delete from app.plan_subscription where subject = '${me()}'; delete from app.personal_page where subject = '${me()}'`);
const saved = (page: Page, text: string) => expect(page.getByRole('status').filter({ hasText: text }).first()).toBeVisible();
const typed = async (page: Page, v: { name?: string; email?: string; message?: string }) => {
  if (v.name) await page.getByLabel('Your name').fill(v.name);
  if (v.email) await page.getByLabel('Email', { exact: true }).fill(v.email);
  if (v.message) await page.getByLabel('Message', { exact: true }).fill(v.message);
};

test('a page from the first save to a lead, a booking, Pro and the take down', async ({ page, browser }) => {
  const handle = unique('sky').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24), url = `/p/${handle}`;
  await staffSignIn(page, 'sales'); clear();
  await page.goto('/staff/my-page');
  await axe(page, 'my page, empty'); await shape(page, 'my page, empty');
  // a refused save says why and keeps what was typed
  await page.getByLabel('Name', { exact: true }).fill('Sky Sales');
  await page.getByLabel(/^Page address/).fill('adrunners');
  await page.getByLabel('Headline').fill('Door hangers in Oakville');
  await page.getByLabel('About you').fill('I help local shops reach the homes around them. Tell me your area and I tell you the next run.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'That address is taken' })).toBeVisible();
  await expect(page.getByLabel('Headline')).toHaveValue('Door hangers in Oakville');
  await page.getByLabel(/^Page address/).fill(handle);
  await page.getByLabel('Photo', { exact: true }).setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG });
  await page.getByLabel('Oakville', { exact: true }).check();
  await page.getByLabel('Mississauga', { exact: true }).check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await saved(page, 'Saved.');
  await expect(page.getByAltText('Your photo now')).toBeVisible();
  // nobody sees a page that is not published, and search is not told
  const guest = await (await browser.newContext({ baseURL: process.env.E2E_BASE_URL, viewport: page.viewportSize() })).newPage();
  expect((await guest.goto(url))!.status()).toBe(404);
  expect(await (await guest.request.get('/sitemap.xml')).text()).not.toContain(url);
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await saved(page, 'Your page is live.');
  await axe(page, 'my page'); await shape(page, 'my page');

  // a visitor
  const r = await guest.goto(url);
  expect(r!.status()).toBe(200);
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText('Sky Sales');
  await expect(guest.locator('link[rel=canonical]')).toHaveAttribute('href', new RegExp(`${url}$`));
  await expect(guest.getByTestId('personal-page').getByRole('link', { name: /Oakville/ })).toBeVisible();
  await expect(guest.getByText('Powered by')).toBeVisible();
  expect((await guest.request.get(new URL((await guest.getByAltText('Sky Sales').getAttribute('src'))!, process.env.E2E_BASE_URL).pathname)).headers()['content-type']).toBe('image/jpeg');
  await axe(guest, url); await shape(guest, url);
  expect(await (await guest.request.get('/sitemap.xml')).text()).toContain(url);
  await guest.goto('/contact');
  await expect(guest.getByTestId('sales-people').getByRole('link', { name: /Sky Sales/ })).toHaveAttribute('href', url);
  await guest.goto(url);
  const email = `${unique('ann')}@example.test`;
  await typed(guest, { name: 'Ann Asker', message: 'Is Oakville open in March?' });
  await guest.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(guest.getByRole('alert').filter({ hasText: 'email address or a phone' })).toBeVisible();
  await expect(guest.locator('textarea[name=message]')).toHaveValue('Is Oakville open in March?');
  await typed(guest, { email });
  await guest.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(guest.getByText('Your message is on its way to Sky.')).toBeVisible();
  expect(sql(`select owner_id || ' ' || source from app.lead where email = '${email}'`)).toBe(`${me()} page:${handle}`);
  expect(sql(`select count(*) from app.notification_outbox where code = 'staff_page_message' and to_address = (select email from app.staff where id = '${me()}')`)).not.toBe('0');
  await page.goto('/staff/leads');
  await expect(page.getByText('Ann Asker').first()).toBeVisible();

  // the same visitor asks for a slot: the booking is that person's
  const client = `${unique('cy')}@example.test`;
  expect((await guest.request.post('/api/lead', { data: { kind: 'slot_request', name: 'Cy Client', email: client, area: 'oakville', quantity: 2500, page_ref: 'somebody-else' }, headers: { origin: process.env.E2E_BASE_URL! } })).ok()).toBe(true);
  const booking = sql(`select b.id || ' ' || b.assignee_staff_id || ' ' || b.via_page from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${client}'`).split(' ');
  expect(booking.slice(1)).toEqual([me(), handle]);
  await page.goto(`/staff/bookings/${booking[0]}`);
  await expect(page.getByTestId('via-page')).toContainText(url);

  // an Admin includes Pro: the line under the page goes, and the own domain opens
  const admin = await (await browser.newContext({ baseURL: process.env.E2E_BASE_URL, viewport: page.viewportSize() })).newPage();
  await staffSignIn(admin, 'admin');
  await admin.goto('/staff/staff-pages');
  await axe(admin, 'staff pages'); await shape(admin, 'staff pages');
  const row = admin.getByTestId('staff-page-row').filter({ hasText: url });
  await row.getByText('Include Pro', { exact: true }).click();
  await row.getByRole('button', { name: 'Include Pro at no charge' }).click();
  await expect(row.getByText(/Included/)).toBeVisible();
  await guest.goto(url);
  await expect(guest.getByText('Powered by')).toHaveCount(0);
  await jobs(page, ['page_plans']);
  expect(sql(`select count(*) from app.notification_outbox where code = 'staff_plan_granted' and dedupe_key = 'plan:' || (select max(e.id) from app.plan_event e where e.kind = 'granted' and e.data ->> 'subject' = '${me()}')`)).toBe('1');

  // the own domain: only when proven, only the page, never this site's own name
  const host = `www.${handle}.example`, at = (path: string, h = host) => guest.request.get(path, { headers: { host: h }, maxRedirects: 0 });
  await page.goto('/staff/my-page');
  await page.getByLabel('Domain', { exact: true }).fill('www.adrunners.example.test');
  await page.getByRole('button', { name: 'Save the domain' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'belongs to AdRunners' })).toBeVisible();
  await page.getByLabel('Domain', { exact: true }).fill(host);
  await page.getByRole('button', { name: 'Save the domain' }).click();
  await expect(page.getByText(`_page-verify.${host}`)).toBeVisible();
  await expect(page.getByText('sites.adrunners.example.test')).toBeVisible();
  await shape(page, 'my page with a domain');
  expect((await guest.request.get(`/internal/tls-allowed?domain=${host}`)).status()).toBe(404);
  sql(`update app.personal_page set domain_verified_at = now() where handle = '${handle}'`);
  const tls = await guest.request.get(`/internal/tls-allowed?domain=${host}`);
  expect([tls.status(), await tls.text()]).toEqual([200, 'ok']);
  expect((await guest.request.get('/internal/tls-allowed?domain=adrunners.ca')).status()).toBe(404);
  const own = await at('/'), html = await own.text();
  expect(own.status()).toBe(200);
  expect(html).toMatch(new RegExp(`<link rel="canonical" href="https://${host}/?"`));
  expect(html).toContain(`via=${handle}`);
  expect((await at('/staff')).headers().location).toMatch(new RegExp(`/staff\\?via=${handle}$`));
  expect(await (await at('/', 'adrunners.ca')).text()).not.toContain('data-testid="personal-page"');
  expect((await guest.request.get(`/own-page/${handle}`)).status()).toBe(404);
  await guest.goto(url);
  await expect(guest.locator('link[rel=canonical]')).toHaveAttribute('href', new RegExp(`^https://${host}/?$`));

  // taken down: gone, and its owner reads why
  await admin.reload();
  await row.getByText('Take down', { exact: true }).click();
  await row.getByLabel(/^Reason/).fill('The headline is not right yet');
  await row.getByRole('button', { name: 'Take the page down' }).click();
  await expect(row.getByText('Taken down', { exact: true })).toBeVisible();
  expect((await guest.goto(url))!.status()).toBe(404);
  await page.reload();
  await expect(page.getByRole('alert').filter({ hasText: 'The headline is not right yet' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toHaveCount(0);
  await row.getByRole('button', { name: 'Allow it again' }).click();
  await expect(row.getByText('Draft', { exact: true })).toBeVisible();
});

test('a sales person buys Pro, the month is on at once, and it renews once', async ({ page }) => {
  await staffSignIn(page, 'sales'); clear();
  await page.goto('/staff/my-page');
  await page.getByRole('button', { name: 'Upgrade to Pro' }).click();
  await page.waitForURL(/\/pay\/[A-Za-z0-9_-]+/);
  await expect(page.getByText('$15.00').first()).toBeVisible();
  await expect(page.getByText('$1.73')).toBeVisible();
  await axe(page, 'pay for the plan'); await shape(page, 'pay for the plan');
  await page.getByRole('button', { name: /Pay/ }).click();
  await expect(page.getByTestId('paid')).toContainText('Your plan is on');
  await page.getByRole('link', { name: 'Open my page' }).click();
  await expect(page.getByTestId('plan-notice')).toContainText('Pro renews on');
  await jobs(page, ['page_plans']);
  expect(sql(`select count(*) from app.notification_outbox where code = 'staff_plan_started' and html like '%PLAN-%' and created_at > now() - interval '5 minutes'`)).not.toBe('0');
  // a month later: one charge, whatever runs twice
  sql(`update app.plan_subscription set anchor = anchor - interval '1 month', period_end = now() - interval '1 minute' where subject = '${me()}' and status = 'active'`);
  await Promise.all([jobs(page, ['page_plans']), jobs(page, ['page_plans'])]);
  expect(sql(`select count(*) || ' ' || max(s.periods) from app.payment y join app.plan_charge c on c.number = y.reference join app.plan_subscription s on s.id = c.subscription_id where s.subject = '${me()}' and y.status = 'succeeded'`)).toBe('2 2');
  // stop, and keep
  await page.reload();
  await page.getByText('Go back to Free').click();
  await page.getByRole('button', { name: 'Stop Pro' }).click();
  await expect(page.getByTestId('plan-notice')).toContainText('Nothing more is charged');
  await page.getByRole('button', { name: 'Keep Pro' }).click();
  await expect(page.getByTestId('plan-notice')).toContainText('Pro renews on');
  await axe(page, 'my page on Pro');
});

test('the page is for Sales, and the list for Admin', async ({ page }) => {
  await staffSignIn(page, 'operations');
  await page.goto('/staff/my-page');
  await expect(page.getByText('This page is for Sales.')).toBeVisible();
  await page.goto('/staff/staff-pages');
  await expect(page).toHaveURL(/\/staff$/);
});
