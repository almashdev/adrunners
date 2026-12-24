import { expect, test, type Page } from '@playwright/test';
import { axe, clearVisitorLimit, shape, sql, staffSignIn, unique } from './helpers';

// The print journey (0092, 0093): Operations open a run, make the print order from its approved proof and send it; the
// printer opens the private link, sends a price, staff agree it, the printer prints and ships, the prints arrive and the
// cost waits as a bill for an Admin. Then a run date moves and the business on it is told.
test.beforeEach(() => { clearVisitorLimit(); sql(`delete from app.rate_limit_hits where key like 'print_%'`); });
const tick = (page: Page) => page.request.post(`${process.env.E2E_CONTROL_URL}/tick`);
const saved = (page: Page, words: string | RegExp = /Saved\./) => expect(page.getByRole('status').filter({ hasText: words }).first()).toBeVisible();

/** A booked slot with an approved proof, alone on a new run a few months ahead. */
async function readySlot(page: Page, email: string): Promise<{ run: string; booking: string }> {
  const run = sql(`insert into app.run (area_id, run_date, capacity) select a.id, d.day, 8 from app.area a, (select (current_date + 150 + g)::date as day from generate_series(1, 900) g) d
    where a.slug = 'oakville' and not exists (select 1 from app.run x where x.area_id = a.id and date_trunc('month', x.run_date) = date_trunc('month', d.day)) order by d.day limit 1 returning id`);
  const r = await page.request.post('/api/lead', { data: { kind: 'slot_request', name: 'Dana Doors', business_name: 'Test Doors Co', email, area: 'oakville', industry: 'other', run_id: run }, headers: { origin: process.env.E2E_BASE_URL! } });
  expect(r.ok()).toBe(true);
  const booking = sql(`select b.id from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${email}'`);
  sql(`update app.slot_booking set quantity = 2500, quote_cents = 40000, base_cents = 40000, tax_cents = 5200, status = 'quoted' where id = '${booking}'`);
  sql(`update app.slot_booking set status = 'booked', paid_at = now(), artwork_status = 'received', proof_status = 'approved' where id = '${booking}'`);
  sql(`insert into app.artwork_file (booking_id, storage_key, content_type, bytes, sha256, label) values ('${booking}', 'artwork/2026/12/' || gen_random_uuid() || '.pdf', 'application/pdf', 1000, repeat('a', 64), 'front.pdf')`);
  return { run, booking };
}

test('a print order goes from the run to the printer, back with a price, and ends as a bill', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const mail = `${unique('press')}@example.test`, shop = `Press ${unique('x')}`;
  const { run } = await readySlot(page, `${unique('prt')}@example.test`);
  await staffSignIn(page, 'operations');
  await page.goto('/staff/print/partners');
  const add = page.locator('form').filter({ has: page.getByRole('button', { name: 'Add the printer' }) });
  await add.getByLabel('Shop name').fill(shop);
  await add.getByLabel('Email for orders').fill(mail);
  await add.getByRole('button', { name: 'Add the printer' }).click();
  await expect(page.getByTestId('supplier').filter({ hasText: shop })).toBeVisible();

  await page.goto(`/staff/runs/${run}`);
  await expect(page.getByTestId('run-next')).toContainText('Order the prints');
  await expect(page.getByTestId('open-industries')).toBeVisible();
  await shape(page, 'a run'); await axe(page, 'a run');
  await page.getByRole('link', { name: 'Make a print order' }).click();
  await page.getByLabel('Printer', { exact: true }).selectOption({ label: shop });
  await page.getByRole('button', { name: 'Make the order' }).click();
  await page.getByRole('link', { name: 'Open the order' }).first().click();
  await expect(page.getByTestId('print-next')).toBeVisible();
  await page.getByLabel('Delivery address').fill('1 Test Road, Oakville');
  await page.getByRole('button', { name: 'Save the details' }).click();
  await saved(page);
  await shape(page, 'a print order'); await axe(page, 'a print order');
  await page.getByRole('button', { name: 'Send to the printer' }).click();
  await expect(page.getByTestId('print-next')).toContainText('Waiting for the printer');
  await tick(page);
  const html = sql(`select html from app.notification_outbox where to_address = '${mail}' and code = 'printer_job_sent' order by created_at desc limit 1`);
  const link = /\/print-job\/[0-9a-f]{64}/.exec(html)?.[0];
  expect(link).toBeTruthy();

  // the printer: another browser, no sign-in
  const shopCtx = await browser.newContext({ viewport: page.viewportSize()!, baseURL: process.env.E2E_BASE_URL! }), p = await shopCtx.newPage();
  await p.goto(link!);
  await expect(p.getByTestId('print-lines')).toContainText('2,500');
  await expect(p.locator('main')).not.toContainText('$400');
  await expect(p.locator('main')).not.toContainText('prt-');
  await shape(p, 'the printer page'); await axe(p, 'the printer page');
  await p.getByLabel('Your price before tax, dollars').fill('850');
  await p.getByRole('button', { name: 'Accept and send my price' }).click();
  await expect(p.getByTestId('printer-next')).toContainText('$850.00 before tax');

  await page.reload();
  await page.getByRole('button', { name: 'Agree $850.00' }).click();
  await expect(page.getByTestId('print-next')).toContainText('Printing');
  await p.reload();
  await p.getByRole('button', { name: 'Mark as printed' }).click();
  await p.getByLabel('Tracking number').fill('TRACK-1');
  await p.getByRole('button', { name: 'Mark as shipped' }).click();
  await expect(p.getByTestId('printer-next')).toContainText('TRACK-1');
  expect((await p.goto(`/print-job/${'0'.repeat(64)}`))?.status()).toBe(404);
  await shopCtx.close();

  await page.reload();
  await page.getByRole('button', { name: 'The prints are here' }).click();
  await expect(page.getByTestId('print-next')).toContainText('The prints are here');
  await page.context().clearCookies();
  await staffSignIn(page, 'admin');
  await page.goto('/staff/bills');
  const bill = page.getByTestId('bill').filter({ hasText: shop });
  await expect(bill).toContainText('$960.50');
  await bill.getByText('Record it as paid').click();
  await bill.getByLabel('Reference').fill('E2E-1');
  await bill.getByRole('button', { name: 'Record as paid' }).click();
  await expect(bill).toHaveCount(0);
  expect(sql(`select count(*) from app.supplier_bill where status = 'paid' and reference = 'E2E-1' and method = 'etransfer'`)).not.toBe('0');
  sql(`update app.supplier set status = 'ended' where email = '${mail}'`);
});

test('a run date moves with one email to each business, and the search finds the booking', async ({ page }) => {
  const email = `${unique('mv')}@example.test`;
  const { run, booking } = await readySlot(page, email);
  await staffSignIn(page, 'operations');
  await page.goto(`/staff/runs/${run}?tab=plan`);
  const to = sql(`select case when extract(day from run_date) < 15 then run_date + 2 else run_date - 2 end from app.run where id = '${run}'`);
  await page.getByLabel('New date').fill(to);
  await page.getByRole('button', { name: 'Move the run' }).click();
  await saved(page, /told by email/);
  expect(sql(`select run_date from app.run where id = '${run}'`)).toBe(to);
  await tick(page);
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'advertiser_change_run_moved'`)).toBe('1');

  const number = sql(`select number from app.slot_booking where id = '${booking}'`);
  await page.goto('/staff');
  await page.getByRole('combobox', { name: 'Search bookings, businesses and pages' }).fill(number);
  await expect(page.getByRole('option').first()).toContainText(number);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/staff/bookings/${booking}`));
});
