import { expect, type Page } from '@playwright/test';
import { axe, clearVisitorLimit, PNG, shape, sql, staffSignIn, test, unique } from './helpers';

// What the door hanger did for its advertiser: design it, put it on a request, scan the code, a campaign page with an
// enquiry, the results and the return, the next run, and the waitlist of a taken industry.
test.beforeEach(() => { clearVisitorLimit(); sql(`delete from app.rate_limit_hits where key ~ '^(scan|land|results|design|waitlist)'`); });
const jobs = (page: Page, list: string[]) => page.request.post(`${process.env.E2E_CONTROL_URL}/tick`, { data: { jobs: list } });
const ORIGIN = () => ({ origin: process.env.E2E_BASE_URL! });
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

async function ask(page: Page, email: string, extra: Record<string, unknown> = {}): Promise<{ id: string; token: string }> {
  const r = await page.request.post('/api/lead', { data: { kind: 'slot_request', name: 'Rita Results', business_name: 'Rita Plumbing', email, phone: '905 555 0142', area: 'oakville', industry: 'other', quantity: 2500, ...extra }, headers: ORIGIN() });
  expect(r.ok()).toBe(true);
  const [id, token] = sql(`select b.id || ' ' || b.public_token from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${email}' order by b.created_at desc limit 1`).split(' ') as [string, string];
  return { id, token };
}
/** Paid ($400) and delivered. The status rules have their own tests, so the walk through every status is skipped here. */
const deliver = (id: string) => sql(`insert into app.payment (kind, method, reference, status, amount_cents, captured_cents) select 'charge', 'etransfer', number, 'succeeded', 40000, 40000 from app.slot_booking where id = '${id}';
  alter table app.slot_booking disable trigger user; update app.slot_booking set status = 'delivered' where id = '${id}'; alter table app.slot_booking enable trigger user;
  insert into app.status_history (entity, entity_id, from_status, to_status) values ('slot_booking', '${id}', 'printed', 'delivered')`);

test('design a hanger, put it on a request, and its QR code is counted and leads to the website', async ({ page, playwright }) => {
  await page.goto('/design');
  await page.getByTestId('cookie-bar').getByRole('button').last().click();
  await expect(page.getByTestId('templates').getByRole('button')).toHaveCount(17);
  await expect(page.getByTestId('templates').locator('svg')).toHaveCount(17);
  await axe(page, '/design start'); await shape(page, '/design start');
  await page.getByRole('button', { name: 'Plumbing' }).click();
  await page.getByLabel('Headline').fill('Leak today? Fixed today.');
  await page.getByLabel('Your offer').fill('20 dollars off your first visit');
  await page.getByLabel('Business name').fill('Rita Plumbing');
  await expect(page.getByTestId('print-checks')).toContainText('to fix before print');
  await page.getByLabel('Phone').fill('905 555 0142');
  await page.getByLabel('Web address').fill('rita.example.test');
  await expect(page.getByTestId('print-checks')).toContainText('Ready');
  await page.getByRole('tab', { name: 'Pictures' }).click();
  await page.getByLabel('Add your logo').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByAltText('Your logo')).toBeVisible();
  await page.getByRole('tab', { name: 'Layout' }).click();
  await page.getByRole('button', { name: '4 x 9 in' }).click();
  await axe(page, '/design'); await shape(page, '/design');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download the print file' }).click()]);
  expect(file.suggestedFilename()).toBe('rita-plumbing-4x9.pdf');
  // kept on this device: a reload opens the same design
  await page.waitForTimeout(600); await page.reload();
  await expect(page.getByLabel('Headline')).toHaveValue('Leak today? Fixed today.');
  await page.getByRole('button', { name: 'Use this on my request' }).click();
  await expect(page.getByTestId('design-where').getByRole('link', { name: 'Send a slot request' })).toBeVisible();

  const { id, token } = await ask(page, `${unique('des')}@example.test`);
  await page.goto(`/my-request/${token}`);
  await page.getByRole('link', { name: 'Open my design' }).click();
  await page.getByRole('button', { name: /^Use this on AR-/ }).click();
  await expect(page.getByTestId('design-attached')).toContainText('opens rita.example.test');
  expect(sql(`select count(*) from app.artwork_file where booking_id = '${id}' and content_type = 'application/pdf'`)).toBe('1');
  await page.getByRole('link', { name: 'Open my request' }).click();
  await expect(page.getByTestId('results-code')).toBeVisible();
  await expect(page.getByLabel('Web address')).toHaveValue('https://rita.example.test');
  await axe(page, '/my-request with results'); await shape(page, '/my-request with results');
  await page.getByLabel('Web address').fill('http://rita.example.test');
  await page.getByTestId('results-code').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('results-code')).toContainText('must start with https');

  const code = sql(`select code from app.scan_link where booking_id = '${id}'`);
  const anon = await playwright.request.newContext({ baseURL: process.env.E2E_BASE_URL, extraHTTPHeaders: { 'user-agent': PHONE, 'cf-connecting-ip': '203.0.113.9' } });
  const hit = await anon.get(`/q/${code}`, { maxRedirects: 0 });
  expect([hit.status(), hit.headers().location]).toEqual([302, 'https://rita.example.test']);
  await anon.get(`/q/${code}`, { maxRedirects: 0 });
  expect(sql(`select device || ' ' || hits || ' ' || visitors from app.result_day where booking_id = '${id}' and kind = 'scan'`)).toBe('phone 2 1');
  expect((await anon.get('/q/zzzzzzz', { maxRedirects: 0 })).status()).toBe(404);
  for (const [f, head] of [['svg', '<svg'], ['png', '\x89PNG'], ['pdf', '%PDF']] as const) expect((await (await anon.get(`/api/qr/${code}/${f}`)).body()).toString('latin1').startsWith(head)).toBe(true);
  await anon.dispose();
});

test('a campaign page: written, checked once by staff, live, an enquiry reaches the advertiser, results and return, then the next run', async ({ page, browser }) => {
  const email = `${unique('land')}@example.test`, { id, token } = await ask(page, email, { landing_page: true });
  await page.goto(`/my-request/${token}`);
  const editor = page.getByTestId('page-editor');
  await editor.getByLabel('Headline').fill('A dry basement by Friday');
  await editor.getByLabel('Your offer').fill('Free check of your sump pump this month');
  await editor.getByLabel('Point 1').fill('We come to you');
  await editor.getByLabel('Offer code (optional)').fill('DRY10');
  await editor.getByTestId('page-photo-input').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PNG });
  await expect(editor.getByRole('button', { name: 'Remove the photo' })).toBeVisible();
  await axe(page, 'page editor'); await shape(page, 'page editor');
  await editor.getByRole('button', { name: 'Publish' }).click();
  await expect(editor).toContainText('Sent to us for a quick check');
  const slug = sql(`select slug from app.landing_page where booking_id = '${id}'`);
  expect((await page.request.get(`/c/${slug}`)).status()).toBe(404);

  await staffSignIn(page, 'sales');
  await page.goto('/staff/results');
  await expect(page.getByTestId('page-checks')).toContainText('Rita Plumbing');
  await axe(page, '/staff/results'); await shape(page, '/staff/results');
  await page.goto(`/staff/bookings/${id}?tab=run`);
  const staffPage = page.getByRole('tabpanel').getByTestId('staff-page'); // a freshly loaded page can hold a second, hidden copy of itself
  await staffPage.getByRole('button', { name: 'Approve and publish' }).click();
  await expect(staffPage).toContainText('Your page is live.');
  await axe(page, 'staff booking results');

  const visitor = await browser.newContext({ baseURL: process.env.E2E_BASE_URL, viewport: page.viewportSize(), userAgent: PHONE }), v = await visitor.newPage();
  await v.goto(`/q/${sql(`select code from app.scan_link where booking_id = '${id}'`)}`);
  await expect(v).toHaveURL(new RegExp(`/c/${slug}$`));
  await expect(v.getByRole('heading', { level: 1 })).toHaveText('A dry basement by Friday');
  expect(await v.locator('meta[name=robots]').first().getAttribute('content')).toContain('noindex');
  await axe(v, '/c page'); await shape(v, '/c page');
  const form = v.getByTestId('landing-form');
  await form.getByLabel('Your name').fill('Jo Example'); await form.getByLabel('Email').fill('jo@example.test'); await form.getByLabel('Message (optional)').fill('Can you come on Saturday?');
  await form.getByRole('button', { name: 'Send message' }).click();
  await expect(form).toContainText('Tick the box');
  await form.getByRole('checkbox').check(); await form.getByRole('button', { name: 'Send message' }).click();
  await expect(v.getByTestId('landing-sent')).toContainText('Rita Plumbing');
  await jobs(page, ['notices']);
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'advertiser_landing_enquiry' and html like '%jo@example.test%'`)).toBe('1');

  deliver(id);
  await page.goto(`/my-request/${token}`);
  await expect(page.getByTestId('results-numbers')).toContainText('Cost per enquiry$400.00');
  await expect(page.getByTestId('results-enquiries')).toContainText('Can you come on Saturday?');
  await page.getByLabel('New jobs').fill('4'); await page.getByLabel('Average job ($)').fill('250');
  await page.getByRole('button', { name: 'Work it out' }).click();
  await expect(page.getByTestId('return')).toContainText('$2.5 back for every $1');
  await axe(page, 'results'); await shape(page, 'results');
  // the email 7 days on, once
  sql(`update app.status_history set at = now() - interval '8 days' where entity_id = '${id}'`);
  await jobs(page, ['results', 'results', 'notices']);
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'advertiser_results_first'`)).toBe('1');
  await page.getByTestId('book-again').click();
  await expect(page.getByLabel('Business name')).toHaveValue('Rita Plumbing');
  await expect(page.locator('#rq-area')).toHaveValue('oakville');

  sql(`update app.landing_page set ends_on = current_date - 2 where booking_id = '${id}'`);
  await v.goto(`/c/${slug}`);
  await expect(v.getByRole('heading', { level: 1 })).toHaveText('This offer has ended');
  await axe(v, '/c ended'); await visitor.close();
});

test('a taken industry: other options and the waitlist, then the place that opens is held for the first in line', async ({ page }) => {
  const run = sql(`insert into app.run (area_id, run_date, capacity) select a.id, (select d::date from generate_series(current_date + 200, current_date + 900, interval '1 day') d where not exists (select 1 from app.run r where r.area_id = a.id and r.run_date = d::date) order by random() limit 1), 5 from app.area a where a.slug = 'oakville' returning id`).split('\n')[0]!;
  const a = await ask(page, `${unique('first')}@example.test`, { industry: 'dental', run_id: run });
  sql(`update app.slot_booking set status = 'booked' where id = '${a.id}'`);
  const email = `${unique('wait')}@example.test`;
  await page.goto(`/request?area=oakville&run=${run}`);
  await page.locator('#rq-industry').selectOption('dental');
  const box = page.getByTestId('availability');
  await expect(box).toContainText('is taken on this run');
  await expect(box).toContainText('Available right now');
  await page.getByLabel('Name for the waitlist').fill('Wanda Waits'); await page.getByLabel('Email for the waitlist').fill(email);
  await axe(page, 'availability'); await shape(page, 'availability');
  await box.getByRole('button', { name: 'Join the waitlist' }).click();
  await expect(page.getByTestId('waitlist-joined')).toContainText('first in line');
  await staffSignIn(page, 'operations');
  await page.goto('/staff/runs');
  await expect(page.getByTestId('staff-waitlist')).toContainText('Wanda Waits');
  await axe(page, 'staff waitlist');

  sql(`update app.slot_booking set status = 'cancelled' where id = '${a.id}'`);
  await jobs(page, ['waitlist', 'waitlist']);
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'advertiser_waitlist_open'`)).toBe('1');
  const link = /\/waitlist\/[0-9a-f]{64}/.exec(sql(`select html from app.notification_outbox where to_address = '${email}' and code = 'advertiser_waitlist_open'`))![0];
  // held: nobody else can take it
  const other = await page.request.post('/api/lead', { data: { kind: 'slot_request', name: 'Olly Other', email: `${unique('oth')}@example.test`, area: 'oakville', industry: 'dental', run_id: run }, headers: ORIGIN() });
  expect(other.status()).toBe(409);
  await page.goto(link);
  await axe(page, '/waitlist'); await shape(page, '/waitlist');
  await page.getByRole('link', { name: 'Take this place' }).click();
  await expect(page.getByTestId('held')).toContainText('held for you until');
  await expect(page.getByLabel('Your name')).toHaveValue('Wanda Waits');
  await page.getByLabel('Business name').fill('Wanda Dental');
  await page.getByRole('button', { name: 'Send slot request' }).click();
  await expect(page).toHaveURL(/\/my-request\/[0-9a-f]{64}/);
  expect(sql(`select status from app.waitlist where email = '${email}'`)).toBe('claimed');
});
