import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { createHash, randomBytes } from 'node:crypto';
import { PNG, shape, sql, staffSignIn, test } from './helpers';

// The phone app's own journey against the running site: what it reads and sends through /api/m/v1, and the staff sign-in it uses.
const API = '/api/m/v1';
const headers = (token?: string) => ({ 'x-adrunners-build': '1', ...(token ? { authorization: `Bearer ${token}` } : {}) });
const post = async (r: APIRequestContext, path: string, data: object, token?: string) => (await r.post(`${API}${path}`, { headers: headers(token), data })).json();

test.beforeEach(() => { sql('delete from app.rate_limit_hits'); });

/** The app's staff sign-in: the site sends the code back to the app's own link, the app trades it for a token. */
async function appToken(page: Page, role: 'admin' | 'sales' = 'admin'): Promise<string> {
  await staffSignIn(page, role);
  const verifier = randomBytes(32).toString('base64url');
  // followed by hand: the last link belongs to the app and is never opened
  let url = `/sso/start?app=1&challenge=${createHash('sha256').update(verifier).digest('base64url')}`;
  for (let i = 0; i < 8 && !url.includes('/app/staff-callback'); i++) {
    const r = await page.request.get(url, { maxRedirects: 0 });
    url = new URL(r.headers().location ?? '/nowhere', r.url()).href;
  }
  expect(url).toContain('code=');
  const out = await post(page.request, '/staff/sign-in', { code: new URL(url).searchParams.get('code'), verifier, platform: 'ios', device: 'e2e' });
  expect(out.ok, JSON.stringify(out)).toBe(true);
  return out.data.token as string;
}

test('a visitor opens the app menu and joins the referral program', async ({ request }, info) => {
  const menu = await (await request.get(`${API}/v/__menu`, { headers: headers() })).json();
  expect(JSON.stringify(menu.data ?? menu)).toContain('/investor/sign-in');
  const email = `partner-${info.project.name}@example.test`;
  const out = await post(request, '/forms/lead', { kind: 'partner_signup', partner_kind: 'print_shop', business_name: 'Poole Printing', name: 'Alex Poole', email, phone: '', city: 'Oakville', message: '' });
  expect(out.ok, JSON.stringify(out)).toBe(true);
  expect(sql(`select status from app.referral_partner where email = '${email}'`)).toBe('pending');
});

test('staff report a problem from the app and it shows on the website', async ({ page }) => {
  const token = await appToken(page);
  const short = await post(page.request, '/staff/ops/bug-report-new', { happened: 'Broken', severity: 'annoying' }, token);
  expect(short.ok).toBe(false);
  const happened = `The photo button did nothing twice, ${Date.now()}`;
  const out = await post(page.request, '/staff/ops/bug-report-new', { happened, severity: 'annoying', screen: 'Slot request', platform: 'ios' }, token);
  expect(out.ok, JSON.stringify(out)).toBe(true);
  expect((await post(page.request, '/staff/ops/bug-report-new', { happened, severity: 'annoying' })).ok).toBe(false); // no token
  await page.goto('/staff/bug-reports');
  await expect(page.getByText(happened)).toBeVisible();
});

test('a picture goes ahead of its report from the app, and only into the report of its own person', async ({ page }) => {
  const token = await appToken(page), group = crypto.randomUUID(), key = crypto.randomUUID();
  const url = `${API}/staff/ops/bug-report-form`, auth = { ...headers(), authorization: `Bearer ${token}` };
  const shot = async () => (await page.request.post(url, { headers: { ...auth, 'idempotency-key': key }, multipart: { group, kind: 'upload', shot: { name: 'a.png', mimeType: 'image/png', buffer: PNG } } })).json();
  const first = await shot();
  expect(first.ok, JSON.stringify(first)).toBe(true);
  expect((await shot()).data).toEqual(first.data); // sent twice, kept once
  const happened = `The photo button did nothing, see the picture ${Date.now()}`;
  const report = (stored: unknown[], g = group) => page.request.post(url, { headers: auth, multipart: { report: JSON.stringify({ happened, severity: 'annoying', portal: 'staff', page: '/staff', group: g, logs: [], context: { app: 'ios' }, stored }) } });
  const out = await (await report([first.data.shot, { ...first.data.shot, path: `bug-reports/${crypto.randomUUID()}/${crypto.randomUUID()}.png` }])).json();
  expect(out.ok, JSON.stringify(out)).toBe(true);
  expect(sql(`select jsonb_array_length(screenshots) from app.bug_report where happened = '${happened}'`)).toBe('1');
  // a refusal is an answer, so a report that waits is not sent again and again
  sql(`insert into app.bug_report (reporter_id, portal, happened, severity, page_path) select reporter_id, portal, 'Filler for the limit of a day, number ' || n, severity, page_path from app.bug_report, generate_series(1, 20) n where happened = '${happened}'`);
  const over = await report([], crypto.randomUUID());
  expect(over.status()).toBe(422);
  expect((await over.json()).message).toContain('20 bug reports today');
  sql(`delete from app.bug_report where happened like 'Filler for the limit%'`);
  expect((await page.request.post(url, { headers: headers(), multipart: { group, shot: { name: 'a.png', mimeType: 'image/png', buffer: PNG } } })).ok()).toBe(false); // no token
});

// The Simulator pictures prove that the phone sends every byte (scripts/saved-site.mjs, "the whole file arrived"); this is the other half.
test('an artwork file from the app is on the server once, whole, also when the phone sends it twice', async ({ page }, info) => {
  const token = await appToken(page), key = crypto.randomUUID(), email = `artwork-app-${info.project.name}@example.test`;
  const made = await post(page.request, '/forms/lead', { kind: 'slot_request', name: 'Art Sender', email, area: 'oakville', industry: 'other' });
  const id = sql(`select b.id from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${email}'`);
  expect(id, JSON.stringify(made)).toMatch(/^[0-9a-f-]{36}$/);
  const count = () => sql(`select count(*) from app.artwork_file where booking_id = '${id}'`);
  const send = async (auth = token) => (await page.request.post(`${API}/staff/ops/artwork`, { headers: { ...headers(auth), 'idempotency-key': key }, multipart: { booking_id: id, label: 'Front.png', file: { name: 'Front.png', mimeType: 'image/png', buffer: PNG } } })).json();
  expect(count()).toBe('0');
  const first = await send();
  expect(first.ok, JSON.stringify(first)).toBe(true);
  expect(count()).toBe('1');
  expect((await send()).data).toEqual(first.data);
  expect(count()).toBe('1');
  expect((await send('nobody')).ok).toBe(false);
  const back = await page.request.get(`${API}/staff/ops/artwork/${first.data.id}/file`, { headers: headers(token) });
  expect((await back.body()).equals(PNG)).toBe(true);
});

test('a list setting is edited on the site and keeps its form', async ({ page }) => {
  await staffSignIn(page, 'admin');
  await page.goto('/staff/settings');
  await shape(page, 'settings');
  const was = sql(`select value from app.setting where key = 'bundle_tiers'`);
  await page.locator('details', { has: page.locator('#s-bundle_tiers') }).locator('summary').click();
  const row = page.locator('li', { has: page.locator('#s-bundle_tiers') });
  await row.locator('textarea').fill('2 = 5%\n3');
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(row.getByText(/one step on each line, such as/)).toBeVisible();
  expect(sql(`select value from app.setting where key = 'bundle_tiers'`)).toBe(was);
  await row.locator('textarea').fill('2 = 5%\n3 = 11%');
  await row.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => sql(`select value from app.setting where key = 'bundle_tiers'`)).toBe('[[2, 500], [3, 1100]]');
  await page.screenshot({ path: `test-results/settings-${test.info().project.name}.png` });
  sql(`update app.setting set value = '${was}' where key = 'bundle_tiers'`);
});

test('a sales person makes a page in the app, a phone writes to it, and Admin takes it down', async ({ page, browser, request }, info) => {
  const get = async (path: string, token?: string) => { const r = await request.get(`${API}${path}`, { headers: headers(token) }); return { status: r.status(), ...(await r.json()) }; };
  const token = await appToken(page, 'sales'), handle = `app-${info.project.name}`.slice(0, 30);
  const act = (data: object) => post(request, '/staff/my-page', data, token);
  // a clean start: another test may have bought Pro for the same person
  sql(`delete from app.plan_charge; delete from app.plan_subscription; delete from app.personal_page`);
  const start = await get('/staff/my-page', token);
  expect(start.ok, JSON.stringify(start)).toBe(true);
  expect((await act({ do: 'save', name: 'Sky Sales', handle: 'admin', headline: '', bio: '', items: [] })).ok).toBe(false);   // a kept name
  const items = [start.data.choices[0].id, start.data.choices.find((c: { id: string }) => c.id.startsWith('run:')).id];
  const saved = await act({ do: 'save', name: 'Sky Sales', handle, headline: 'Door hangers in Oakville', bio: 'Write to me.', items });
  expect(saved.data?.page.mine.page.items, JSON.stringify(saved)).toEqual(items);
  expect((await get(`/page/${handle}`)).status).toBe(404);   // a draft
  expect((await act({ do: 'publish' })).ok).toBe(true);
  const live = await get(`/page/${handle}`);
  expect(live.data.items).toHaveLength(2);
  expect(JSON.stringify(live.data)).not.toMatch(/photo_key|subject|@/);
  const upload = async (file?: Buffer) => (await request.post(`${API}/staff/my-page/photo`, { headers: headers(token), multipart: { do: 'x', ...(file ? { file: { name: 'me.png', mimeType: 'image/png', buffer: file } } : {}) } })).json();
  expect((await upload(Buffer.from('not a photo'))).ok).toBe(false);
  expect((await upload(PNG)).data.message).toBe('Your photo is on the page.');
  const photo = (await get(`/page/${handle}`)).data.photo;
  expect((await request.get(photo)).headers()['content-type']).toBe('image/jpeg');
  expect((await request.get(`${API}/staff/my-page/photo`, { headers: headers(token) })).headers()['content-type']).toBe('image/jpeg');
  expect((await upload()).data.message).toBe('Photo removed.');
  expect((await request.get(photo)).status()).toBe(404);
  // the phone writes, and a request sent after the visit is the same person's
  const email = `reader-${info.project.name}@example.test`, asked = `asker-${info.project.name}@example.test`;
  expect((await post(request, `/page/${handle}`, { name: 'Rae Reader', email, phone: '', message: 'Is Oakville open?' })).ok).toBe(true);
  expect((await post(request, '/forms/lead', { kind: 'contact', name: 'Ash Asker', email: asked, phone: '', message: 'Prices, please.', page_ref: handle })).ok).toBe(true);
  expect(sql(`select count(distinct owner_id) || ' ' || count(*) from app.lead where email in ('${email}', '${asked}') and owner_id = (select subject from app.personal_page where handle = '${handle}')`)).toBe('1 2');
  // a plan is paid on the pay page, and its facts are the plan's
  const buy = await act({ do: 'choose', plan: 'pro' });
  expect(buy.data?.go, JSON.stringify(buy)).toMatch(/^\/pay\//);
  expect((await get(buy.data.go)).data).toMatchObject({ plan: true, total_cents: 1500 });
  expect((await get('/staff/my-page')).status).toBe(401);
  const other = await (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage(), admin = await appToken(other);
  expect((await get('/staff/my-page', admin)).ok).toBe(false);   // a page needs the Sales role
  const list = await post(request, '/staff/read', { name: 'staff_pages' }, admin), row = list.data.rows.find((r: { handle: string }) => r.handle === handle);
  expect((await post(request, '/staff/read', { name: 'staff_pages' }, token)).ok).toBe(false);
  expect((await post(request, '/staff/do', { name: 'plan_grant', p: { id: row.id, until: '', note: '' } }, admin)).ok).toBe(true);
  expect((await get('/staff/my-page', token)).data.mine).toMatchObject({ own_domain: true, badge: false, item_limit: null });
  expect((await post(request, '/staff/do', { name: 'plan_grant_end', p: { id: row.id } }, admin)).ok).toBe(true);
  expect((await post(request, '/staff/do', { name: 'page_takedown', p: { id: row.id, on: 'true', reason: 'Not ready yet' } }, admin)).ok).toBe(true);
  expect((await get(`/page/${handle}`)).status).toBe(404);
  expect((await get('/staff/my-page', token)).data.mine.page).toMatchObject({ taken_down: true, taken_down_reason: 'Not ready yet' });
  expect((await post(request, '/staff/do', { name: 'page_takedown', p: { id: row.id, on: 'false' } }, admin)).ok).toBe(true);
  sql(`delete from app.plan_charge; delete from app.plan_subscription; delete from app.personal_page where handle = '${handle}'`);
});
