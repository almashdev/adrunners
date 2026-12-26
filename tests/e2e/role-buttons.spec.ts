import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { sql, staffSignIn, test } from './helpers';

// No role is shown a button it may never use (0164). Each role opens the main staff pages and one booking; every action on them is
// asked of the database as that role, with nothing filled in, and none may answer "not for your role". Nothing is written.
const CALL = new Map([...readFileSync('src/server/staff-act.ts', 'utf8').matchAll(/^\s+(\w+): \{ call: '(\w+)'/gm)].map((m) => [m[1]!, m[2]!]));
const ROLES = { admin: 'admin', sales: 'sales', operations: 'ops', finance: 'finance' } as const;
// refused for another reason: with no id there is no lead to take
const EMPTY = ['lead_take'];

for (const [who, role] of Object.entries(ROLES)) test(`${who}: every button on the staff pages is allowed`, async ({ page }) => {
  test.setTimeout(240_000);
  await staffSignIn(page, who as keyof typeof ROLES);
  const booking = sql('select id from app.slot_booking order by created_at limit 1');
  const menu = await page.evaluate(() => [...new Set([...document.querySelectorAll('a[href^="/staff/"]')].map((a) => a.getAttribute('href')!.split(/[?#]/)[0]!))]);
  const pages = [...menu, ...(booking ? ['overview', 'money', 'artwork', 'run'].map((t) => `/staff/bookings/${booking}?tab=${t}`) : [])], shown = new Map<string, string>();
  for (const path of pages) {
    const r = await page.goto(path);
    expect(r?.status(), path).toBeLessThan(400);
    for (const a of await page.locator('input[name=_action]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))) if (CALL.has(a)) shown.set(a, path);
  }
  expect(shown.size).toBeGreaterThan(0);
  const asks = [...shown.keys()].filter((a) => !EMPTY.includes(a)).map((a) => `begin perform app.door(v, 'aal2', '${CALL.get(a)}', '${a}', '{}'); exception when insufficient_privilege then bad := bad || ' ${a}: ' || sqlerrm; when others then null; end;`);
  const out = sql(`begin; create temp table t_out (bad text); do $$ declare v uuid; bad text := ''; begin
    insert into app.staff (id, email, name, role, owner, active) values (gen_random_uuid(), 'buttons.${role}@example.test', 'Bo Buttons', '${role}', false, true) returning id into v;
    ${asks.join('\n')} insert into t_out values (bad); end $$; select bad from t_out; rollback;`);
  expect(out, JSON.stringify([...shown])).toBe('');
});
