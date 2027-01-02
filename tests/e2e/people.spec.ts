import { expect, type Page } from '@playwright/test'
import { axe, shape, sql, staffSignIn, test, unique } from './helpers'

// REQ-150, people: an email from a slot request stays with it, one answer goes to several people after a dry run, a lead is offered to
// the salesperson who knows the advertiser, and an Admin marks a request of our own as a test.
const look = async (page: Page, name: string) => { await shape(page, name); await axe(page, name) }

test('one answer to several people: who gets what first, then it goes', async ({ page }) => {
  const a = unique('ana'), b = unique('otto')
  sql(`insert into app.lead (name, email, message, source, created_at) values ('Ana Ask', '${a}@example.test', 'How much?', 'website', now() - interval '2 hours'), ('Otto Out', '${b}@example.test', 'Hello?', 'website', now() - interval '2 hours');
    insert into app.contact_consent (email, brand_id, channel, status, basis) values ('${b}@example.test', 'adrunners', 'email', 'withdrawn', 'express')`)
  await staffSignIn(page, 'sales')
  await page.goto('/staff/unanswered')
  await page.getByText('Write one answer').click()
  const box = page.getByTestId('batch-answer')
  await expect(box.getByRole('button', { name: 'Show who gets what' })).toBeDisabled()
  await box.getByLabel('Message').fill('Hi {name}, yes, we have room.')
  await box.getByRole('button', { name: 'Show who gets what' }).click()
  const mine = box.getByTestId('batch-to').filter({ hasText: `${a}@example.test` })
  await expect(mine).toContainText('Hi Ana, yes, we have room.')
  // only this test's person gets it
  for (const other of await box.getByTestId('batch-to').filter({ hasNotText: `${a}@example.test` }).getByRole('checkbox').all()) await other.uncheck()
  await box.getByText(/^Left out/).click()
  await expect(box.getByTestId('batch-out').filter({ hasText: 'Otto Out' }).first()).toContainText('They asked for no emails')
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${a}@example.test'`)).toBe('0')
  await look(page, 'unanswered, the dry run')
  await page.screenshot({ path: test.info().outputPath('unanswered.png'), fullPage: true })
  await box.getByRole('button', { name: 'Send to 1 person' }).click()
  await expect(page.getByText('Sent to 1 person.').first()).toBeVisible()
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${a}@example.test' and html like '%Hi Ana, yes%'`)).toBe('1')
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${b}@example.test'`)).toBe('0')
})

test('a lead offered to a colleague has no Take it, and an email from a request stays with it', async ({ page }) => {
  await staffSignIn(page, 'sales')
  const who = unique('rita')
  sql(`insert into app.staff (id, email, name, role) values (gen_random_uuid(), '${who}.s@example.test', 'Pat Partner', 'sales');
    insert into app.lead (name, email, message, source, offered_to, offered_until) select 'Rita Return ${who}', '${who}@example.test', 'Again, please.', 'website', id, now() + interval '9 minutes' from app.staff where email = '${who}.s@example.test';
    update app.staff set active = false where email = '${who}.s@example.test'`)
  await page.goto('/staff/leads')
  const card = page.getByTestId('lead-row').filter({ hasText: who }).first()
  await expect(card.getByTestId('lead-offered')).toContainText('is offered to Pat Partner')
  await expect(card.getByRole('button', { name: 'Take it' })).toHaveCount(0)
  await expect(card.getByText(`Email ${who}@example.test`)).toHaveCount(0)
  await look(page, 'leads'); await card.screenshot({ path: test.info().outputPath('lead.png') })

  await page.context().clearCookies(); await staffSignIn(page, 'operations')
  const id = sql(`with a as (insert into app.advertiser (email, contact_name, business_name) values ('${who}.b@example.test', 'Bea Buyer', 'Bea Books') returning id) insert into app.slot_booking (advertiser_id, slot_type_id) select id, 'door_hanger' from a returning id`)
  await page.goto(`/staff/bookings/${id}`)
  const side = page.getByTestId('booking-summary')
  await side.getByText(`${who}.b@example.test`).first().click()
  await side.getByLabel('Message').fill('Which side of town do you want?')
  await side.getByRole('button', { name: /^Send/ }).click()
  await expect.poll(() => sql(`select count(*) from app.note where subject_id = '${id}' and body like 'Emailed:%Which side of town%'`)).toBe('1')
})

test('an Admin marks a request as a test and takes the mark off', async ({ page }) => {
  await staffSignIn(page, 'admin')
  const who = unique('tess')
  const id = sql(`with a as (insert into app.advertiser (email, contact_name, business_name) values ('${who}@example.test', 'Tess Trial', 'Trial ${who}') returning id) insert into app.slot_booking (advertiser_id, slot_type_id) select id, 'door_hanger' from a returning id`)
  await page.goto(`/staff/bookings/${id}`)
  await page.getByRole('button', { name: 'Mark as a test' }).click()
  await expect(page.getByRole('button', { name: 'This is real: count it again' })).toBeVisible()
  expect(sql(`select is_test from app.slot_booking where id = '${id}'`)).toBe('t')
  await look(page, 'a test request'); await page.screenshot({ path: test.info().outputPath('test.png'), fullPage: true })
  await page.goto('/staff/bookings')
  await expect(page.getByTestId('booking-row').filter({ hasText: who }).getByText('Test', { exact: true })).toBeVisible()
  await page.goto(`/staff/bookings/${id}`)
  await page.getByRole('button', { name: 'This is real: count it again' }).click()
  await expect(page.getByRole('button', { name: 'Mark as a test' })).toBeVisible()
  await page.context().clearCookies(); await staffSignIn(page, 'sales'); await page.goto(`/staff/bookings/${id}`)
  await expect(page.getByTestId('test-mark')).toHaveCount(0)
})
