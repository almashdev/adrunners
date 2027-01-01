import 'server-only';
import { cleanPicture } from './picture';
import { createHash } from 'node:crypto';
import { addressKey, checkUpload, isCrawler, storageKey } from '@almash/kit/security';
import { amountText } from '@almash/kit/native-app/typing';
import { storage } from '@/integrations/storage';
import { deviceOf, PAGE_SLUG, SCAN_CODE, TOKEN, torontoDay, webAddress, type EndedPage, type PublicPage, type Results } from '@/features/results/model';
import { env } from '@/lib/env';
import { ownAddress } from '@/lib/site-types';
import { Refusal, rpc } from './db';
import { clientIp } from './request';
import { siteData } from './site';
import { door, type DoorStaff } from './staff';

// Scans, campaign pages and results, for the website and the phone app. No address and no cookie is kept: a visitor is
// a salted hash of the day, the address and the browser, so the same person tomorrow is someone new.

/** The daily visitor key, or null when the address is unknown (then only the hit counts, not a new visitor). */
export function visitorOf(req: Request, now = new Date()): string | null {
  const ip = clientIp(req);
  if (ip === 'unknown' || !env.visitorSalt) return null;
  return createHash('sha256').update(`results|${env.visitorSalt}|${torontoDay(now)}|${ip}|${req.headers.get('user-agent') ?? ''}`).digest('hex').slice(0, 32);
}
const within = async (req: Request, scope: string, max: number, window: string): Promise<boolean> => {
  const key = await addressKey(clientIp(req), env.visitorSalt);
  return !!key && (await rpc<boolean>('rate_check', { p_key: `${scope}:${key}`, p_max: max, p_window: window }).catch(() => false)) === true;
};
const robot = (req: Request): boolean => isCrawler(req.headers.get('user-agent')) || !req.headers.get('user-agent') || /headless|curl|wget|python-|preview|facebookexternalhit|whatsapp/i.test(req.headers.get('user-agent') ?? '')
  || /prefetch|prerender/i.test(`${req.headers.get('purpose') ?? ''} ${req.headers.get('sec-purpose') ?? ''}`);

export interface Scan { business: string | null; url: string | null; slug?: string | null }
/** One scan: counted when a person asked, then where to go. Null when the code is not ours. */
export async function scan(req: Request, code: string): Promise<Scan | null> {
  if (!SCAN_CODE.test(code)) return null;
  const count = req.method === 'GET' && !robot(req) && (await within(req, `scan:${code}`, 10, '10 minutes'));
  return rpc<Scan | null>('scan_go', { p_code: code, p_count: count, p_device: deviceOf(req.headers.get('user-agent')), p_visitor: visitorOf(req) as string });
}

export const publicPage = (slug: string): Promise<PublicPage | EndedPage | null> => (PAGE_SLUG.test(slug) ? rpc<PublicPage | EndedPage | null>('landing_public', { p_slug: slug }) : Promise.resolve(null));
export async function pageTap(req: Request, slug: string, kind: string): Promise<void> {
  if (!PAGE_SLUG.test(slug) || !['view', 'call', 'directions'].includes(kind) || robot(req) || !(await within(req, 'landtap', 60, '10 minutes'))) return;
  await rpc('landing_tap', { p_slug: slug, p_kind: kind, p_device: deviceOf(req.headers.get('user-agent')), p_visitor: visitorOf(req) as string });
}
export type Done = { ok: boolean; message: string; status?: number };
const SLOW: Done = { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.', status: 429 };
const said = (e: unknown): Done => (e instanceof Refusal ? { ok: false, message: e.message, status: 422 } : { ok: false, message: 'That did not save. Try again in a moment.', status: 503 });
export async function pageEnquiry(req: Request, slug: string, p: Record<string, unknown>): Promise<Done> {
  if (!PAGE_SLUG.test(slug)) return { ok: false, message: 'That page was not found.', status: 404 };
  if (!(await within(req, 'landenq', 6, '1 hour'))) return SLOW;
  const s = (k: string, max: number) => (typeof p[k] === 'string' ? (p[k] as string).slice(0, max) : undefined);
  try {
    await rpc('landing_enquire', { p_slug: slug, p: { name: s('name', 120), email: s('email', 254), phone: s('phone', 32), message: s('message', 2000), consent: p.consent === true }, p_device: deviceOf(req.headers.get('user-agent')), p_visitor: visitorOf(req) as string });
    return { ok: true, message: 'Sent. The business has your message and answers you directly.' };
  } catch (e) { return said(e); }
}
/** A picture on a campaign page. The name is a random id, so it opens only for someone who has the page or its editor. */
export async function pagePicture(slug: string, file: string): Promise<Response> {
  const none = new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const key = PAGE_SLUG.test(slug) ? await rpc<string | null>('landing_image_key', { p_slug: slug, p_file: file }).catch(() => null) : null;
  const store = key ? await storage() : null, got = key && store ? await store.get(key) : null;
  if (!got) return none;
  return new Response(got.body as BodyInit, { headers: { 'content-type': file.endsWith('.png') ? 'image/png' : 'image/jpeg', 'content-length': String(got.body.length), 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex',
    'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'public, max-age=86400' } });
}

// ---- the advertiser (by the private link) and staff do the same things through two doors
export type Owner = { token: string } | { staff: DoorStaff; booking: string };
export async function readResults(who: Owner): Promise<Results | null> {
  const r = 'token' in who ? (TOKEN.test(who.token) ? await rpc<Results | null>('my_results', { p_token: who.token }) : null) : await door<Results | null>(who.staff, 'staff_read', 'booking_results', { id: who.booking });
  return r && { ...r, scan_url: await scanLink(r.code) };
}

const PAGE_FIELDS = { business: 80, headline: 90, offer: 240, offer_code: 24, hours: 300, phone: 32, address: 160, colour: 7, notify_email: 254, ends_on: 10 } as const;
function pageFields(p: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, max] of Object.entries(PAGE_FIELDS)) if (typeof p[k] === 'string') out[k] = (p[k] as string).slice(0, max);
  if (Array.isArray(p.points)) out.points = p.points.filter((x): x is string => typeof x === 'string').slice(0, 5).map((x) => x.slice(0, 90));
  return out;
}
export const RESULT_ACTS = ['tracking', 'page_save', 'page_publish', 'page_off', 'page_back', 'outcome'] as const;
/** One change to a booking's code, page or outcome. */
export async function resultsDo(req: Request, who: Owner, act: string, p: Record<string, unknown>): Promise<Done> {
  if ('token' in who) {
    if (!TOKEN.test(who.token)) return { ok: false, message: 'That request was not found.', status: 404 };
    if (!(await within(req, 'results', 90, '1 hour'))) return SLOW;
  }
  const page = (what: 'save' | 'publish' | 'off', q: Record<string, unknown> = {}) => ('token' in who ? rpc<Moved>('landing_act', { p_token: who.token, p_what: what, p: q })
    : what === 'save' ? door<Moved>(who.staff, 'staff_do', 'landing_save', { ...q, id: who.booking }) : door<Moved>(who.staff, 'staff_do', 'landing_move', { ...q, id: who.booking, to: what }));
  try {
    switch (act) {
      case 'tracking': {
        const q = { url: webAddress(String(p.url ?? '').slice(0, 500)), target: p.target === 'page' ? 'page' : 'url' };
        if ('token' in who) await rpc('tracking_set', { p_token: who.token, p: q }); else await door(who.staff, 'staff_do', 'tracking_set', { ...q, id: who.booking });
        return { ok: true, message: q.target === 'page' ? 'Saved. Your QR code opens your campaign page.' : q.url ? 'Saved. Your QR code opens this address.' : 'Saved. The QR code has no address now.' };
      }
      case 'page_save': return { ok: true, message: (await page('save', pageFields(p))).waiting ? CHECKING : 'Saved.' };
      case 'page_publish': {
        if (Object.keys(p).length) await page('save', pageFields(p));
        // what staff approve is what they saw: the picture names on their screen go along, and the database refuses when one has changed
        const r = await page('publish', 'token' in who || typeof p.pictures !== 'string' ? {} : { pictures: p.pictures.slice(0, 120) });
        return { ok: true, message: r.status === 'live' ? (r.waiting ? CHECKING : 'Your page is live.') : 'Sent to us for a quick check. We email you when it is live.' };
      }
      case 'page_off': await page('off'); return { ok: true, message: 'The page is taken down.' };
      case 'page_back':
        if ('token' in who) break;
        await door(who.staff, 'staff_do', 'landing_move', { id: who.booking, to: 'back', note: String(p.note ?? '').slice(0, 500) }); return { ok: true, message: 'Sent back with your note.' };
      case 'outcome':
        if (!('token' in who)) break;
        await rpc('outcome_set', { p_token: who.token, p: { jobs: String(p.jobs ?? '').slice(0, 8), value: amountText(String(p.value ?? '').slice(0, 14)) } }); return { ok: true, message: 'Saved. Your return is worked out below.' };
    }
    return { ok: false, message: 'That action is not available.', status: 400 };
  } catch (e) { return said(e); }
}

const PICTURE_MAX = 6 * 1024 * 1024;
interface Moved { status?: string; waiting?: boolean }
const CHECKING = 'Saved. We check the change first. Until then your page stays as it was.';
/** Puts a picture on the page, or takes it off (no file). The database says who may; a refused file does not stay. */
export async function savePicture(req: Request, who: Owner, which: string, file: File | null): Promise<Done> {
  if (which !== 'logo' && which !== 'photo') return { ok: false, message: 'That picture is not on the page.', status: 400 };
  if ('token' in who && (!TOKEN.test(who.token) || !(await within(req, 'landpic', 30, '1 hour')))) return SLOW;
  const put = (key: string | null) => ('token' in who ? rpc<{ replaced: string | null; waiting?: boolean }>('landing_act', { p_token: who.token, p_what: 'image', p: { which, key } }) : door<{ replaced: string | null; waiting?: boolean }>(who.staff, 'staff_do', 'landing_image', { id: who.booking, which, key }));
  const store = await storage();
  if (!store) return { ok: false, message: 'File upload is not available right now.', status: 503 };
  let key: string | null = null;
  if (file) {
    if (file.size > PICTURE_MAX) return { ok: false, message: 'The picture is larger than 6 MB.', status: 413 };
    const bytes = new Uint8Array(await file.arrayBuffer()), check = checkUpload(bytes, { kind: 'image', maxBytes: PICTURE_MAX });
    if (!check.ok) return { ok: false, message: 'Pick a PNG or JPEG picture.', status: 415 };
    // drawn again: no place, no camera, no hidden data stays in a picture the public can open
    const clean = await cleanPicture(bytes, which === 'logo' ? 1000 : 2000);
    if (!clean) return { ok: false, message: 'That picture could not be read. Pick another PNG or JPEG.', status: 415 };
    key = storageKey('landing', clean.ext);
    await store.put(key, clean.bytes, clean.ext === 'png' ? 'image/png' : 'image/jpeg');
  }
  try {
    const out = await put(key);
    if (out.replaced) await store.delete(out.replaced).catch(() => undefined);
    return { ok: true, message: out.waiting ? CHECKING : file ? 'Picture added.' : 'Picture removed.' };
  } catch (e) { if (key) await store.delete(key).catch(() => undefined); return said(e); }
}

/** The address inside a counted QR code, or null while our web address is being set up: then no code is drawn. */
export async function scanLink(code: string): Promise<string | null> { const own = ownAddress(await siteData()); return own && `${own}/q/${code}`; }
