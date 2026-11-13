import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';

/** Accessibility: no WCAG 2.1 A or AA violation on the page as it stands. */
export async function axe(page: Page, name: string) {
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
export async function staffSignIn(page: Page, role: 'admin' | 'sales' | 'operations' | 'finance') {
  await page.request.post(`${process.env.E2E_CONTROL_URL}/become`, { data: { role } });
  await page.goto('/staff');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/staff/);
}

export const unique = (p: string) => `${p}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
