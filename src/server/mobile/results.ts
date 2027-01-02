import 'server-only';
import { addressKey } from '@almash/kit/security';
import { HEAD_FACES, LIMITS, SIZES, SLOTS, STYLES } from '@/features/design/engine';
import { TEMPLATES } from '@/features/design/model';
import { SCAN_CODE, TOKEN, torontoDay, type Results } from '@/features/results/model';
import { env } from '@/lib/env';
import { ADDRESS_SOON } from '@/lib/site-types';
import { rpc } from '../db';
import { attachDesign, BUSY, Busy, DESIGN_BODY_MAX, designPdf, designPreview, pdfName, readJob } from '../design';
import { qrFile } from '../qr-file';
import { bookCall, callPage, cancelCall } from '../calls';
import { clientIp, readJson } from '../request';
import { pageEnquiry, pageTap, publicPage, readResults, resultsDo, savePicture, type Done, type Owner } from '../results';
import { askRunNews, runNewsPage, setRunNews } from '../run-news';
import { siteDataFresh } from '../site';
import { joinWaitlist, leaveWaitlist, placeView, requestStart } from '../waitlist';
import type { MobileCtx, MobileModule } from './ctx';
import { doorStaff } from './staff-auth';

// The phone app's side of scan tracking, campaign pages, results, the hanger designer and the waitlist. Routes:
// src/features/mobile/routes-results.ts. Every handler calls the function the website's own route calls.

const GONE = 'This link is not valid any more. Open the link in a newer email from us.';
const PICTURE_MAX = 6 * 1024 * 1024 + 64 * 1024;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const fail = (ctx: MobileCtx, r: { message: string; status?: number }) => ctx.fail(r.message, r.status === 429 ? 'rate' : r.status === 404 ? 'not_found' : r.status === 400 ? 'bad_request' : 'refused', r.status ?? 422);
/** The results and the link behind the code, so the phone can show and share it. */
const full = async (r: Results) => ({ ...r, today: torontoDay(), qr_svg: ((await qrFile(r.code, 'svg'))?.body ?? null) as string | null });
async function changed(ctx: MobileCtx, who: Owner, r: Done): Promise<Response> {
  if (!r.ok) return fail(ctx, r);
  const data = await readResults(who).catch(() => null);
  return ctx.ok({ message: r.message, results: data ? await full(data) : null });
}
/** The website's hourly bucket of the same name, per address. Fails closed. */
async function within(ctx: MobileCtx, scope: string, max: number): Promise<boolean> {
  const key = await addressKey(clientIp(ctx.req), env.visitorSalt);
  return !!key && (await rpc<boolean>('rate_check', { p_key: `${scope}:${key}`, p_max: max, p_window: '1 hour' }).catch(() => false)) === true;
}
const slow = (ctx: MobileCtx) => ctx.fail('That is a lot of tries in a short time. Wait a little and try again.', 'rate', 429);
const heavy = (ctx: MobileCtx) => Number(ctx.req.headers.get('content-length') ?? '0') > DESIGN_BODY_MAX;

export const resultsModule: MobileModule = async (ctx) => {
  const { req, params } = ctx, token = params.token ?? '';
  switch (`${ctx.route.method} ${ctx.route.path}`) {
    case 'GET /results/:token': {
      const r = TOKEN.test(token) ? await readResults({ token }) : null;
      return r ? ctx.ok(await full(r)) : ctx.fail(GONE, 'not_found', 404);
    }
    case 'POST /results/:token': {
      const b = obj(await readJson(req, 8000));
      return changed(ctx, { token }, await resultsDo(req, { token }, String(b.do ?? ''), obj(b.p)));
    }
    case 'POST /results/:token/picture':
    case 'POST /staff/results/:id/picture': {
      const size = Number(req.headers.get('content-length') ?? '0');
      if (!size || size > PICTURE_MAX) return ctx.fail('The picture is larger than 6 MB.', 'bad_request', 413);
      const form = await req.formData().catch(() => null);
      if (!form) return ctx.fail('The picture could not be read. Try again.', 'bad_request', 400);
      const file = form.get('file'), who: Owner = ctx.staff ? { staff: doorStaff(ctx.staff), booking: ctx.id ?? '' } : { token };
      return changed(ctx, who, await savePicture(req, who, String(form.get('which')), file instanceof File && file.size ? file : null));
    }
    case 'POST /staff/results/:id': {
      const b = obj(await readJson(req, 8000)), who: Owner = { staff: doorStaff(ctx.staff!), booking: ctx.id ?? '' };
      return changed(ctx, who, await resultsDo(req, who, String(b.do ?? ''), obj(b.p)));
    }
    case 'GET /qr/:code/:format': {
      const code = params.code ?? '', format = params.format ?? '';
      if (!SCAN_CODE.test(code) || !['svg', 'png', 'pdf'].includes(format)) return ctx.fail('That file was not found.', 'not_found', 404);
      const f = await qrFile(code, format as 'svg' | 'png' | 'pdf');
      if (!f) return ctx.fail(ADDRESS_SOON, 'refused', 409);
      return new Response(f.body as BodyInit, { headers: { 'content-type': f.type, 'content-disposition': `attachment; filename="adrunners-qr-${code}.${format}"`, 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
    }

    // ---- a campaign page
    case 'GET /campaign/:slug': {
      const p = await publicPage(params.slug ?? '');
      return p ? ctx.ok(p) : ctx.fail('That page is not here any more.', 'not_found', 404);
    }
    case 'POST /campaign/:slug': {
      const b = obj(await readJson(req, 6000)), slug = params.slug ?? '';
      if (typeof b.k === 'string') { await pageTap(req, slug, b.k).catch(() => undefined); return ctx.ok({ message: '' }); }
      if (typeof b.website === 'string' && b.website.trim()) return ctx.ok({ message: 'Sent.' });
      const r = await pageEnquiry(req, slug, b);
      return r.ok ? ctx.ok({ message: r.message }) : fail(ctx, r);
    }

    // ---- the hanger designer
    case 'GET /design/options':
      return ctx.ok({ sizes: SIZES.map(({ id, label }) => ({ id, label })), slots: SLOTS, styles: STYLES, faces: HEAD_FACES, templates: TEMPLATES, limits: LIMITS });
    case 'POST /design/preview': {
      const b = obj(await readJson(req, 20_000));
      const r = TOKEN.test(String(b.token ?? '')) ? await readResults({ token: String(b.token) }).catch(() => null) : null;
      const out = designPreview(b.design, b.sizes, r ? r.scan_url ?? '' : undefined);
      return out ? ctx.ok(out) : ctx.fail('That design could not be read. Close the app and open it again.', 'bad_request', 400);
    }
    case 'POST /design/pdf': {
      if (heavy(ctx)) return ctx.fail('Your pictures are too large. Pick smaller ones.', 'bad_request', 413);
      if (!(await within(ctx, 'design', 40))) return slow(ctx);
      const r = readJob(await readJson(req, DESIGN_BODY_MAX));
      if (!r.ok) return ctx.fail(r.message, 'bad_request', 400);
      try { return ctx.ok({ name: pdfName(r.job.design), pdf: Buffer.from(await designPdf(r.job)).toString('base64') }); }
      catch (e) { if (e instanceof Busy) return ctx.fail(BUSY, 'rate', 503); console.error(`design pdf failed: ${e instanceof Error ? e.name : 'error'}`); return ctx.fail('The file could not be made. Try a different picture, or try again in a moment.', 'refused', 422); }
    }
    case 'POST /design/attach': {
      if (heavy(ctx)) return ctx.fail('Your pictures are too large. Pick smaller ones.', 'bad_request', 413);
      if (!(await within(ctx, 'designattach', 15))) return slow(ctx);
      const b = await readJson(req, DESIGN_BODY_MAX), max = Math.min(Number(await rpc<number>('setting_int', { p_key: 'artwork_max_mb', p_default: 25 })) || 25, 25);
      const r = await attachDesign(req, String(b?.token ?? ''), b, max);
      return r.ok ? ctx.ok({ message: r.message }) : fail(ctx, r);
    }

    // ---- the waitlist and the start of a request
    case 'GET /request/start': return ctx.ok(await requestStart(ctx.url.searchParams.get('hold'), ctx.url.searchParams.get('again')));
    case 'POST /waitlist': {
      const b = obj(await readJson(req, 4000));
      if (typeof b.website === 'string' && b.website.trim()) return ctx.ok({ message: 'You are on the list.' });
      const r = await joinWaitlist(req, b);
      return r.ok ? ctx.ok({ message: r.message }) : fail(ctx, r);
    }
    case 'GET /waitlist/:token': {
      const w = await placeView(token);
      if (!w) return ctx.fail(GONE, 'not_found', 404);
      const { name: _n, email: _e, phone: _p, business: _b, ...place } = w;
      return ctx.ok(place);
    }
    // ---- new run dates by email (0212)
    case 'GET /run-news': { const s = await siteDataFresh(); return ctx.ok({ open: s.settings.run_news_open === true, options: s.areas.map((a) => ({ id: a.slug, label: a.name })) }); }
    case 'POST /run-news': {
      const b = obj(await readJson(req, 4000));
      if (typeof b.website === 'string' && b.website.trim()) return ctx.ok({ message: 'Check your email.' });
      const r = await askRunNews(req, b);
      return r.ok ? ctx.ok({ message: r.message }) : fail(ctx, r);
    }
    case 'GET /run-news/:key': { const [n, s] = await Promise.all([runNewsPage(params.key ?? ''), siteDataFresh()]); return n ? ctx.ok({ ...n, options: s.areas.map((a) => ({ id: a.slug, label: a.name })) }) : ctx.fail(GONE, 'not_found', 404); }
    case 'POST /run-news/:key': {
      const r = await setRunNews(params.key ?? '', obj(await readJson(req, 4000)));
      return r.ok ? ctx.ok({ message: r.message }) : fail(ctx, r);
    }
    // ---- a call booked from a private link (0195)
    case 'GET /call/:token': { const c = await callPage(token); return c ? ctx.ok(c) : ctx.fail(GONE, 'not_found', 404); }
    case 'POST /call/:token': {
      const b = obj(await readJson(req, 4000)), r = b.do === 'cancel' ? await cancelCall(token, clientIp(req)) : await bookCall(token, b, clientIp(req));
      return r.ok ? ctx.ok({ message: r.message, page: await callPage(token).catch(() => null) }) : fail(ctx, r);
    }
    case 'POST /waitlist/:token/leave': {
      const r = TOKEN.test(token) ? await leaveWaitlist(token) : { ok: false, message: GONE };
      return r.ok ? ctx.ok({ message: r.message }) : fail(ctx, r);
    }
  }
  return null;
};
