import { expect, type Page } from '@playwright/test';
import { axe, clearVisitorLimit, emailLink, shape, sql, staffSignIn, test, unique } from './helpers';

test.beforeEach(clearVisitorLimit);
const tick = (page: Page) => page.request.post(`${process.env.E2E_CONTROL_URL}/tick`);
/** A slot of this advertiser, on a run of its own. */
function slot(email: string, days: number): { id: string; token: string; number: string } {
  sql(`insert into app.run (area_id, run_date, capacity) select id, current_date + ${days}, 20 from app.area where slug = 'oakville' on conflict do nothing`);
  sql(`insert into app.advertiser (email, contact_name) values ('${email}', 'Olive Owed') on conflict do nothing`);
  const [id, token, number] = sql(`insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status) select a.id, r.area_id, r.id, 'door_hanger', 'requested' from app.advertiser a, app.run r
    where a.email = '${email}' and r.run_date = current_date + ${days} and r.area_id = (select id from app.area where slug = 'oakville') returning id, public_token, number`).split('|');
  return { id: id!, token: token!, number: number! };
}
async function quote(page: Page, id: string, dollars: string) {
  await page.goto(`/staff/bookings/${id}?tab=money`);
  await page.getByLabel('Price before HST, dollars').fill(dollars);
  await page.getByRole('button', { name: /^Send (the|a new) quote$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
}
async function price(page: Page, id: string, dollars: string, why: string, tell = true) {
  await page.goto(`/staff/bookings/${id}?tab=money`);
  await page.getByLabel('Slot price before HST, dollars').fill(dollars);
  await page.getByLabel('What changed (the advertiser reads this)').fill(why);
  if (!tell) await page.getByLabel('Tell the customer by email').last().uncheck();
  await page.getByRole('button', { name: 'Save the new price' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
}
const mails = (email: string, code: string) => sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = '${code}'`);
async function card(page: Page, total: string) {
  await expect(page).toHaveURL(/\/pay\/[A-Za-z0-9_-]+$/);
  await page.getByLabel('Test card').selectOption('4242424242424242');
  await page.getByRole('button', { name: `Pay ${total}` }).click();
}

// REQ-112: every open amount in one list, a booked slot whose price goes up and down, a quiet change, and a quote that expired.
test('still to pay: a price that changes after booking, paid from the list', async ({ page }, info) => {
  test.setTimeout(120_000);
  const email = `${unique('owed')}@example.test`, wide = info.project.name.startsWith('desktop') ? 40 : 0;
  const a = slot(email, 60 + wide), b = slot(email, 70 + wide);
  await staffSignIn(page, 'sales');
  await quote(page, a.id, '400');
  await page.goto(`/my-request/${a.token}`);
  await page.getByLabel('Your full name, as your signature').fill('Olive Owed');
  await page.getByLabel(/I sign the/).check();
  await page.getByRole('button', { name: 'Pay $452.00 and book' }).click();
  await card(page, '$452.00');
  await expect(page.getByTestId('paid')).toContainText('is booked on the run');

  // dearer, without an email; then the email later
  await price(page, a.id, '450', '2,000 more doors', false);
  await tick(page);
  expect(mails(email, 'advertiser_price_changed')).toBe('0');
  await page.reload();
  await expect(page.getByTestId('price-history')).toContainText('Not emailed');
  await shape(page, 'staff booking, price history');
  await axe(page, 'staff booking, price history');
  await page.getByRole('button', { name: 'Email it now' }).click();
  await expect(page.getByTestId('price-history')).not.toContainText('Not emailed');
  await tick(page);
  expect(mails(email, 'advertiser_price_changed')).toBe('1');
  await quote(page, b.id, '300');

  // the account: both amounts, each with its own button
  await page.goto('/sign-in');
  await page.getByRole('button', { name: 'Email me a link' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByRole('status').filter({ hasText: /on its way/i })).toBeVisible();
  await tick(page);
  await page.goto(emailLink(email, 'account_sign_in_link'));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByTestId('owed-total')).toHaveText('Total $395.50');
  await expect(page.getByTestId(`owed-${a.number}`)).toContainText('2,000 more doors');
  await expect(page.getByTestId(`owed-${b.number}`).getByRole('link', { name: 'Pay $339.00' })).toHaveAttribute('href', `/my-request/${b.token}#pay`);
  await shape(page, '/account still to pay');
  await axe(page, '/account still to pay');

  // the same amount open in two tabs: the first link closes, and after paying the old one says that it is paid
  await page.getByTestId(`owed-${a.number}`).getByRole('button').click();
  await expect(page).toHaveURL(/\/pay\/[A-Za-z0-9_-]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pay what is left');
  const first = page.url();
  await page.goto(`/my-request/${a.token}`);
  await expect(page.getByTestId('owed')).toContainText('$56.50');
  await expect(page.getByTestId('price-changes')).toContainText('The total went from $452.00 to $508.50');
  await axe(page, '/my-request with a balance');
  const stale = await page.context().newPage();
  await stale.goto(`/my-request/${a.token}`);
  await page.getByTestId('owed').getByRole('button').click();
  await expect(page).not.toHaveURL(first);
  await card(page, '$56.50');
  await expect(page.getByTestId('paid')).toContainText('Nothing is left to pay');
  await page.goto(first);
  await expect(page.getByTestId('paid')).toContainText('Nothing more was charged');
  await axe(page, '/pay, paid in another tab');
  await stale.getByTestId('owed').getByRole('button').click();
  await expect(stale).toHaveURL(/paid=1$/);
  await expect(stale.getByRole('status').filter({ hasText: 'This is paid already' })).toBeVisible();
  await stale.close();

  // cheaper: one refund that a second Admin approves
  await staffSignIn(page, 'admin');
  await price(page, a.id, '380', 'Fewer doors than planned');
  await page.goto('/staff/approvals');
  const ask = page.getByTestId('approvals').getByRole('listitem').filter({ hasText: a.number });
  await expect(ask).toContainText('refund $79.10');
  await expect(ask).toContainText('You changed this price: another Admin approves the refund.');
  await expect(ask.getByRole('button')).toHaveCount(0);
  await page.goto(`/my-request/${a.token}`);
  await expect(page.getByTestId('quote')).toContainText('Coming back to you');
  await tick(page);
  expect(mails(email, 'advertiser_price_changed')).toBe('2');
});

test('a quote that expired says so, and one tap asks for a fresh one', async ({ page }, info) => {
  const email = `${unique('fresh')}@example.test`;
  const a = slot(email, info.project.name.startsWith('desktop') ? 121 : 120);
  await staffSignIn(page, 'sales');
  await quote(page, a.id, '400');
  sql(`update app.slot_booking set quote_expires_at = now() - interval '1 hour' where id = '${a.id}'`);
  await page.goto(`/my-request/${a.token}`);
  await expect(page.getByTestId('quote-stop')).toContainText('passed its pay-by date');
  await expect(page.getByTestId('pay-quote')).toHaveCount(0);
  await shape(page, '/my-request expired');
  await axe(page, '/my-request expired');
  await page.getByRole('button', { name: 'Ask for a fresh quote' }).click();
  await expect(page.getByTestId('quote-stop')).toContainText('Your request is with our team');
  await page.goto(`/staff/bookings/${a.id}`);
  await expect(page.getByTestId('next-action')).toContainText('Send a fresh quote');
  await quote(page, a.id, '410');
  await page.goto(`/my-request/${a.token}`);
  await expect(page.getByRole('button', { name: 'Pay $463.30 and book' })).toBeVisible();
});

test('booked by staff with a part on record: the rest is owed only when staff say so', async ({ page }, info) => {
  const wide = info.project.name.startsWith('desktop') ? 1 : 0;
  await staffSignIn(page, 'admin');
  for (const [n, rest] of [false, true].entries()) {
    const a = slot(`${unique('part')}@example.test`, 130 + wide + n * 2);
    await quote(page, a.id, '400');
    const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Record the payment' }) });
    await form.locator('[name=amount]').fill('100');
    await form.locator('[name=method]').selectOption('cheque');
    await form.getByRole('button', { name: 'Record the payment' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
    await page.goto(`/staff/bookings/${a.id}`);
    const box = page.getByLabel(/The rest, \$352\.00, is still to be paid/);
    await expect(box).not.toBeChecked();
    if (rest) await box.check();
    await shape(page, 'staff booking, book the slot');
    await axe(page, 'staff booking, book the slot');
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/staff-book-rest-${wide ? 1440 : 375}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Book the slot' }).click();
    await expect(page.getByRole('button', { name: 'Book the slot' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Saving' })).toHaveCount(0); // the button says Saving while it works: leaving then showed the booking as it was
    await page.goto(`/my-request/${a.token}`);
    if (rest) await expect(page.getByTestId('owed')).toContainText('$352.00');
    else await expect(page.getByTestId('owed')).toHaveCount(0);
  }
});
