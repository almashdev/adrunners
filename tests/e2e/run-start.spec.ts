import { expect } from '@playwright/test';
import sharp from 'sharp';
import { axe, shape, sql, staffSignIn, test, unique } from './helpers';

// The start of a run (0134): Good to go or Not yet, the refused start, the delivery photos of doors with no route, the nearest
// available dates on a request, and the same card on a distributor's page.
const shot = (page: import('@playwright/test').Page, name: string) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/ad-${name}-${page.viewportSize()!.width}.png`, fullPage: true }) : null);
const photo = (n: number) => sharp({ create: { width: 900, height: 700, channels: 3, background: { r: (n * 53) % 255, g: (n * 31) % 255, b: 140 } } }).jpeg().toBuffer();
/** A run on its own day, some months ahead of every other test. */
const newRun = (status: string, capacity = 8) => sql(`insert into app.run (area_id, run_date, capacity, status) select a.id, d.day, ${capacity}, '${status}' from app.area a, (select app.today() + 1200 + g as day from generate_series(1, 3000) g) d
  where a.slug = 'burlington' and not exists (select 1 from app.run x where x.area_id = a.id and x.run_date = d.day) order by random() limit 1 returning id`);
function slot(run: string, status: string, industry: string, signed: boolean) {
  const email = `${unique('rs')}@example.test`;
  sql(`insert into app.advertiser (business_name, contact_name, email) values ('Test Doors Co', 'Dana Doors', '${email}')`);
  return sql(`insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, industry_id, status, quantity, quote_cents, tax_cents, base_cents, paid_at, terms_accepted_at, artwork_status, proof_status)
    select (select id from app.advertiser where email = '${email}'), area_id, id, (select id from app.slot_type order by id limit 1), '${industry}', '${status}', 2500, 40000, 5200, 40000, ${status === 'quoted' ? 'null' : 'now()'}, ${signed ? 'now()' : 'null'}, 'approved', 'approved' from app.run where id = '${run}' returning id`);
}

test('a run says Not yet, goes out only on purpose, and its missing photos are added', async ({ page }) => {
  test.setTimeout(120_000);
  const run = newRun('printing'), booking = slot(run, 'booked', 'other', true), status = () => sql(`select status from app.run where id = '${run}'`);
  sql(`update app.slot_booking set proof_status = 'none' where id = '${booking}'`);
  await staffSignIn(page, 'operations');
  await page.goto(`/staff/runs/${run}`);
  const card = page.getByRole('region', { name: 'Ready to start' });
  await expect(page.getByTestId('run-next')).toContainText('Not ready to go out');
  await expect(card).toContainText('Not yet'); await expect(card).toContainText('One thing is left before this run.'); await expect(card).toContainText('Not approved yet: AR-');
  await expect(card.getByRole('link', { name: 'Open the first: Every proof is approved' })).toHaveAttribute('href', `/staff/bookings/${booking}?tab=artwork`);
  await shape(page, 'a run that is not ready'); await axe(page, 'a run that is not ready'); await shot(page, 'run-notyet');
  await page.getByText('Send it out anyway').click();
  await page.getByLabel('I know what is missing and the runners leave now').check();
  await page.getByRole('button', { name: 'Out for delivery' }).click();
  await expect.poll(status).toBe('out');

  // doors typed by hand owe photos
  const dist = sql(`insert into app.distributor (name, email, rate_per_1000_cents) values ('Rowan Test', '${unique('w')}@example.test', 7000) returning id`);
  sql(`insert into app.distributor_drop (distributor_id, run_id, drop_on, doors, rate_per_1000_cents, proof) values ('${dist}', '${run}', app.today(), 300, 7000, 'Counted by hand')`);
  await page.goto(`/staff/runs/${run}`);
  await expect(page.getByTestId('run-next')).toContainText('5 delivery photos are missing');
  await page.getByRole('link', { name: 'Add the photos' }).click();
  await expect(page.getByTestId('photos-missing')).toBeVisible();
  const files = await Promise.all([1, 2, 3, 4, 5].map(async (n) => ({ name: `door-${n}.jpg`, mimeType: 'image/jpeg', buffer: await photo(n) })));
  await page.getByTestId('run-photos').locator('input[type=file]').first().setInputFiles(files);
  await expect(page.getByTestId('run-photo-grid').getByRole('listitem')).toHaveCount(5, { timeout: 30_000 });
  await expect(page.getByTestId('photos-missing')).toHaveCount(0);
  const first = page.getByTestId('run-photo-grid').getByRole('listitem').first();
  await first.getByRole('button', { name: 'Show to advertisers' }).click();
  await expect(first.getByRole('button', { name: 'Shown: hide it' })).toBeVisible();
  await page.reload();
  await shape(page, 'delivery photos of a run'); await axe(page, 'delivery photos of a run'); await shot(page, 'run-photos');
  // the picture opens for staff, and the advertiser's proof shows the one that was picked
  sql(`update app.distributor_drop set status = 'confirmed' where run_id = '${run}'`);
  const token = sql(`select public_token from app.slot_booking where id = '${booking}'`);
  await page.goto(`/my-request/${token}`);
  await expect(page.getByTestId('delivery-photos').getByRole('listitem')).toHaveCount(1);
  expect((await page.request.get(await page.getByTestId('delivery-photos').locator('img').getAttribute('src') ?? '')).headers()['content-type']).toBe('image/jpeg');
  const hidden = sql(`select id from app.run_photo where run_id = '${run}' and not shared limit 1`);
  expect((await page.request.get(`/my-request/${token}/delivery/${hidden}`)).status()).toBe(404);
  // one taken off is gone
  await page.goto(`/staff/runs/${run}?tab=routes`);
  page.once('dialog', (d) => void d.accept());
  await page.getByTestId('run-photo-grid').getByRole('listitem').last().getByRole('button', { name: 'Remove' }).click();
  await expect.poll(() => sql(`select count(*) from app.run_photo where run_id = '${run}'`)).toBe('4');
});

test('a full run offers the nearest available dates', async ({ page }) => {
  const run = newRun('planned', 1);
  slot(run, 'booked', 'other', true);
  sql(`insert into app.run (area_id, run_date, capacity) select area_id, run_date + g, 8 from app.run, generate_series(1, 2) g where id = '${run}' on conflict do nothing`);
  const ask = slot(run, 'quoted', 'other', false);
  await staffSignIn(page, 'sales');
  await page.goto(`/staff/bookings/${ask}?tab=run`);
  const free = page.getByTestId('free-runs');
  await expect(free).toContainText('This run is full. The nearest available dates:');
  await shape(page, 'the nearest available dates'); await axe(page, 'the nearest available dates'); await shot(page, 'free-runs');
  await free.getByRole('button').first().click();
  await expect.poll(() => sql(`select b.run_id <> '${run}' and abs(r.run_date - o.run_date) = 1 from app.slot_booking b join app.run r on r.id = b.run_id, app.run o where b.id = '${ask}' and o.id = '${run}'`)).toBe('t');
  await expect(page.getByTestId('free-runs')).toHaveCount(0);
});

test('a distributor sees whether the route can start', async ({ page }) => {
  const run = newRun('planned'), key = `${Date.now().toString(16)}${'0'.repeat(64)}`.slice(0, 64);
  slot(run, 'booked', 'other', true); // with nothing to print, the flyers never hold a route back
  const dist = sql(`insert into app.distributor (name, email, rate_per_1000_cents) values ('Rowan Test', '${unique('w')}@example.test', 7000) returning id`);
  sql(`insert into app.distributor_key (distributor_id, key_hash, expires_at) values ('${dist}', encode(sha256(convert_to('${key}', 'UTF8')), 'hex'), now() + interval '2 days')`);
  sql(`insert into app.route (run_id, name, hood, doors_planned, due_from, due_to, distributor_id, status) values ('${run}', 'North side', 'L7L', 300, app.today(), app.today(), '${dist}', 'accepted')`);
  await page.goto(`/my-routes/${key}`);
  const card = page.getByRole('region', { name: 'Ready to start' });
  await expect(card).toContainText('Not yet'); await expect(card).toContainText('The flyers are ready');
  await shape(page, 'a route that waits for its flyers'); await axe(page, 'a route that waits for its flyers'); await shot(page, 'route-notyet');
  for (const next of ['printing', 'out']) sql(`update app.run set status = '${next}' where id = '${run}'`);
  await page.reload();
  await expect(card).toContainText('Good to go');
  await expect(page.getByRole('button', { name: 'Start the route' })).toBeVisible();
});
