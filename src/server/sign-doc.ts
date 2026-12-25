import 'server-only';
import { CONSENT_TEXT, appendCertificate, prepareContent, sha256Hex, type PdfJobHandler } from '@almash/kit/esign';
import { addressKey, checkUpload, storageKey } from '@almash/kit/security';
import { cannotPrint, cleanText, MAX_MB, MAX_PAGES, notPrintable, readFields, type DocView, type Field, type SignPage } from '@/features/documents/model';
import { openUpload, PdfRefusal, sentPdf, signedPages } from '@/features/documents/stamp';
import { storage } from '@/integrations/storage';
import { calendarDay } from '@/lib/clock';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/identity';
import { ADDRESS_SOON } from '@/lib/site-types';
import { Refusal, rpc } from './db';
import { sendMail } from './mail';
import { cleanPicture } from './picture';
import { storedDownload } from './print-job';
import { door, type DoorStaff } from './staff';

// Documents to sign (0111). The database keeps the rules, the hashes and the states; the kit's e-signature engine keeps the
// evidence chain; this file moves the PDFs. The signer's link is the only key to their page and is stored as a hash.
export const SIGN_TOKEN = /^[0-9a-f]{64}$/;
export type Answer<T = object> = ({ ok: true } & T) | { ok: false; status: number; message: string };
const no = (status: number, message: string) => ({ ok: false as const, status, message });
const AWAY = 'File storage is not available right now. Try again in a few minutes.', FAILED = 'That did not save. Try again in a moment.';
/** A clear no: nothing was saved, so the stored file may go. After a lost connection it stays, because the save may stand. */
const refused = (e: unknown) => e instanceof Refusal || e instanceof PdfRefusal;
const said = (e: unknown) => (refused(e) ? no(422, (e as Error).message) : (console.error(`sign-doc failed: ${(e as Error).name}`), no(503, FAILED)));
const PARTY = ['title', 'party_kind', 'party_id', 'signer_name', 'signer_email', 'after_note'] as const;

// ---- staff
export async function uploadDoc(staff: DoorStaff, form: FormData): Promise<Answer<{ id: string }>> {
  const file = form.get('file');
  if (!(file instanceof File) || !file.size) return no(400, 'Pick a PDF to upload.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const c = checkUpload(bytes, { kind: 'pdf', maxBytes: MAX_MB * 1024 * 1024 });
  if (!c.ok) return no(415, bytes.length > MAX_MB * 1024 * 1024 ? `The file is larger than ${MAX_MB} MB.` : 'That file is not a PDF. Save it as a PDF and upload that one.');
  const store = await storage();
  if (!store) return no(503, AWAY);
  let key = '';
  try {
    const { pages } = await openUpload(bytes);
    if (pages > MAX_PAGES) return no(422, `A document takes up to ${MAX_PAGES} pages. This one has ${pages}.`);
    const p: Record<string, unknown> = Object.fromEntries(PARTY.map((k) => [k, String(form.get(k) ?? '').slice(0, 300)]));
    key = storageKey('sign', 'pdf');
    await store.put(key, bytes, 'application/pdf');
    const r = await door<{ id: string }>(staff, 'staff_do', 'sign_doc_new', { ...p, file_key: key, file_sha256: await sha256Hex(bytes), bytes: bytes.length, pages });
    return { ok: true, id: r.id };
  } catch (e) {
    if (key && refused(e)) await store.delete(key).catch(() => undefined);
    return said(e);
  }
}

/** Saves the details, the places, or both. */
export async function saveDoc(staff: DoorStaff, id: string, body: Record<string, unknown>): Promise<Answer<{ updated_at: string }>> {
  const p: Record<string, unknown> = { id };
  if ('signer_name' in body) for (const k of PARTY) p[k] = cleanText(body[k], 300);
  if ('fields' in body) {
    const f = readFields(body.fields);
    if (!f) return no(400, 'The places on the page could not be read. Reload the page and try again.');
    p.fields = f;
  }
  try { return { ok: true, updated_at: (await door<{ updated_at: string }>(staff, 'staff_do', 'sign_doc_save', p)).updated_at }; } catch (e) { return said(e); }
}

const words = (d: DocView): string[] => [d.signer_name, ...d.fields.filter((f) => f.who === 'us' && f.value).map((f) => f.value!)];
/** Prints our values on the PDF, stores that copy, opens the sign request on its SHA-256 and emails the link. */
export async function sendDoc(staff: DoorStaff, id: string, updatedAt: unknown): Promise<Answer<{ mailed: boolean }>> {
  const store = await storage();
  if (!store) return no(503, AWAY);
  let key = '';
  try {
    const [d, f] = await Promise.all([door<DocView>(staff, 'staff_read', 'sign_doc', { id }), door<{ number: string; file_key: string; file_sha256: string }>(staff, 'staff_read', 'sign_doc_files', { id })]);
    if (d.state !== 'draft') return no(409, 'This document is sent already.');
    for (const w of words(d)) { const letter = notPrintable(w); if (letter) return no(422, cannotPrint(letter)); }
    const got = await store.get(f.file_key);
    if (!got || (await sha256Hex(got.body)) !== f.file_sha256) return no(409, 'The uploaded PDF could not be read from storage. Upload it again.');
    const now = new Date(), pdf = await sentPdf(got.body, d.fields, now), sha = await sha256Hex(pdf);
    // the name, the date and the signature must fit their places before anyone is asked to sign
    await signedPages(pdf, d.fields, { name: d.signer_name, signedName: d.signer_name, date: calendarDay(now.toISOString()), answers: {}, at: now, title: d.title });
    const a = await rpc<{ title: string; version: number; body: string } | null>('agreement_current', { p_kind: 'document_to_sign' });
    if (!a) return no(503, FAILED);
    const { contentSha256 } = await prepareContent(a, { title: d.title, number: d.number, file_sha256: sha });
    key = storageKey('sign', 'pdf');
    await store.put(key, pdf, 'application/pdf');
    const r = await door<{ mail: unknown }>(staff, 'staff_do', 'sign_doc_send', { id, updated_at: String(updatedAt ?? ''), sent_key: key, sent_sha256: sha, content_sha256: contentSha256 });
    return { ok: true, mailed: await sendMail(r.mail) };
  } catch (e) {
    if (key && refused(e)) await store.delete(key).catch(() => undefined);
    return said(e);
  }
}

/** A fresh private link to give to the signer another way. */
export async function docLink(staff: DoorStaff, id: string, own: string | null): Promise<Answer<{ url: string }>> {
  if (!own) return no(409, ADDRESS_SOON);
  try { return { ok: true, url: `${own}/sign/${(await door<{ token: string }>(staff, 'staff_do', 'sign_doc_act', { id, what: 'link' })).token}` }; } catch (e) { return said(e); }
}
export async function staffDocFile(staff: DoorStaff | null, id: string): Promise<Response> {
  const f = staff && /^[0-9a-f-]{36}$/.test(id) ? await door<{ storage_key: string; number: string } | null>(staff, 'staff_read', 'sign_doc_files', { id }).catch(() => null) : null;
  return storedDownload(f && { ...f, content_type: 'application/pdf' }, f?.number ?? 'document');
}

/** An account was deleted before the document was signed: its PDFs go too. */
export async function clearSignFiles(): Promise<number> {
  const due = await rpc<Array<{ id: string; keys: string[] }>>('sign_doc_files_due');
  const store = due.length ? await storage() : null;
  if (!store) return 0;
  const gone: string[] = [];
  for (const d of due) try { for (const k of d.keys) await store.delete(k); gone.push(d.id); } catch { /* the next hour tries again */ }
  if (gone.length) await rpc('sign_doc_files_gone', { p_ids: gone });
  return gone.length;
}

// ---- the signer
type Hdrs = { get(name: string): string | null };
const LIMIT = { view: 200, file: 200, act: 30 } as const;
/** One address may open 200 pages and files and send 30 answers an hour, whatever link it holds. */
export async function signAllowed(what: keyof typeof LIMIT, headers: Hdrs): Promise<boolean> {
  const key = await addressKey(clientIp(headers), env.visitorSalt);
  return !!key && (await rpc<boolean>('rate_check', { p_key: `sign_${what}:${key}`, p_max: LIMIT[what], p_window: '1 hour' }).catch(() => false)) === true;
}
export const signDoc = (token: string): Promise<SignPage | null> => (SIGN_TOKEN.test(token) ? rpc<SignPage | null>('sign_doc_page', { p_token: token }) : Promise.resolve(null));

export async function signDocFile(token: string, headers: Hdrs): Promise<Response> {
  if (!SIGN_TOKEN.test(token)) return storedDownload(null, 'document');
  if (!(await signAllowed('file', headers))) return new Response('Too many downloads. Wait a little and try again.', { status: 429, headers: { 'cache-control': 'no-store' } });
  const f = await rpc<{ storage_key: string; number: string } | null>('sign_doc_file', { p_token: token });
  return storedDownload(f && { ...f, content_type: 'application/pdf' }, f?.number ?? 'document');
}

const GONE = 'This link does not work any more. Ask us for a new one.';
/** The signer's answers and signature. The PDF is made once before anything is saved, so nothing is signed that does not fit. */
export async function signDocSign(token: string, b: Record<string, unknown>, headers: Hdrs): Promise<Answer> {
  if (!SIGN_TOKEN.test(token)) return no(404, GONE);
  if (!(await signAllowed('act', headers))) return no(429, 'Too many tries. Wait a little and try again.');
  const store = await storage();
  if (!store) return no(503, AWAY);
  let key: string | null = null;
  try {
    const d = await signDoc(token);
    if (!d || d.status === 'expired') return no(404, GONE);
    if (d.status === 'signed') return { ok: true };
    const signedName = cleanText(b.signed_name, 120), given = (b.values && typeof b.values === 'object' ? b.values : {}) as Record<string, unknown>;
    const answers: Record<string, string> = {};
    for (const f of d.fields) { const v = f.kind === 'text' || f.kind === 'check' ? cleanText(given[f.id]) : ''; if (v) answers[f.id] = v; }
    for (const w of [signedName, ...Object.values(answers)]) { const letter = notPrintable(w); if (letter) return no(422, cannotPrint(letter)); }
    let drawn: Uint8Array | null = null;
    if (b.method === 'drawn') {
      const m = /^data:image\/png;base64,([A-Za-z0-9+/=]{100,})$/.exec(typeof b.drawing === 'string' ? b.drawing : '');
      const pic = m ? await cleanPicture(new Uint8Array(Buffer.from(m[1]!, 'base64')), 1200) : null;
      if (!pic || pic.ext !== 'png') return no(422, 'Draw your signature to continue.');
      drawn = pic.bytes;
    }
    const f = await rpc<{ storage_key: string } | null>('sign_doc_file', { p_token: token });
    const sent = f ? await store.get(f.storage_key) : null;
    if (!sent) return no(503, FAILED);
    const now = new Date();
    await signedPages(sent.body, d.fields, { name: d.signer_name, signedName, date: calendarDay(now.toISOString()), drawn, answers, at: now, title: d.title });
    if (drawn) { key = storageKey('sign', 'png'); await store.put(key, drawn, 'image/png'); }
    const ip = clientIp(headers);
    const r = await rpc<{ repeat?: boolean }>('sign_doc_sign', { p_token: token, p: { method: b.method, signed_name: signedName, drawn_key: key, consent: b.consent === true, consent_text: CONSENT_TEXT, content_sha256: b.content_sha256, values: answers, ip: ip === 'unknown' ? null : ip, user_agent: headers.get('user-agent')?.slice(0, 300) ?? null } });
    if (r.repeat && key) await store.delete(key).catch(() => undefined);
    return { ok: true };
  } catch (e) {
    if (key && refused(e)) await store.delete(key).catch(() => undefined);
    return said(e);
  }
}

// ---- the signed copy
interface Job { id: string; number: string; title: string; sent_key: string; sent_sha256: string; fields: Field[]; answers: Record<string, string> }
interface Facts { status: string; signer_name: string; signer_email: string | null; content_sha256: string; opened_at: string | null; signature: { signed_at: string; method: string; signed_name: string; consent_text: string; ip: string | null; user_agent: string | null; evidence_sha256: string; drawn_key?: string | null } | null }
const utc = (iso: string) => `${new Date(iso).toISOString().replace('T', ' ').slice(0, 19)} UTC`;
/** The `signed_copy` job: a document to sign gets its own PDF filled, signed and with the kit's certificate, and both sides are
 *  told; every other agreement stays with the kit's handler. A retry makes the same bytes under the same key. */
export const signedDocHandler = (kit: PdfJobHandler): PdfJobHandler => async (job) => {
  const d = await rpc<Job | null>('sign_doc_job', { p_request: job.ref });
  if (!d) return kit(job);
  const store = await storage(), c = await rpc<Facts | null>('sign_certificate', { p_request: job.ref }), s = c?.signature;
  if (!store || !c || !s) throw new Error('This document has not been signed.');
  const [sent, drawn] = await Promise.all([store.get(d.sent_key), s.drawn_key ? store.get(s.drawn_key) : null]);
  if (!sent || (await sha256Hex(sent.body)) !== d.sent_sha256) throw new Error('The stored PDF is not the one that was sent.');
  if (s.drawn_key && !drawn) throw new Error('The drawn signature was not found.');
  const at = new Date(s.signed_at);
  const pages = await signedPages(sent.body, d.fields, { name: c.signer_name, signedName: s.signed_name, date: calendarDay(s.signed_at), drawn: drawn?.body, answers: d.answers, at, title: d.title });
  const pdf = await appendCertificate(pages, { document: `${d.number}, ${d.title}. SHA-256 of the file as sent: ${d.sent_sha256}`, contentSha256: c.content_sha256, at,
    signers: [{ name: c.signer_name, email: c.signer_email, method: s.method, signedAt: utc(s.signed_at), ip: s.ip, userAgent: s.user_agent, consentText: s.consent_text, openedAt: c.opened_at ? utc(c.opened_at) : null, evidenceSha256: s.evidence_sha256 }] });
  const sha256 = await sha256Hex(pdf), key = `documents/signed/${job.ref}/${sha256.slice(0, 16)}.pdf`;
  if (!(await store.get(key))) await store.put(key, pdf, 'application/pdf');
  const id = await rpc<string>('document_add', { p: { kind: 'signed_document_to_sign', subject: `${d.number}, ${d.title}`, storage_key: key, sha256, bytes: pdf.length, content_type: 'application/pdf', filename: `${d.number}-signed.pdf`, sign_request_id: job.ref } });
  const { mail } = await rpc<{ mail: unknown }>('sign_doc_filed', { p_request: job.ref });
  await sendMail(mail);
  return id;
};
