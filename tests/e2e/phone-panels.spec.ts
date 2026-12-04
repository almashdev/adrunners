import { expect, test } from '@playwright/test';
import { clearVisitorLimit, labelsInButtons, panelFits, sql, staffSignIn, unique } from './helpers';

test.beforeEach(clearVisitorLimit);

// Ported from the reference platform's Release 46 ("on mobile the text goes off the sides"). At 375 and 320 px, as every role: each
// staff page has no sideways scroll and the menu's labels stay inside their buttons; Report a problem and the caller
// card open inside the screen with nothing past either side. Phone project only (playwright.config.ts: the widths are
// the point).
const PAGES = ['/staff', '/staff/bookings', '/staff/leads', '/staff/todos', '/staff/runs', '/staff/phone', '/staff/visitors', '/staff/alerts', '/staff/seo', '/staff/logs', '/staff/guide', '/staff/academy'];

for (const role of ['admin', 'sales', 'operations', 'finance'] as const) {
  test(`phone widths as ${role}: every page fits, the menu wraps, Report a problem fits`, async ({ page }) => {
    test.setTimeout(150_000);
    await staffSignIn(page, role);
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 740 });
      for (const path of [...PAGES, ...(role === 'admin' ? ['/staff/settings', '/staff/self-healing', '/staff/academy-setup', '/staff/deck'] : [])]) {
        await page.goto(path);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(over, `sideways scroll on ${path} at ${width} as ${role}`).toBeLessThanOrEqual(1);
        await labelsInButtons(page);
      }
      await page.goto('/staff');
      await page.getByRole('button', { name: 'Report a problem' }).click();
      await panelFits(page, page.getByRole('region', { name: 'Report a problem' }));
    }
  });
}

test('phone widths: the caller card fits 375 and 320', async ({ page, request }) => {
  const email = `${unique('pp')}@example.test`, digits = String(1000 + Math.floor(Math.random() * 8999));
  const phone = `+1555011${digits}`;
  await request.post('/api/lead', { data: { kind: 'slot_request', name: 'Pat Panel with a rather long business name', email, phone, area: 'oakville' }, headers: { origin: process.env.E2E_BASE_URL! } });
  sql(`select app.hub_line_set('+1 555 0100')`);
  await staffSignIn(page, 'sales');
  sql(`select app.phone_event('{"type":"call","id":"pp-${digits}","phone":"${phone}","direction":"in"}')`);
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto('/staff');
    const popup = page.getByTestId('caller-popup');
    await expect(popup).toContainText('Pat Panel', { timeout: 15_000 });
    await panelFits(page, popup);
  }
  // the call is put in the past, so its card does not sit over the pages of later specs (the pop-up keeps ended calls ten minutes)
  sql(`update app.phone_call set started_at = now() - interval '3 hours', ended_at = now() - interval '3 hours' where id = 'pp-${digits}'`);
});
