import { expect, type Page } from '@playwright/test';
import { axe, clearVisitorLimit, shape, sql, staffSignIn, test, unique } from './helpers';

test.beforeEach(clearVisitorLimit);
/** A slot with a quote of $452.00 whose terms are accepted. */
function slot(email: string, name: string, days: number): { id: string; token: string; number: string } {
  sql(`insert into app.run (area_id, run_date, capacity) select id, current_date + ${days}, 20 from app.area where slug = 'oakville' on conflict do nothing`);
  sql(`insert into app.advertiser (email, contact_name) values ('${email}', '${name}')`);
  const [id, token, number] = sql(`insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status, quote_cents, base_cents, tax_cents, quote_sent_at, quote_expires_at, terms_accepted_at) select a.id, r.area_id, r.id, 'door_hanger', 'quoted', 40000, 40000, 5200, now(), now() + interval '5 days', now() from app.advertiser a, app.run r
    where a.email = '${email}' and r.run_date = current_date + ${days} and r.area_id = (select id from app.area where slug = 'oakville') returning id, public_token, number`).split('|');
  return { id: id!, token: token!, number: number! };
}
const saved = (page: Page) => expect(page.getByRole('status').filter({ hasText: 'Saved.' }).first()).toBeVisible();

// REQ-150: the bank's email finds its slot, Finance records it, takes it back, and the advertiser reads each step.
test('an e-Transfer is recorded from its bank email, then taken back, and the advertiser can pay again', async ({ page }, info) => {
  test.setTimeout(150_000);
  const wide = info.project.name.startsWith('desktop') ? 40 : 0, name = `Nora ${unique('Lake').replace(/[^A-Za-z]/g, '')}`, a = slot(`${unique('et')}@example.test`, name, 61 + wide), ref = `E2E${Date.now()}${wide}`;
  sql(`select app.bank_receipt_take(jsonb_build_object('ref', '${ref}', 'amount_cents', 45200, 'sender_name', '${name}', 'memo', '${a.number}', 'bank_reference', '${ref}', 'sent_at', now(), 'verified', true, 'deposited', true))`);
  await staffSignIn(page, 'finance');
  await page.goto('/staff/reconciliation');
  const row = page.getByTestId('bank-receipt').filter({ hasText: ref });
  await expect(row).toContainText(name);
  await shape(page, 'reconciliation, bank e-Transfers');
  await axe(page, 'reconciliation, bank e-Transfers');
  await row.getByRole('button', { name: 'Record $452.00' }).click();
  await expect.poll(() => sql(`select status from app.slot_booking where id = '${a.id}'`)).toBe('booked');

  await page.goto(`/staff/bookings/${a.id}?tab=money`);
  await expect(page.getByTestId('payments')).toContainText('from its bank email');
  const fix = page.getByTestId('put-right');
  await fix.getByText('Put it right').first().click();
  await fix.getByLabel('What to do').selectOption('take_back');
  await fix.getByLabel('Why (the advertiser does not read this)').fill('The bank took it back.');
  await shape(page, 'booking, put it right');
  await axe(page, 'booking, put it right');
  await fix.getByRole('button', { name: 'Put it right' }).click();
  await expect(page.getByText('The slot is booked and its payment was taken back.')).toBeVisible();
  await expect(page.getByTestId('next-action')).toContainText('Keep or cancel the slot');
  await expect(page.getByTestId('payments')).toContainText('Taken back');
  expect(sql(`select count(*) from app.notice where booking_id = '${a.id}' and code = 'advertiser_payment_corrected'`)).toBe('1');

  // it did not work the next time: the advertiser reads why
  await page.getByText('The e-Transfer did not work').click();
  await page.getByLabel('What went wrong (the advertiser reads this)').fill('The security answer was wrong.');
  await page.getByRole('button', { name: 'Tell the advertiser' }).click();
  await saved(page);
  await page.goto('/staff/bookings');
  await expect(page.getByTestId('booking-row').filter({ hasText: a.number })).toContainText('Waiting for payment');

  await page.goto(`/my-request/${a.token}`);
  await expect(page.getByTestId('my-request')).toContainText('The payment is still open.');
  await shape(page, 'request, payment taken back');
  await axe(page, 'request, payment taken back');
  await page.getByRole('button', { name: `Pay $452.00 for slot ${a.number}` }).click();
  await expect(page).toHaveURL(/\/pay\/[A-Za-z0-9_-]+$/);
  // the card form first, and how to send an e-Transfer with the number below it
  const other = page.getByTestId('etransfer-beside');
  await other.getByText('Pay by Interac e-Transfer instead').click();
  await expect(other).toContainText(a.number);
  await shape(page, 'pay page, e-Transfer beside the card');
  await axe(page, 'pay page, e-Transfer beside the card');
  await other.getByRole('button', { name: 'I sent an e-Transfer' }).click();
  await expect(page.getByText('We check the bank and write to you').first()).toBeVisible();
  expect(sql(`select status || ' ' || amount_cents from app.etransfer_report where booking_id = '${a.id}'`)).toBe('waiting 45200');
});

// Money a person typed already: the page offers that payment, and records a second one only when told so.
test('a bank email for a payment that is there already is linked to it', async ({ page }, info) => {
  const wide = info.project.name.startsWith('desktop') ? 40 : 0, name = `Otto ${unique('Hill').replace(/[^A-Za-z]/g, '')}`, a = slot(`${unique('ty')}@example.test`, name, 62 + wide), ref = `TYP${Date.now()}${wide}`;
  await staffSignIn(page, 'finance');
  sql(`insert into app.payment (reference, kind, method, status, amount_cents, captured_cents, recorded_by) select '${a.number}', 'manual', 'etransfer', 'succeeded', 20000, 20000, id from app.staff where role = 'finance' limit 1`);
  sql(`select app.bank_receipt_take(jsonb_build_object('ref', '${ref}', 'amount_cents', 20000, 'sender_name', '${name}', 'memo', '${a.number}', 'bank_reference', '${ref}', 'sent_at', now(), 'verified', true, 'deposited', true))`);
  await page.goto('/staff/reconciliation');
  await page.getByTestId('bank-receipt').filter({ hasText: ref }).getByRole('button', { name: 'Record $200.00' }).click();
  await expect(page.getByRole('button', { name: 'Record it anyway' })).toBeVisible();
  await shape(page, 'reconciliation, recorded by hand already');
  await axe(page, 'reconciliation, recorded by hand already');
  await page.getByTestId('bank-typed').locator('form').filter({ hasText: a.number }).getByRole('button', { name: 'It is that payment' }).click();
  await expect(page.getByTestId('bank-receipt').filter({ hasText: ref })).toHaveCount(0);
  expect(sql(`select count(*) || ' ' || (select status from app.bank_receipt where ref = '${ref}') from app.payment where reference = '${a.number}'`)).toBe('1 recorded');
});
