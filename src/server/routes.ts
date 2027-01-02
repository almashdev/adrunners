import 'server-only';
import { createHash } from 'node:crypto';
import { checkUpload, RULES, storageKey } from '@almash/kit/security';
import { storage } from '@/integrations/storage';
import { LINK_TOKEN, readPlace, readStep, ROUTE_ID, type DeliveryProofData, type MyRoutes } from '@/features/routes/model';
import { calendarDay } from '@/lib/clock';
import { Refusal, rpc } from './db';
import { sendMail } from './mail';
import { door, type DoorStaff } from './staff';

// Routes (0086): everything a private link or a staff member does with a route's files. The rules, in order: the link and
// the route are checked in the database before a byte is read, uploads are limited for each link, the type comes from the
// bytes, the picture is drawn again (so no place, time or phone name stays inside the file), the key is made here, and every
// file is served through a route that asks the database first. Used by the site and by the native app's API.

type Out = { ok: true } | { ok: false; status: number; message: string };
const RETRY = 'We could not save that just now. Try again in a moment.';
export const linkKey = (token: string): string => createHash('sha256').update(token).digest('hex').slice(0, 32);
export const small = (key: string): string => key.replace(/\.jpg$/, '-s.jpg');
const SAY: Record<string, { status: number; message: string }> = {
  gone: { status: 404, message: 'This route is no longer yours.' }, closed: { status: 409, message: 'This route is not open for photos.' },
  full: { status: 409, message: 'This route has all the photos it can hold.' }, early: { status: 409, message: 'This photo was taken before you started the route.' }, same: { status: 409, message: 'This photo is already on the route. Take a new one.' }
};

/** Counts one use for this link. Fails closed: no answer is a no. */
export const linkMay = async (what: string, token: string, max: number, window: string): Promise<boolean> =>
  (await rpc<boolean>('rate_check', { p_key: `${what}:${linkKey(token)}`, p_max: max, p_window: window }).catch(() => false)) === true;

/** The picture drawn again: turned the right way up, at most 1600 px, JPEG, with nothing of the original file kept. */
export async function redraw(bytes: Uint8Array): Promise<{ big: Uint8Array; tiny: Uint8Array } | null> {
  try {
    const { default: sharp } = await import('sharp');
    const open = () => sharp(bytes, { limitInputPixels: 50_000_000, sequentialRead: true, failOn: 'error' }).timeout({ seconds: 20 }).rotate();
    const big = await open().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 78 }).toBuffer();
    const tiny = await sharp(big).resize(320, 320, { fit: 'cover' }).jpeg({ quality: 70 }).toBuffer();
    return { big: new Uint8Array(big), tiny: new Uint8Array(tiny) };
  } catch { return null; }
}

/** One photo from a private link, from the request itself: nothing is read before the link, the route and the limit are checked. */
export async function takeRoutePhoto(token: string, routeId: string, photoId: string, req: Request): Promise<Out> {
  if (!LINK_TOKEN.test(token) || !ROUTE_ID.test(routeId) || !ROUTE_ID.test(photoId)) return { ok: false, status: 404, message: 'This route is no longer yours.' };
  const ask = await rpc<string>('route_photo_ask', { p_token: token, p_route: routeId, p_id: photoId });
  if (ask === 'have') return { ok: true };
  if (ask !== 'ok') return { ok: false, ...(SAY[ask] ?? SAY.gone!) };
  const [mb, perHour] = await Promise.all([rpc<number>('setting_int', { p_key: 'route_photo_max_mb', p_default: 8 }), rpc<number>('setting_int', { p_key: 'route_photos_per_hour', p_default: 240 })]);
  const cap = Math.min(Math.max(1, Number(mb) || 8), 15) * 1024 * 1024;
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (!declared || declared > cap + 64 * 1024) return { ok: false, status: 413, message: `The photo is larger than ${Math.round(cap / 1024 / 1024)} MB.` };
  if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return { ok: false, status: 400, message: 'The photo could not be read. Try again.' };
  if (!(await linkMay('route-photo', token, Math.max(1, Number(perHour) || 240), '1 hour'))) return { ok: false, status: 429, message: 'That is a lot of photos in a short time. They will go in a few minutes.' };
  let form: FormData;
  try { form = await req.formData(); } catch { return { ok: false, status: 400, message: 'The photo could not be read. Try again.' }; }
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return { ok: false, status: 400, message: 'The photo is empty. Take it again.' };
  if (file.size > cap) return { ok: false, status: 413, message: `The photo is larger than ${Math.round(cap / 1024 / 1024)} MB.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkUpload(bytes, { kind: RULES.artwork.kind, maxBytes: cap });
  if (!check.ok || check.ext === 'pdf') return { ok: false, status: 415, message: 'That is not a photo. Use the camera.' };
  const pic = await redraw(bytes);
  if (!pic) return { ok: false, status: 415, message: 'The photo could not be read. Take it again.' };
  const store = await storage();
  if (!store) return { ok: false, status: 503, message: RETRY };
  const key = storageKey('routes', 'jpg');
  const drop = async () => { await Promise.all([store.delete(key), store.delete(small(key))].map((p) => p.catch(() => undefined))); };
  try {
    await store.put(key, pic.big, 'image/jpeg'); await store.put(small(key), pic.tiny, 'image/jpeg');
    const place = readPlace({ lat: form.get('lat'), lng: form.get('lng'), accuracy: form.get('accuracy') ?? undefined });
    const { state } = await rpc<{ state: string }>('route_photo_add', { p_token: token, p: { route: routeId, id: photoId, taken_at: String(form.get('taken_at') ?? '').slice(0, 40), ...place, ...(form.get('picked') === 'true' ? { picked: 'true' } : {}), storage_key: key, bytes: pic.big.length, sha256: createHash('sha256').update(pic.big).digest('hex') } });
    if (state === 'ok') return { ok: true };
    await drop();
    return state === 'have' ? { ok: true } : { ok: false, ...(SAY[state] ?? SAY.gone!) };
  } catch { await drop(); return { ok: false, status: 503, message: RETRY }; }
}

/** The distributor's page, or null when the link is not good. */
export const myRoutes = async (token: string): Promise<MyRoutes | null> => (LINK_TOKEN.test(token) ? rpc<MyRoutes | null>('distributor_routes', { p_token: token }) : null);

/** One step on the page (accept, decline, start, a problem, a photo taken off, finish), then the page as it is now. */
export async function routeStep(token: string, body: Record<string, unknown> | null): Promise<{ ok: true; page: MyRoutes | null } | { ok: false; status: number; message: string }> {
  const p = LINK_TOKEN.test(token) ? readStep(body) : null;
  if (!p) return { ok: false, status: 400, message: 'That did not send. Try again.' };
  if (!(await linkMay('route-do', token, 600, '1 hour'))) return { ok: false, status: 429, message: 'That is a lot in a short time. Wait a few minutes and try again.' };
  try {
    const out = await rpc<{ removed?: string | null; mail?: unknown }>('route_do', { p_token: token, p });
    await sendMail(out.mail);
    if (out.removed) { const s = await storage(); if (s) await Promise.all([s.delete(out.removed), s.delete(small(out.removed))].map((x) => x.catch(() => undefined))); }
    return { ok: true, page: await myRoutes(token) };
  } catch (e) { return e instanceof Refusal ? { ok: false, status: 422, message: e.message } : { ok: false, status: 503, message: RETRY }; }
}

interface Stored { storage_key: string; content_type: string }
/** A route file, shown in the page and never run: `little` is the small copy of a photo. */
async function serve(f: Stored | null, name: string, little: boolean): Promise<Response> {
  const none = new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const store = f ? await storage() : null;
  const got = f && store ? ((little ? await store.get(small(f.storage_key)) : null) ?? await store.get(f.storage_key)) : null;
  if (!f || !got) return none;
  return new Response(got.body as BodyInit, { headers: {
    'content-type': f.content_type, 'content-length': String(got.body.length), 'content-disposition': `inline; filename="${name}.${f.storage_key.slice(f.storage_key.lastIndexOf('.') + 1)}"`,
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'private, max-age=3600', 'x-robots-tag': 'noindex' } });
}
const what = (w: string): 'map' | 'photo' => (w === 'map' ? 'map' : 'photo');
const staffWhat = (w: string): 'map' | 'photo' | 'run' => (w === 'run' ? 'run' : what(w));
export const myRouteFile = async (token: string, w: string, id: string, little = false): Promise<Response> =>
  serve(LINK_TOKEN.test(token) && ROUTE_ID.test(id) ? await rpc<Stored | null>('route_my_file', { p_token: token, p_what: what(w), p_id: id }) : null, `route-${what(w)}`, little);
export const staffRouteFile = async (staff: DoorStaff, w: string, id: string, little = false): Promise<Response> =>
  serve(ROUTE_ID.test(id) ? await door<Stored | null>(staff, 'ops_read', 'route_file', { what: staffWhat(w), id }).catch(() => null) : null, w === 'run' ? 'delivery-photo' : `route-${what(w)}`, little);
export const deliveryPhoto = async (token: string, id: string, little = false): Promise<Response> =>
  serve(LINK_TOKEN.test(token) && ROUTE_ID.test(id) ? await rpc<Stored | null>('delivery_photo', { p_token: token, p_id: id }) : null, 'delivery-photo', little);

export const RUN_PHOTO_MAX = 15 * 1024 * 1024;
/** A delivery photo staff add to a run whose doors have no route (0134). Drawn again like a distributor's photo. */
export async function addRunPhoto(staff: DoorStaff, runId: string, file: File): Promise<{ ok: true; id: string } | { ok: false; status: number; message: string }> {
  if (!ROUTE_ID.test(runId)) return { ok: false, status: 400, message: 'That run was not found.' };
  if (file.size === 0) return { ok: false, status: 400, message: 'The photo is empty. Take it again.' };
  if (file.size > RUN_PHOTO_MAX) return { ok: false, status: 413, message: 'The photo is larger than 15 MB.' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkUpload(bytes, { kind: RULES.artwork.kind, maxBytes: RUN_PHOTO_MAX });
  if (!check.ok || check.ext === 'pdf') return { ok: false, status: 415, message: 'That is not a photo. Pick a picture.' };
  const pic = await redraw(bytes);
  if (!pic) return { ok: false, status: 415, message: 'The photo could not be read. Pick it again.' };
  const store = await storage();
  if (!store) return { ok: false, status: 503, message: RETRY };
  const key = storageKey('run-photos', 'jpg');
  const drop = () => Promise.all([store.delete(key), store.delete(small(key))].map((p) => p.catch(() => undefined)));
  try {
    await store.put(key, pic.big, 'image/jpeg'); await store.put(small(key), pic.tiny, 'image/jpeg');
    const { id } = await door<{ id: string }>(staff, 'ops_do', 'run_photo_add', { run_id: runId, storage_key: key, bytes: pic.big.length, sha256: createHash('sha256').update(bytes).digest('hex') });
    return { ok: true, id };
  } catch (e) { await drop(); return e instanceof Refusal ? { ok: false, status: 409, message: e.message } : { ok: false, status: 503, message: RETRY }; }
}
/** Takes a delivery photo off a run, and its file with it. */
export async function dropRunPhoto(staff: DoorStaff, id: string): Promise<Out> {
  if (!ROUTE_ID.test(id)) return { ok: false, status: 400, message: 'That photo was not found.' };
  try {
    const { removed } = await door<{ removed: string }>(staff, 'ops_do', 'run_photo_remove', { id });
    const store = await storage();
    if (store) await Promise.all([store.delete(removed), store.delete(small(removed))].map((p) => p.catch(() => undefined)));
    return { ok: true };
  } catch (e) { return e instanceof Refusal ? { ok: false, status: 409, message: e.message } : { ok: false, status: 503, message: RETRY }; }
}

/** A route's map from staff: a PNG, JPEG or PDF. A picture is drawn again; replaced bytes leave storage. */
export async function saveRouteMap(staff: DoorStaff, id: string, file: File | null): Promise<Out> {
  if (!ROUTE_ID.test(id)) return { ok: false, status: 400, message: 'That route was not found.' };
  const store = await storage();
  if (!store) return { ok: false, status: 503, message: 'File upload is not available right now.' };
  let key = '', type = '';
  if (file) {
    if (file.size === 0) return { ok: false, status: 400, message: 'The file is empty.' };
    if (file.size > MAP_MAX) return { ok: false, status: 413, message: 'The file is larger than 15 MB.' };
    let bytes = new Uint8Array(await file.arrayBuffer());
    const check = checkUpload(bytes, { kind: RULES.document.kind, maxBytes: MAP_MAX });
    if (!check.ok) return { ok: false, status: 415, message: 'That file type is not accepted. Upload a PNG, a JPEG or a PDF.' };
    let ext = check.ext; type = check.contentType;
    if (ext !== 'pdf') {
      const pic = await redraw(bytes);
      if (!pic) return { ok: false, status: 415, message: 'The picture could not be read.' };
      bytes = new Uint8Array(pic.big); ext = 'jpg'; type = 'image/jpeg';
    }
    key = storageKey('route-maps', ext);
    await store.put(key, bytes, type);
  }
  try {
    const out = await door<{ replaced: string | null }>(staff, 'ops_do', 'route_map_set', { id, storage_key: key, content_type: type });
    if (out.replaced) await store.delete(out.replaced).catch(() => undefined);
    return { ok: true };
  } catch (e) {
    if (key) await store.delete(key).catch(() => undefined);
    return e instanceof Refusal ? { ok: false, status: 409, message: e.message } : { ok: false, status: 503, message: RETRY };
  }
}
export const MAP_MAX = 15 * 1024 * 1024;

export const deliveryProof = async (token: string): Promise<DeliveryProofData | null> => (LINK_TOKEN.test(token) ? rpc<DeliveryProofData | null>('delivery_proof', { p_token: token }) : null);

/** The advertiser's delivery report as a PDF: the numbers, the picture of the points and up to 12 of the photos staff picked. */
export async function deliveryReport(token: string): Promise<Response> {
  const none = new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const d = await deliveryProof(token);
  if (!d) return none;
  if (!(await linkMay('delivery-pdf', token, 20, '1 hour'))) return new Response('That is a lot of downloads in a short time. Try again in a while.', { status: 429, headers: { 'cache-control': 'no-store', 'retry-after': '600' } });
  const store = await storage();
  const photos: Array<{ bytes: Uint8Array; line: string }> = [];
  for (const p of d.photos.slice(0, 12)) {
    const f = await rpc<Stored | null>('delivery_photo', { p_token: token, p_id: p.id });
    const got = f && store ? await store.get(f.storage_key) : null;
    if (got) photos.push({ bytes: got.body, line: `${p.hood}, ${calendarDay(p.on)}` });
  }
  const [{ deliveryPdf }, { siteData }, { setting }] = await Promise.all([import('./pdf'), import('./site'), import('@/lib/site-types')]);
  const site = await siteData();
  const body = await deliveryPdf(d, photos, { origin: setting(site, 'site_origin'), support_email: setting(site, 'support_email') });
  return new Response(Buffer.from(body), { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${d.number}-delivery-report.pdf"`, 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
