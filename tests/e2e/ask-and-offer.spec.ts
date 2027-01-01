import { expect, type Page } from '@playwright/test';
import { axe, clearVisitorLimit, shape, sql, staffSignIn, test, unique } from './helpers';

// 0176: staff ask, the advertiser answers on their page; staff propose a run date, the advertiser accepts; a person who wants to deliver.
test.beforeEach(() => { clearVisitorLimit(); sql(`delete from app.rate_limit_hits`); });
test.afterEach(async ({ page }) => { await page.request.post(`${process.env.E2E_CONTROL_URL}/tick`); });
test.setTimeout(120_000);
const as = async (page: Page, role: Parameters<typeof staffSignIn>[1]) => { await page.goto('about:blank'); await page.context().clearCookies(); await staffSignIn(page, role); };
const snap = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${page.viewportSize()!.width}.jpg`, type: 'jpeg', quality: 60, fullPage: true }); };
const saved = (page: Page) => expect(page.getByRole('status').filter({ hasText: /Saved\./ }).first()).toBeVisible();

test('a question and its answer, then a new run date and a yes', async ({ page }) => {
  const email = `${unique('ask')}@example.test`;
  const [run, next] = sql(`insert into app.run (area_id, run_date, capacity) select a.id, greatest(max(r.run_date), current_date + 45) + g, 20 from app.area a cross join generate_series(1, 2) g left join app.run r on r.area_id = a.id where a.slug = 'oakville' group by a.id, g order by g returning id`).split('\n');
  const r = await page.request.post('/api/lead', { data: { kind: 'slot_request', name: 'Ava Asker', business: 'Asker Dental', email, area: 'oakville', industry: 'other', run_id: run }, headers: { 'sec-fetch-site': 'same-origin' } });
  expect(r.ok()).toBe(true);
  const [id, token] = sql(`select b.id || '|' || b.public_token from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${email}'`).split('|') as [string, string];
  await as(page, 'sales');
  await page.goto(`/staff/bookings/${id}`);
  await page.getByText('Ask for more information', { exact: true }).click();
  await page.getByLabel('What you need to know').fill('North or south of Dundas?');
  await snap(page, 'staff-ask');
  await page.getByRole('button', { name: 'Send the question' }).click();
  await saved(page);
  await page.goto(`/my-request/${token}#question`);
  await expect(page.getByText('North or south of Dundas?')).toBeVisible();
  await axe(page, 'question'); await shape(page, 'question'); await snap(page, 'question');
  await page.getByLabel('Your answer').fill('North, please');
  await page.getByRole('button', { name: 'Send my answer' }).click();
  await expect(page.getByText(/Our team has your answer/).or(page.getByRole('heading', { name: 'We have a question' })).first()).toBeVisible();
  await expect.poll(() => sql(`select info_answer from app.slot_booking where id = '${id}'`)).toBe('North, please');
  sql(`update app.slot_booking set status = 'quoted' where id = '${id}'`); sql(`update app.slot_booking set status = 'booked' where id = '${id}'`);
  await as(page, 'sales');
  await page.goto(`/staff/bookings/${id}?tab=run`);
  await page.getByLabel('New run date').selectOption(next!);
  await page.getByLabel('Why (the advertiser reads this)').fill('The printer needs two more days.');
  await snap(page, 'staff-offer');
  await page.getByRole('button', { name: 'Ask the advertiser' }).click();
  await saved(page);
  await page.goto(`/my-request/${token}#offer`);
  await axe(page, 'offer'); await shape(page, 'offer'); await snap(page, 'offer');
  await page.getByRole('button', { name: 'Move my slot' }).click();
  await expect.poll(() => sql(`select run_id from app.slot_booking where id = '${id}'`)).toBe(next);
});

test('a person who wants to deliver goes to Operations and becomes a distributor', async ({ page }) => {
  const email = `${unique('deliver')}@example.test`;
  const r = await page.request.post('/api/lead', { data: { kind: 'contact', name: 'Dan Door', email, service: 'Deliver for AdRunners', message: 'I have weekends free.' }, headers: { 'sec-fetch-site': 'same-origin' } });
  expect(r.ok()).toBe(true);
  expect(sql(`select string_agg(code, ',') from app.notification_outbox where to_address = '${email}'`)).toBe('distributor_application_received');
  await as(page, 'operations');
  await page.goto('/staff/leads');
  const row = page.getByTestId('lead-row').filter({ hasText: 'Dan Door' }).first();
  await expect(row).toContainText('Wants to deliver for us');
  await snap(page, 'leads-deliver');
  await row.getByRole('button', { name: 'Accept as a distributor' }).click();
  await expect.poll(() => sql(`select count(*) from app.distributor where email = '${email}'`)).toBe('1');
  await expect.poll(() => sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'distributor_approved'`)).toBe('1');
});

test('staff find a real person under Spam and take them out', async ({ page }) => {
  const email = `${unique('spam')}@example.test`, name = unique('Pat Pitch');
  const r = await page.request.post('/api/lead', { data: { kind: 'contact', name, email, message: 'We offer SEO services for your business' }, headers: { 'sec-fetch-site': 'same-origin' } });
  expect(r.ok()).toBe(true);
  await as(page, 'sales');
  await page.goto('/staff/leads');
  await page.getByTestId('leads-spam').getByText(/^Spam \(/).click();
  const row = page.getByTestId('lead-row').filter({ hasText: name });
  await row.getByText('Details and status').click();
  await snap(page, 'leads-spam');
  await row.getByRole('button', { name: 'Not spam' }).click();
  await expect.poll(() => sql(`select status from app.lead where email = '${email}'`)).toBe('new');
});
