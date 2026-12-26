import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { whitePng } from '../fixtures/png';
import { STAFF_NOTES } from '../../src/features/whats-new/notes';

/** The test with a page that is read only when it has settled. A page that streams in holds a hidden copy of its content for a
 * moment (React's <div hidden id="S:0">, gone within 0.3 s), and a look at that moment finds everything twice. */
export const test = base.extend({
  page: async ({ page }, give) => {
    const settled = () => page.waitForFunction(() => !document.querySelector('div[hidden][id^="S:"]'), null, { timeout: 10_000 });
    const goto = page.goto.bind(page), reload = page.reload.bind(page);
    page.goto = async (...a) => { const r = await goto(...a); await settled(); return r; };
    page.reload = async (...a) => { const r = await reload(...a); await settled(); return r; };
    await give(page);
  }
});

/** Accessibility: no WCAG 2.1 A or AA violation on the page as it stands. Entrance fades are let finish first: a frame
 * caught half way through a fade is not what a reader sees (endless loops such as the marquee are left running). */
export async function axe(page: Page, name: string) {
  await page.evaluate(async () => {
    const running = () => document.getAnimations().filter((a) => a.timeline instanceof DocumentTimeline && a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity);
    // quiet twice in a row: the cookie bar and the chat button come in after the page is ready and fade in too
    for (let quiet = 0; quiet < 2;) { const now = running(); await Promise.all(now.map((a) => a.finished.catch(() => null))); quiet = now.length ? 0 : quiet + 1; await new Promise((r) => setTimeout(r, 150)); }
  });
  // the title of a page arrives a moment after its first part when the machine is busy
  await expect(page).toHaveTitle(/\S/);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.length} (${v.nodes[0]?.target.join(' ')})`), `axe on ${name}`).toEqual([]);
}

/** No sideways scroll at this width, and exactly one h1. */
export async function shape(page: Page, name: string) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, `sideways scroll on ${name}`).toBeLessThanOrEqual(1);
  await expect(page.locator('h1'), `one h1 on ${name}`).toHaveCount(1);
}

/** The test database, for what a person would read in their email (the outbox) and for staging data. */
export const sql = (q: string): string => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', process.env.E2E_DB_ADMIN_URL ?? '', '-c', q], { encoding: 'utf8' }).trim();

/** The newest link of one kind in an email to this address, as the person would tap it. */
export function emailLink(to: string, code: string): string {
  const html = sql(`select html from app.notification_outbox where to_address = '${to.replace(/'/g, '')}' and code = '${code.replace(/[^a-z_]/g, '')}' order by created_at desc limit 1`);
  const m = html.match(/href="([^"]*\/auth\/confirm[^"]*)"/);
  if (!m) throw new Error(`no ${code} link for ${to}`);
  return new URL(m[1]!.replace(/&amp;/g, '&')).pathname + new URL(m[1]!.replace(/&amp;/g, '&')).search;
}

/** Signs in as staff through the fake hub (scripts/e2e.ts switches the person by role). */
export async function staffSignIn(page: Page, role: 'admin' | 'sales' | 'operations' | 'finance', o: { showNews?: boolean } = {}) {
  await page.request.post(`${process.env.E2E_CONTROL_URL}/become`, { data: { role } });
  // the "What's new" pop-up opens once for a person who has not seen the release and blocks the page behind it: the tests
  // that are not about it start with every staff row marked as having seen every release in the notes (a hard-coded id broke the suite the day a newer note shipped)
  await page.goto('about:blank'); // a form just sent may still be loading its own page
  await page.goto('/staff');
  // the staff row may only exist after the first visit, so mark it now and load the page again (a pop-up that already
  // opened has marked itself, the reload then shows none)
  if (!o.showNews) { sql(`insert into app.staff_release_seen (staff_id, release) select id, r from app.staff, unnest(array[${STAFF_NOTES.map((n) => `'${n.release}'`).join(',')}]) as r on conflict do nothing`); await page.reload(); }
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/staff/);
}

/** The page's own alert. Next.js keeps an empty route announcer with role alert on every page, so a bare getByRole('alert') matches two. */
export const alertOf = (page: Page) => page.getByRole('alert').and(page.locator(':not(#__next-route-announcer__)'));

/** Each test starts with the visitor write limit cleared. Every spec posts from the same address, and the second project
 * (desktop) repeats the first one's forms, so without this the app's own rate limit (rightly) refuses the later ones. */
export const clearVisitorLimit = () => { sql(`delete from app.rate_limit_hits where key like 'capture:%'`); };

export const unique = (p: string) => `${p}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
/** A print-size artwork file, and one far too small for print. */
export const PNG = whitePng();
export const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

/** A panel (dialog, pop-up, card) lies inside the window and nothing inside it runs past either side (the reference platform's Release 46). */
export async function panelFits(page: Page, panel: Locator) {
  await expect(panel).toBeVisible();
  const { box, wide } = await panel.evaluate((root) => {
    const w = window.innerWidth;
    const r = root.getBoundingClientRect();
    const name = (e: Element) => `${e.tagName.toLowerCase()} ${Math.round(e.getBoundingClientRect().left)}..${Math.round(e.getBoundingClientRect().right)} "${(e.textContent ?? '').trim().slice(0, 30)}"`;
    const wide = [...root.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > w + 0.5 || b.left < -0.5) && !e.closest('[aria-hidden="true"]'); })
      .filter((e, _i, all) => !all.some((o) => o !== e && e.contains(o))).slice(0, 5).map(name);
    return { box: r.left >= -0.5 && r.right <= w + 0.5 ? null : `the panel ${Math.round(r.left)}..${Math.round(r.right)} in ${w}`, wide };
  });
  expect(box, 'the panel inside the window').toBeNull();
  expect(wide, 'nothing inside the panel past the edge').toEqual([]);
}

/** Each label of the staff menu stays inside its own button: it wraps instead of running over its neighbours. */
export async function labelsInButtons(page: Page, selector = 'nav[aria-label="Staff"] a') {
  const out = await page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((b) => (b as HTMLElement).offsetParent).map((b) => {
    const range = document.createRange(); range.selectNodeContents(b);
    const lr = range.getBoundingClientRect(); const br = b.getBoundingClientRect();
    if (lr.width <= 1) return null;
    return lr.left < br.left - 0.5 || lr.right > br.right + 0.5 || br.right > window.innerWidth + 0.5 ? `"${b.textContent}" ${Math.round(lr.left)}..${Math.round(lr.right)} in ${Math.round(br.left)}..${Math.round(br.right)}` : null;
  }).filter(Boolean), selector);
  expect(out, 'menu labels past their button').toEqual([]);
}
