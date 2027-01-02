// 0191 to 0193 (almash REQ-150): the documents of a distributor, the outreach, and the words both the site and the app show.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildEmail } from '@/emails/catalogue';
import { distributorView } from '@/features/mobile/partner-views';
import { documentState } from '@/features/partner/copy';
import { messageLine, nextStates, sendingLine, type Outreach, type Prospect } from '@/features/staff/outreach';

const rpc = vi.fn(), put = vi.fn(async () => undefined), del = vi.fn(async () => undefined);
vi.mock('@/server/db', () => ({ rpc, Refusal: class extends Error {} }));
vi.mock('@/integrations/storage', () => ({ storage: async () => ({ put, delete: del, get: async () => ({ body: Buffer.from('%PDF-1.4') }) }) }));
let site: Record<string, unknown>;
vi.mock('@/server/site', () => ({ siteData: async () => site }));
const { takeDocument, myDocumentFile } = await import('@/server/distributor-documents');
const { sendOutreach } = await import('@/server/recruit');
const { mailVars } = await import('@/server/mail');
const say = (id: string) => id;
const T = 'a'.repeat(64), ID = '00000000-0000-4000-8000-000000000001', PDF = '%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n';
const post = (body: string, type = 'application/pdf') => { const f = new FormData(); f.set('file', new File([body], 'x.pdf', { type })); const r = new Request('http://x/', { method: 'POST', body: f }); r.headers.set('content-length', String(body.length + 300)); return r; };
const q = new URLSearchParams({ kind: ID, ends_on: '2028-01-20' });

describe('a document from a distributor', () => {
  let answers: Record<string, unknown>;
  beforeEach(() => { answers = { rate_check: true, distributor_doc_ask: 'ok', distributor_doc_add: { state: 'ok' } }; rpc.mockReset(); rpc.mockImplementation(async (n: string) => answers[n]); put.mockClear(); del.mockClear(); });
  it('is kept under a key made here, with the type the bytes show', async () => {
    expect(await takeDocument(T, q, post(PDF, 'image/png'))).toEqual({ ok: true });
    const p = (rpc.mock.calls.find((c) => c[0] === 'distributor_doc_add')![1] as { p: Record<string, unknown> }).p;
    expect(p).toMatchObject({ kind: ID, ends_on: '2028-01-20', content_type: 'application/pdf' });
    expect(p.storage_key).toMatch(/^distributor-documents\/.+\.pdf$/); expect(put).toHaveBeenCalledTimes(1);
  });
  it('a refusal comes before a byte is read, in plain words', async () => {
    for (const [state, status] of [['gone', 404], ['end', 422], ['ended', 422], ['many', 429]] as const) {
      answers.distributor_doc_ask = state;
      const r = post(PDF), out = await takeDocument(T, q, r);
      expect(out).toMatchObject({ ok: false, status }); expect(r.bodyUsed).toBe(false);
    }
    answers.rate_check = false; expect(await takeDocument(T, q, post(PDF))).toMatchObject({ status: 429 });
    expect(await takeDocument('short', q, post(PDF))).toMatchObject({ status: 404 }); expect(put).not.toHaveBeenCalled();
  });
  it('no other file type, and nothing stays behind when the database says no', async () => {
    expect(await takeDocument(T, q, post('<html>hello</html>'))).toMatchObject({ status: 415 });
    answers.distributor_doc_add = { state: 'same' };
    expect(await takeDocument(T, q, post(PDF))).toMatchObject({ status: 409 }); expect(del).toHaveBeenCalledTimes(1);
  });
  it('the file is a download nobody keeps, and nothing without a yes', async () => {
    answers.distributor_doc_file = { storage_key: 'distributor-documents/x.pdf', content_type: 'application/pdf' };
    const ok = await myDocumentFile(T, ID);
    expect([ok.status, ok.headers.get('content-disposition'), ok.headers.get('cache-control')]).toEqual([200, 'attachment; filename="document.pdf"', 'private, no-store']);
    answers.distributor_doc_file = null; expect((await myDocumentFile(T, ID)).status).toBe(404);
  });
  it('says where it stands, and the app shows the same words', () => {
    const d = { status: 'approved', ends_on: '2028-01-20', ended: false, reason: null };
    expect(documentState(d, say)).toBe('Approved, good until 2028-01-20'); expect(documentState({ ...d, ended: true }, say)).toBe('Ended on 2028-01-20. Send the new one.');
    expect(documentState({ ...d, status: 'returned', reason: 'Too dark.' }, say)).toBe('Send it again: Too dark.');
    const v = distributorView({ name: 'Sam', rate_per_1000_cents: 1, waiting_cents: 0, owed_cents: 0, paid_cents: 0, drops: [], payouts: [], documents: { kinds: [], docs: [{ id: ID, kind: 'Insurance', needs_end: true, created_at: '', pdf: true, ...d, status: 'waiting' }] } }, null);
    expect(v.documents!.docs).toEqual([{ id: ID, title: 'Insurance', state: 'We are checking it', again: false, pdf: true }]);
  });
  it('the emails lead to the documents on their page', () => {
    expect(mailVars({ code: 'distributor_document_returned', vars: { token: T } }, 'https://example.test').url).toBe(`https://example.test/my-statement/${T}#documents`);
  });
});

describe('the outreach', () => {
  const P = { id: '1', kind: 'person', name: 'Sam', email: 'sam@example.test', phone: null, status: 'to_contact', approved_at: null, sent_at: null, followed_at: null, stopped: false } as unknown as Prospect;
  const D = { on: false, daily: 10, follow_days: 7, sent_today: 0, ready: true, rows: [] } as Outreach;
  it('says what happens with a message', () => {
    expect(messageLine(P, D, say)).toContain('waits for an Admin'); expect(messageLine({ ...P, approved_at: 'x', approved_by: 'Ade' }, D, say)).toBe('Approved by Ade. It waits until an Admin switches sending on.');
    expect(messageLine({ ...P, status: 'contacted', sent_at: 'Monday' }, D, say)).toContain('One short reminder goes after 7 days'); expect(messageLine({ ...P, stopped: true }, D, say)).toContain('no email goes');
    expect(messageLine({ ...P, status: 'replied', sent_at: 'Jan 2, 9:00 a.m.' }, D, say)).toBe('We wrote Jan 2, 9:00 a.m.');
    expect(messageLine({ ...P, email: null }, D, say)).toContain('call them'); expect(sendingLine(D)).toContain('Sending is off'); expect(sendingLine({ ...D, on: true, ready: false })).toContain('mailing address'); expect(sendingLine({ ...D, on: true })).toContain('0 of 10');
  });
  it('do not contact is the end', () => { expect(nextStates({ status: 'do_not_contact' })).toEqual([]); expect(nextStates({ status: 'contacted' })).toEqual(['replied', 'joined', 'not_interested', 'do_not_contact']); });
  it('the app keeps the same words', () => { expect(readFileSync('apps/adrunners-native/src/screens/staff/ops/outreach.ts', 'utf8')).toBe(readFileSync('src/features/staff/outreach.ts', 'utf8')); });
  it('the email holds the approved words, our address and the way out; the reminder says it is the only one', () => {
    const s = { origin: 'https://example.test', supportEmail: 'help@example.test', mailAddress: 'Our address', unsubscribeUrl: 'https://example.test/unsubscribe?e=1' };
    const one = buildEmail('recruit_outreach', { subject: 'Hello', message: 'First part.\n\nSecond part.', kind: 'person', step: '1', url: 'https://example.test/deliver' }, s);
    for (const x of ['First part.', 'Second part.', 'Our address', 'unsubscribe?e=1', 'published for business contact']) expect(one.html).toContain(x);
    expect(one.category).toBe('marketing'); expect(buildEmail('recruit_outreach', { subject: 'Hello', message: 'x', step: '2', url: 'https://example.test/' }, s).text).toContain('our only reminder');
  });
  it('asks for nobody while our web address or mailing address is missing', async () => {
    rpc.mockReset(); site = { settings: {} };
    expect(await sendOutreach()).toEqual({ queued: 0, hold: true }); expect(rpc).not.toHaveBeenCalled();
  });
  it('queues each one with the one-click address, and counts only what the database took', async () => {
    site = { settings: { own_address: 'https://example.test', mail_address: 'Our address', site_origin: 'https://example.test' } };
    rpc.mockReset(); rpc.mockImplementation(async (n: string, a?: { p_id: string }) => n === 'recruit_next' ? [{ id: '1', kind: 'partner', name: 'Sam', email: 'sam@example.test', step: 1, subject: 'Hello', body: 'A message.' }, { id: '2', kind: 'person', name: 'Bo', email: 'bo@example.test', step: 2, subject: 'Hello', body: 'A message.' }] : a!.p_id === '1');
    expect(await sendOutreach()).toEqual({ queued: 1 });
    const [one, two] = rpc.mock.calls.filter((c) => c[0] === 'recruit_queue').map((c) => c[1] as Record<string, string>);
    expect(one!.p_unsubscribe).toMatch(/^https:\/\/example\.test\/api\/unsubscribe\?e=.+&s=.+/); expect(one!.p_html).toContain('https://example.test/partners'); expect(one!.p_html).toContain('/unsubscribe?e=');
    expect(two!.p_subject).toBe('A short reminder: Hello'); expect(two!.p_html).toContain('https://example.test/deliver');
  });
});
