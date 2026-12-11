import 'server-only';
import { checkUpload, RULES, storageKey } from '@almash/kit/security';
import { storage } from '@/integrations/storage';
import { Refusal, rpc } from './db';
import { siteDataChanged } from './site';
import { door, type DoorStaff } from './staff';

// Area coverage maps (ported from the earlier zone maps branch). An Admin uploads one PNG, JPEG or PDF per area; the
// type is read from the bytes, the key is built here, the database (door, Admin only) records it, and the bytes it
// replaced leave storage. The public route serves the map of an active area only.

const MAX = 15 * 1024 * 1024;
export type MapResult = { ok: true } | { ok: false; status: number; message: string };

export async function saveAreaMap(staff: DoorStaff, areaId: string, file: File, label: string): Promise<MapResult> {
  if (!/^[0-9a-f-]{36}$/.test(areaId)) return { ok: false, status: 400, message: 'That area was not found.' };
  if (file.size === 0) return { ok: false, status: 400, message: 'The file is empty.' };
  if (file.size > MAX) return { ok: false, status: 413, message: 'The file is larger than 15 MB.' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkUpload(bytes, { kind: RULES.document.kind, maxBytes: MAX });
  if (!check.ok) return { ok: false, status: 415, message: 'That file type is not accepted. Upload a PNG, a JPEG or a PDF.' };
  const store = await storage();
  if (!store) return { ok: false, status: 503, message: 'File upload is not available right now.' };
  const key = storageKey('area-maps', check.ext);
  await store.put(key, bytes, check.contentType);
  try {
    const out = await door<{ replaced: string | null }>(staff, 'admin_do', 'area_map_set', {
      id: areaId, storage_key: key, content_type: check.contentType, bytes: bytes.length,
      label: label.replace(/[^\p{L}\p{N} ,.()-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) });
    siteDataChanged();
    if (out.replaced) await store.delete(out.replaced).catch(() => undefined);
    return { ok: true };
  } catch (e) {
    await store.delete(key).catch(() => undefined);
    if (e instanceof Refusal) return { ok: false, status: 409, message: e.message };
    return { ok: false, status: 503, message: 'We could not save that just now. Try again in a moment.' };
  }
}

export async function clearAreaMap(staff: DoorStaff, areaId: string): Promise<void> {
  const out = await door<{ replaced: string | null }>(staff, 'admin_do', 'area_map_clear', { id: areaId });
  siteDataChanged();
  const store = out.replaced ? await storage() : null;
  if (store && out.replaced) await store.delete(out.replaced).catch(() => undefined);
}

/** The map of an active area. An image is shown inline; a PDF opens in its own tab. Nothing in it can run. */
export async function areaMapResponse(slug: string): Promise<Response> {
  const none = new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  if (!/^[a-z][a-z0-9-]{1,59}$/.test(slug)) return none;
  const m = await rpc<{ storage_key: string; content_type: string } | null>('area_map_for', { p_slug: slug }).catch(() => null);
  const store = m ? await storage() : null;
  const got = m && store ? await store.get(m.storage_key) : null;
  if (!m || !got) return none;
  const ext = m.storage_key.slice(m.storage_key.lastIndexOf('.') + 1);
  return new Response(got.body as BodyInit, { headers: {
    'content-type': m.content_type, 'content-length': String(got.body.length), 'content-disposition': `inline; filename="adrunners-${slug}-coverage-map.${ext}"`,
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox",
    'cache-control': 'public, max-age=300, stale-while-revalidate=86400' } });
}
