import { expect } from '@playwright/test';
import { alertOf, axe, clearVisitorLimit, PNG, shape, sql, staffSignIn, test, TINY_PNG, unique } from './helpers';

test.beforeEach(clearVisitorLimit);
const tick = (page: import('@playwright/test').Page) => page.request.post(`${process.env.E2E_CONTROL_URL}/tick`);

// R2 acceptance: staff send the quote, the advertiser accepts it and pays with a test card, uploads artwork (a file
// below print size is refused with the exact size needed), staff send the proof, the advertiser approves it, and the
// slot booking moves to artwork approved. Every step emails the advertiser in AdRunners' look.
test('quote, pay, artwork, proof: the booking ends at artwork approved', async ({ page, request }) => {
  const email = `${unique('pay')}@example.test`;
  sql(`insert into app.run (area_id, run_date, capacity) select id, current_date + 45 + floor(random() * 200)::int, 20 from app.area where slug = 'oakville' on conflict do nothing`);
  const runId = sql(`select r.id from app.run r join app.area a on a.id = r.area_id where a.slug = 'oakville' and r.status = 'planned' and r.run_date > current_date + 30 order by r.run_date desc limit 1`);
  const lead = await request.post('/api/lead', { data: { kind: 'slot_request', name: 'Pat Payer', email, area: 'oakville', industry: 'other', run_id: runId }, headers: { origin: process.env.E2E_BASE_URL! } });
  expect(lead.ok()).toBe(true);
  const id = sql(`select b.id from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${email}'`);
  const token = sql(`select public_token from app.slot_booking where id = '${id}'`);

  await staffSignIn(page, 'sales');
  await page.goto(`/staff/bookings/${id}?tab=money`);
  await page.getByLabel('Price before HST, dollars').fill('400');
  await page.getByLabel('Note for the advertiser').fill('Includes printing of 2,500 door hangers.');
  await page.getByRole('button', { name: 'Send the quote' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  await tick(page);
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'advertiser_quote_ready'`)).toBe('1');

  await page.goto(`/my-request/${token}`);
  await expect(page.getByTestId('quote')).toContainText('$452.00');
  await shape(page, '/my-request quote');
  await axe(page, '/my-request quote');
  // a refused form keeps what was typed (REQ-135)
  await page.getByLabel('Promo code').fill('NOTACODE');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.getByTestId('promo').getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Promo code')).toHaveValue('NOTACODE');
  await page.getByRole('button', { name: 'Pay $452.00 and book' }).click();
  await expect(page.locator('input[name="signer"]:invalid')).toHaveCount(1);
  await page.getByLabel('Your full name, as your signature').fill('Pat Payer');
  await page.getByLabel(/I sign the/).check();
  await page.getByRole('button', { name: 'Pay $452.00 and book' }).click();
  await expect(page).toHaveURL(/\/pay\/[A-Za-z0-9_-]+$/);
  await axe(page, '/pay');
  await page.getByLabel('Test card').selectOption('4000000000000002');
  await page.getByRole('button', { name: 'Pay $452.00' }).click();
  await expect(alertOf(page)).toContainText(/declined/i);
  await expect(page.getByLabel('Test card')).toHaveValue('4000000000000002'); // the choice is put back first (REQ-135)
  await page.getByLabel('Test card').selectOption('4242424242424242');
  await page.getByRole('button', { name: 'Pay $452.00' }).click();
  await expect(page.getByTestId('paid')).toContainText('is booked on the run');
  expect(sql(`select status from app.slot_booking where id = '${id}'`)).toBe('booked');
  await tick(page);
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code in ('advertiser_payment_failed', 'advertiser_booking_confirmed')`)).toBe('2');

  // artwork, from staff here (the account spec covers the advertiser's own upload): too small first, then print size
  await staffSignIn(page, 'sales');
  await page.goto(`/staff/bookings/${id}?tab=artwork`);
  // the file field acts only once the page has hydrated (setInputFiles before that is lost on a fast runner)
  await page.waitForLoadState('networkidle');
  const upload = page.locator('input[type="file"]').first();
  await upload.setInputFiles({ name: 'tiny.png', mimeType: 'image/png', buffer: TINY_PNG });
  await expect(page.getByTestId('artwork')).toContainText('Print needs at least 1275 by 3300 pixels');
  await page.getByTestId('artwork').getByRole('button', { name: /Remove/ }).click();
  await upload.setInputFiles({ name: 'door hanger proof.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByRole('link', { name: 'door hanger proof.png' })).toBeVisible();
  await page.getByLabel('Note with the proof').fill('Logo on the front, offer on the back.');
  await page.getByRole('button', { name: 'Send the proof' }).click();
  await expect(page.getByRole('tabpanel').getByText('Sent, waiting for the advertiser')).toBeVisible();

  await page.goto(`/my-request/${token}`);
  await expect(page.getByTestId('proof-answer')).toBeVisible();
  await page.getByRole('button', { name: 'Approve the proof' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Your proof is approved' })).toBeVisible();
  expect(sql(`select status from app.slot_booking where id = '${id}'`)).toBe('artwork_ok');
  await page.reload();
  await expect(page.getByTestId('updates')).toContainText('Paid and booked');
});
