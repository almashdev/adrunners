import { expect, type Page } from '@playwright/test';
import { axe, clearVisitorLimit, emailLink, PNG, shape, sql, staffSignIn, test, unique } from './helpers';

// Money journeys, each total compared to the cent with a sum worked out here and not by the app.
test.beforeEach(() => { clearVisitorLimit(); sql(`delete from app.rate_limit_hits`); });
// each tick sends the oldest 50 notices: what these journeys queue is sent here, so the next spec's own email is not behind it
test.afterEach(async ({ page }) => { await tick(page); });
test.setTimeout(120_000);
const tick = (page: Page) => page.request.post(`${process.env.E2E_CONTROL_URL}/tick`);
const snap = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${page.viewportSize()!.width}.jpg`, type: 'jpeg', quality: 60, fullPage: true }); };
const saved = (page: Page) => expect(page.getByRole('status').filter({ hasText: /Saved\.|Done|recorded/i }).first()).toBeVisible();
const as = async (page: Page, role: Parameters<typeof staffSignIn>[1]) => { await page.goto('about:blank'); await page.context().clearCookies(); await staffSignIn(page, role); };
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
  await page.goto(`/staff/bookings/${id}?tab=money`);
  await page.getByLabel('Price before HST, dollars').first().fill(dollars);
  await page.getByRole('button', { name: /^Send (the|a new) quote$/ }).click();
  await saved(page);
}
async function byHand(page: Page, id: string, dollars: string) {
  await as(page, 'finance');
  await page.goto(`/staff/bookings/${id}?tab=money`);
  await page.getByLabel('Amount received, dollars').first().fill(dollars);
  await page.getByRole('button', { name: 'Record the payment' }).click();
  await expect.poll(() => sql(`select count(*) from app.payment y join app.slot_booking b on b.number = y.reference where b.id = '${id}' and y.kind = 'manual' and y.captured_cents = round(${dollars} * 100)`)).toBe('1');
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

/** An advertiser signs in with a link by email, from where the page stands or from /sign-in. */
async function signIn(p: Page, email: string, back = /\/account$/) {
  sql(`delete from app.rate_limit_hits`);
  if (!p.url().includes('/sign-in')) await p.goto('/sign-in');
  await p.getByRole('button', { name: 'Email me a link' }).click();
  await p.getByLabel('Email address').fill(email);
  await p.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(p.getByRole('status').filter({ hasText: /on its way/i })).toBeVisible();
  await p.goto(emailLink(email, 'account_sign_in_link'));
  await p.getByRole('button', { name: 'Continue' }).click();
  await expect(p).toHaveURL(back);
}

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
  await page.goto(`/staff/bookings/${b.id}?tab=artwork`);
  await page.waitForLoadState('networkidle');
  await page.locator('main input[type="file"]').first().setInputFiles({ name: 'épreuve.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByTestId('artwork-files')).toContainText('épreuve.png');
  await page.getByRole('button', { name: 'Send the proof' }).click();
  await expect(page.getByRole('tabpanel').getByText('Sent, waiting for the advertiser')).toBeVisible();
  await page.goto(`/my-request/${b.token}`);
  await snap(page, 'proof');
  await page.getByTestId('proof-answer').getByRole('textbox').fill('The phone number is wrong: use 905 555 0100.');
  await page.getByRole('button', { name: /change/i }).click();
  await expect.poll(() => sql(`select proof_status from app.slot_booking where id = '${b.id}'`)).toBe('changes');
  await as(page, 'sales');
  await page.goto(`/staff/bookings/${b.id}?tab=artwork`);
  await page.getByRole('button', { name: 'Send a new proof' }).click();
  await expect(page.getByRole('tabpanel').getByText('Sent, waiting for the advertiser')).toBeVisible();
  await page.goto(`/my-request/${b.token}`);
  // the link alone opens no file; signed in, the proof stands beside the answer
  await expect(page.getByRole('link', { name: 'épreuve' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Sign in to open the proof' }).click();
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  await signIn(page, b.email, new RegExp(`/my-request/${b.token}`));
  const file = page.locator('a[href^="/api/artwork/"]').first();
  await expect(file).toBeVisible();
  expect((await page.request.get((await file.getAttribute('href'))!)).status()).toBe(200);
  await snap(page, 'proof-signed-in');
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
  await page.goto(`/staff/bookings/${b.id}?tab=money`);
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
    await page.goto(`/staff/bookings/${b.id}?tab=run`);
    await page.getByRole('button', { name: 'Approve the cancellation' }).click();
    await expect.poll(() => sql(`select status from app.slot_booking where id = '${b.id}'`)).toBe('cancelled');
    await as(page, 'finance');
    await page.goto(`/staff/bookings/${b.id}?tab=money`);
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
  const other = await (await browser.newContext({ baseURL: process.env.E2E_BASE_URL })).newPage();
  await signIn(page, b.email); await signIn(other, b.email);
  await snap(page, 'account'); await shape(page, '/account'); await axe(page, '/account');
  await page.getByRole('button', { name: 'Sign out everywhere' }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await other.goto('/account');
  await expect(other).toHaveURL(/\/sign-in/);
  await other.context().close();
});

test('a referral partner signs up, sends a customer, is approved and paid; the distributor gives a bank account and reads the statement', async ({ page }) => {
  const mail = `${unique('partner')}@example.test`;
  await page.goto('/partners');
  await page.getByLabel('What kind of business').selectOption('print_shop');
  await page.getByLabel('Business name').fill("L'Imprimerie Ünique");
  await page.getByLabel('Your name', { exact: true }).fill('Paulette Partner');
  await page.getByLabel('Email', { exact: true }).fill(mail);
  await page.getByTestId('ps-submit').dblclick();
  await expect.poll(() => sql(`select count(*) || ':' || min(status) from app.referral_partner where email = '${mail}'`)).toBe('1:pending');
  const pid = sql(`select id from app.referral_partner where email = '${mail}'`);
  await as(page, 'admin');
  await page.goto(`/staff/referral-partners/${pid}`);
  await page.getByRole('button', { name: 'Approve and send their link' }).click();
  await expect.poll(() => sql(`select status from app.referral_partner where id = '${pid}'`)).toBe('active');
  const code = sql(`select code from app.referral_partner where id = '${pid}'`);
  const b = await newRequest(page, 'referred', { referral: code });
  expect(sql(`select referral_partner_id from app.slot_booking where id = '${b.id}'`)).toBe(pid);
  await quote(page, b.id, '333.33');
  await signAndPay(page, b.token, 33333 + hst(33333));
  sql(`update app.slot_booking set artwork_status = 'received', proof_status = 'approved', status = 'artwork_ok' where id = '${b.id}'`);
  sql(`update app.slot_booking set status = 'printed' where id = '${b.id}'`); sql(`update app.slot_booking set status = 'delivered' where id = '${b.id}'`);
  const fee = sql(`select amount_cents || ':' || status from app.referral_earning where booking_id = '${b.id}'`);
  expect(fee).toBe('2500:pending_approval');
  await as(page, 'finance');
  await page.goto(`/staff/referral-partners/${pid}`);
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('button', { name: 'Prepare a payout of $25.00' }).click();
  await expect.poll(() => sql(`select amount_cents || status from app.referral_payout where partner_id = '${pid}'`)).toBe('2500prepared');
  await as(page, 'admin');
  await page.goto(`/staff/referral-partners/${pid}`);
  await page.getByRole('button', { name: 'Record it as sent' }).click();
  await expect.poll(() => sql(`select status from app.referral_payout where partner_id = '${pid}'`)).toBe('paid');
  await snap(page, 'staff-partner'); await shape(page, 'staff partner');
  booksBalance();

  // a distributor: two drops, one confirmed; the link in the email opens the statement
  const dmail = `${unique('dist')}@example.test`;
  const dist = sql(`insert into app.distributor (name, email, payout_email, rate_per_1000_cents) values ('Dov Distributor', '${dmail}', '${dmail}', 7250) returning id`);
  sql(`insert into app.distributor_drop (distributor_id, run_id, drop_on, doors, rate_per_1000_cents, proof, status, confirmed_at) values ('${dist}', '${b.run}', current_date, 2333, 7250, 'photos', 'confirmed', now()), ('${dist}', null, current_date, 100, 7250, 'photos', 'recorded', null)`);
  const owed = Math.round(2333 * 72.5 / 1000 * 100); // 169.14
  await page.goto(`/staff/distributors/${dist}`);
  await page.getByRole('button', { name: 'Email a new private link' }).click();
  await saved(page);
  const html = sql(`select html from app.notification_outbox where to_address = '${dmail}' order by created_at desc limit 1`);
  const link = new URL(html.match(/href="([^"]*\/my-statement\/[0-9a-f]{64})"/)![1]!).pathname;
  await page.goto(link);
  await expect(page.locator('main')).toContainText(money(owed));
  await page.getByLabel('Name on the account').fill('Dov Distributor');
  await page.getByLabel('Institution number').fill('001'); await page.getByLabel('Transit number').fill('12345'); await page.getByLabel('Account number').fill('1234567890');
  await page.getByRole('button', { name: 'Save the bank account' }).click();
  await expect(page.getByTestId('bank-on-file')).toContainText('7890');
  await expect(page.locator('main')).not.toContainText('1234567890');
  await snap(page, 'statement'); await shape(page, '/my-statement'); await axe(page, '/my-statement');
  await page.goto(`/staff/distributors/${dist}`);
  await page.getByRole('button', { name: `Prepare a payout of ${money(owed)}` }).click();
  await page.getByRole('button', { name: 'Record it as sent' }).click();
  await expect.poll(() => sql(`select amount_cents || status from app.distributor_payout where distributor_id = '${dist}'`)).toBe(`${owed}paid`);
  await snap(page, 'staff-distributor');
  booksBalance();
});

test('Finance matches a pasted bank line, closes last month, and the statement balances', async ({ page }) => {
  const b = await newRequest(page, 'bank');
  await quote(page, b.id, '411.11');
  const total = 41111 + hst(41111); // 464.55
  await byHand(page, b.id, (total / 100).toFixed(2));
  expect(booking(b.id)).toBe(`booked:${total}`);
  const today = sql(`select (now() at time zone 'America/Toronto')::date`);
  await page.goto('/staff/reconciliation');
  await page.locator('main textarea').first().fill(`${today}, INTERAC E-TRANSFER ${b.number}, ${(total / 100).toFixed(2)}\n${today}, Monthly fee ${b.number}, -12.95`);
  await page.locator('form').filter({ has: page.locator('textarea') }).first().getByRole('button').click();
  await expect.poll(() => sql(`select string_agg(amount_cents || status, ',' order by amount_cents) from app.bank_line where description like '%${b.number}%'`)).toMatch(new RegExp(`-1295open,${total}(matched|open)`));
  await page.reload();
  await snap(page, 'reconciliation'); await shape(page, '/staff/reconciliation'); await axe(page, '/staff/reconciliation');
  for (const view of ['tb', 'pl', 'bs', 'gl', 'tax', 'payouts']) { await page.goto(`/staff/accounting?view=${view}`); await shape(page, `/staff/accounting ${view}`); await snap(page, `accounting-${view}`); }
  booksBalance();
  const last = sql(`select (date_trunc('month', now() at time zone 'America/Toronto') - interval '10 days')::date`);
  sql(`delete from app.ledger_period where month = date_trunc('month', '${last}'::date)`);
  await page.goto('/staff/accounting?view=journal');
  await page.getByLabel('Month (any day in it)').fill(last);
  await page.getByRole('button', { name: 'Close the month' }).click();
  await expect.poll(() => sql(`select count(*) from app.ledger_period where month = date_trunc('month', '${last}'::date) and closed_at is not null`)).toBe('1');
});

test('a refund over the Finance limit waits for an Admin, who cannot be the one who asked', async ({ page }) => {
  const b = await newRequest(page, 'limit');
  await quote(page, b.id, '900');
  await signAndPay(page, b.token, 90000 + hst(90000));
  await as(page, 'finance');
  await page.goto(`/staff/bookings/${b.id}?tab=money`);
  const ask = async (dollars: string) => { await page.getByLabel('Refund, dollars').fill(dollars); await page.getByLabel('Why').fill('Printed the wrong side'); await page.getByRole('button', { name: 'Refund', exact: true }).click(); };
  for (const bad of ['-5', '0', '99999999999999', '1017.01', 'abc']) { await ask(bad); await expect(page.getByRole('alert').filter({ hasText: /refund/i }).first()).toBeVisible(); }
  expect(sql(`select count(*) from app.refund_ask where booking_id = '${b.id}'`)).toBe('0');
  await ask('500.01');
  await expect.poll(() => sql(`select status || amount_cents from app.refund_ask where booking_id = '${b.id}'`)).toBe('waiting50001');
  await as(page, 'admin');
  await page.goto('/staff/approvals');
  await page.getByTestId('approvals').getByRole('listitem').filter({ hasText: b.number }).getByRole('button', { name: /Approve/ }).click();
  await expect.poll(() => sql(`select refunded_cents from app.payment where reference = '${b.number}' and kind = 'charge'`)).toBe('50001');
  await snap(page, 'approvals'); await shape(page, '/staff/approvals');
  booksBalance();
});

test('an extra run on a close date: bundle saving and late fee together, paid to the cent', async ({ page }) => {
  const b = await newRequest(page, 'extra');
  await quote(page, b.id, '400');
  await signAndPay(page, b.token, 40000 + hst(40000));
  // a run in 10 days: 10 percent late, and two slots in the campaign: 5 percent off
  sql(`insert into app.run (area_id, run_date, capacity) select id, (now() at time zone 'America/Toronto')::date + 10, 20 from app.area where slug = 'oakville' on conflict (area_id, run_date) do update set capacity = 20`);
  const near = sql(`select r.id from app.run r join app.area a on a.id = r.area_id where a.slug = 'oakville' and r.run_date = (now() at time zone 'America/Toronto')::date + 10`);
  await page.goto(`/my-request/${b.token}`);
  await page.getByLabel('Add an extra run').check();
  await page.getByLabel('Run date', { exact: true }).selectOption(near);
  await page.getByRole('button', { name: 'Send my request' }).click();
  await expect(page.getByTestId('changes')).toContainText('With our team');
  await as(page, 'sales');
  await page.goto(`/staff/bookings/${b.id}?tab=run`);
  await page.getByLabel(/Price of the extra run/).fill('333.35');
  await page.getByRole('button', { name: 'Approve and send the quote' }).click();
  await expect.poll(() => sql(`select count(*) from app.slot_booking where copied_from = '${b.id}'`)).toBe('1');
  const price = 33335 - Math.round(33335 * 0.05) + Math.round(33335 * 0.1);
  expect(sql(`select quote_cents || ':' || tax_cents || ':' || (assignee_staff_id is not null) from app.slot_booking where copied_from = '${b.id}'`)).toBe(`${price}:${hst(price)}:true`);
  await signAndPay(page, sql(`select public_token from app.slot_booking where copied_from = '${b.id}'`), price + hst(price));
  booksBalance();
});
