import { expect } from '@playwright/test';
import { axe, clearVisitorLimit, shape, sql, staffSignIn, test, unique } from './helpers';

// One inbox (0179, REQ-150): a form and an email of one person are two conversations until somebody says they are the same; the answer
// goes out by email from there and is in the history of the advertiser.
test.beforeEach(() => clearVisitorLimit());
const shot = async (page: import('@playwright/test').Page, name: string) => { if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}-${page.viewportSize()!.width}.png`, fullPage: true }); };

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
