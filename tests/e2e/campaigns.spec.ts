import { expect, type Page } from '@playwright/test';
import { alertOf, axe, clearVisitorLimit, emailLink, sql, staffSignIn, test, unique } from './helpers';

test.beforeEach(() => { clearVisitorLimit(); sql(`delete from app.rate_limit_hits where key like 'auth:%' or key like 'game:%' or key like 'pay%' or key like 'change:%' or key like 'promo:%'`); });
const tick = (page: Page) => page.request.post(`${process.env.E2E_CONTROL_URL}/tick`);
const ORIGIN = () => ({ origin: process.env.E2E_BASE_URL! });

// R2 part 2: a two-month campaign with a promo code takes the bundle saving and the code, the advertiser signs the terms
// and pays, keeps the card and pays the next month with it, finds the signed copy in their account, asks to move a
// slot and staff approve it; Finance records an e-Transfer; the discount game gives a code; an account is deleted.
async function request(page: Page, email: string, extra: Record<string, unknown> = {}) {
  const runId = sql(`select r.id from app.run r join app.area a on a.id = r.area_id where a.slug = 'oakville' and r.status = 'planned' and r.run_date > current_date + 30 and app.run_open_slots(r.id) > 0 order by r.run_date limit 1`);
  const r = await page.request.post('/api/lead', { data: { kind: 'slot_request', name: 'Cora Campaign', email, area: 'oakville', industry: 'other', run_id: runId, ...extra }, headers: ORIGIN() });
  expect(r.ok()).toBe(true);
  return sql(`select b.id from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${email}' order by b.number limit 1`);
}
async function quote(page: Page, id: string, amount: string) {
  await staffSignIn(page, 'sales');
  await page.goto(`/staff/bookings/${id}?tab=money`);
  await page.getByLabel('Price before HST, dollars').fill(amount);
  await page.getByRole('button', { name: /^Send (the|a new) quote$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
}

test('a two-month campaign with a code: sign, pay, keep the card, pay the next month in one tap, signed copy filed', async ({ page }) => {
  for (let m = 2; m <= 4; m++) sql(`insert into app.run (area_id, run_date, capacity) select id, (date_trunc('month', current_date) + interval '${m} months' + interval '21 days')::date, 20 from app.area where slug = 'oakville' on conflict do nothing`);
  sql(`insert into app.promo_code (code, label, percent_bp) values ('${unique('E2E').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20)}', 'Ten percent off', 1000) returning code`);
  const code = sql(`select code from app.promo_code where label = 'Ten percent off' order by created_at desc limit 1`);
  const email = `${unique('cmp')}@example.test`;
  const id = await request(page, email, { months: '2', promo: code });
  expect(sql(`select count(*) from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${email}' and b.campaign_id is not null`)).toBe('2');
  await quote(page, id, '400');
  const token = sql(`select public_token from app.slot_booking where id = '${id}'`);
  await page.goto(`/my-request/${token}`);
  await expect(page.getByTestId('quote')).toContainText('Bundle saving');
  await expect(page.getByTestId('quote')).toContainText(`Code ${code}`);
  await expect(page.getByTestId('campaign')).toContainText('this slot');
  await axe(page, '/my-request campaign');
  const total = sql(`select to_char((quote_cents + tax_cents) / 100.0, 'FM9999990.00') from app.slot_booking where id = '${id}'`);
  await page.getByLabel('Your full name, as your signature').fill('Cora Campaign');
  await page.getByLabel(/I sign the/).check();
  await page.getByLabel(/Keep my card/).check();
  await page.getByRole('button', { name: `Pay $${total} and book` }).click();
  await expect(page).toHaveURL(/\/pay\//);
  await page.getByLabel('Test card').selectOption('4242424242424242');
  await page.getByRole('button', { name: `Pay $${total}` }).click();
  await expect(page.getByTestId('paid')).toContainText('is booked on the run');
  expect(sql(`select count(*) from app.promo_redemption where booking_id = '${id}'`)).toBe('1');
  await tick(page);
  expect(sql(`select count(*) from app.document d join app.advertiser a on a.id = d.party_id where a.email = '${email}'`)).toBe('1');

  // the next month: quoted, then paid with the saved card in one tap
  const id2 = sql(`select b.id from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${email}' and b.id <> '${id}'`);
  sql(`update app.slot_booking set promo_id = null where id = '${id2}'`);
  await quote(page, id2, '400');
  await page.goto(`/my-request/${sql(`select public_token from app.slot_booking where id = '${id2}'`)}`);
  await page.getByLabel('Your full name, as your signature').fill('Cora Campaign');
  await page.getByLabel(/I sign the/).check();
  await page.getByRole('button', { name: /with Visa ending 4242/ }).click();
  await expect(page.getByTestId('quote')).toContainText('Your receipt');
  expect(sql(`select status from app.slot_booking where id = '${id2}'`)).toBe('booked');

  // the account: documents and the saved card
  await page.goto('/sign-in');
  await page.getByRole('button', { name: 'Email me a link' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByRole('status').filter({ hasText: /on its way/i })).toBeVisible();
  await tick(page);
  await page.goto(emailLink(email, 'account_sign_in_link'));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByTestId('account-documents')).toContainText('Signed advertising terms');
  const pdf = await page.request.get(String(await page.getByTestId('account-documents').getByRole('link').first().getAttribute('href')));
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 4).toString()).toBe('%PDF');
  await expect(page.getByTestId('saved-card')).toContainText('ending 4242');
  await page.getByRole('button', { name: 'Remove my saved card' }).click();
  await expect(page.getByTestId('saved-card')).toContainText('No card is kept');
  await axe(page, '/account part 2');
});

test('the advertiser asks to move a slot; Sales approve it; Finance records an e-Transfer', async ({ page }) => {
  const email = `${unique('chg')}@example.test`;
  const id = await request(page, email);
  await quote(page, id, '300');
  const token = sql(`select public_token from app.slot_booking where id = '${id}'`);
  await page.goto(`/my-request/${token}`);
  await page.getByLabel('Move to another run date').check();
  await page.getByRole('button', { name: 'Send my request' }).click();
  await expect(page.getByTestId('changes')).toContainText('With our team');
  const target = sql(`select run_id from app.change_ask where booking_id = '${id}'`);

  await staffSignIn(page, 'sales');
  await page.goto('/staff/approvals');
  await expect(page.getByTestId('changes-waiting')).toContainText('Move to another run date');
  await page.goto(`/staff/bookings/${id}?tab=run`);
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(page.getByRole('tabpanel').getByTestId('change')).toContainText('approved'); // a freshly loaded page can hold a second, hidden copy of itself
  expect(sql(`select run_id from app.slot_booking where id = '${id}'`)).toBe(target);

  await page.context().clearCookies();
  await staffSignIn(page, 'finance');
  await page.goto(`/staff/bookings/${id}?tab=money`);
  await page.getByLabel('Amount received, dollars').fill('100');
  await page.getByLabel('How').selectOption('etransfer');
  await page.getByRole('button', { name: 'Record the payment' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Paid so far \$100\.00/)).toBeVisible();
  await page.getByRole('button', { name: 'Record the payment' }).click();
  await expect(page.getByText(/^Paid [A-Z][a-z]{2} \d/)).toBeVisible(); // paid in full: the form gives way to the paid line
  expect(sql(`select status from app.slot_booking where id = '${id}'`)).toBe('booked');
  await tick(page);
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code in ('advertiser_payment_received', 'advertiser_booking_confirmed', 'advertiser_change_request_approved')`)).toBe('3');
});

test('the discount game gives a code that fills the request form', async ({ page }) => {
  const email = `${unique('game')}@example.test`;
  await page.goto('/?game=show&kind=wheel');
  const game = page.getByTestId('game');
  await expect(game).toBeVisible();
  await axe(page, 'discount game');
  await game.getByTestId('game-action').click(); // the wheel spins and stops on the win
  await game.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Send my code' }).click();
  await expect(page.getByTestId('game-won')).toContainText(/WIN-[0-9A-F]{6}/);
  await page.getByRole('link', { name: 'Use it on a slot request' }).click();
  await expect(page.getByLabel('Promo code (optional)')).toHaveValue(/^WIN-/);
  await tick(page);
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'advertiser_game_code'`)).toBe('1');
});

test('an advertiser with nothing paid deletes their account', async ({ page }) => {
  const email = `${unique('del')}@example.test`;
  await request(page, email);
  await page.goto('/sign-in');
  await page.getByRole('button', { name: 'Email me a link' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByRole('status').filter({ hasText: /on its way/i })).toBeVisible();
  await tick(page);
  await page.goto(emailLink(email, 'account_sign_in_link'));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.evaluate(() => localStorage.setItem('adr_chat', 'a'.repeat(64)));
  await page.getByText('Delete my account').first().click();
  await page.getByLabel('Type DELETE to confirm').fill('nope');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(alertOf(page)).toContainText('Type DELETE');
  expect(await page.evaluate(() => localStorage.getItem('adr_chat')), 'refused: the chat stays').not.toBeNull();
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page).toHaveURL(/\/\?account=deleted$/);
  expect(await page.evaluate(() => localStorage.getItem('adr_chat')), 'deleted: the chat key is gone').toBeNull();
  expect(sql(`select count(*) from app.advertiser where email = '${email}'`)).toBe('0');
  await tick(page);
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'account_deleted'`)).toBe('1');
});
