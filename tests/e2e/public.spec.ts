import { expect, test } from '@playwright/test';
import { axe, shape, sql, unique } from './helpers';

const PAGES = ['/', '/areas', '/areas/oakville', '/pricing', '/how-it-works', '/faq', '/request', '/contact', '/blog', '/careers', '/privacy', '/terms', '/sign-in', '/sign-up', '/reset-password',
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
});

test.describe('slot request', () => {
  test('pick an area, see open slots, send a request, staff see it within 2 seconds', async ({ page, browser }) => {
    const email = `${unique('req')}@example.test`;
    await page.goto('/areas');
    await page.getByRole('link', { name: /Oakville/ }).first().click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Oakville/i);
    await page.goto('/request?area=oakville');
    await expect(page.getByText(/slots? (left|open)/i).first()).toBeVisible();
    await page.getByLabel(/your name/i).fill('Pat Example');
    await page.getByLabel(/business name/i).fill('Example Dental');
    await page.getByLabel(/email/i).fill(email);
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
  });

  test('a form that cannot send says what is missing and keeps what was typed', async ({ page }) => {
    await page.goto('/request?area=oakville');
    await page.getByLabel(/business name/i).fill('Kept Bakery');
    await page.getByRole('button', { name: /send|request/i }).last().click();
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(page.getByLabel(/business name/i)).toHaveValue('Kept Bakery');
    await expect(page).toHaveURL(/\/request/);
  });

  test('a full run cannot be requested, in plain words', async ({ page, request }) => {
    const run = sql(`select r.id from app.run r join app.area a on a.id = r.area_id where a.slug = 'burlington' and r.status = 'planned' order by r.run_date limit 1`);
    sql(`update app.run set capacity = 0 where id = '${run}'`);
    const r = await request.post('/api/lead', { data: { kind: 'slot_request', name: 'Full Run', email: `${unique('full')}@example.test`, area: 'burlington', run_id: run }, headers: { origin: new URL(page.url() === 'about:blank' ? process.env.E2E_BASE_URL! : page.url()).origin } });
    expect(r.status()).toBe(409);
    expect((await r.json()).message).toMatch(/run is full/i);
    sql(`update app.run set capacity = 8 where id = '${run}'`);
  });

  test('a place without a run takes a request for that place and is not indexed', async ({ page }) => {
    await page.goto('/distribution/door-hangers/ajax');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    const email = `${unique('place')}@example.test`;
    await page.getByLabel(/your name/i).fill('Ajax Asker');
    await page.getByLabel(/email/i).fill(email);
    await page.getByRole('button', { name: /ask for a run in ajax/i }).click();
    await expect(page.getByRole('status')).toContainText(/Ajax/);
    expect(sql(`select kind from app.lead where email = '${email}'`)).toBe('place_lead');
  });
});
