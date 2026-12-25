import { expect, test, type Browser, type Page } from '@playwright/test';
import sharp from 'sharp';
import { axe, shape, sql, staffSignIn, unique } from './helpers';

// The whole loop (0086): Operations makes a route and offers it, the distributor accepts it, walks it with a phone that
// loses its signal, finishes; Operations sends it back, then picks a photo and confirms; the advertiser sees the proof.
const photo = (n: number) => sharp({ create: { width: 900, height: 700, channels: 3, background: { r: (n * 37) % 255, g: (n * 91) % 255, b: 120 } } })
  .withExif({ IFD0: { Make: 'SecretPhone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '43/1 35/1 0/1' } }).jpeg().toBuffer();
const tick = () => fetch(`${process.env.E2E_CONTROL_URL}/tick`, { method: 'POST', body: '{}' });
const link = (to: string, code: string) => { const m = /\/my-routes\/([0-9a-f]{64})/.exec(sql(`select html from app.notification_outbox where to_address = '${to}' and code = '${code}' order by created_at desc limit 1`)); if (!m) throw new Error(`no ${code} email`); return m[1]!; };
const save = async (page: Page, button: string, saved: () => string, want: string | RegExp) => { await page.getByRole('button', { name: button, exact: true }).click(); await expect.poll(saved).toMatch(want); };
async function phone(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true, geolocation: { latitude: 43.5931, longitude: -79.6412, accuracy: 9 }, permissions: ['geolocation'] });
  return { ctx, p: await ctx.newPage() };
}

test('a route from the office to the door and back to the advertiser', async ({ page, browser }) => {
  test.setTimeout(150_000);
  const who = unique('walker'), email = `${who}@example.test`, name = unique('North side');
  const dist = sql(`insert into app.distributor (name, email, rate_per_1000_cents) values ('Rowan ${who}', '${email}', 7000) returning id`);
  const run = sql(`insert into app.run (area_id, run_date, capacity, status) select id, app.today() + ${Math.floor(Math.random() * 1000) + 100}, 8, 'out' from app.area where slug = 'mississauga' returning id`);
  sql(`update app.run set run_date = app.today() where id = '${run}' and not exists (select 1 from app.run r join app.run me on me.id = '${run}' where r.area_id = me.area_id and r.run_date = app.today())`);
  sql(`insert into app.advertiser (business_name, contact_name, email) values ('Bakery ${who}', 'Bo Baker', 'bakery-${email}')`);
  const token = sql(`insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status, quantity, quote_cents, tax_cents) select (select id from app.advertiser where email = 'bakery-${email}'), area_id, id, (select id from app.slot_type order by id limit 1), 'printed', 5000, 987600, 128388 from app.run where id = '${run}' returning public_token`);
  const today = sql(`select app.today()`), status = () => sql(`select status from app.route where name = '${name}'`);

  // Operations adds the route from the run and offers it
  await staffSignIn(page, 'operations');
  await page.goto(`/staff/routes?run=${run}`);
  await page.getByLabel('Route name').fill(name);
  await page.getByLabel('Neighbourhood or postal area').fill('L5B');
  await page.getByLabel('Doors planned').fill('300');
  await page.getByLabel('First day').fill(today); await page.getByLabel('Last day').fill(today);
  await page.getByLabel('Streets, one on each line').fill('Elm Street\nOak Avenue');
  await page.getByLabel('Offer it to (optional)').selectOption(dist);
  await save(page, 'Add the route', status, 'offered');
  await expect(page.getByTestId('route-row').filter({ hasText: name })).toContainText('Offered');
  await page.reload();   // the live refresh can replace a running animation, and axe would then wait for one that never ends
  await shape(page, 'staff routes'); await axe(page, 'staff routes');
  const id = sql(`select id from app.route where name = '${name}'`), t = link(email, 'distributor_route_offered');

  // the distributor: accept, start, photos with no signal in the middle
  const { ctx, p } = await phone(browser);
  await p.goto(`/my-routes/${t}`);
  await expect(p.getByRole('heading', { level: 1 })).toHaveText(/^Hi Rowan/);
  expect(await p.content()).not.toMatch(/Bakery|9876|128388/);
  await shape(p, 'my routes'); await axe(p, 'my routes');
  await p.getByRole('button', { name: 'Accept this route' }).click();
  await p.getByRole('button', { name: 'Start the route' }).click();
  await expect(p.getByText('0 photos, 5 needed')).toBeVisible();
  const cam = p.getByTestId('camera');
  await cam.setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: await photo(1) });
  await expect(p.getByText('1 photo, 5 needed')).toBeVisible();
  await ctx.setOffline(true);
  for (const n of [2, 3]) await cam.setInputFiles({ name: 'b.jpg', mimeType: 'image/jpeg', buffer: await photo(n) });
  await expect(p.getByTestId('sync')).toContainText('2 waiting to send. They go by themselves');
  await expect(p.getByAltText('Photo waiting to send')).toHaveCount(2);
  await p.getByRole('button', { name: 'Finish', exact: true }).click();
  await expect(p.getByRole('button', { name: 'Finish the route' })).toBeDisabled();
  await p.getByRole('button', { name: 'Back', exact: true }).click();
  await ctx.setOffline(false);
  await expect(p.getByText('3 photos, 5 needed')).toBeVisible({ timeout: 25_000 });
  await expect(p.getByTestId('sync')).toHaveCount(0);
  await p.getByRole('button', { name: 'Problem', exact: true }).click();
  await p.getByLabel('Dog', { exact: true }).check();
  await p.getByLabel('Where, or anything to add').fill('Corner of Elm');
  await axe(p, 'my routes, a problem');
  await p.getByRole('button', { name: 'Save the note' }).click();
  await expect(p.getByText('Dog: Corner of Elm')).toBeVisible();
  // too few photos: refused by the server
  const finish = async () => { await p.getByRole('button', { name: 'Finish', exact: true }).click(); await p.getByLabel('Doors you delivered').fill('290'); await p.getByLabel(/I skipped every door/).check(); await p.getByRole('button', { name: 'Finish the route' }).click(); };
  await finish();
  await expect(p.getByText('This route needs 5 photos for 290 doors. You have 3.')).toBeVisible();
  await shape(p, 'my routes, finish'); await axe(p, 'my routes, finish');
  await p.getByRole('button', { name: 'Back', exact: true }).click();
  for (const n of [4, 5]) await cam.setInputFiles({ name: 'c.jpg', mimeType: 'image/jpeg', buffer: await photo(n) });
  await expect(p.getByText('5 photos, 5 needed')).toBeVisible();
  await finish();
  await expect.poll(status).toBe('finished');
  await expect(p.getByText('290 doors, 5 photos.')).toBeVisible();

  // what the server kept: the place in the database, none of it in the picture
  expect(sql(`select count(*) from app.route_photo where route_id = '${id}' and lat = 43.593100`)).toBe('5');
  const pic = sql(`select id from app.route_photo where route_id = '${id}' order by created_at limit 1`);
  const mine = await p.request.get(`/my-routes/${t}/file/photo/${pic}`);
  expect(mine.status()).toBe(200); expect(mine.headers()['content-security-policy']).toContain('sandbox');
  expect((await mine.body()).includes('SecretPhone')).toBe(false);

  // nobody else gets in, and a file that is not a photo is refused
  expect((await p.request.get(`/my-routes/${'b'.repeat(64)}/file/photo/${pic}`)).status()).toBe(404);
  expect((await p.request.get(`/api/route-file/photo/${pic}`)).status()).toBe(404);
  expect((await p.request.get(`/my-request/${token}/delivery/${pic}`)).status()).toBe(404);
  expect((await p.request.get(`/my-routes/${'b'.repeat(64)}`)).status()).toBe(404);
  expect((await p.request.post(`/my-routes/${t}/do`, { data: { what: 'accept', id }, headers: { origin: 'https://evil.example' } })).status()).toBe(403);
  expect((await p.request.post(`/my-routes/${t}/photo?route=${id}&id=${crypto.randomUUID()}`, { multipart: { file: { name: 'x.jpg', mimeType: 'image/jpeg', buffer: await photo(9) } } })).status()).toBe(409);

  // Operations sends it back, the distributor finishes again
  await page.goto(`/staff/routes/${id}`);
  await expect(page.getByTestId('photo-grid').getByRole('listitem')).toHaveCount(5);
  await shape(page, 'staff route'); await axe(page, 'staff route');
  await page.getByText('Send it back', { exact: true }).first().click();
  await page.getByLabel(/What is missing/).fill('One photo is too dark');
  await save(page, 'Send it back', status, 'sent_back');
  // the server queues the email just after the status is saved
  await expect.poll(() => sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'distributor_route_back'`)).toBe('1');
  expect(link(email, 'distributor_route_back')).not.toBe(t);
  await p.reload();
  await expect(p.getByText('Please fix: One photo is too dark')).toBeVisible();
  await expect(p.getByAltText(/Photo taken/).first()).toBeVisible();
  expect((await p.request.post(`/my-routes/${t}/photo?route=${id}&id=${crypto.randomUUID()}`, { multipart: { file: { name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<script>alert(1)</script>') } } })).status()).toBe(415);
  await cam.setInputFiles({ name: 'd.jpg', mimeType: 'image/jpeg', buffer: await photo(6) });
  await expect(p.getByText('6 photos, 5 needed')).toBeVisible();
  await finish();
  await expect.poll(status).toBe('finished');
  await ctx.close();

  // the review: pick a photo, confirm; the advertiser sees doors, the photo and the report
  await page.reload();
  await page.getByTestId('photo-grid').getByRole('button', { name: 'Show to advertisers' }).first().click();
  await expect(page.getByRole('button', { name: 'Shown: hide it' })).toHaveCount(1);
  // who gave the route out cannot also confirm it for pay: an Admin does
  await page.getByRole('button', { name: 'Confirm the route', exact: true }).click();
  await expect(page.getByText(/You gave out this route/)).toBeVisible();
  const here = page.url();
  await page.goto('about:blank');
  await page.context().clearCookies();
  await staffSignIn(page, 'admin');
  await page.goto(here);
  await save(page, 'Confirm the route', status, 'approved');
  expect(sql(`select status || ':' || doors || ':' || amount_cents from app.distributor_drop where id = (select drop_id from app.route where id = '${id}')`)).toBe('confirmed:290:2030');
  await page.goto(`/my-request/${token}`);
  const proof = page.getByTestId('delivery-proof');
  await expect(proof).toContainText('290'); await expect(proof).toContainText('L5B');
  await expect(proof.getByTestId('delivery-photos').getByRole('img')).toHaveCount(1);
  expect(await page.content()).not.toMatch(/43\.59|79\.64|Rowan/);
  await shape(page, 'delivery proof'); await axe(page, 'delivery proof');
  const pdf = await page.request.get(`/my-request/${token}/delivery/report`);
  expect(pdf.headers()['content-type']).toBe('application/pdf'); expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
  await tick();
});

test('Sales has no routes page, and the bare address says how to get in', async ({ page }) => {
  await staffSignIn(page, 'sales');
  await expect(page.getByRole('navigation', { name: 'Staff' }).getByRole('link', { name: 'Routes' })).toHaveCount(0);
  await page.goto('/staff/routes');
  await expect(page.getByText('Routes are for Operations and Admins.')).toBeVisible();
  await page.goto('/my-routes');
  await expect(page.getByRole('heading', { level: 1, name: 'Your routes' })).toBeVisible();
  await shape(page, 'routes start');
});

test('deliver with us: the calculator and the central application', async ({ page }) => {
  await page.goto('/deliver');
  await shape(page, 'deliver'); await axe(page, 'deliver');
  await page.getByLabel(/^Doors a day/).fill('1000');
  await expect(page.getByTestId('earnings')).toContainText('$70.00');
  await expect(page.getByTestId('deliver-apply').getByRole('link')).toHaveAttribute('href', /^https:\/\/almash\.ca\/careers/);
  await page.goto('/careers');
  await page.getByRole('link', { name: /See what it pays|see what it pays/ }).click();
  await expect(page).toHaveURL(/\/deliver$/);
});
