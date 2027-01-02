import 'server-only';
import { createHash } from 'node:crypto';
import { checkUpload, RULES, storageKey } from '@almash/kit/security';
import { storage } from '@/integrations/storage';
import { LINK_TOKEN, ROUTE_ID } from '@/features/routes/model';
import { rpc } from './db';
import { storedDownload } from './print-job';
import { linkMay, redraw } from './routes';
import type { DoorStaff } from './staff';

// The documents of a distributor (0198), for the site and the app. The link, the kind and the date are checked in the database
// before a byte is read, the type comes from the bytes, a picture is drawn again, the key is made here, and every file is
// served only after the database said yes and wrote who opened it.
type Out = { ok: true } | { ok: false; status: number; message: string };
const RETRY = 'We could not save that just now. Try again in a moment.';
const SAY: Record<string, { status: number; message: string }> = {
  gone: { status: 404, message: 'This link has expired. Ask us for a new link.' }, kind: { status: 422, message: 'Choose which document it is.' },
  end: { status: 422, message: 'Add the day it ends, as the document says.' }, ended: { status: 422, message: 'This document has ended. Send us the new one.' },
  many: { status: 429, message: 'That is a lot of documents for one day. Send the rest tomorrow.' }, same: { status: 409, message: 'We have this file already. Nothing more to do.' }
};
const say = (state: string): Out => ({ ok: false, ...(SAY[state] ?? SAY.gone!) });
const MAX = RULES.document.maxBytes, BIG: Out = { ok: false, status: 413, message: 'The file is larger than 15 MB.' }, BAD: Out = { ok: false, status: 400, message: 'The file could not be read. Try again.' };

/** One document from a private link. The kind and the end date are in the address, so they are checked before the body is read. */
export async function takeDocument(token: string, q: URLSearchParams, req: Request): Promise<Out> {
  const p = { kind: q.get('kind') ?? '', ends_on: q.get('ends_on') ?? '' };
  if (!LINK_TOKEN.test(token)) return say('gone');
  if (!(await linkMay('distributor-doc', token, 30, '1 hour'))) return { ok: false, status: 429, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  const ask = await rpc<string>('distributor_doc_ask', { p_token: token, p });
  if (ask !== 'ok') return say(ask);
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (!declared || declared > MAX + 64 * 1024) return BIG;
  if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return BAD;
  const form = await req.formData().catch(() => null), file = form?.get('file');
  if (!(file instanceof File) || file.size === 0) return { ok: false, status: 400, message: 'Pick the file of your document.' };
  if (file.size > MAX) return BIG;
  let bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
  const c = checkUpload(bytes, RULES.document);
  if (!c.ok) return { ok: false, status: 415, message: 'That file type is not accepted. Send a PDF, a PNG or a JPEG.' };
  const pdf = c.ext === 'pdf', sha256 = createHash('sha256').update(bytes).digest('hex');
  if (!pdf) {
    const pic = await redraw(bytes);
    if (!pic) return { ok: false, status: 415, message: 'The picture could not be read. Take it again.' };
    bytes = pic.big;
  }
  const store = await storage();
  if (!store) return { ok: false, status: 503, message: RETRY };
  const key = storageKey('distributor-documents', pdf ? 'pdf' : 'jpg'), type = pdf ? 'application/pdf' : 'image/jpeg';
  const drop = () => store.delete(key).catch(() => undefined);
  try {
    await store.put(key, bytes, type);
    const { state } = await rpc<{ state: string }>('distributor_doc_add', { p_token: token, p: { ...p, storage_key: key, content_type: type, bytes: bytes.length, sha256 } });
    if (state === 'ok') return { ok: true };
    await drop();
    return say(state);
  } catch { await drop(); return { ok: false, status: 503, message: RETRY }; }
}

type Stored = { storage_key: string; content_type: string } | null;
const open = async (args: Record<string, string> | null): Promise<Response> => {
  const f = args ? await rpc<Stored>('distributor_doc_file', args) : null;
  return storedDownload(f && { ...f, number: 'document' }, 'document');
};
/** A distributor opens their own document. */
export const myDocumentFile = (token: string, id: string): Promise<Response> => open(LINK_TOKEN.test(token) && ROUTE_ID.test(id) ? { p_id: id, p_token: token } : null);
/** Operations or an Admin open one: the database decides and writes it down. */
export const staffDocumentFile = (staff: DoorStaff, id: string): Promise<Response> => open(ROUTE_ID.test(id) ? { p_id: id, p_staff: staff.id } : null);
