import 'server-only';
import { createHash } from 'node:crypto';
import { checkUpload, RULES, storageKey } from '@almash/kit/security';
import { storage } from '@/integrations/storage';
import { imageSize, tooSmall } from '@/lib/image-size';
import { Refusal, rpc } from './db';

// Artwork files. Rules in one place (kit security upload): a size cap, the type read from the file's own bytes
// (PNG, JPEG or PDF: an SVG, a script or a renamed file is refused whatever its name says), and a storage key built
// by the server. The database decides who may add to which slot booking and records the file; the bytes go to the
// server's own storage and are only ever served through the permission-checked download route.

export type Who = { authId: string } | { staffId: string };
/** By the private request link: the token names the booking, so it needs no booking id (the hanger designer). */
export type Sender = Who | { token: string };
export interface Saved { ok: true; id: string; number: string }
export interface Refused { ok: false; status: number; message: string }

/** The name the file had on the person's device, when it was sent beside it (a file sent in the background has no name of its own). */
export const sentLabel = (form: FormData): string | undefined => { const v = form.get('label'); return typeof v === 'string' && v.trim() ? v : undefined; };

export async function saveArtwork(who: Sender, bookingId: string, file: File, maxMb: number, label?: string): Promise<Saved | Refused> {
  const cap = Math.min(Math.max(1, maxMb), 25) * 1024 * 1024;
  if ('token' in who ? !/^[0-9a-f]{64}$/.test(who.token) : !/^[0-9a-f-]{36}$/.test(bookingId)) return { ok: false, status: 400, message: 'That slot booking was not found.' };
  if (file.size === 0) return { ok: false, status: 400, message: 'The file is empty.' };
  if (file.size > cap) return { ok: false, status: 413, message: `The file is larger than ${Math.round(cap / 1024 / 1024)} MB.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkUpload(bytes, { kind: RULES.artwork.kind, maxBytes: cap });
  if (!check.ok) return { ok: false, status: 415, message: check.message === 'Upload a JPEG, PNG or PDF.' ? 'That file type is not accepted. Upload a PNG, a JPEG or a PDF.' : check.message };
  const small = tooSmall(imageSize(bytes), await rpc<number>('setting_int', { p_key: 'artwork_min_short_px', p_default: 1275 }), await rpc<number>('setting_int', { p_key: 'artwork_min_long_px', p_default: 3300 }));
  if (small) return { ok: false, status: 422, message: small };
  const store = await storage();
  if (!store) return { ok: false, status: 503, message: 'File upload is not available right now. Email the file to us instead.' };
  const key = storageKey('artwork', check.ext);
  const safeLabel = (label ?? file.name ?? '').replace(/[^\p{L}\p{N} ._-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  await store.put(key, bytes, check.contentType);
  try {
    const p = { booking_id: bookingId || undefined, storage_key: key, content_type: check.contentType, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), label: safeLabel };
    const out = 'authId' in who ? await rpc<{ id: string; number: string }>('artwork_add', { p, p_auth: who.authId })
      : 'token' in who ? await rpc<{ id: string; number: string }>('artwork_add', { p, p_token: who.token })
      : await rpc<{ id: string; number: string }>('door', { p_staff: who.staffId, p_aal: 'aal2', p_call: 'staff_do', p_name: 'artwork_add', p });
    // the same file again (a retry after a lost answer): the first copy stands
    if ('again' in out) await store.delete(key).catch(() => undefined);
    return { ok: true, id: out.id, number: out.number };
  } catch (e) {
    await store.delete(key).catch(() => undefined);   // the database said no: the bytes do not stay
    if (e instanceof Refusal) return { ok: false, status: 409, message: e.message };
    return { ok: false, status: 503, message: 'We could not save that just now. Try again in a moment.' };
  }
}

/** The file, when this person may open it. Served as a download: never shown inline, never run by the browser. */
export async function artworkResponse(who: Who, id: string): Promise<Response> {
  const none = new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  if (!/^[0-9a-f-]{36}$/.test(id)) return none;
  const f = await rpc<{ storage_key: string; content_type: string; number: string } | null>('artwork_file_for', 'authId' in who ? { p_id: id, p_auth: who.authId } : { p_id: id, p_staff: who.staffId });
  const store = f ? await storage() : null;
  const got = f && store ? await store.get(f.storage_key) : null;
  if (!f || !got) return none;
  const ext = f.storage_key.slice(f.storage_key.lastIndexOf('.') + 1);
  return new Response(got.body as BodyInit, { headers: {
    'content-type': f.content_type, 'content-length': String(got.body.length), 'content-disposition': `attachment; filename="${f.number}-artwork-${id.slice(0, 8)}.${ext}"`,
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
