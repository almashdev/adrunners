import { expect, test, type Page } from '@playwright/test';
import { axe, clearVisitorLimit, emailLink, PNG, shape, sql, staffSignIn, unique } from './helpers';

// Money journeys, each total compared to the cent with a sum worked out here and not by the app.
test.beforeEach(() => { clearVisitorLimit(); sql(`delete from app.rate_limit_hits`); });
test.setTimeout(120_000);
const tick = (page: Page) => page.request.post(`${process.env.E2E_CONTROL_URL}/tick`);
const snap = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${page.viewportSize()!.width}.jpg`, type: 'jpeg', quality: 60, fullPage: true }); };
const saved = (page: Page) => expect(page.getByRole('status').filter({ hasText: /Saved\.|Done|recorded/i }).first()).toBeVisible();
const as = async (page: Page, role: Parameters<typeof staffSignIn>[1]) => { await page.context().clearCookies(); await staffSignIn(page, role); };
const hst = (cents: number) => Math.round(cents * 0.13);
const money = (cents: number) => `$${(cents / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Every journal entry balances, and so does the whole book. */
const booksBalance = () => expect(sql(`select coalesce(sum(debit_cents) - sum(credit_cents), 0) || ':' || (select count(*) from (select journal_id from app.journal_line group by journal_id having sum(debit_cents) <> sum(credit_cents)) x) from app.journal_line`)).toBe('0:0');

/** A request on a run of its own, for a made-up business with a hard name. */
async function newRequest(page: Page, prefix: string, extra: Record<string, unknown> = {}) {
  const email = `${unique(prefix)}@example.test`;
  const run = sql(`insert into app.run (area_id, run_date, capacity) select a.id, greatest(max(r.run_date), current_date + 45) + 1, 20 from app.area a left join app.run r on r.area_id = a.id where a.slug = 'oakville' group by a.id returning id`);
  const r = await page.request.post('/api/lead', { data: { kind: 'slot_request', name: "Zoë O'Brien-Łukasz 🎈", business: "D'Arcy & Fils <Pâtisserie>", email, area: 'oakville', industry: 'other', run_id: run, ...extra }, headers: { origin: process.env.E2E_BASE_URL! } });
  expect(r.ok()).toBe(true);
  const [id, token, number] = sql(`select b.id || '|' || b.public_token || '|' || b.number from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${email}' order by b.number limit 1`).split('|') as [string, string, string];
  return { email, id, token, number, run };
}
async function quote(page: Page, id: string, dollars: string) {
  await as(page, 'sales');
  await page.goto(`/staff/bookings/${id}`);
  await page.getByLabel('Price before HST, dollars').first().fill(dollars);
  await page.getByRole('button', { name: /^Send (the|a new) quote$/ }).click();
  await saved(page);
}
async function byHand(page: Page, id: string, dollars: string) {
  await as(page, 'finance');
  await page.goto(`/staff/bookings/${id}`);
  await page.getByLabel('Amount received, dollars').first().fill(dollars);
  await page.getByRole('button', { name: 'Record the payment' }).click();
  await saved(page);
}
async function signAndPay(page: Page, token: string, cents: number) {
  await page.goto(`/my-request/${token}`);
  await page.getByLabel('Your full name, as your signature').fill("Zoë O'Brien-Łukasz");
  await page.getByLabel(/I sign the/).check();
  await page.getByRole('button', { name: `Pay ${money(cents)} and book` }).click();
  await expect(page).toHaveURL(/\/pay\//);
  await page.getByLabel('Test card').selectOption('4242424242424242');
  await page.getByRole('button', { name: `Pay ${money(cents)}` }).click();
  await expect(page.getByTestId('paid')).toBeVisible();
}
const booking = (id: string) => sql(`select status || ':' || app.booking_paid_cents(number) from app.slot_booking where id = '${id}'`);

test('part payment, balance by card, a proof sent back once, delivery, a review, then a tip shared in two', async ({ page }) => {
  const b = await newRequest(page, 'tip');
  await quote(page, b.id, '333.33');
  const total = 33333 + hst(33333); // 376.66
  expect(sql(`select quote_cents + tax_cents from app.slot_booking where id = '${b.id}'`)).toBe(String(total));
  await byHand(page, b.id, '100.01');
  expect(booking(b.id)).toBe('quoted:10001');
  await page.goto(`/my-request/${b.token}`);
  await expect(page.getByTestId('quote')).toContainText(money(total - 10001));
  await snap(page, 'part-paid');
  await signAndPay(page, b.token, total - 10001);
  expect(booking(b.id)).toBe(`booked:${total}`);
  booksBalance();

  // the proof goes back once, then is approved
  await as(page, 'sales');
  await page.goto(`/staff/bookings/${b.id}`);
  await page.waitForLoadState('networkidle');
  await page.locator('main input[type="file"]').first().setInputFiles({ name: 'épreuve.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByTestId('artwork-files')).toContainText('épreuve.png');
  await page.getByRole('button', { name: 'Send the proof' }).click();
  await expect(page.getByText('Sent, waiting for the advertiser')).toBeVisible();
  await page.goto(`/my-request/${b.token}`);
  await snap(page, 'proof');
  await page.getByTestId('proof-answer').getByRole('textbox').fill('The phone number is wrong: use 905 555 0100.');
  await page.getByRole('button', { name: /change/i }).click();
  await expect.poll(() => sql(`select proof_status from app.slot_booking where id = '${b.id}'`)).toBe('changes');
  await as(page, 'sales');
  await page.goto(`/staff/bookings/${b.id}`);
  await page.getByRole('button', { name: 'Send a new proof' }).click();
  await expect(page.getByText('Sent, waiting for the advertiser')).toBeVisible();
  await page.goto(`/my-request/${b.token}`);
  await page.getByRole('button', { name: 'Approve the proof' }).click();
  await expect.poll(() => sql(`select status from app.slot_booking where id = '${b.id}'`)).toBe('artwork_ok');

  // no tip before delivery; a distributor's confirmed drop on the run, then delivered
  await expect(page.getByTestId('tip-card')).toHaveCount(0);
  const dist = sql(`insert into app.distributor (name, email, rate_per_1000_cents) values ('Dana Doors', '${unique('dana')}@example.test', 7000) returning id`);
  sql(`insert into app.distributor_drop (distributor_id, run_id, drop_on, doors, rate_per_1000_cents, proof, status, confirmed_at) values ('${dist}', '${b.run}', current_date, 2500, 7000, 'photos', 'confirmed', now())`);
  await as(page, 'operations');
  await page.goto(`/staff/bookings/${b.id}`);
  await page.getByRole('button', { name: /printed/i }).click();
  await expect.poll(() => sql(`select status from app.slot_booking where id = '${b.id}'`)).toBe('printed');
  await page.reload();
  await page.getByRole('button', { name: /delivered/i }).click();
  await expect.poll(() => sql(`select status from app.slot_booking where id = '${b.id}'`)).toBe('delivered');

  // the review
  await page.goto(`/my-request/${b.token}`);
  await snap(page, 'delivered');
  await shape(page, '/my-request delivered');
  await axe(page, '/my-request delivered');

  // the tip: 15 percent of the price before HST, no HST, by card
  const tip = Math.round(33333 * 0.15); // 50.00
  await page.getByTestId('tip-form').getByText('15%').click();
  await page.getByRole('button', { name: `Tip ${money(tip)}` }).click();
  await expect(page).toHaveURL(/\/pay\//);
  await snap(page, 'pay-tip');
  await axe(page, '/pay a tip');
  await page.getByLabel('Test card').selectOption('4242424242424242');
  await page.getByRole('button', { name: `Pay ${money(tip)}` }).click();
  await expect(page.getByTestId('paid')).toBeVisible();
  await snap(page, 'paid-tip');
  const half = Math.floor(tip / 2);
  expect(sql(`select coalesce(sum(s.amount_cents), 0) || ':' || max(s.amount_cents) filter (where s.distributor_id = '${dist}') from app.tip_share s join app.tip t on t.id = s.tip_id where t.booking_id = '${b.id}'`)).toBe(`${tip}:${tip - half}`);
  expect(booking(b.id)).toBe(`delivered:${total}`); // the tip is not part of the price
  booksBalance();

  // Finance sees it; the distributor's payout holds the drop and the tip
  await as(page, 'finance');
  await page.goto('/staff/tips');
  await expect(page.getByTestId('tips-row').filter({ hasText: b.number })).toContainText(money(tip));
  await snap(page, 'staff-tips'); await shape(page, '/staff/tips'); await axe(page, '/staff/tips');
  await page.goto(`/staff/distributors/${dist}`);
  await page.getByRole('button', { name: /Prepare/ }).click();
  await expect.poll(() => sql(`select amount_cents from app.distributor_payout where distributor_id = '${dist}'`)).toBe(String(17500 + tip - half));
  await as(page, 'admin');
  await page.goto(`/staff/bookings/${b.id}`);
  await snap(page, 'staff-booking');
  await page.goto('/staff/tips');
  await snap(page, 'staff-tips-admin');
});

for (const [when, share] of [['before the proof is approved', 1], ['after the proof is approved', 0.5]] as const) {
  test(`cancel ${when}: the refund of its tier, to the cent`, async ({ page }) => {
    const b = await newRequest(page, 'cancel');
    await quote(page, b.id, '199.99');
    const total = 19999 + hst(19999); // 225.99, an odd number so half has to round
    await signAndPay(page, b.token, total);
    if (share < 1) sql(`update app.slot_booking set artwork_status = 'received', proof_status = 'approved' where id = '${b.id}'`);
    const back = Math.round(total * share);
    await page.goto(`/my-request/${b.token}`);
    await page.getByLabel('Cancel this slot').check();
    await snap(page, `cancel-${share}`);
    await page.getByRole('button', { name: 'Cancel this slot' }).dblclick(); // a double click sends one
    await expect(page.getByTestId('changes')).toContainText('With our team');
    expect(sql(`select count(*) || ':' || max(refund_cents) from app.change_ask where booking_id = '${b.id}'`)).toBe(`1:${back}`);
    await as(page, 'sales');
    await page.goto(`/staff/bookings/${b.id}`);
    await page.getByRole('button', { name: 'Approve the cancellation' }).click();
    await expect.poll(() => sql(`select status from app.slot_booking where id = '${b.id}'`)).toBe('cancelled');
    await as(page, 'finance');
    await page.goto(`/staff/bookings/${b.id}`);
    await page.getByLabel('Refund, dollars').fill((back / 100).toFixed(2));
    await page.getByLabel('Why').fill('Cancelled by the advertiser');
    await page.getByRole('button', { name: 'Refund', exact: true }).click();
    await expect.poll(() => sql(`select refunded_cents from app.payment where reference = '${b.number}' and kind = 'charge'`)).toBe(String(back));
    expect(sql(`select count(*) from app.todo where kind = 'cancel_refund' and url like '%${b.id}' and done_at is null`)).toBe('0');
    booksBalance();
    // the link still opens, shows the refund and takes no more money
    await page.goto(`/my-request/${b.token}`);
    await expect(page.getByTestId('quote')).toContainText(money(back));
    await expect(page.getByRole('button', { name: /^Pay / })).toHaveCount(0);
    await snap(page, `cancelled-${share}`);
  });
}

test('a payment link in two tabs, a double click and an old link: the money is taken once', async ({ page, context }) => {
  const b = await newRequest(page, 'twice');
  await quote(page, b.id, '250');
  const total = 25000 + hst(25000);
  await page.goto(`/my-request/${b.token}`);
  await page.getByLabel('Your full name, as your signature').fill('Two Tabs');
  await page.getByLabel(/I sign the/).check();
  await page.getByRole('button', { name: `Pay ${money(total)} and book` }).dblclick();
  await expect(page).toHaveURL(/\/pay\//);
  const link = page.url();
  const second = await context.newPage();
  await second.goto(link);
  await second.getByLabel('Test card').selectOption('4242424242424242');
  await page.getByLabel('Test card').selectOption('4242424242424242');
  await page.getByRole('button', { name: `Pay ${money(total)}` }).dblclick();
  await expect(page.getByTestId('paid')).toBeVisible();
  await second.getByRole('button', { name: `Pay ${money(total)}` }).click();
  await expect(second.getByText(/paid already|is booked on the run/).first()).toBeVisible();
  expect(booking(b.id)).toBe(`booked:${total}`);
  expect(sql(`select count(*) from app.payment where reference = '${b.number}' and status = 'succeeded'`)).toBe('1');
  await page.goBack(); await page.goto(link);
  await expect(page.getByRole('button', { name: /^Pay / })).toHaveCount(0);
  await snap(page, 'link-again');
  booksBalance();
  await second.close();
});

test('an expired quote takes no payment and says so; a new quote opens it again', async ({ page }) => {
  const b = await newRequest(page, 'expired');
  await quote(page, b.id, '250');
  sql(`update app.slot_booking set quote_expires_at = now() - interval '1 minute' where id = '${b.id}'`);
  await page.goto(`/my-request/${b.token}`);
  await expect(page.getByRole('button', { name: /^Pay / })).toHaveCount(0);
  await expect(page.getByTestId('quote')).toContainText('passed its pay-by date');
  await snap(page, 'expired');
  await quote(page, b.id, '260');
  await signAndPay(page, b.token, 26000 + hst(26000));
});

test('sign out everywhere ends the other browser too', async ({ page, browser }) => {
  const b = await newRequest(page, 'out');
  const signIn = async (p: Page) => {
    sql(`delete from app.rate_limit_hits`);
    await p.goto('/sign-in');
    await p.getByRole('button', { name: 'Email me a link' }).click();
    await p.getByLabel('Email address').fill(b.email);
    await p.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(p.getByRole('status').filter({ hasText: /on its way/i })).toBeVisible();
    await p.goto(emailLink(b.email, 'account_sign_in_link'));
    await p.getByRole('button', { name: 'Continue' }).click();
    await expect(p).toHaveURL(/\/account$/);
  };
  const other = await (await browser.newContext({ baseURL: process.env.E2E_BASE_URL })).newPage();
  await signIn(page); await signIn(other);
  await snap(page, 'account'); await shape(page, '/account'); await axe(page, '/account');
  await page.getByRole('button', { name: 'Sign out everywhere' }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await other.goto('/account');
  await expect(other).toHaveURL(/\/sign-in/);
  await other.context().close();
});
