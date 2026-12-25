import 'server-only';
import { cleanPicture } from './picture';
import { addressKey, checkUpload, RULES, storageKey } from '@almash/kit/security';
import { priceCents, type PrintJob } from '@/features/print/copy';
import { storage } from '@/integrations/storage';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/identity';
import { Refusal, rpc } from './db';

// The printer's private page (0095): one set of rules for the website and the native app. The link is the only key; the
// database keeps its hash, decides what the order allows, and never returns an advertiser's price or contact.
export const PRINT_TOKEN = /^[0-9a-f]{64}$/;
type Hdrs = { get(name: string): string | null };
export type PrintResult = { ok: true } | { ok: false; status: number; message: string };
const no = (status: number, message: string): PrintResult => ({ ok: false, status, message });

export const printJob = (token: string): Promise<PrintJob | null> => (PRINT_TOKEN.test(token) ? rpc<PrintJob | null>('print_job_view', { p_token: token }) : Promise.resolve(null));

/** One address may act 60 times and open 300 files an hour, whatever link it holds. */
export async function printAllowed(what: 'act' | 'file', headers: Hdrs): Promise<boolean> {
  const key = await addressKey(clientIp(headers), env.visitorSalt);
  return !!key && (await rpc<boolean>('rate_check', { p_key: `print_${what}:${key}`, p_max: what === 'act' ? 60 : 300, p_window: '1 hour' }).catch(() => false)) === true;
}

/** The printer's answer: a price and a date, a new date, printed, or shipped with tracking or a photo. */
export async function printJobAct(token: string, get: (k: string) => string, photo: File | null, headers: Hdrs): Promise<PrintResult> {
  if (!PRINT_TOKEN.test(token)) return no(404, 'This link does not work any more. Ask us for a new one.');
  if (!(await printAllowed('act', headers))) return no(429, 'Too many tries. Wait a little and try again.');
  const what = get('what');
  const p: Record<string, string> = { what, ready_on: get('ready_on').slice(0, 10), note: get('note').slice(0, 1000), tracking: get('tracking').slice(0, 200) };
  if (what === 'accept') { const c = priceCents(get('cost')); if (!c) return no(422, 'Enter your price before tax, for example 850.00.'); p.cost_cents = String(c); }
  let key: string | null = null;
  const store = what === 'shipped' && photo && photo.size > 0 ? await storage() : null;
  if (what === 'shipped' && photo && photo.size > 0) {
    // the link is checked before a byte is stored
    if ((await printJob(token))?.status !== 'printed') return no(409, 'Mark it as printed first.');
    if (photo.size > RULES.photo.maxBytes) return no(413, 'The photo is larger than 12 MB.');
    const bytes = new Uint8Array(await photo.arrayBuffer());
    const c = checkUpload(bytes, RULES.photo);
    if (!c.ok) return no(415, c.message);
    if (!store) return no(503, 'Photo upload is not available right now. Add the tracking number instead.');
    const clean = await cleanPicture(bytes, 2400);
    if (!clean) return no(415, 'That photo could not be read. Take it again.');
    key = storageKey('print', clean.ext);
    await store.put(key, clean.bytes, clean.ext === 'png' ? 'image/png' : 'image/jpeg');
    p.photo_key = key;
  }
  try { await rpc('print_job_act', { p_token: token, p }); return { ok: true }; }
  catch (e) {
    if (key && store) await store.delete(key).catch(() => undefined);
    return e instanceof Refusal ? no(422, e.message) : no(503, 'That did not save. Try again in a moment.');
  }
}

const none = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
/** A stored file as a download: never shown inline, never run by the browser. */
export async function storedDownload(f: { storage_key: string; content_type?: string; number: string } | null, name: string): Promise<Response> {
  const store = f ? await storage() : null;
  const got = f && store ? await store.get(f.storage_key) : null;
  if (!f || !got) return none();
  const ext = f.storage_key.slice(f.storage_key.lastIndexOf('.') + 1);
  return new Response(got.body as BodyInit, { headers: { 'content-type': f.content_type ?? (ext === 'png' ? 'image/png' : 'image/jpeg'), 'content-length': String(got.body.length), 'content-disposition': `attachment; filename="${name}.${ext}"`,
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
export async function printFile(token: string, id: string, headers: Hdrs): Promise<Response> {
  if (!PRINT_TOKEN.test(token) || !/^[0-9a-f-]{36}$/.test(id)) return none();
  if (!(await printAllowed('file', headers))) return new Response('Too many downloads. Wait a little and try again.', { status: 429, headers: { 'cache-control': 'no-store' } });
  const f = await rpc<{ storage_key: string; content_type: string; number: string } | null>('print_job_file', { p_token: token, p_id: id });
  return storedDownload(f, f?.number ?? 'file');
}
