import { expect } from '@playwright/test';
import { axe, shape, sql, staffSignIn, test, unique } from './helpers';

// Calls people book themselves (0191): from a slot request and from a lead's link, changed and cancelled on the same page, seen and settled by staff,
// with the calendar file on the emails. SHOTS=<folder> keeps a picture of each page.
const shot = async (page: import('@playwright/test').Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${page.viewportSize()!.width}.png`, fullPage: true }); };
const as = async (page: import('@playwright/test').Page, role: Parameters<typeof staffSignIn>[1]) => { await page.goto('about:blank'); await page.context().clearCookies(); await staffSignIn(page, role); };
const files = (to: string, code: string) => sql(`select coalesce(convert_from(decode(files -> 0 ->> 'content', 'base64'), 'UTF8'), 'none') from app.notification_outbox where to_address = '${to}' and code = '${code}' order by created_at desc limit 1`).replace(/\r/g, '');

test('an advertiser books, moves and cancels a call, and staff see it', async ({ page }) => {
  test.setTimeout(150_000);
  const mail = `${unique('call')}@people.example`, token = sql(`select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`);
  sql(`with a as (insert into app.advertiser (email, contact_name, phone) values ('${mail}', 'Casey Caller', '416 555 0143') returning id),
    l as (insert into app.lead (name, email, phone, kind, status, advertiser_id) select 'Casey Caller', '${mail}', '416 555 0143', 'slot_request', 'contacted', id from a returning id, advertiser_id)
    insert into app.slot_booking (number, public_token, advertiser_id, lead_id, slot_type_id, status, quantity) select 'AR-' || upper(right('${token}', 6)), '${token}', advertiser_id, id, 'door_hanger', 'requested', 2500 from l`);
  sql(`delete from app.call_booking; delete from app.rate_limit_hits where key like 'call%'; update app.setting set value = value || '{"days": {"1": ["10:00","16:00"], "2": ["10:00","16:00"], "3": ["10:00","16:00"], "4": ["10:00","16:00"], "5": ["10:00","16:00"]}, "off": []}' where key = 'call_hours'`);

  await page.goto(`/my-request/${token}`);
  await page.getByRole('link', { name: 'Pick a time for a call' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Pick a time for a call' })).toBeVisible();
  await shape(page, 'call page'); await axe(page, 'call page'); await shot(page, 'call-pick');
  const form = page.getByTestId('call-form');
  await form.getByRole('group', { name: '1. Pick a day' }).locator('label').nth(1).click();
  await form.getByText('10:15 a.m.', { exact: true }).click();
  await form.getByLabel('What is it about?').fill('Two areas at once');
  await form.getByRole('button', { name: 'Book the call' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your call is booked' })).toBeVisible();
  await expect(page.getByTestId('call-page')).toContainText('10:15 a.m.'); await expect(page.getByTestId('call-page')).toContainText('ends in 43'); await expect(page.getByTestId('call-page')).not.toContainText('0143');
  await shape(page, 'booked call'); await axe(page, 'booked call'); await shot(page, 'call-booked');
  const invite = files(mail, 'call_booked');
  expect(invite).toContain('METHOD:REQUEST'); expect(invite).toMatch(/DTSTART;TZID=America\/Toronto:\d{8}T101500/); expect(invite).toContain('SEQUENCE:0');
  const ics = await page.request.get(`/call/${token}/calendar`);
  expect(ics.headers()['content-type']).toContain('text/calendar'); expect(await ics.text()).toContain('METHOD:PUBLISH');

  // moved: the same entry with a higher number
  await page.getByRole('button', { name: 'Change the time' }).click();
  await page.getByTestId('call-form').getByText('11:30 a.m.', { exact: true }).click();
  await page.getByRole('button', { name: 'Move the call' }).click();
  await expect(page.getByTestId('call-page')).toContainText('11:30 a.m.'); await expect(page.getByTestId('call-calendar')).toBeVisible();
  const moved = files(mail, 'call_booked'); expect(moved).toContain('SEQUENCE:1'); expect(moved).toMatch(/T113000/); expect(moved.match(/UID:.*/)![0]).toBe(invite.match(/UID:.*/)![0]);
  await page.goto(`/my-request/${token}`);
  await expect(page.getByTestId('request-call')).toContainText('11:30 a.m.'); await shape(page, 'request with a call'); await shot(page, 'request-call');

  // Sales see it, with its To do; Finance do not
  await as(page, 'sales');
  const url = sql(`select url from app.todo where kind = 'call_booked' and done_at is null order by created_at desc limit 1`);
  await page.goto(url);
  const row = page.getByTestId('booked-calls').getByRole('listitem').filter({ hasText: 'Casey Caller' });
  await expect(row).toContainText('11:30 a.m.'); await expect(row).toContainText('Two areas at once'); await expect(row.getByRole('button', { name: 'Call', exact: true })).toBeVisible();
  await page.getByTestId('call-hours').locator('summary').click();
  await shape(page, 'staff calls'); await axe(page, 'staff calls'); await shot(page, 'staff-calls');
  await page.getByLabel('Monday from').fill('09:00'); await page.getByLabel('Days off').fill('2099-01-01');
  await page.getByRole('button', { name: 'Save the hours' }).click();
  await expect.poll(() => sql(`select value -> 'days' -> '1' ->> 0 || ' ' || (value -> 'off' ->> 0) from app.setting where key = 'call_hours'`)).toBe('09:00 2099-01-01');
  await as(page, 'finance'); await page.goto('/staff/phone');
  await expect(page.getByRole('heading', { level: 1, name: 'Texts and calls' })).toBeVisible(); await expect(page.getByRole('heading', { name: 'Booked calls', exact: true })).toHaveCount(0); await expect(page.getByTestId('call-hours')).toHaveCount(0);

  // cancelled by them: out of the calendar, and the To do is closed
  await page.goto(`/call/${token}`);
  await page.getByRole('button', { name: 'Cancel the call' }).click(); await page.getByRole('button', { name: 'Yes, cancel the call' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Your call is cancelled' })).toBeVisible(); await expect(page.getByTestId('call-form')).toBeVisible();
  const off = files(mail, 'call_cancelled'); expect(off).toContain('METHOD:CANCEL'); expect(off).toContain('SEQUENCE:2');
  expect(sql(`select count(*) from app.todo where kind = 'call_booked' and done_at is null and url = '${url}'`)).toBe('0');
});

test('Sales send a lead the link, Operations see who wants to deliver, and a wrong link is a 404', async ({ page }) => {
  test.setTimeout(120_000);
  const mail = `${unique('lead')}@people.example`, drive = `${unique('drive')}@people.example`;
  const id = sql(`insert into app.lead (name, email, phone, kind, status) values ('Lena Lead', '${mail}', '416 555 0144', 'contact', 'new') returning id`), d = sql(`insert into app.lead (name, email, phone, kind, status, wants) values ('Dara Driver', '${drive}', '416 555 0145', 'contact', 'new', 'deliver') returning id`);
  sql(`delete from app.call_booking; delete from app.rate_limit_hits where key like 'call%'`);
  await as(page, 'sales'); await page.goto(`/staff/leads?lead=${id}`);
  const card = page.locator(`#lead-${id}`);
  await card.getByRole('button', { name: 'Email the link to book a call' }).click();
  await expect.poll(() => sql(`select count(*) from app.notification_outbox where to_address = '${mail}' and code = 'call_link'`)).toBe('1');
  await shape(page, 'leads'); await shot(page, 'leads');
  expect(sql(`select html from app.notification_outbox where to_address = '${mail}' and code = 'call_link'`)).toContain(`/call/${sql(`select call_token from app.lead where id = '${id}'`)}`);

  const token = sql(`select app.call_link('${d}')`);
  await page.goto(`/call/${token}`); await expect(page.getByText('A person in Operations calls you about delivering for us.')).toBeVisible();
  await page.getByTestId('call-form').getByRole('group', { name: '2. Pick a time' }).locator('label').first().click();
  await page.getByRole('button', { name: 'Book the call' }).click(); await expect(page.getByRole('heading', { level: 1, name: 'Your call is booked' })).toBeVisible();
  sql(`update app.call_booking set starts_at = now() - interval '1 hour', ends_at = now() - interval '45 minutes' where lead_id = '${d}'`);
  await page.goto('/staff/phone'); await expect(page.getByText('Dara Driver')).toHaveCount(0);
  await as(page, 'operations'); await page.goto('/staff/phone');
  await page.getByTestId('booked-calls').getByRole('button', { name: 'We spoke' }).click();
  await expect.poll(() => sql(`select status from app.call_booking where lead_id = '${d}'`)).toBe('done');
  expect((await page.goto(`/call/${'0'.repeat(64)}`))!.status()).toBe(404); expect((await page.goto('/call/short'))!.status()).toBe(404);
});
