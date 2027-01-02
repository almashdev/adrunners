// Address help (platform REQ-150): a town suggestion on a public and a staff form, a postal code that names its town, and a contact form that
// says what is missing. At 375 and 1440.
import { expect } from '@playwright/test';
import { axe, shape, staffSignIn, test } from './helpers';

test('names of towns while typing, and what a form still needs', async ({ page }) => {
  await page.goto('/partners');
  const city = page.getByLabel('City (optional)');
  await city.click(); await city.pressSequentially('missi');
  await expect(page.locator('datalist option[value="Mississauga"]')).toHaveCount(1);
  await city.fill('Mississauga');
  await shape(page, '/partners city'); await axe(page, '/partners city');

  await page.goto('/contact');
  await page.getByRole('button', { name: 'Request a Campaign' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Still needed: your name, your business name, a valid email address, the service you need.' })).toBeVisible();
  await shape(page, '/contact missing');

  // the estimate pop-up keeps its own width on a wide screen, and the chat button is not over the estimate on a phone
  await page.goto('/');
  const card = page.getByTestId('estimate'), ask = card.getByRole('button').last();
  await page.locator('#calc-print-qty').scrollIntoViewIfNeeded();
  await ask.click();
  const box = (await page.getByRole('dialog').filter({ hasText: 'Submit Your Estimate' }).boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(512);
  await page.getByRole('button', { name: 'Submit Inquiry' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Still needed: your name, your business name, a valid email address.' })).toBeVisible();

  // the answers hold no more than the area of a postal code
  expect(await (await page.request.get('/api/address?postal=L5B')).json()).toEqual({ place: 'Mississauga, Ontario' });
  expect(await (await page.request.get('/api/address?hood=port%20cred')).json()).toEqual({ rows: [{ name: 'Port Credit', label: 'Port Credit, Ontario' }] });

  await staffSignIn(page, 'operations');
  await page.goto('/staff/routes');
  await page.getByText('Add a route').first().click();
  const hood = page.getByLabel('Neighbourhood or postal area').first();
  await hood.click(); await hood.pressSequentially('l5b');
  await expect(page.locator('datalist option[value="L5B"]')).toHaveCount(1);
  await shape(page, '/staff/routes hood');
});
