import { expect, type Page } from '@playwright/test';
import { createHash, randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { axe, shape, sql, staffSignIn, test, unique } from './helpers';

// 0217 to 0223 in the browser: the days on Overview, a problem step by step, a step undone, program terms from draft to the
// distributor's phone, photos from the gallery, and the list of files past their date.
const photo = (n: number) => sharp({ create: { width: 900, height: 700, channels: 3, background: { r: (n * 37) % 255, g: (n * 91) % 255, b: 90 } } }).jpeg().toBuffer();
const tick = () => fetch(`${process.env.E2E_CONTROL_URL}/tick`, { method: 'POST', body: JSON.stringify({ jobs: ['program_terms'] }) });
const at = async (page: Page, width: number, name: string) => { await page.setViewportSize({ width, height: 900 }); await page.screenshot({ path: `test-results/supply-${name}-${width}.png`, fullPage: true }); };

test('the supply round, from the office to the phone', async ({ page, browser }) => {
  test.setTimeout(200_000);
  const who = unique('sup'), email = `${who}@example.test`, token = randomBytes(32).toString('hex'), name = unique('East side');
  const dist = sql(`insert into app.distributor (name, email, status, rate_per_1000_cents, link_hash) values ('Wes ${who}', '${email}', 'active', 7000, '${createHash('sha256').update(token).digest('hex')}') returning id`);
  const run = sql(`insert into app.run (area_id, run_date, capacity, status) select id, app.today() + ${Math.floor(Math.random() * 1000) + 1200}, 8, 'out' from app.area where slug = 'mississauga' returning id`);
  sql(`insert into app.advertiser (business_name, contact_name, email) values ('Muffins ${who}', 'Mia Maple', 'adv-${email}')`);
  const slot = sql(`insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status, quantity, quote_cents, tax_cents) select (select id from app.advertiser where email = 'adv-${email}'), area_id, id, (select id from app.slot_type order by id limit 1), 'booked', 5000, 50000, 6500 from app.run where id = '${run}' returning id`);
  sql(`update app.slot_booking set status = 'artwork_ok', artwork_status = 'approved' where id = '${slot}'`);
  sql(`update app.slot_booking set status = 'printed' where id = '${slot}'`);
  const route = sql(`insert into app.route (run_id, name, hood, doors_planned, due_from, due_to, distributor_id, status) values ('${run}', '${name}', 'L5B', 300, app.today(), app.today() + 1, '${dist}', 'accepted') returning id`);
  const incident = sql(`insert into app.incident (kind, body, run_id, booking_id) values ('complaint', 'Seen by staff only', '${run}', '${slot}') returning id`);

  await staffSignIn(page, 'operations');
  await page.goto('/staff');
  await expect(page.getByTestId('desk-days').getByText(new RegExp(name)).first()).toBeVisible();
  await expect(page.getByTestId('desk-days')).toContainText(`Wes ${who}`);
  await at(page, 375, 'overview'); await at(page, 1440, 'overview');

  // a problem moves on, and each side reads only its own words
  await page.goto(`/staff/incidents?on=${incident}`);
  const row = page.locator(`#i-${incident}`);
  await at(page, 375, 'incidents'); await at(page, 1440, 'incidents');
  await row.getByText('Add an update').click();
  await row.getByLabel('Where it stands').selectOption('looking');
  await row.getByLabel(/^What the advertiser reads/).first().fill('We are checking the street.');
  await row.getByRole('button', { name: 'Save the update' }).click();
  await expect.poll(() => sql(`select stage from app.incident where id = '${incident}'`)).toBe('looking');
  await shape(page, 'incidents');

  // the last step, undone
  await page.goto(`/staff/bookings/${slot}?tab=history`);
  const undo = page.locator('form').filter({ has: page.getByRole('button', { name: /^Undo: / }) });
  await at(page, 375, 'undo'); await at(page, 1440, 'undo');
  await undo.locator('[name=reason]').fill('Pressed by mistake');
  await undo.getByRole('button', { name: /^Undo: / }).click();
  await expect.poll(() => sql(`select status from app.slot_booking where id = '${slot}'`)).toBe('artwork_ok');

  // an Admin publishes the terms; only then somebody is asked to sign
  await page.context().clearCookies();
  await staffSignIn(page, 'admin');
  await page.goto('/staff/terms');
  const terms = page.getByTestId('program-terms');
  await at(page, 375, 'terms'); await at(page, 1440, 'terms');
  await shape(page, 'terms'); await axe(page, 'terms');
  const copies = () => sql(`select count(*) from app.program_terms_doc where distributor_id = '${dist}'`);
  expect(copies()).toBe('0');
  // the second window size meets a published version: it writes the next one
  if ((await terms.getByText('Publish the saved draft').count()) === 0) await terms.getByRole('button', { name: 'Save the draft' }).click();
  await terms.getByText('Publish the saved draft').click();
  await terms.getByRole('button', { name: 'Yes, publish and ask everyone to sign' }).click();
  await expect.poll(() => sql(`select count(*) from app.program_terms where status = 'published'`)).not.toBe('0');
  await expect.poll(async () => { await tick(); return copies(); }, { timeout: 30_000 }).toBe('1');

  // files past their date: off, so the list is empty
  await page.goto('/staff/settings');
  await expect(page.getByTestId('old-files')).toContainText('No file is past its date');
  await page.getByTestId('old-files').scrollIntoViewIfNeeded();
  await at(page, 375, 'settings');

  // the phone of the distributor
  const ctx = await browser.newContext({ viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true }), p = await ctx.newPage();
  await p.goto(`/my-routes/${token}`);
  await expect(p.getByTestId('my-next')).toContainText('Sign the program terms');
  await expect(p.getByTestId('my-coming')).toContainText('$21.00');
  await shape(p, 'my routes'); await axe(p, 'my routes');
  await at(p, 1440, 'my-routes'); await at(p, 375, 'my-routes');
  await p.getByTestId('my-next').getByRole('link', { name: 'Read and sign' }).click();
  await expect(p).toHaveURL(/\/sign\//);
  await expect(p.getByText('Program terms for distributors').first()).toBeVisible();
  await at(p, 375, 'sign');
  await p.goto(`/my-routes/${token}`);
  await p.getByRole('button', { name: 'Start the route' }).click();
  await p.getByTestId('gallery').setInputFiles(await Promise.all([1, 2, 3].map(async (n) => ({ name: `${n}.jpg`, mimeType: 'image/jpeg', buffer: await photo(n) }))));
  await expect.poll(() => sql(`select count(*) || ' ' || bool_and(picked) from app.route_photo where route_id = '${route}'`), { timeout: 30_000 }).toBe('3 true');
  await at(p, 375, 'photos');
  await ctx.close();
});
