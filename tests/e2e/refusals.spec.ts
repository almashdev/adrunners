import { expect } from '@playwright/test';
import { alertOf, shape, sql, staffSignIn, test, unique } from './helpers';

// REQ-135: a refusal of our database is shown in its own words, and the form keeps what was typed, twice in a row too.
test('an investor whose email exists is refused in plain words and the form keeps its words', async ({ page }) => {
  const email = `${unique('inv')}@example.test`;
  sql(`insert into app.investor (name, email) values ('Ira First', '${email}')`);
  await staffSignIn(page, 'admin');
  await page.goto('/staff/investors');
  const form = page.locator('form').filter({ has: page.locator('input[name="email"]') }).last();
  await form.locator('input[name="name"]').fill('Ira Second');
  await form.locator('input[name="email"]').fill(email);
  for (let i = 0; i < 2; i++) {
    await form.locator('button[type="submit"]').click();
    await expect(alertOf(page)).toContainText('That email already belongs to an investor.');
    await expect(form.locator('input[name="name"]')).toHaveValue('Ira Second');
    await expect(form.locator('input[name="email"]')).toHaveValue(email);
  }
  await shape(page, 'a refused investor');
  sql(`delete from app.investor where email = '${email}'`);
});
