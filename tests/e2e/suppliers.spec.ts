import { expect, type Locator, type Page } from '@playwright/test';
import { axe, shape, sql, staffSignIn, test, unique } from './helpers';

// Suppliers (0150, REQ-112): a new distributor is told the one thing to do now, the first choice gets a route nobody has, and two print
// prices stand side by side for a run.
const tick = (...jobs: string[]) => fetch(`${process.env.E2E_CONTROL_URL}/tick`, { method: 'POST', body: JSON.stringify({ jobs }) });
const link = (to: string, code: string) => { const m = /\/my-routes\/([0-9a-f]{64})/.exec(sql(`select html from app.notification_outbox where to_address = '${to}' and code = '${code}' order by created_at desc limit 1`)); if (!m) throw new Error(`no ${code} email`); return m[1]!; };
const fine = async (page: Page, what: string) => { await shape(page, what); await axe(page, what); };
const newRun = () => sql(`insert into app.run (area_id, run_date, capacity, status) select a.id, greatest(app.today() + 1200, (select max(run_date) + 1 from app.run where area_id = a.id)), 8, 'planned' from app.area a where a.slug = 'oakville' returning id`);

test('a new distributor sees their step and their money, and the first choice gets the route', async ({ page }, info) => {
  test.setTimeout(120_000);
  const who = unique('start'), email = `${who}@example.test`, name = unique('East side');
  const id = sql(`insert into app.distributor (name, email, rate_per_1000_cents) values ('Robin ${who}', '${email}', 7000) returning id`);
  await staffSignIn(page, 'admin');
  await page.goto(`/staff/distributors/${id}`);
  const card = page.getByTestId('steps-card');
  // the next step stands above the rest: on a phone nobody scrolls past empty boxes to find it
  const top = async (l: Locator) => (await l.boundingBox())!.y;
  expect(await top(card)).toBeLessThan(await top(page.getByRole('heading', { name: 'Details', exact: true })));
  await expect(card).toContainText('Waiting on Operations'); await expect(card).toContainText('Phone number'.toLowerCase());
  await page.getByLabel('Phone', { exact: true }).fill('+1 555 0142');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(card).toContainText('Offer them a route');
  await page.getByRole('button', { name: 'Make them the first choice' }).click();
  await expect(page.getByRole('button', { name: 'No first choice' })).toBeVisible();
  await page.reload();
  await fine(page, 'a new distributor');
  await page.screenshot({ path: info.outputPath('distributor.png'), fullPage: true });

  // a route nobody has is theirs once Operations left it alone for 15 minutes
  sql(`insert into app.route (run_id, name, hood, doors_planned, due_from, due_to, updated_at) select '${newRun()}', '${name}', 'L6H', 300, app.today() + 1, app.today() + 2, now() - interval '20 minutes'`);
  await tick('first_distributor');
  await expect.poll(() => sql(`select status || ' ' || distributor_id from app.route where name = '${name}'`)).toBe(`offered ${id}`);
  await page.reload();
  await expect(card).toContainText('Waiting on the distributor');
  await card.getByRole('button', { name: 'Remind them of this step' }).click();
  await expect.poll(() => sql(`select count(*) from app.notification_outbox where to_address = '${email}' and code = 'distributor_step'`)).toBe('1');

  await page.goto(`/my-routes/${link(email, 'distributor_step')}`);
  await expect(page.getByTestId('my-money')).toContainText('Paid to you');
  await expect(page.getByRole('region', { name: 'Your next step' })).toContainText('Accept or decline your first route');
  await fine(page, 'my routes with a step');
  await page.screenshot({ path: info.outputPath('my-routes.png'), fullPage: true });
  await page.getByRole('button', { name: 'Accept this route' }).click();
  await expect(page.getByRole('region', { name: 'Your next step' })).toHaveCount(0);
  sql(`update app.distributor set first_choice = false where id = '${id}'`);
});

test('two print prices for a run stand side by side and the lowest confirmed one is marked', async ({ page }, info) => {
  test.setTimeout(120_000);
  const tag = unique('print'), run = newRun(), email = `${tag}@example.test`;
  sql(`insert into app.advertiser (business_name, contact_name, email) values ('Bakery ${tag}', 'Bo Baker', '${email}')`);
  sql(`insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status, quantity) select (select id from app.advertiser where email = '${email}'), area_id, id, (select id from app.slot_type order by id limit 1), 'booked', 5000 from app.run where id = '${run}'`);
  await staffSignIn(page, 'operations');
  await page.goto(`/staff/runs/${run}?tab=print`);
  await page.getByRole('link', { name: 'Compare print prices for this run' }).click();
  await expect(page.getByLabel('How many we want')).toHaveValue('5000');
  await page.getByRole('button', { name: 'Add it' }).click();
  const item = page.getByRole('region').filter({ has: page.locator(`a[href="/staff/runs/${run}"]`) }).last(), form = item.getByTestId('quote-form');
  await expect(item.getByText('No quote yet.')).toBeVisible();
  const quote = async (name: string, price: string) => {
    await item.getByTestId('quote-add').click();
    await form.locator('select').first().selectOption({ label: 'A new supplier' });
    await form.getByLabel('Their name').fill(name);
    await form.getByLabel('Kind of supplier').selectOption('printer');
    await form.getByLabel('Price for one, before tax').fill(price);
    await form.getByLabel('Currency').selectOption('CAD');
    await form.getByLabel('What the price includes').selectOption('ddp');
    await fine(page, 'a quote to add');
    await form.getByRole('button', { name: 'Save the quote' }).click();
    await item.getByRole('button', { name: `Confirm the price of ${name}` }).click();
    await item.getByRole('button', { name: 'The price is right' }).click();
    await expect(item.getByRole('button', { name: `Confirm the price of ${name}` })).toHaveCount(0);
  };
  await quote(`North Press ${tag}`, '0.09'); await quote(`South Press ${tag}`, '0.11');
  await expect(item.locator('[data-best]')).toHaveCount(1);
  await expect(item.locator('[data-best]')).toContainText(`North Press ${tag}`);
  expect(await item.evaluate((e) => [...e.querySelectorAll('*')].filter((x) => x.getBoundingClientRect().right > e.getBoundingClientRect().right + 1).map((x) => x.textContent)), 'nothing leaves the card').toEqual([]);
  await fine(page, 'supplier prices');
  await page.screenshot({ path: info.outputPath('prices.png'), fullPage: true });
  await page.context().clearCookies();
  await staffSignIn(page, 'sales');
  await page.goto('/staff/supplier-prices');
  await expect(page.getByTestId('supplier-quotes')).toHaveCount(0);
});
