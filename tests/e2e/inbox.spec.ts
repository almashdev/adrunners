import { expect } from '@playwright/test';
import { axe, clearVisitorLimit, shape, sql, staffSignIn, test, unique } from './helpers';

// One inbox (0179, REQ-150): a form and an email of one person are two conversations until somebody says they are the same; the answer
// goes out by email from there and is in the history of the advertiser.
test.beforeEach(() => clearVisitorLimit());
const shot = async (page: import('@playwright/test').Page, name: string) => { if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}-${page.viewportSize()!.width}.png`, fullPage: true }); };

test('an answer stays in the conversation of the lead, and an alert opens its lead', async ({ page }) => {
  const name = `Lee ${unique('ar')}`, mail = `${unique('ar')}@example.test`, mid = unique('0100019a'), code = `Your code ${unique('4')}`;
  const lead = sql(`insert into app.lead (name, email, message, source, created_at) values ('${name}', '${mail}', 'How much is a door hanger?', 'website', now() - interval '3 hours') returning id`);
  sql(`select app.inbox_mail_in(jsonb_build_object('message_id', '<${unique('m')}@example.test>', 'from', '${unique('no')}@example.test', 'to', 'hello@example.test', 'subject', '${code}', 'body', '${code}', 'why', 'code', 'received_at', now()))`);
  await staffSignIn(page, 'sales');
  await page.goto(`/staff/leads?lead=${lead}`);
  await expect(page).toHaveURL(new RegExp(`lead=${lead}#lead-${lead}$`));
  await expect(page.locator(`#lead-${lead}`)).toBeInViewport();
  await page.goto(`/staff/inbox?c=lead:${lead}`);
  await page.getByLabel(`Email to ${mail}`).fill('From 12 cents a door.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('From 12 cents a door.');
  const back = (words: string, answers: string) => sql(`select app.inbox_mail_in(jsonb_build_object('message_id', '<${unique('m')}@example.test>', 'from', '${mail}', 'to', 'hello@example.test', 'subject', 'Re: Your message', 'body', '${words}', 'words', '${words}', 'in_reply_to', '<${answers}@us-east-2.amazonses.com>', 'received_at', now()))`);
  const sent = (id: string) => sql(`update app.notification_outbox set message_id = '${id}' where id = (select id from app.notification_outbox where to_address = '${mail}' order by created_at desc limit 1)`);
  sent(mid); back('Good, two thousand please.', mid);
  await page.reload();
  await expect(page.getByRole('log')).toContainText('Good, two thousand please.');
  await expect(page.getByRole('region', { name: 'Conversation', exact: true }).getByText(/^Waits/)).toBeVisible();
  await page.getByLabel(`Email to ${mail}`).fill('I made the request.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('I made the request.');
  sent(`${mid}b`); back('Thank you.', `${mid}b`);
  await page.reload();
  await expect(page.getByRole('log')).toContainText('Thank you.');
  await expect(page.getByRole('log')).toContainText('How much is a door hanger?');
  await shot(page, 'inbox-lead');
  // a sign-in code: only an Admin finds it
  const find = async () => { await page.goto('/staff/inbox'); await page.getByRole('button', { name: 'All', exact: true }).click(); await page.getByLabel('Find a conversation').fill(code); };
  await find(); await expect(page.getByText('No conversation has that.')).toBeVisible();
  await page.context().clearCookies(); await staffSignIn(page, 'operations');
  await find(); await expect(page.getByText('No conversation has that.')).toBeVisible();
  await page.context().clearCookies(); await staffSignIn(page, 'admin');
  await find(); await expect(page.getByText(code).first()).toBeVisible();
});

test('staff link an email to its advertiser, answer it and read it in the history', async ({ page }) => {
  test.setTimeout(120_000);
  const shop = `Maple Bakery ${unique('ib')}`, mail = `${unique('ib')}@example.test`;
  const adv = sql(`insert into app.advertiser (email, contact_name, business_name) values ('${mail}', 'Maya Baker', '${shop}') returning id`);
  sql(`insert into app.slot_booking (advertiser_id, area_id, slot_type_id, status, quote_cents, tax_cents) select '${adv}', id, 'door_hanger', 'quoted', 40000, 5200 from app.area where slug = 'oakville'`);
  sql(`select app.inbox_mail_in(jsonb_build_object('message_id', '<${unique('m')}@example.test>', 'from', '${mail}', 'to', 'hello@example.test', 'subject', 'Our flyer', 'body', 'Can the flyer go out a week later?', 'received_at', now() - interval '2 hours'))`);
  await staffSignIn(page, 'sales');
  await page.goto('/staff/inbox');
  const row = page.getByRole('button', { name: new RegExp(`^${mail.split('@')[0]}`) }); // an email from a stranger is a lead (0181), named after the address
  await expect(row).toContainText('Waits 2 h');
  await expect(row).toContainText(`May be ${shop}`);
  await shape(page, 'the inbox'); await axe(page, 'the inbox'); await shot(page, 'inbox-list');
  await row.click();
  await expect(page.getByRole('log')).toContainText('Can the flyer go out a week later?');
  await axe(page, 'a conversation'); await shot(page, 'inbox-guess');
  await page.getByRole('button', { name: 'Yes, link' }).click();
  await expect(page.getByRole('heading', { level: 2, name: shop })).toBeVisible();
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Write a message first.')).toBeVisible();
  await page.getByLabel(`Email to ${mail}`).fill('Yes, the next run is a week later. Shall I move it?');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('Shall I move it?');
  await expect(page.getByRole('region', { name: 'Conversation', exact: true }).getByText(/^Waits/)).toHaveCount(0);
  await shape(page, 'an answered conversation'); await shot(page, 'inbox-answered');
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${mail}'`)).toBe('1');

  await page.goto(`/staff/advertisers/${adv}`);
  await expect(page.getByText('Can the flyer go out a week later?')).toBeVisible();
  await expect(page.getByText('Shall I move it?')).toBeVisible();
  await shape(page, 'an advertiser'); await axe(page, 'an advertiser'); await shot(page, 'advertiser');

  await page.context().clearCookies(); await staffSignIn(page, 'finance');
  await page.goto(`/staff/inbox?c=customer:${adv}`);
  await expect(page.getByRole('log')).toContainText('Shall I move it?');
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Take it' })).toHaveCount(0);
  await shot(page, 'inbox-finance');
  await page.context().clearCookies(); await staffSignIn(page, 'operations');
  await page.goto(sql(`select '/staff/bookings/' || id from app.slot_booking where advertiser_id = '${adv}'`));
  await expect(page.getByRole('button', { name: mail })).toBeVisible();
  await shot(page, 'booking-ops');
});
