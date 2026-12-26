import { expect } from '@playwright/test';
import { axe, clearVisitorLimit, PNG, shape, sql, staffSignIn, test, unique } from './helpers';

test.beforeEach(clearVisitorLimit);

const PAGES = ['/staff', '/staff/chat', '/staff/bookings', '/staff/leads', '/staff/todos', '/staff/agents', '/staff/runs', '/staff/runs?view=list', '/staff/print', '/staff/print/partners', '/staff/supplier-prices', '/staff/documents', '/staff/bills', '/staff/distributors', '/staff/disputes', '/staff/approvals', '/staff/notifications', '/staff/phone', '/staff/alerts', '/staff/seo', '/staff/places', '/staff/logs', '/staff/guide'];

test.describe('staff portal', () => {
  for (const role of ['admin', 'sales', 'operations', 'finance'] as const) {
    test(`every page as ${role}: renders, fits the screen, passes axe`, async ({ page }) => {
      test.setTimeout(150_000);   // some 25 pages, each opened and read whole: more than one page's 45 seconds on a busy machine
      await staffSignIn(page, role);
      for (const path of [...PAGES, ...(role === 'admin' || role === 'sales' ? ['/staff/visitors'] : []), ...(role === 'admin' ? ['/staff/settings', '/staff/self-healing'] : [])]) {
        const res = await page.goto(path);
        expect(res?.status(), `${path} as ${role}`).toBe(200);
        await shape(page, `${path} as ${role}`);
        await axe(page, `${path} as ${role}`);
      }
      if (role !== 'admin') { await page.goto('/staff/settings'); await expect(page).toHaveURL(/\/staff$/); }
    });
  }

  test('artwork: staff upload a file to a slot request and the To-do closes itself', async ({ page, request }) => {
    const email = `${unique('art')}@example.test`;
    await request.post('/api/lead', { data: { kind: 'slot_request', name: 'Art Advertiser', email, area: 'oakville' }, headers: { origin: process.env.E2E_BASE_URL! } });
    const id = sql(`select b.id from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = '${email}'`);
    await staffSignIn(page, 'sales');
    await page.goto(`/staff/bookings/${id}?tab=artwork`);
    // the file field works once the page is live (a file set before that has no handler to send it)
    await page.waitForLoadState('networkidle');
    await page.locator('main input[type="file"]').setInputFiles({ name: 'front.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByTestId('artwork-files')).toContainText('front.png');
    expect(sql(`select artwork_status from app.slot_booking where id = '${id}'`)).toBe('received');
    expect(sql(`select count(*) from app.todo where kind = 'artwork_missing' and subject_id = '${id}' and done_at is null`)).toBe('0');
  });

  test('area map: an Admin picks one file, goes on, and it is on the area; Take off removes it', async ({ page }) => {
    const key = () => sql(`select coalesce(map_key, '') || '|' || coalesce(map_label, '') from app.area where slug = 'brampton'`);
    await staffSignIn(page, 'admin');
    await page.goto('/staff/settings');
    await page.waitForLoadState('networkidle');
    const box = page.getByTestId('area-map-brampton');
    await box.locator('xpath=ancestor::div[2]').getByLabel('Caption').fill('Streets we cover');
    await page.getByTestId('area-map-brampton-input').setInputFiles({ name: 'map.png', mimeType: 'image/png', buffer: PNG });
    await expect.poll(key).toMatch(/^area-maps\/.+\|Streets we cover$/);
    await page.reload();
    await box.locator('xpath=ancestor::div[2]').getByRole('button', { name: 'Take off' }).click();
    await expect.poll(key).toMatch(/^\|/);
  });

  test('phone: the pop-up shows a known caller with the greeting, and a text goes out through the hub', async ({ page, request }) => {
    const email = `${unique('call')}@example.test`, digits = String(1000 + Math.floor(Math.random() * 8999));
    const phone = `+1555010${digits}`;
    await request.post('/api/lead', { data: { kind: 'slot_request', name: 'Casey Caller', email, phone, area: 'oakville' }, headers: { origin: process.env.E2E_BASE_URL! } });
    sql(`select app.hub_line_set('+1 555 0100')`);
    await staffSignIn(page, 'sales');
    sql(`select app.phone_event('{"type":"call","id":"e2e-${digits}","phone":"${phone}","direction":"in"}')`);
    await page.goto('/staff');
    // the pop-up holds one card per ringing call: this caller's card
    const popup = page.getByTestId('caller-popup').getByRole('region', { name: 'Call from Casey Caller' });
    await expect(popup).toContainText('Casey Caller', { timeout: 15_000 });
    await expect(popup).toContainText(/Say: .*Sales/);
    await expect(popup).not.toContainText(/AdRunners, this is|Thank you for calling AdRunners/i);
    await expect(popup.getByRole('link', { name: /Slot request AR-/ })).toBeVisible();
    await axe(page, 'caller pop-up');
    await shape(page, 'caller pop-up');

    await popup.getByRole('link', { name: 'Open the thread' }).click();
    // the call cards float over the page; staff close them before typing (other specs leave their own calls ringing)
    const cards = page.getByTestId('caller-popup').getByRole('button', { name: 'Close' });
    await expect(cards.first()).toBeVisible();
    while (await cards.count()) await cards.first().click();
    await page.getByLabel('Text', { exact: true }).fill('Your proof is ready.');
    await page.getByRole('button', { name: 'Send text' }).click();
    await expect(page.getByTestId('thread-events')).toContainText('Your proof is ready.');
    expect(sql(`select body from app.text_outbox where to_phone = '${phone}'`)).toBe('Your proof is ready.\n- Sales');
    await page.request.post(`${process.env.E2E_CONTROL_URL}/tick`);
    await expect.poll(() => sql(`select status from app.text_outbox where to_phone = '${phone}'`)).toBe('sent');
    // the call is put in the past, so its card does not stand in for the next project's caller of the same name
    sql(`update app.phone_call set started_at = now() - interval '3 hours', ended_at = now() - interval '3 hours' where id = 'e2e-${digits}'`);
  });

  test('phone: with no shared number, texts are off and the page says why', async ({ page }) => {
    sql(`select app.hub_line_set('')`);
    await staffSignIn(page, 'sales');
    await page.goto('/staff/phone?to=%2B15550100777');
    await expect(page.getByText(/not connected yet/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send text' })).toHaveCount(0);
  });

  test('SEO page: not connected, and only an Admin is offered the connection', async ({ page }) => {
    await staffSignIn(page, 'sales');
    await page.goto('/staff/seo');
    await expect(page.getByText(/An Admin connects Google/)).toBeVisible();
    await expect(page.getByTestId('indexnow')).toContainText(/pages sent so far/);
  });

  test("What's new opens once after a release, then stays closed", async ({ page }) => {
    sql(`delete from app.staff_release_seen`);
    await staffSignIn(page, 'sales', { showNews: true });
    const popup = page.getByTestId('whats-new');
    await expect(popup).toBeVisible();
    await axe(page, "/staff with What's new open");
    await expect(page.getByTestId('whats-new-dismiss')).toBeDisabled(); // it works once the notes are read to the end
    await page.getByTestId('whats-new-body').evaluate((e) => { e.scrollTop = e.scrollHeight; });
    // one call saves every note that was shown, so another page opened at once stays clear
    await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/staff')), page.getByTestId('whats-new-dismiss').click()]);
    await expect(popup).toBeHidden();
    await page.goto('/staff/runs');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(popup).toBeHidden();
    await page.getByTestId('whats-new-link').click();
    await expect(popup).toBeVisible();
  });

  test('the staff menu is closed behind a button on a phone and always open on a computer', async ({ page }, info) => {
    await staffSignIn(page, 'admin');
    const nav = page.getByRole('navigation', { name: 'Staff' });
    if (info.project.name.startsWith('phone')) {
      await expect(nav).toBeHidden();
      await page.getByText('Menu', { exact: true }).click();
      await expect(nav).toBeVisible();
      await expect(nav.getByRole('button')).toHaveCount(7); // at most 7 groups
      await nav.getByRole('link', { name: 'Unanswered' }).click();
      await expect(page).toHaveURL(/\/staff\/unanswered/);
    } else {
      await expect(nav).toBeVisible();
      await expect(page.getByText('Menu', { exact: true })).toBeHidden();
    }
  });

  test('a bug report reaches the Logs page', async ({ page }) => {
    const words = `The runs list looks wrong after I pick a week ${unique('bug')}`;
    await staffSignIn(page, 'finance');
    await page.goto('/staff/runs');
    await page.getByTestId('bug-report-open').click();
    await page.getByTestId('bug-report-happened').fill(words);
    await page.getByTestId('bug-report-sev-annoying').check();
    await page.getByRole('button', { name: /send report/i }).click();
    await expect(page.getByTestId('bug-report-mine')).toBeVisible(); // sent before leaving the page
    await page.goto('/staff/logs');
    await expect(page.getByTestId('bug-list')).toContainText(words);
  });

  test('pictures of a bug report go in the background and arrive with it', async ({ page }) => {
    const words = `Two pictures of the runs list after I pick a week ${unique('pics')}`;
    await staffSignIn(page, 'finance');
    await page.goto('/staff/runs');
    await page.getByTestId('bug-report-open').click();
    await page.getByTestId('bug-report-happened').fill(words);
    await page.getByTestId('bug-report-sev-annoying').check();
    await page.getByTestId('bug-report-photos').locator('input[type=file]').first().setInputFiles([1, 2].map((n) => ({ name: `week-${n}.png`, mimeType: 'image/png', buffer: PNG })));
    await page.getByRole('button', { name: /send report/i }).click();
    await expect(page.getByTestId('bug-report-mine')).toBeVisible();
    await expect.poll(() => sql(`select jsonb_array_length(screenshots) >= 2 from app.bug_report where happened = '${words}'`)).toBe('t');
  });

  test('suspending a person ends access on the next request', async ({ page }) => {
    await staffSignIn(page, 'operations');
    sql(`update app.staff set active = false where role = 'ops'`);
    await page.goto('/staff/runs');
    await expect(page).not.toHaveURL(/\/staff\/runs$/);
    sql(`update app.staff set active = true where role = 'ops'`);
  });
});

// REQ-050: an Admin switches a trained agent on, Sales asks it, and only an Admin sees the switches. No agent runs here.
test('agents: an Admin switches one on and Sales asks it', async ({ page }) => {
  sql(`update app.agent_role set enabled = false`);
  sql(`select app._agent_setup_make((select jsonb_object_agg(role, md5(role) || md5(role)) from app.agent_role where staff_id is null)) where exists (select 1 from app.agent_role where staff_id is null)`);
  sql(`insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed) select distinct r.staff_id, ps.section_id, 1, 1, 10000, true from app.agent_role r join app.academy_path p on r.role = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code where r.role = 'sales'`);
  await staffSignIn(page, 'admin');
  await page.goto('/staff/agents');
  await expect(page.getByTestId('agent-ops')).toContainText('academy sections passed');
  await page.getByTestId('agent-sales').getByRole('button', { name: /^Switch/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Switched on.' })).toBeVisible();
  await shape(page, 'agents as admin'); await axe(page, 'agents as admin');
  await page.context().clearCookies();
  await staffSignIn(page, 'sales');
  await page.goto('/staff/agents');
  await expect(page.getByTestId('agents').getByRole('button', { name: /^Switch/ })).toHaveCount(0);
  await page.getByLabel('What should it do').fill('Check the area of AR-10001');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(page.getByTestId('agents')).toContainText('Check the area of AR-10001');
  await shape(page, 'agents as sales'); await axe(page, 'agents as sales');
  await page.screenshot({ path: test.info().outputPath('agents.png'), fullPage: true });
  await page.getByRole('button', { name: /^Cancel AG-/ }).first().click();
  await expect(page.getByTestId('agents')).toContainText('Cancelled');
  sql(`update app.agent_role set enabled = false`);
});
