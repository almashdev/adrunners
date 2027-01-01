import { expect } from '@playwright/test';
import { axe, clearVisitorLimit, shape, sql, test, unique } from './helpers';

test.beforeEach(clearVisitorLimit);

const PAGES = ['/', '/areas', '/areas/oakville', '/pricing', '/how-it-works', '/about', '/faq', '/guide', '/request', '/contact', '/blog', '/careers', '/deliver', '/privacy', '/terms', '/cancellation', '/sign-in', '/sign-up', '/reset-password',
  '/distribution', '/distribution/door-hangers', '/distribution/door-hangers/oakville', '/distribution/door-hangers/ajax'];

test.describe('public pages', () => {
  for (const path of PAGES) {
    test(`${path} renders, fits the screen and passes axe`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await shape(page, path);
      await axe(page, path);
      expect(errors, `script errors on ${path}`).toEqual([]);
    });
  }

  test('a missing page is a real 404', async ({ page }) => {
    const res = await page.goto('/no-such-page');
    expect(res?.status()).toBe(404);
    await shape(page, '404');
  });

  test('the share image is a PNG', async ({ request }) => {
    const r = await request.get('/og?title=Door%20Hangers');
    expect(r.headers()['content-type']).toContain('image/png');
    expect((await r.body()).subarray(1, 4).toString()).toBe('PNG');
  });

  test('Call buttons stay hidden until the hub provides the shared number', async ({ page }) => {
    sql(`select app.hub_line_set('')`);
    await page.goto('/contact');
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
  });

  test('a contact form that was sent says so where the visitor is looking', async ({ page }) => {
    await page.goto('/contact');
    await page.waitForLoadState('networkidle');
    for (const [id, v] of [['name', 'Connie Contact'], ['businessName', 'Connie Cafe'], ['email', `${unique('contact')}@example.test`]]) await page.locator(`#ct-${id}`).fill(v!);
    await page.locator('#ct-service').selectOption({ index: 1 });
    await page.locator('#contact button[type="submit"]').click();
    await expect(page.getByRole('heading', { name: 'Message Received' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('link', { name: 'See the open runs' })).toBeInViewport({ ratio: 1 });
  });
});

test.describe('slot request', () => {
  test('pick a kind: the form opens with a run picked, at the price on the kind (REQ-148)', async ({ page }) => {
    await page.goto('/request');
    const tile = page.getByTestId('kinds').getByRole('link', { name: /Delivery only/ }), price = (await tile.innerText()).match(/\$[\d,]+/)![0];
    await tile.click();
    await expect(page.getByTestId('picked')).toContainText('We picked');
    await expect(page.getByTestId('request-summary')).toContainText(price);
    await expect(page.locator('#rq-run')).not.toHaveValue('');
    await axe(page, '/request picked');
    await page.locator('#rq-name').fill('Test Person');
    await page.locator('#rq-area').selectOption('oakville');   // their own choice: no longer our pick
    await expect(page.getByTestId('picked')).toBeHidden();
    await page.goto('/request');
    await page.getByTestId('kinds').getByRole('link', { name: /Door hanger/ }).click();
    await expect(page.getByTestId('picked')).toBeVisible();
    await expect(page.locator('#rq-name')).toHaveValue('Test Person');
    await expect(page.locator('#rq-area')).not.toHaveValue('oakville');
  });
  test('pick an area, see open slots, send a request, staff see it within 2 seconds', async ({ page, browser }) => {
    const email = `${unique('req')}@example.test`;
    await page.goto('/areas');
    // the chips at the top jump down this page; the area's own name opens its page
    await page.getByRole('heading', { name: 'Oakville' }).getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Oakville/i);
    await expect(page.getByTestId('open-runs')).toContainText(/\d+ of \d+ slots open/);
    await page.goto('/request?area=oakville');
    // the open slots of each run are in the run date list (an option is never "visible" to Playwright)
    await expect(page.getByLabel('Run date')).toContainText(/\d+ of \d+ open/);
    // a run date and an industry are required when the area has runs (the form lists them as missing otherwise)
    await page.getByLabel('Run date').selectOption({ index: 1 });
    await page.getByLabel('Your industry').selectOption({ index: 1 });
    await page.getByLabel(/your name/i).fill('Pat Example');
    await page.getByLabel(/business name/i).fill('Example Dental');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await axe(page, '/request filled');
    await page.getByRole('button', { name: /send|request/i }).last().click();
    await expect(page).toHaveURL(/\/my-request\/[0-9a-f]{64}/);
    await expect(page.getByTestId('my-request')).toContainText(/AR-\d+/);
    const number = (await page.getByTestId('my-request').innerText()).match(/AR-\d+/)![0];
    await axe(page, '/my-request');

    const staff = await browser.newContext({ viewport: page.viewportSize()! });
    const sp = await staff.newPage();
    await sp.request.post(`${process.env.E2E_CONTROL_URL}/become`, { data: { role: 'sales' } });
    const t0 = Date.now();
    await sp.goto('/staff/bookings');
    await expect(sp.getByText(number)).toBeVisible({ timeout: 2000 });
    expect(Date.now() - t0).toBeLessThan(6000);
    await staff.close();
    expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'advertiser_request_received'`)).toBe('1');
    // printed and delivered is what the form quotes, so it is what the print desk and the quote read (0094 own_prints)
    expect(sql(`select (config ->> 'tab') || '|' || app.own_prints(b)::text from app.slot_booking b where number = '${number}'`)).toBe('Bundle Both|false');
  });

  test('a form that cannot send says what is missing and keeps what was typed', async ({ page }) => {
    await page.goto('/request?area=oakville');
    await page.getByLabel(/business name/i).fill('Kept Bakery');
    await page.getByRole('button', { name: /send|request/i }).last().click();
    // the missing fields are listed beside the send button, in a polite live region (not an alert)
    await expect(page.getByTestId('request-form').getByText('Still needed:')).toBeVisible();
    await expect(page.getByTestId('request-form').getByRole('listitem').filter({ hasText: 'Your name' })).toBeVisible();
    await expect(page.getByLabel(/business name/i)).toHaveValue('Kept Bakery');
    await expect(page).toHaveURL(/\/request/);
  });

  test('delivery only: the price drops the printing and the choice travels in the link', async ({ page }) => {
    await page.goto('/request?area=oakville&need=delivery');
    const sum = page.getByTestId('request-summary');
    await expect(sum).toContainText('Estimate, delivery only'); await expect(sum).not.toContainText('Printing');
    await page.getByText('Print and deliver', { exact: true }).click();
    await expect(sum).toContainText('Estimate, printed and delivered'); await expect(sum).toContainText('Printing');
  });

  test('a full run cannot be requested, in plain words', async ({ page, request }) => {
    const run = sql(`select r.id from app.run r join app.area a on a.id = r.area_id where a.slug = 'burlington' and r.status = 'planned' order by r.run_date limit 1`);
    // a run holds at least one slot (the database refuses 0), so it is filled the way it fills in life: one slot, booked
    sql(`update app.run set capacity = 1 where id = '${run}'`);
    const held = sql(`select app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Held Slot', 'email', '${unique('held')}@example.test', 'area', 'burlington', 'run_id', '${run}')) ->> 'booking_id'`);
    sql(`update app.slot_booking set status = 'booked' where id = '${held}'`);
    try {
      const r = await request.post('/api/lead', { data: { kind: 'slot_request', name: 'Full Run', email: `${unique('full')}@example.test`, area: 'burlington', run_id: run }, headers: { origin: new URL(page.url() === 'about:blank' ? process.env.E2E_BASE_URL! : page.url()).origin } });
      expect(r.status()).toBe(409);
      expect((await r.json()).message).toMatch(/run is full/i);
    } finally {
      sql(`update app.slot_booking set status = 'cancelled' where id = '${held}'`);
      sql(`update app.run set capacity = 8 where id = '${run}'`);
    }
  });

  test('a place without a run takes a request for that place and is offered to search', async ({ page }) => {
    await page.goto('/distribution/door-hangers/ajax');
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/distribution\/door-hangers\/ajax$/);
    const email = `${unique('place')}@example.test`;
    await page.getByLabel(/your name/i).fill('Ajax Asker');
    await page.getByLabel('Email address').fill(email);
    await page.getByRole('button', { name: /ask for a run in ajax/i }).click();
    await expect(page.getByRole('status').filter({ hasText: /Ajax/ })).toBeVisible();
    expect(sql(`select kind from app.lead where email = '${email}'`)).toBe('place_lead');
  });
});
