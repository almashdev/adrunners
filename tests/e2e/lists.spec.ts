import { expect, type Page } from '@playwright/test';
import { axe, shape, sql, staffSignIn, test } from './helpers';

// almash REQ-112: find, filter and sort above a staff list, the sort kept for the person, and late or unpaid work on Overview equal to the list it opens.
const seed = () => {
  if (sql(`select count(*) from app.visitor_signal where visitor like 'listed%'`) === '0') sql(`insert into app.visitor_signal (visitor, kind, path, referrer, at)
    select 'listed' || lpad(n::text, 2, '0'), 'page_view', '/pricing', case when n % 3 = 0 then 'https://news.example.test/' else null end, now() - n * interval '1 minute' from generate_series(1, 70) n`);
  if (sql(`select count(*) from app.supplier where email = 'listed.press@example.test'`) === '0') {
    sql(`insert into app.supplier (name, email) values ('Listed Press', 'listed.press@example.test')`);
    sql(`insert into app.advertiser (business_name, contact_name, email) values ('Listed Shop', 'Robin Example', 'listed.shop@example.test')`);
    sql(`with r as (insert into app.run (area_id, run_date, capacity) select a.id, current_date - 40 - n, 4 from (select id from app.area order by sort limit 1) a, generate_series(1, 2) n returning id, area_id),
      b as (insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, industry_id, status, quantity, quote_cents, tax_cents) select (select id from app.advertiser where email = 'listed.shop@example.test'), r.area_id, r.id, (select id from app.slot_type order by id limit 1), 'other', 'booked', 1000, 40000, 5200 from r returning id),
      t as (insert into app.route (run_id, name, hood, doors_planned, due_from, due_to) select id, 'Listed route', 'Old Oakville', 500, current_date - 42, current_date - 41 from r returning id),
      p as (insert into app.print_order (run_id, supplier_id, status, due_on) select r.id, s.id, 'sent', current_date - 45 from r, app.supplier s where s.email = 'listed.press@example.test' returning id, supplier_id)
      insert into app.supplier_bill (order_id, supplier_id, billed_on, amount_cents, tax_cents, due_on) select id, supplier_id, current_date - 60, 85000, 11050, current_date - 30 from p`);
  }
};
const LISTS: Record<string, { title: string; href: string; rows: (p: Page) => ReturnType<Page['locator']> }> = {
  runs: { title: 'Runs late', href: '/staff/runs?show=late', rows: (p) => p.locator('main ul > li > a[href^="/staff/runs/"]') },
  routes: { title: 'Routes late', href: '/staff/routes?show=late', rows: (p) => p.getByTestId('route-row') },
  print: { title: 'Print orders late', href: '/staff/print?show=late', rows: (p) => p.getByTestId('print-row') },
  owing: { title: 'Slots not paid', href: '/staff/reconciliation#owing', rows: (p) => p.locator('#owing tbody > tr') },
  bills: { title: 'Bills overdue', href: '/staff/bills?show=late', rows: (p) => p.getByTestId('bill') }
};

test('a list is searched, filtered and sorted, and the sort is there on the next visit', async ({ page }) => {
  seed(); await staffSignIn(page, 'sales');
  await page.goto('/staff/visitors');
  const list = page.locator('[data-list="visitors"]'), rows = list.locator('tbody > tr:visible'), n = list.getByTestId('list-count');
  await expect(rows).toHaveCount(50);
  await list.getByTestId('list-more').click();
  expect(await rows.count()).toBeGreaterThanOrEqual(70);
  await list.getByTestId('list-find').fill('listed07');
  await expect(rows).toHaveCount(1); await expect(n).toContainText('1 of');
  await list.getByTestId('list-find').fill('nobody at all'); await expect(n).toContainText('Nothing matches');
  await list.getByTestId('list-clear').click();
  const from = list.getByTestId('list-filter').filter({ has: page.locator('option', { hasText: 'Came from: all' }) });
  await from.selectOption({ label: await from.locator('option', { hasText: /example\.test/i }).innerText() });
  await expect(rows.filter({ hasNotText: 'news.example.test' })).toHaveCount(0); await expect(rows).toHaveCount(23);
  await axe(page, 'a filtered list'); await shape(page, 'a filtered list');
  await list.getByTestId('list-clear').click();
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/list-sort'));
  await list.getByTestId('list-sort').selectOption('oldest'); expect((await saved).status()).toBe(204);
  await page.reload();
  await expect(list.getByTestId('list-sort')).toHaveValue('oldest');
  sql(`delete from app.list_sort where list = 'visitors'`);
});

/** The marked tiles of the Today head are the late or unpaid lists (only those above zero are shown). */
const late = (page: Page) => page.locator('.today-tile.is-urgent');

test('Overview says what is late or not paid, and each number is the list it opens', async ({ page }) => {
  test.setTimeout(120_000);
  seed();
  for (const [role, keys] of [['admin', ['runs', 'routes', 'print', 'owing', 'bills']], ['operations', ['runs', 'routes', 'print']], ['finance', ['owing', 'bills']]] as const) {
    await page.context().clearCookies(); await staffSignIn(page, role);
    await expect(late(page)).toHaveCount(keys.length);
    await axe(page, `Overview for ${role}`); await shape(page, `Overview for ${role}`);
    for (const k of keys) {
      const l = LISTS[k]!; await page.goto('/staff');
      const tile = late(page).filter({ hasText: l.title }), said = Number(await tile.locator('.today-tile__value').innerText());
      expect(said).toBeGreaterThanOrEqual(2);
      await tile.click(); await expect(page).toHaveURL((u) => u.pathname + u.search + u.hash === l.href);
      await expect(l.rows(page), l.title).toHaveCount(said);
      if (role === 'admin') await shape(page, l.title);
    }
  }
  await page.context().clearCookies(); await staffSignIn(page, 'sales');
  await expect(late(page)).toHaveCount(0);
});

test('only a signed-in person keeps a sort', async ({ request, baseURL }) => {
  const send = (sort: string) => request.post(`${baseURL}/api/list-sort`, { data: { list: 'visitors', sort }, headers: { 'sec-fetch-site': 'same-origin' } });
  expect((await send('az')).status()).toBe(401); expect((await send('best')).status()).toBe(400);
});
