import { expect, type Page } from '@playwright/test';
import { agreementPdfFile, scannedPdfFile } from '../fixtures/pdf';
import { axe, shape, sql, staffSignIn, test, unique } from './helpers';

// The whole loop (0147, REQ-112; first 0111): Sales send one PDF to an advertiser and to somebody else, one types and one draws a
// signature, everyone gets the signed PDF, a withdrawn link shows nothing, and Operations do not see it.
const link = (to: string) => { const m = /\/sign\/[0-9a-f]{64}/.exec(sql(`select html from app.notification_outbox where to_address = '${to}' and code = 'document_to_sign' order by created_at desc limit 1`)); if (!m) throw new Error('no document_to_sign email'); return m[0]; };
const drawn = (page: Page) => expect(page.locator('[data-page] canvas').nth(1)).toBeVisible();
const fine = async (page: Page, what: string) => { await shape(page, what); await axe(page, what); };

test('a PDF is sent, signed by two people and downloaded', async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const who = unique('signer'), one = `${who}@example.test`, two = `b-${one}`, title = `Agreement ${who}`;
  sql(`insert into app.advertiser (business_name, contact_name, email) values ('Shop ${who}', 'Sam Sample', '${one}')`);
  await staffSignIn(page, 'sales');
  await page.goto('/staff/documents');
  await page.getByLabel(/^PDF, up to/).setInputFiles({ name: 'agreement.pdf', mimeType: 'application/pdf', buffer: await agreementPdfFile() });
  await page.getByLabel(/^Title/).fill(title);
  await page.getByLabel(/^Find an advertiser/).fill(who);
  await page.getByTestId('people').getByRole('button').first().click();
  await expect(page.getByLabel('Email').first()).toHaveValue(one);
  await page.getByRole('button', { name: 'Add another signer' }).click();
  await page.getByLabel('Full name').nth(1).fill('Gail Guest');
  await page.getByLabel('Email').nth(1).fill(two);
  await fine(page, 'a new document to sign');
  await page.screenshot({ path: info.outputPath('new.png'), fullPage: true });
  await page.getByRole('button', { name: 'Upload and find the places' }).click();
  await expect(page.getByText(/^Found 7 places/)).toBeVisible();
  await drawn(page);
  await page.getByRole('button', { name: 'Add signature' }).click();
  await page.getByLabel(/What we must do once it is signed/).fill('Set up the account');
  await fine(page, 'the places of a document');
  await page.screenshot({ path: info.outputPath('editor.png'), fullPage: true });
  await page.getByRole('button', { name: 'Send to be signed' }).click();
  await expect(page.getByTestId('doc-next')).toContainText('Waiting for signatures');
  const l1 = link(one), l2 = link(two); // the outbox forgets them once the emails are on their way
  const id = page.url().split('/').pop()!;

  // the first signer types, on their own phone or computer
  const phone = info.project.name.startsWith('phone'), ctx = await browser.newContext({ viewport: page.viewportSize()!, isMobile: phone, hasTouch: phone }), first = await ctx.newPage();
  expect(sql(`select count(*) from app.notification_outbox where code = 'document_to_sign' and html ~ 'Sign by' and html ~ '[A-Z][a-z]+ [0-9]+, 20[0-9][0-9]' and html !~ 'Invalid' and to_address = '${one}'`)).toBe('1');
  const res = await first.goto(l1);
  expect(res?.headers()['x-robots-tag']).toContain('noindex'); expect(res?.headers()['referrer-policy']).toBe('same-origin');
  await expect(first.getByRole('heading', { level: 1 })).toHaveText(title);
  await drawn(first);
  for (const f of await first.locator('#sg-fill ~ label input:not([type=checkbox])').all()) if (!(await f.inputValue())) await f.fill('12 Sample Street');
  await first.getByLabel(/^Your full name/).fill('Sam Sample');
  // a refresh loses nothing that was typed (0216 round, KeepTyped)
  await first.reload(); await drawn(first);
  await expect(first.getByLabel(/^Your full name/)).toHaveValue('Sam Sample');
  await expect(first.getByRole('checkbox').last()).not.toBeChecked();
  await first.getByRole('checkbox').last().check();
  await fine(first, 'the page of a signer');
  await first.screenshot({ path: info.outputPath('signer.png'), fullPage: true });
  await first.getByRole('button', { name: 'Sign and finish' }).click();
  await expect(first.getByTestId('sign-done')).toBeVisible();

  // the second one draws
  const second = await ctx.newPage();
  await second.goto(l2);
  await drawn(second);
  await second.getByLabel(/^Your full name/).fill('Gail Guest');
  await second.getByRole('button', { name: 'Draw my signature' }).click();
  const pad = second.getByTestId('sign-pad');
  await pad.scrollIntoViewIfNeeded();
  const b = (await pad.boundingBox())!;
  await second.mouse.move(b.x + 30, b.y + 40); await second.mouse.down();
  for (let i = 1; i < 12; i++) await second.mouse.move(b.x + 30 + i * 18, b.y + 40 + (i % 2) * 40);
  await second.mouse.up();
  await second.getByRole('checkbox').last().check();
  await second.getByRole('button', { name: 'Sign and finish' }).click();
  await expect(second.getByText('You signed this')).toBeVisible();

  // everyone gets the signed PDF, and Sales have their To do
  await expect(async () => { await second.reload(); await expect(second.getByRole('link', { name: 'Download the signed PDF' })).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 30_000 });
  const pdf = await second.request.get(l2.replace('/sign/', '/api/sign/'));
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
  await expect.poll(() => sql(`select count(*) from app.notification_outbox where (to_address in ('${one}', '${two}') and code = 'document_signed') or (code = 'staff_document_signed' and html like '%${id}%')`), { timeout: 20_000 }).toBe('3');
  await page.reload();
  const [ours] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download the signed PDF' }).click()]);
  await ours.saveAs(info.outputPath('signed.pdf'));
  await fine(page, 'a signed document');
  await page.screenshot({ path: info.outputPath('signed.png'), fullPage: true });
  expect(sql(`select role from app.todo where kind = 'sign_doc' and url = '/staff/documents/${id}'`)).toBe('sales');
  await page.goto('/staff/documents');
  await expect(page.getByRole('link', { name: title })).toBeVisible();
  await fine(page, 'the list of documents');
  await page.screenshot({ path: info.outputPath('list.png'), fullPage: true });

  // a new one from it, withdrawn: the link shows nothing
  await page.goto(`/staff/documents/${id}`);
  await page.getByRole('button', { name: 'Make a new one from it' }).click();
  await page.waitForURL((u) => u.pathname.startsWith('/staff/documents/') && !u.pathname.endsWith(id));
  await drawn(page);
  await page.getByRole('button', { name: 'Send to be signed' }).click();
  await expect(page.getByTestId('doc-next')).toContainText('Waiting for signatures');
  const gone = link(one);
  await page.getByText('Withdraw it', { exact: true }).click();
  await page.getByRole('button', { name: 'Withdraw', exact: true }).click();
  await expect(page.getByTestId('doc-next')).not.toContainText('Waiting for signatures');
  await first.goto(gone);
  await expect(first.getByRole('heading', { name: 'This link does not work' })).toBeVisible();
  await expect(first.getByText(title)).toHaveCount(0);
  await fine(first, 'a link that does not work');
  expect((await first.request.get(gone.replace('/sign/', '/api/sign/'))).status()).toBe(404);
  await ctx.close();

  const other = await browser.newContext({ viewport: page.viewportSize()! }), ops = await other.newPage();
  await staffSignIn(ops, 'operations');
  await ops.goto('/staff/documents');
  await expect(ops.getByRole('heading', { name: 'Documents to sign' }).first()).toBeVisible();
  await expect(ops.getByText(title)).toHaveCount(0);
  await other.close();
});

test('a scanned page packed as JPEG 2000 is drawn, not blank', async ({ page }) => {
  await staffSignIn(page, 'sales');
  await page.goto('/staff/documents');
  await page.getByLabel(/^PDF, up to/).setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: await scannedPdfFile() });
  await page.getByLabel(/^Title/).fill(unique('scan'));
  await page.getByLabel('Full name').fill('Sam Sample');
  await page.getByLabel('Email').fill('sam-scan@example.test');
  await page.getByRole('button', { name: 'Upload and find the places' }).click();
  const canvas = page.locator('[data-page] canvas').first();
  await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => [...el.getContext('2d')!.getImageData(el.width / 2, el.height / 2, 1, 1).data])).toEqual([0, 0, 200, 255]);
});
