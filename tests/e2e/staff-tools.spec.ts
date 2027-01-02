import { expect, type Page } from '@playwright/test';
import { agreementPdfFile } from '../fixtures/pdf';
import { alertOf, clearVisitorLimit, sql, staffSignIn, test, unique } from './helpers';

// Every shared staff tool, used by a person of each role that has it (platform REQ-046). Only what no other test shows:
// inbox.spec.ts has Sales and Finance, documents.spec.ts has Sales, money.spec.ts has a tip by card, staff.spec.ts has the
// greeting and a text, site.spec.ts opens a game. Town hall and interviews live in the Almash hub.
type Role = Parameters<typeof staffSignIn>[1];
test.beforeEach(() => { clearVisitorLimit(); sql(`delete from app.rate_limit_hits`); });
const as = async (page: Page, role: Role) => { await page.goto('about:blank'); await page.context().clearCookies(); await staffSignIn(page, role); };
/** A list of more than 60 rows folds after 50 and has a find box; a short one shows every row and has none. */
const find = async (page: Page, words: string) => { const box = page.getByTestId('list-find').first(); if (await box.count()) await box.fill(words); };
const staffId = (role: Role) => sql(`select id from app.staff where email = '${role}@example.test'`);

test('leads: the hottest stands first for every role, and all but Finance may take one', async ({ page }) => {
  const tag = unique('l'), hot = `Hot ${tag}`, cool = `Cool ${tag}`;
  // the cool one is newer, so a list by date would have it first
  sql(`insert into app.lead (name, phone, email, kind, status, created_at) values ('${hot}', '+15550100141', '${unique('hot')}@example.test', 'slot_request', 'new', now() - interval '2 hours'), ('${cool}', null, '${unique('cool')}@example.test', 'contact', 'contacted', now())`);
  for (const role of ['admin', 'operations', 'finance', 'sales'] as const) {
    await as(page, role);
    await page.goto('/staff/leads');
    const rows = page.getByTestId('lead-row'), first = rows.filter({ hasText: hot });
    await find(page, tag);
    await expect(first).toContainText('Asked for a slot');
    await expect(first).toContainText('Hot');
    const all = await rows.allInnerTexts();
    expect(all.findIndex((t) => t.includes(hot)), role).toBeLessThan(all.findIndex((t) => t.includes(cool)));
    await expect(first.getByRole('button', { name: 'Take it' })).toHaveCount(role === 'finance' ? 0 : 1);
  }
  await page.getByTestId('lead-row').filter({ hasText: hot }).getByRole('button', { name: 'Take it' }).click();
  await expect.poll(() => sql(`select owner_id from app.lead where name = '${hot}'`)).toBe(staffId('sales'));
});

test('calls: each role opens a script on the ringing call, and all but Finance save a note', async ({ page }) => {
  sql(`select app.hub_line_set('+1 555 0100')`);
  for (const [n, role] of (['admin', 'sales', 'operations', 'finance'] as const).entries()) {
    const call = unique('tool'), phone = `+1555019700${n}`, note = `Asked about ${call}`;
    sql(`select app.phone_event('{"type":"call","id":"${call}","phone":"${phone}","direction":"in"}')`);
    await as(page, role);
    const card = page.getByTestId('caller-popup').getByRole('region').filter({ hasText: role === 'admin' || role === 'sales' ? phone : `Ends in ${phone.slice(-4)}` }); // 0216: Operations and Finance read the last digits
    await expect(card).toContainText('New caller', { timeout: 15_000 });
    await expect(card).toContainText(new RegExp(`Say: .*${role}`, 'i'));
    await card.getByRole('button', { name: 'Price questions' }).click();
    await expect(card.getByRole('listitem').first()).toContainText('Open Pricing');
    if (role === 'finance') await expect(card.getByRole('button', { name: 'Save note' })).toHaveCount(0);
    else {
      await card.getByLabel('Note about this call').fill(note);
      await card.getByRole('button', { name: 'Save note' }).click();
      await expect.poll(() => sql(`select author from app.phone_note where body = '${note}'`)).toBe(staffId(role));
    }
    sql(`update app.phone_call set started_at = now() - interval '3 hours', ended_at = now() - interval '3 hours' where id = '${call}'`);
  }
});

test('inbox: an Admin answers an email, Operations answer a visitor in the chat', async ({ page, browser }) => {
  const mail = `${unique('ask')}@example.test`, words = `Do you deliver on a Sunday? ${unique('q')}`;
  sql(`select app.inbox_mail_in(jsonb_build_object('message_id', '<${unique('m')}@example.test>', 'from', '${mail}', 'to', 'hello@example.test', 'subject', 'Sundays', 'body', 'Do you deliver on a Sunday?', 'received_at', now()))`);
  await as(page, 'admin');
  await page.goto('/staff/inbox');
  await page.getByRole('button', { name: new RegExp(`^${mail.split('@')[0]}`) }).click();
  await page.getByLabel(`Email to ${mail}`).fill('Yes, we do.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('Yes, we do.');
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${mail}'`)).toBe('1');

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto('/faq', { waitUntil: 'networkidle' });
  await visitor.getByRole('button', { name: /^Chat/ }).click();
  const chat = visitor.getByRole('dialog', { name: /Chat with AdRunners/ });
  await chat.getByLabel('Your message').fill(words);
  await chat.getByRole('button', { name: 'Send' }).click();
  await expect.poll(() => sql(`select count(*) from app.chat_message where body = '${words}'`)).toBe('1');
  await expect(chat.getByText('I am getting a team member for you.')).toBeVisible(); // the assistant does not know, so it asks for a person
  await as(page, 'operations');
  await page.goto(`/staff/inbox?c=${encodeURIComponent(`chat:${sql(`select conversation_id from app.chat_message where body = '${words}'`)}`)}`);
  await expect(page.getByRole('log')).toContainText(words);
  await page.getByLabel('Answer in the chat').fill('We do, in Oakville.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(chat.getByText('We do, in Oakville.')).toBeVisible({ timeout: 20_000 });
  await visitor.context().close();
});

test('documents: an Admin and Operations each send a PDF, the customer fills it in and signs, Finance is refused', async ({ page, browser }) => {
  test.setTimeout(120_000);
  for (const role of ['admin', 'operations'] as const) {
    const to = `${unique('sign')}@example.test`, title = `Agreement ${unique(role)}`;
    await as(page, role);
    await page.goto('/staff/documents');
    await page.getByLabel(/^PDF, up to/).setInputFiles({ name: 'agreement.pdf', mimeType: 'application/pdf', buffer: await agreementPdfFile() });
    await page.getByLabel(/^Title/).fill(title);
    await page.getByLabel('Full name').fill('Sam Sample');
    await page.getByLabel('Email').fill(to);
    await page.getByRole('button', { name: 'Upload and find the places' }).click();
    await expect(page.getByText(/^Found 7 places/)).toBeVisible();
    await page.getByRole('button', { name: 'Send to be signed' }).click();
    await expect(page.getByTestId('doc-next')).toContainText('Waiting for their signature');
    const link = /\/sign\/[0-9a-f]{64}/.exec(sql(`select html from app.notification_outbox where to_address = '${to}' and code = 'document_to_sign'`))![0];

    const customer = await (await browser.newContext()).newPage();
    await customer.goto(link);
    await expect(customer.getByRole('heading', { level: 1 })).toHaveText(title);
    for (const f of await customer.locator('#sg-fill ~ label input:not([type=checkbox])').all()) if (!(await f.inputValue())) await f.fill('12 Sample Street');
    await customer.getByLabel(/^Your full name/).fill('Sam Sample');
    await customer.getByRole('checkbox').last().check();
    await customer.getByRole('button', { name: 'Sign and finish' }).click();
    await expect(customer.getByTestId('sign-done')).toBeVisible();
    await customer.context().close();
    await expect.poll(() => sql(`select status from app.sign_doc where title = '${title}'`)).toBe('signed');
    await page.reload();
    await expect(page.getByRole('link', { name: 'Download the signed PDF' })).toBeVisible({ timeout: 20_000 });
  }
  await as(page, 'finance');
  await page.goto('/staff/documents');
  await expect(page.getByText('This page is for Sales and Operations.')).toBeVisible();
  await expect(page.getByLabel(/^PDF, up to/)).toHaveCount(0);
});

test('tips: Finance record one that came by hand, the distributor sees their half, Sales read their own, an Admin sends it, Operations are kept out', async ({ page }) => {
  await as(page, 'sales');
  const number = `AR-${unique('t').slice(-6).toUpperCase()}`, mail = unique('tip');
  const run = sql(`insert into app.run (area_id, run_date, capacity, status) select a.id, (select min(run_date) from app.run where area_id = a.id) - 1, 10, 'done' from app.area a where a.slug = 'oakville' returning id`);
  const dist = sql(`insert into app.distributor (name, email, rate_per_1000_cents) values ('Dana Doors', '${mail}-d@example.test', 7000) returning id`);
  sql(`insert into app.distributor_drop (distributor_id, run_id, drop_on, doors, rate_per_1000_cents, proof, status, confirmed_at) values ('${dist}', '${run}', current_date, 1000, 7000, 'photos', 'confirmed', now())`);
  const id = sql(`with a as (insert into app.advertiser (contact_name, email) values ('Tess Tipper', '${mail}@example.test') returning id)
    insert into app.slot_booking (number, advertiser_id, area_id, run_id, slot_type_id, status, quote_cents, tax_cents, assignee_staff_id) select '${number}', a.id, r.area_id, r.id, 'door_hanger', 'printed', 30000, 3900, '${staffId('sales')}' from a, app.run r where r.id = '${run}' returning id`);
  sql(`update app.slot_booking set paid_at = now(), status = 'delivered' where id = '${id}'`);
  const owed = Number(sql(`select coalesce(sum(amount_cents), 0) from app.tip_share where staff_id = '${staffId('sales')}' and status = 'owed'`)) + 2000;

  await as(page, 'finance');
  await page.goto(`/staff/bookings/${id}?tab=money`);
  await page.locator('#tip_amount').fill('40');
  await page.getByRole('button', { name: 'Record the tip' }).click();
  await expect(page.getByTestId('tip-row')).toContainText('Dana Doors $20.00');
  await page.goto(`/my-statement/${sql(`select app.distributor_key_new('${dist}')`)}`);
  await expect(page.getByTestId('statement-tips')).toContainText('$20.00');

  await as(page, 'operations'); await page.goto('/staff/tips'); await expect(page).toHaveURL(/\/staff$/);
  await as(page, 'sales');
  await page.goto('/staff/tips');
  await expect(page.getByTestId('my-tips-owed')).toContainText(`$${(owed / 100).toFixed(2)}`);
  await expect(page.getByTestId('my-tips-row').filter({ hasText: number })).toContainText('$20.00');
  await expect(page.getByText('Dana Doors')).toHaveCount(0);
  await as(page, 'admin');
  await page.goto('/staff/tips');
  const row = page.getByTestId('tips-owed').getByRole('listitem').filter({ hasText: `Sales Tester: $${(owed / 100).toFixed(2)}` });
  await row.getByLabel('How it was sent').selectOption('payroll');
  await row.getByRole('button', { name: 'Record it as sent' }).click();
  await expect.poll(() => sql(`select amount_cents from app.tip_payout where staff_id = '${staffId('sales')}' order by created_at desc limit 1`)).toBe(String(owed));
  await expect(page.getByText(/Sales Tester: \$/)).toHaveCount(0);
});

test('prize game: a visitor plays and wins, Sales see the lead and every role the code', async ({ page }) => {
  const mail = `${unique('win')}@example.test`, name = `Pat ${unique('p')}`;
  await page.goto('/faq?game=show&kind=doors');
  const game = page.getByTestId('game');
  await game.getByRole('button', { name: 'Open door 2 of 3' }).click();
  await game.getByRole('textbox', { name: 'Email' }).fill(mail);
  await game.getByRole('textbox', { name: 'Name (optional)' }).fill(name);
  await game.getByRole('button', { name: 'Send my code' }).click();
  await expect(alertOf(page)).toHaveCount(0);
  const code = sql(`select c.code from app.game_play g join app.promo_code c on c.id = g.promo_id where g.email = '${mail}'`) || (await game.getByTestId('game-won').getByText(/^WIN-/).innerText());
  await expect(game.getByTestId('game-won')).toContainText(code);
  expect(sql(`select count(*) from app.game_play where email = '${mail}'`)).toBe('1');
  for (const role of ['sales', 'admin', 'operations', 'finance'] as const) {
    await as(page, role);
    if (role === 'sales') { await page.goto('/staff/leads'); await find(page, name); await expect(page.getByTestId('lead-row').filter({ hasText: name })).toHaveCount(1); }
    await page.goto('/staff/promos'); await find(page, code);
    await expect(page.getByTestId('promos').getByRole('listitem').filter({ hasText: code }), role).toHaveCount(1);
  }
});
