import { expect } from '@playwright/test';
import { agreementPdfFile, scannedPdfFile } from '../fixtures/pdf';
import { axe, shape, sql, staffSignIn, test, unique } from './helpers';

// The whole loop (0111, REQ-008): Sales upload a PDF, the tool finds the places, they move one and add one, send it; the signer
// opens the link in the email, fills, draws and signs; both sides download the signed PDF; a withdrawn link shows nothing.
const link = (to: string, code: string) => { const m = /\/sign\/([0-9a-f]{64})/.exec(sql(`select html from app.notification_outbox where to_address = '${to}' and code = '${code}' order by created_at desc limit 1`)); if (!m) throw new Error(`no ${code} email`); return m[1]!; };

test('a document from the upload to the signed copy', async ({ page, browser }, info) => {
  test.setTimeout(150_000);
  const who = unique('signer'), email = `${who}@example.test`, title = `Agreement ${who}`;
  const adv = sql(`insert into app.advertiser (business_name, contact_name, email) values ('Shop ${who}', 'Sam Sample', '${email}') returning id`);
  await staffSignIn(page, 'sales');
  await page.goto('/staff/documents');
  await page.getByLabel(/^PDF, up to/).setInputFiles({ name: 'agreement.pdf', mimeType: 'application/pdf', buffer: await agreementPdfFile() });
  await page.getByLabel('Title, as the signer sees it').fill(title);
  await page.getByLabel('Find an advertiser').fill(who);
  await page.getByTestId('people').getByRole('button').first().click();
  await expect(page.getByLabel('Their email')).toHaveValue(email);
  await page.getByRole('button', { name: 'Upload and find the places' }).click();

  // place: 7 found, ours filled in, one moved, one added and removed
  await expect(page.getByText('Found 7 places. Check them, then send.')).toBeVisible();
  const places = page.getByTestId('place');
  await expect(places).toHaveCount(7);
  const id = page.url().split('/').pop()!, stored = () => JSON.parse(sql(`select fields from app.sign_doc where id = '${id}'`)) as Array<{ label?: string; kind: string; who: string; value?: string; x: number }>;
  await expect.poll(() => stored().filter((f) => f.who === 'us').map((f) => f.value)).toEqual([`Shop ${who}`, email]);
  const address = page.getByRole('button', { name: 'Text, Home address, page 1' }), x = stored().find((f) => f.label === 'Home address')!.x;
  await address.scrollIntoViewIfNeeded();
  const b = (await address.boundingBox())!;
  await page.mouse.move(b.x + 10, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + 40, b.y + b.height / 2, { steps: 4 }); await page.mouse.up();
  await expect.poll(() => stored().find((f) => f.label === 'Home address')!.x).toBeGreaterThan(x);
  await page.getByRole('button', { name: 'Add tick box' }).click();
  await expect(places).toHaveCount(8);
  await page.getByRole('button', { name: 'Remove this place' }).click();
  await expect(places).toHaveCount(7);
  await expect(page.getByTestId('doc-save')).toHaveText('Saved');
  await shape(page, 'document editor'); await axe(page, 'document editor');
  await page.screenshot({ path: info.outputPath('editor.png'), fullPage: true });
  await page.getByRole('button', { name: 'Send to be signed' }).click();
  await expect(page.getByRole('heading', { name: 'Waiting for their signature' })).toBeVisible();
  await expect(page.getByText('They got an email today.')).toBeVisible();
  await page.getByRole('button', { name: 'Copy the link' }).click();
  await expect(page.getByTestId('doc-link')).toHaveValue(/\/sign\/[0-9a-f]{64}$/);
  await page.screenshot({ path: info.outputPath('sent.png'), fullPage: true });

  // the signer, on their own phone or computer
  const token = link(email, 'document_to_sign'), ctx = await browser.newContext({ viewport: page.viewportSize()!, isMobile: info.project.name.startsWith('phone'), hasTouch: info.project.name.startsWith('phone') }), p = await ctx.newPage();
  const res = await p.goto(`/sign/${token}`);
  expect(res?.headers()['x-robots-tag']).toContain('noindex'); expect(res?.headers()['referrer-policy']).toBe('same-origin');
  await expect(p.getByRole('heading', { level: 1 })).toHaveText(title);
  await expect(p.getByTestId('sign-place')).toHaveCount(5);
  await p.getByRole('button', { name: 'Sign and finish' }).click();
  await expect(p.getByText(/Fill in Home address\. Type your full name\. Tick the box to agree\./)).toBeVisible();
  await p.getByRole('textbox', { name: 'Home address' }).fill('12 King St');
  await p.getByRole('checkbox', { name: /^own vehicle/ }).check();
  await p.getByRole('textbox', { name: /^Your full name/ }).fill('Sam Sample');
  await p.getByRole('button', { name: 'Draw my signature' }).click();
  const pad = p.getByTestId('sign-pad'); await pad.scrollIntoViewIfNeeded();
  const q = (await pad.boundingBox())!;
  await p.mouse.move(q.x + 40, q.y + 60); await p.mouse.down(); await p.mouse.move(q.x + 120, q.y + 20, { steps: 5 }); await p.mouse.move(q.x + 200, q.y + 70, { steps: 5 }); await p.mouse.up();
  await p.getByLabel(/^I agree to sign/).check();
  await p.locator('canvas').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
  await shape(p, 'signer page'); await axe(p, 'signer page');
  await p.screenshot({ path: info.outputPath('signer.png'), fullPage: true });
  await p.getByRole('button', { name: 'Sign and finish' }).click();
  await expect(p.getByTestId('sign-done')).toBeVisible();

  // both sides get the signed PDF
  await expect.poll(() => sql(`select count(*) from app.notification_outbox where (to_address = '${email}' and code = 'document_signed') or (code = 'staff_document_signed' and html like '%${id}%')`), { timeout: 20_000 }).toBe('2');
  await p.reload();
  const [mine] = await Promise.all([p.waitForEvent('download'), p.getByRole('link', { name: 'Download the signed PDF' }).click()]);
  expect(mine.suggestedFilename()).toMatch(/^DOC-\d+-signed\.pdf$/);
  await mine.saveAs(info.outputPath('signed.pdf'));
  await expect(page.getByRole('heading', { name: 'Signed', exact: true })).toBeVisible({ timeout: 15_000 });
  const [ours] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download the signed PDF' }).click()]);
  expect(ours.suggestedFilename()).toMatch(/signed\.pdf$/);
  await page.goto('/staff/documents');
  await expect(page.getByTestId('doc-row').filter({ hasText: title })).toContainText('Signed');
  await page.screenshot({ path: info.outputPath('list.png'), fullPage: true });
  expect(sql(`select party_id from app.sign_doc where id = '${id}'`)).toBe(adv);

  // a second one, withdrawn: the link shows nothing
  const second = sql(`insert into app.sign_doc (title, desk, party_kind, signer_name, signer_email, file_key, file_sha256, bytes, pages, fields) select 'Second ${who}', 'sales', 'other', 'Sam Sample', 'b-${email}', file_key, file_sha256, bytes, pages, fields from app.sign_doc where id = '${id}' returning id`);
  await page.goto(`/staff/documents/${second}`);
  await expect(places).toHaveCount(7);
  await page.getByRole('button', { name: 'Send to be signed' }).click();
  await expect(page.getByRole('heading', { name: 'Waiting for their signature' })).toBeVisible();
  const gone = link(`b-${email}`, 'document_to_sign');
  await page.getByText('Withdraw it', { exact: true }).click(); await page.getByRole('button', { name: 'Withdraw', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Not signed' })).toBeVisible();
  expect((await p.goto(`/sign/${gone}`))?.status()).toBe(404);
  expect((await p.request.get(`/api/sign/${gone}`)).status()).toBe(404);
  await ctx.close();
});

test('a scanned page packed as JPEG 2000 is drawn, not blank', async ({ page }) => {
  await staffSignIn(page, 'sales');
  await page.goto('/staff/documents');
  await page.getByLabel(/^PDF, up to/).setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: await scannedPdfFile() });
  await page.getByLabel('Title, as the signer sees it').fill(unique('scan'));
  await page.getByLabel('Their full name').fill('Sam Sample');
  await page.getByLabel('Their email').fill('sam-scan@example.test');
  await page.getByRole('button', { name: 'Upload and find the places' }).click();
  const canvas = page.locator('canvas').first();
  await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => [...el.getContext('2d')!.getImageData(el.width / 2, el.height / 2, 1, 1).data])).toEqual([0, 0, 200, 255]);
});
