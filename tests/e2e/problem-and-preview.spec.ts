import { expect, type Page } from '@playwright/test';
import { axe, clearVisitorLimit, shape, sql, staffSignIn, test, unique } from './helpers';

// 0189: staff read the quote email before it goes; the advertiser reports a problem, Operations answer it, and both read it.
test.beforeEach(() => { clearVisitorLimit(); sql(`delete from app.rate_limit_hits`); });
test.setTimeout(120_000);
const as = async (page: Page, role: Parameters<typeof staffSignIn>[1]) => { await page.goto('about:blank'); await page.context().clearCookies(); await staffSignIn(page, role); };
const snap = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${page.viewportSize()!.width}.jpg`, type: 'jpeg', quality: 60, fullPage: true }); };

test('the quote before it goes, then a problem and its answer', async ({ page }) => {
  const email = `${unique('problem')}@example.test`;
  const run = sql(`insert into app.run (area_id, run_date, capacity) select a.id, greatest(max(r.run_date), current_date + 45) + 1, 20 from app.area a left join app.run r on r.area_id = a.id where a.slug = 'oakville' group by a.id returning id`).split('\n')[0]!;
  const r = await page.request.post('/api/lead', { data: { kind: 'slot_request', name: 'Pia Problem', business: 'Problem Dental', email, area: 'oakville', industry: 'other', run_id: run }, headers: { 'sec-fetch-site': 'same-origin' } });
  expect(r.ok()).toBe(true);
  const [id, token] = sql(`select b.id || '|' || b.public_token from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${email}'`).split('|') as [string, string];
  await as(page, 'sales');
  await page.goto(`/staff/bookings/${id}?tab=money`);
  await expect(page.getByTestId('quote-missing')).toBeVisible();
  await page.getByLabel('Price before HST, dollars').fill('400');
  await page.getByLabel('Note for the advertiser').fill('Two sides in colour.');
  await page.getByRole('button', { name: 'See the email first' }).click();
  const preview = page.getByTestId('quote-preview');
  await expect(preview).toContainText(email); await expect(preview).toContainText('$452'); await expect(preview).toContainText('Two sides in colour.');
  await expect(preview).not.toContainText(token);
  await axe(page, 'quote-preview'); await shape(page, 'quote-preview'); await snap(page, 'quote-preview');
  expect(sql(`select status || ' ' || (select count(*) from app.notice where booking_id = b.id and code = 'advertiser_quote_ready') from app.slot_booking b where id = '${id}'`)).toBe('requested 0');

  sql(`update app.slot_booking set status = 'quoted' where id = '${id}'`); sql(`update app.slot_booking set status = 'booked' where id = '${id}'`);
  await page.goto(`/my-request/${token}#problem`);
  await page.getByLabel('A safety concern').check();
  await expect(page.getByText(/Call 911 first/)).toBeVisible();
  await page.getByLabel('Something was damaged').check();
  await page.getByLabel('What happened').fill('The gate latch is bent.');
  await axe(page, 'problem'); await shape(page, 'problem'); await snap(page, 'problem');
  await page.getByRole('button', { name: 'Send my report' }).click();
  await expect(page.getByTestId('problems')).toContainText('The gate latch is bent.');
  const incident = sql(`select id from app.incident where booking_id = '${id}'`);
  await as(page, 'operations');
  await page.goto(`/staff/incidents#i-${incident}`);
  const row = page.getByTestId('incident-row').filter({ hasText: 'The gate latch is bent.' });
  await row.getByText('Settle it', { exact: true }).click();
  await row.getByLabel('Note for the team', { exact: true }).fill('Crew lead called');
  await row.getByLabel('What the advertiser reads', { exact: true }).fill('We fixed the latch today.');
  await axe(page, 'incident'); await shape(page, 'incident'); await snap(page, 'incident');
  await row.getByRole('button', { name: 'Settle', exact: true }).click();
  await expect.poll(() => sql(`select status || ' ' || answer from app.incident where id = '${incident}'`)).toBe('resolved We fixed the latch today.');
  await page.goto(`/my-request/${token}#problem`);
  await expect(page.getByTestId('problems')).toContainText('Our answer: We fixed the latch today.');
  await expect(page.getByText('Crew lead called')).toHaveCount(0);
  await snap(page, 'problem-answer');
  await page.request.post(`${process.env.E2E_CONTROL_URL}/tick`);
  await expect.poll(() => sql(`select string_agg(code, ',' order by code) from app.notification_outbox where to_address = '${email}' and code like '%problem%'`)).toBe('advertiser_problem_received,advertiser_problem_settled');
});

test('two accounts that both sign in are joined only after a yes', async ({ page }) => {
  const a = `${unique('old')}@example.test`, b = `${unique('kept')}@example.test`;
  const add = (email: string, name: string) => sql(`insert into app.advertiser (email, contact_name, auth_user_id) values ('${email}', '${name}', gen_random_uuid()) returning id`).split('\n')[0]!;
  const from = add(a, 'Olga Older'), into = add(b, 'Kim Kept');
  await as(page, 'admin');
  await page.goto(`/staff/advertisers/${into}`);
  await page.getByLabel('Id of the duplicate').fill(from);
  await page.getByRole('button', { name: 'Merge it into this one' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Both accounts have a sign-in' })).toContainText(`Olga Older (${a}) and Kim Kept (${b})`);
  expect(sql(`select count(*) from app.advertiser_sign_in where advertiser_id = '${into}'`)).toBe('0');
  await expect(page.getByLabel('Id of the duplicate')).toHaveValue(from);
  await page.getByLabel('They are the same person').check();
  await page.getByRole('button', { name: 'Merge it into this one' }).click();
  await expect.poll(() => sql(`select count(*) from app.advertiser_sign_in where advertiser_id = '${into}'`)).toBe('2');
});
