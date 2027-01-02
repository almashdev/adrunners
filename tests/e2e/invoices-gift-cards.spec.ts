import { expect, type Page } from '@playwright/test';
import { alertOf, axe, clearVisitorLimit, shape, sql, staffSignIn, test, unique } from './helpers';

test.beforeEach(() => { clearVisitorLimit(); sql(`delete from app.rate_limit_hits where key like 'pay%' or key like 'gift%'`); });
const tick = (page: Page) => page.request.post(`${process.env.E2E_CONTROL_URL}/tick`);
const look = async (page: Page, name: string) => { await shape(page, name); await axe(page, name); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name.replace(/\W+/g, '-')}-${page.viewportSize()!.width}.png`, fullPage: true }); };
const payByCard = async (page: Page, total: string) => { await page.getByLabel('Test card').selectOption('4242424242424242'); await page.getByRole('button', { name: `Pay ${total}` }).click(); };
const gifts = (on: boolean) => sql(`update app.setting set value = '${on}' where key = 'gift_cards_on'`);

// 0198 (almash REQ-150): Finance bills a company that never booked a slot; it is paid once, in parts or by card, and a wrong one is voided.
test('an invoice to anyone: written, sent, paid on its page, and a second one paid by hand, corrected and voided', async ({ page }) => {
  test.setTimeout(180_000);
  const email = `${unique('inv')}@example.test`, company = `Sample Partner ${unique('co')}`;
  await staffSignIn(page, 'finance');
  const write = async (price: string) => {
    await page.goto('/staff/invoices');
    if (!(await page.getByLabel('Person or company').isVisible())) await page.getByText('New invoice').click();
    await page.getByLabel('Person or company').fill(company);
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('What for').fill('Design of a door hanger');
    await page.getByLabel('How many').fill('3');
    await page.getByLabel('Price of one, $').fill(price);
  };
  await write('33.33');
  await page.getByRole('button', { name: 'Add a line' }).click();
  await page.getByLabel('What for').nth(1).fill('Delivery');
  await page.getByLabel('Price of one, $').nth(1).fill('10');
  await expect(page.getByTestId('invoice-total')).toContainText('$109.99 and $14.30 HST: $124.29');
  await look(page, 'staff invoices, new');
  await page.getByRole('button', { name: 'Make the invoice' }).click();
  await expect(page.getByTestId('invoice-row').filter({ hasText: company })).toContainText('$124.29');
  await look(page, 'staff invoices');
  // the same bill once more is refused, so a second press sends nothing twice
  await write('33.33');
  await page.getByRole('button', { name: 'Add a line' }).click();
  await page.getByLabel('What for').nth(1).fill('Delivery');
  await page.getByLabel('Price of one, $').nth(1).fill('10');
  await page.getByRole('button', { name: 'Make the invoice' }).click();
  await expect(alertOf(page)).toContainText('Nothing was made twice');
  const [id, number, token] = sql(`select id, number, public_token from app.invoice where email = '${email}'`).split('|');
  await page.goto(`/staff/invoices/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(number!);
  await look(page, 'staff invoice');
  await page.goto('/staff/reconciliation');
  await expect(page.locator('#owing')).toContainText(number!);
  await tick(page);
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'payer_invoice'`)).toBe('1');

  await page.goto(`/invoice/${token}`);
  await expect(page.getByTestId('invoice')).toContainText('Design of a door hanger');
  await look(page, 'invoice');
  const pdf = await page.request.get(`/api/receipt?i=${token}`);
  expect(pdf.status()).toBe(200); expect((await pdf.body()).subarray(0, 4).toString()).toBe('%PDF');
  await page.getByRole('button', { name: 'Pay $124.29' }).click();
  await expect(page).toHaveURL(/\/pay\//);
  await look(page, 'pay an invoice');
  await payByCard(page, '$124.29');
  await expect(page.getByTestId('paid')).toContainText(number!);
  await page.goto(`/invoice/${token}`);
  await expect(page.getByTestId('paid')).toContainText('This invoice is paid.');
  await expect(page.getByRole('button', { name: /^Pay/ })).toHaveCount(0);
  await page.goto('/staff/reconciliation');
  await expect(page.locator('#owing')).not.toContainText(number!);

  // by hand: a part, no void while it is there, taken back, then void
  await write('100');
  await page.getByRole('button', { name: 'Make the invoice' }).click();
  await expect(page.getByTestId('invoice-row').filter({ hasText: company })).toHaveCount(2);
  const [id2, token2] = sql(`select id, public_token from app.invoice where email = '${email}' order by created_at desc limit 1`).split('|');
  await page.goto(`/staff/invoices/${id2}`);
  await page.getByText('Record a payment', { exact: true }).click();
  await page.getByLabel('Amount received, dollars').fill('400');
  await page.getByRole('button', { name: 'Record the payment' }).click();
  await expect(alertOf(page)).toBeVisible(); // more than is open
  await page.getByLabel('Amount received, dollars').fill('100');
  await page.getByRole('button', { name: 'Record the payment' }).click();
  await expect(page.getByTestId('side-payments')).toContainText('$100.00');
  await expect(page.getByText('There is money on it.')).toBeVisible();
  await page.getByText('Recorded by mistake').click();
  await page.getByTestId('side-payments').getByLabel('Why').fill('It was for another bill.');
  await page.getByRole('button', { name: 'Take it back' }).click();
  await expect(page.getByTestId('side-payments')).toContainText('taken back');
  await page.getByLabel('Why (they read this)').fill('The price was wrong.');
  await page.getByRole('button', { name: /^Void INV-/ }).click();
  await expect.poll(() => sql(`select status from app.invoice where id = '${id2}'`)).toBe('void');
  await page.goto(`/invoice/${token2}`);
  await expect(page.getByText('This invoice was taken back, so there is nothing to pay.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Pay/ })).toHaveCount(0);

  await page.context().clearCookies();
  await staffSignIn(page, 'sales');
  await page.goto('/staff/invoices');
  await expect(page).toHaveURL(/\/staff$/);
});

// 0198: a gift card is bought, works only once paid, pays a part of a slot, and is hidden while it is off.
test('a gift card: hidden while off, bought, paid, used on a slot, and a wrong code is refused', async ({ page }, info) => {
  test.setTimeout(180_000);
  const buyer = `${unique('gift')}@example.test`, adv = `${unique('use')}@example.test`, days = info.project.name.startsWith('desktop') ? 141 : 131;
  if (sql('select app.gift_cards_state()') === 'off') expect((await page.request.get('/gift-cards')).status()).toBe(404);
  gifts(true);
  try {
    await page.goto('/gift-cards');
    await look(page, 'gift cards');
    await page.locator('label').filter({ hasText: /^Other$/ }).click();
    await page.getByLabel(/^Dollars, from/).fill('1');
    await page.getByLabel('Your name').fill('Bea Buyer');
    await page.getByLabel('Your email').fill(buyer);
    await page.getByLabel('Email it to someone else').check();
    await page.getByLabel('Their name').fill('Rae Receiver');
    await page.getByLabel('Their email').fill(`to-${buyer}`);
    await page.getByLabel('A message (optional)').fill('Good luck with the new shop.');
    await page.getByRole('button', { name: 'Continue to payment' }).click();
    await expect(alertOf(page)).toBeVisible();
    await expect(page.getByLabel('Your name')).toHaveValue('Bea Buyer');
    await page.getByLabel(/^Dollars, from/).fill('100');
    await look(page, 'gift cards, to somebody');
    await page.getByRole('button', { name: 'Continue to payment' }).click();
    await expect(page).toHaveURL(/\/pay\//);
    const [number, token, code] = sql(`select number, public_token, code from app.gift_card where buyer_email = '${buyer}'`).split('|');
    // not paid yet: the code pays for nothing and its page does not show it
    await page.goto(`/gift-cards/${token}`);
    await expect(page.getByText('$100.00 to pay')).toBeVisible();
    await expect(page.getByTestId('gift-code')).toHaveCount(0);
    await page.goto('/gift-cards');
    await page.getByLabel('Gift card code').fill(code!);
    await page.getByRole('button', { name: 'Show what is left' }).click();
    await expect(alertOf(page)).toBeVisible();
    await page.goto(`/gift-cards/${token}`);
    await page.getByRole('button', { name: 'Pay $100.00' }).click();
    await look(page, 'pay for a gift card');
    await payByCard(page, '$100.00');
    await expect(page.getByTestId('paid')).toContainText(number!);
    await page.goto(`/gift-cards/${token}`);
    await expect(page.getByTestId('gift-card')).toContainText('$100.00');
    const shown = (await page.getByTestId('gift-code').innerText()).trim();
    await look(page, 'gift card');
    await tick(page);
    expect(sql(`select count(*) from app.notification_outbox where (to_address = '${buyer}' and code = 'gift_bought') or (to_address = 'to-${buyer}' and code = 'gift_delivered')`)).toBe('2');

    // a slot of $452.00: a wrong code is refused, the card pays $100 and a new link asks for the rest
    sql(`insert into app.run (area_id, run_date, capacity) select id, current_date + ${days}, 20 from app.area where slug = 'oakville' on conflict do nothing`);
    sql(`insert into app.advertiser (email, contact_name) values ('${adv}', 'Uma User')`);
    const [slot, req] = sql(`insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status, quote_cents, base_cents, tax_cents, quote_sent_at, quote_expires_at, terms_accepted_at) select a.id, r.area_id, r.id, 'door_hanger', 'quoted', 40000, 40000, 5200, now(), now() + interval '5 days', now() from app.advertiser a, app.run r
      where a.email = '${adv}' and r.run_date = current_date + ${days} and r.area_id = (select id from app.area where slug = 'oakville') returning id, public_token`).split('|');
    await page.goto(`/my-request/${req}`);
    await page.getByLabel('Your full name, as your signature').fill('Uma User');
    await page.getByLabel(/I sign the/).check();
    await page.getByRole('button', { name: 'Pay $452.00 and book' }).click();
    await expect(page).toHaveURL(/\/pay\//);
    await page.getByText('Use a gift card', { exact: true }).click();
    await page.getByLabel('Gift card code').fill('AAAA-BBBB-CCCC-DDDD');
    await page.getByRole('button', { name: 'Use the gift card' }).click();
    await expect(alertOf(page)).toBeVisible();
    await look(page, 'pay with a gift card');
    await page.getByLabel('Gift card code').fill(shown.toLowerCase());
    await page.getByRole('button', { name: 'Use the gift card' }).click();
    await expect(page.getByTestId('gift-used')).toContainText('Your gift card paid $100.00. $352.00 is left to pay.');
    await look(page, 'pay the rest');
    await payByCard(page, '$352.00');
    await expect(page.getByTestId('paid')).toBeVisible();
    expect(sql(`select status from app.slot_booking where id = '${slot}'`)).toBe('booked');
    expect(sql(`select balance_cents from app.gift_card where number = '${number}'`)).toBe('0');

    await staffSignIn(page, 'finance');
    await page.goto('/staff/gift-cards');
    const row = page.getByTestId('gift-row').filter({ hasText: number! });
    await expect(row).toContainText('$0.00 left of $100.00');
    expect(await page.content()).not.toContain(shown); // staff never read a whole code
    await look(page, 'staff gift cards');
  } finally { gifts(false); }
});
