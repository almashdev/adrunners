import { expect, type Page, type TestInfo } from '@playwright/test';
import { axe, clearVisitorLimit, emailLink, PNG, shape, sql, staffSignIn, test, unique } from './helpers';

// The January round (0211 to 0214, REQ-150): emails about new run dates, the promo calendar, published reviews, a customer's number
// by role, the search of an advertiser's own account, and an artwork file that goes on after a lost connection and a refresh.
test.beforeEach(clearVisitorLimit);
const look = async (page: Page, info: TestInfo, name: string) => { await shape(page, name); await axe(page, name); await page.screenshot({ path: info.outputPath(`${name.replace(/\W+/g, '-')}.png`), fullPage: true }); };
const KEYS = ['site_origin', 'mail_address', 'run_news_on'] as const;
/** The settings as they were, for the other tests. */
async function withMailOpen(work: () => Promise<void>) {
  const was = KEYS.map((k) => [k, sql(`select value from app.setting where key = '${k}'`)] as const);
  const put = (k: string, v: string) => sql(`update app.setting set value = '${v.replace(/'/g, "''")}'::jsonb where key = '${k}'`);
  expect(was.every(([, v]) => v), 'the three settings exist').toBe(true);
  try { put('site_origin', '"https://ads.example.test"'); put('mail_address', '"Test address"'); put('run_news_on', 'true'); await work(); } finally { for (const [k, v] of was) put(k, v); }
}

test('a visitor asks for new run dates, confirms by email and stops them', async ({ page }, info) => {
  const email = `${unique('news')}@example.test`;
  await page.goto('/run-news');
  await expect(page.getByTestId('run-news-form'), 'closed until an Admin opens it').toHaveCount(0);
  await withMailOpen(async () => {
    await page.goto('/run-news?area=mississauga');
    await expect(page.getByLabel('Mississauga', { exact: true })).toBeChecked();
    await page.getByRole('button', { name: 'Email me new dates' }).click();
    await expect(page.getByTestId('run-news-form').getByRole('alert')).toHaveText('Add a valid email address.');
    await look(page, info, 'run news');
    await page.getByTestId('run-news-form').getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('New areas').check();
    await page.getByRole('button', { name: 'Email me new dates' }).click();
    await expect(page.getByTestId('run-news-done')).toBeVisible();
    const state = () => sql(`select (confirmed_at is not null) || ' ' || (stopped_at is not null) from app.run_news where email = '${email}'`);
    expect(state(), 'nothing is agreed by asking').toBe('false false');
    const html = sql(`select html from app.notification_outbox where to_address = '${email}' and code = 'advertiser_run_news_confirm'`), path = /\/run-news\/[^"?\s<]+/.exec(html)?.[0];
    expect(path).toBeTruthy();
    await page.goto(path!);
    expect(state(), 'opening the link agrees to nothing').toBe('false false');
    await look(page, info, 'run news link');
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByTestId('run-news-done')).toBeVisible();
    expect(state()).toBe('true false');
    await page.goto(path!);
    await page.getByRole('button', { name: 'Stop these emails' }).click();
    await expect(page.getByTestId('run-news-done')).toBeVisible();
    expect(state()).toBe('true true');
  });
  expect((await page.request.get('/run-news/not-a-link')).status()).toBe(404);
});

test('Sales plan a sale, an Admin approves the exact words, and nothing leaves', async ({ page }, info) => {
  const name = unique('Sale'), on = sql(`select min(d)::date from generate_series(app.today() + 20, app.today() + 60, '1 day') d where not exists (select 1 from app.promo_event where send_on = d::date) and not exists (select 1 from app.greeting_date where on_date = d::date)`);
  const status = () => sql(`select status from app.promo_event where name = '${name}'`);
  await staffSignIn(page, 'sales');
  await page.goto('/staff/promo-calendar');
  await expect(page.getByRole('status').filter({ hasText: 'Nothing goes out until' })).toBeVisible();
  await page.locator('#k_new').selectOption('sale');
  await page.locator('#n_new').fill(name); await page.locator('#d_new').fill(on); await page.locator('#s_new').fill('Ten percent off in spring');
  await page.locator('#m_new').fill('Book a spring run this week and take ten percent off.'); await page.locator('#p_new').fill('10'); await page.locator('#o_new').fill('50');
  await page.getByRole('button', { name: 'Plan it' }).click();
  await expect.poll(status).toBe('waiting');
  await page.reload();
  const row = page.getByTestId('promo-event').filter({ hasText: name });
  await expect(row).toContainText('Waits for an Admin');
  await expect(row).toContainText('10 percent off, up to $50');
  await expect(row.getByRole('button', { name: 'Approve these words' })).toHaveCount(0);
  await row.getByText('See the email').click();
  await expect(row).toContainText('Book a spring run this week');
  await expect(row, 'our own name for it is not in the email').not.toContainText(`Hi ${name}`);
  await look(page, info, 'promo calendar');
  await page.context().clearCookies();
  await staffSignIn(page, 'admin');
  await page.goto('/staff/promo-calendar');
  await row.getByRole('button', { name: 'Approve these words' }).click();
  await expect.poll(status).toBe('approved');
  await page.request.post(`${process.env.E2E_CONTROL_URL}/tick`);
  expect(sql(`select count(*) from app.notification_outbox where code = 'advertiser_promo_event'`)).toBe('0');
  await page.context().clearCookies();
  await staffSignIn(page, 'operations');
  await page.goto('/staff/promo-calendar');
  await expect(page.getByTestId('promo-event')).toHaveCount(0);
  sql(`delete from app.promo_event where name = '${name}'`);
});

test('reviews show on the site only when one is published, with no name', async ({ page }, info) => {
  const who = unique('review');
  expect(sql(`select count(*) from app.review where status = 'published'`)).toBe('0');
  expect((await page.goto('/reviews'))?.status()).toBe(404);
  await page.goto('/');
  await expect(page.getByTestId('public-reviews')).toHaveCount(0);
  await expect(page.locator('a[href="/reviews"]')).toHaveCount(0);
  expect(await page.content()).not.toContain('aggregateRating');
  sql(`insert into app.advertiser (business_name, contact_name, email) values ('Shop ${who}', 'Sam Sample', '${who}@example.test')`);
  const booking = sql(`insert into app.slot_booking (advertiser_id, area_id, slot_type_id, status) select a.id, r.id, 'door_hanger', 'delivered' from app.advertiser a, app.area r where a.email = '${who}@example.test' and r.slug = 'mississauga' returning id`);
  const press = async (label: string) => {
    await page.goto('/staff/reviews');
    await page.getByRole('row').filter({ hasText: `Shop ${who}` }).getByRole('button', { name: label }).click();
    await expect.poll(() => sql(`select status from app.review where booking_id = '${booking}'`)).toBe(label === 'Publish' ? 'published' : 'hidden');
  };
  try {
    sql(`insert into app.review (booking_id, advertiser_id, rating, body, status) select id, advertiser_id, 5, 'Clear photos from every street.', 'private' from app.slot_booking where id = '${booking}'`);
    await staffSignIn(page, 'admin');
    expect((await page.request.get('/reviews')).status(), 'a private review is never shown').toBe(404);
    await press('Publish');
    expect((await page.goto('/reviews'))?.status()).toBe(200);
    await expect(page.getByTestId('public-reviews')).toContainText('Clear photos from every street.');
    expect(await page.content()).not.toContain(who);
    expect((await page.locator('script[type="application/ld+json"]').allTextContents()).join('')).toContain('"aggregateRating"');
    await look(page, info, 'reviews');
    await page.goto('/');
    await expect(page.getByTestId('public-reviews')).toBeVisible();
    await shape(page, 'home with reviews');
    await page.getByTestId('public-reviews').scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath('home-reviews.png') });
    await press('Hide');
    expect((await page.request.get('/reviews')).status()).toBe(404);
  } finally { sql(`delete from app.review where booking_id = '${booking}'`); }
});

test('Finance see the last digits of a number, and showing it is written down', async ({ page }, info) => {
  const who = unique('mask'), phone = '+1 555 555 0142';
  const id = sql(`insert into app.advertiser (business_name, contact_name, email, phone) values ('Shop ${who}', 'Sam Sample', '${who}@example.test', '${phone}') returning id`);
  const shows = () => sql(`select count(*) from app.audit_log where action = 'phone.show' and (subject like '%${id}%' or detail::text like '%${id}%')`);
  await staffSignIn(page, 'finance');
  await page.goto(`/staff/advertisers/${id}`);
  const hidden = page.getByTestId('phone-hidden').first();
  await expect(hidden).toContainText('Ends in 0142');
  expect(await page.content()).not.toMatch(/555[ -]?555[ -]?0142|5555550142/);
  await look(page, info, 'advertiser as Finance');
  expect(shows()).toBe('0');
  await hidden.getByRole('button', { name: 'Show the number' }).click();
  await expect(page.getByTestId('phone-shown').first()).toContainText(/555.*555.*0142/);
  expect(shows()).toBe('1');
  await page.context().clearCookies();
  await staffSignIn(page, 'sales');
  await page.goto(`/staff/advertisers/${id}`);
  await expect(page.getByTestId('phone-hidden')).toHaveCount(0);
});

test('an advertiser finds only their own, and a file goes on after a lost connection and a refresh', async ({ page, context }, info) => {
  const email = `${unique('find')}@example.test`, other = `${unique('other')}@example.test`;
  const book = (to: string) => sql(`insert into app.slot_booking (advertiser_id, area_id, slot_type_id, status) select a.id, r.id, 'door_hanger', 'requested' from app.advertiser a, app.area r where a.email = '${to}' and r.slug = 'mississauga' returning number`);
  await page.goto('/sign-up');
  await page.getByLabel('Your name').fill('Avery Account');
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Create my account' }).click();
  await expect(page.getByRole('status').filter({ hasText: /check your email/i })).toBeVisible();
  await page.goto(emailLink(email, 'account_confirm_email'));
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await page.getByLabel(/^Password/).fill('a-long-test-password');
  await page.getByRole('button', { name: 'Save my password' }).click();
  await expect(page).toHaveURL(/\/account\?saved=password$/);
  sql(`insert into app.advertiser (business_name, contact_name, email) values ('Other shop', 'Oli Other', '${other}')`);
  const mine = book(email), theirs = book(other);
  await page.goto('/account');
  const box = page.getByTestId('account-search');
  await box.getByLabel('Search your account').fill(mine);
  await expect(box.getByRole('link', { name: new RegExp(mine) })).toBeVisible();
  await look(page, info, 'account search');
  await box.getByLabel('Search your account').fill(theirs);
  await expect(box.getByRole('status')).toContainText('Nothing of yours has');
  await box.getByLabel('Search your account').fill('mississauga');
  await expect(box.getByRole('link', { name: new RegExp(mine) })).toBeVisible();
  await expect(box).not.toContainText(theirs);
  const anon = await (await context.browser()!.newContext()).request.get(new URL('/api/search/mine?q=mississauga', page.url()).href);
  expect(await anon.text()).not.toMatch(/AR-\d/);

  // the connection is lost while the file waits, the page is refreshed, and the file still arrives, once
  await page.route('**/api/artwork', (r) => r.abort());
  await page.getByTestId('artwork-input').first().setInputFiles({ name: 'after refresh.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByTestId('artwork').first()).toContainText(/0 of 1 sent|after refresh/);
  const files = () => sql(`select count(*) from app.artwork_file f join app.slot_booking b on b.id = f.booking_id where b.number = '${mine}'`);
  expect(files()).toBe('0');
  await page.reload();
  await page.unroute('**/api/artwork');
  await expect.poll(files, { timeout: 60_000 }).toBe('1');
  await page.reload();
  await expect(page.getByRole('link', { name: 'after refresh.png' })).toBeVisible();
});

test('a visitor can speak a long answer', async ({ page }, info) => {
  const r = await page.goto('/request');
  expect(r?.headers()['permissions-policy']).toContain('microphone=(self)');
  await page.locator('#rq-message').focus();
  const speak = page.getByRole('button', { name: /speak/i });
  await expect(speak).toBeVisible();
  await axe(page, 'request with the Speak button');
  await page.screenshot({ path: info.outputPath('speak.png') });
});
