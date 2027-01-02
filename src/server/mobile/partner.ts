import { createHash } from 'node:crypto';
import { documentGet, investorCookie, investorMe, investorLibrary, investorNoticesRead, linkGet, signInPost, signOutPost, type InvestorMe } from '@almash/kit/investor';
import { bearerToken } from '@/features/mobile/contract';
import { PARTNER_TOKEN, readBank, readDocumentId, readInvestorEmail, readInvestorLink, readPartnerToken, readPush } from '@/features/mobile/partner-input';
import { distributorView, investorDocuments, investorHome, investorUpdates, printView, referralView, routesView, type BankData, type DistributorData, type ReferralData } from '@/features/mobile/partner-views';
import { ownAddress } from '@/lib/site-types';
import { siteData } from '../site';
import { BUSINESS, investorDeps, investorFeedItems } from '../investor';
import { saveDistributorBank } from '../distributor-bank';
import { myDocumentFile, takeDocument } from '../distributor-documents';
import { rpc } from '../db';
import { printJob, printJobAct } from '../print-job';
import { statementFile } from '../statement';
import { readJson } from '../request';
import { programTermsLink } from '../program-terms';
import { myRouteFile, myRoutes, routeStep, takeRoutePhoto } from '../routes';
import type { MobileCtx, MobileModule } from './ctx';

// REQ-094 native app, partner area. Routes: src/features/mobile/routes-partner.ts. Every rule is the website's: the investor
// functions are the kit's own route handlers called with a built Request, and the partner pages read the same database functions.
const NO_ONE = 'Sign in to continue.';
const LINK_BAD = 'That sign-in link was used or has expired. Ask for a new one.';
const TOKEN_BAD = 'This link has expired. Ask us for a new link.';

async function allowed(key: string, max: number, window: string): Promise<boolean> {
  return (await rpc<boolean>('rate_check', { p_key: key, p_max: max, p_window: window }).catch(() => false)) === true;
}
async function investor(ctx: MobileCtx): Promise<{ me: InvestorMe; cookie: string } | null> {
  const cookie = bearerToken(ctx.req.headers.get('authorization'));
  const me = cookie ? await investorMe(investorDeps(), cookie) : null;
  return me && cookie ? { me, cookie } : null;
}
/** A Request the kit's handlers read: the investor's session as the cookie they expect, or a form. */
const asCookie = (ctx: MobileCtx, cookie: string, init: RequestInit = {}) => new Request(new URL('/investor', ctx.origin), { ...init, headers: { cookie: `${investorCookie(investorDeps())}=${cookie}` } });
const location = (r: Response) => r.headers.get('location') ?? '';

export const partnerModule: MobileModule = async (ctx) => {
  const key = `${ctx.route.method} ${ctx.route.path}`;
  if (!key.includes(' /investor/') && !key.includes(' /partner/')) return null;
  if (key === 'POST /partner/print/act') {
    // a form with an optional photo: its size is checked before any byte is read, the rest in src/server/print-job.ts
    const size = Number(ctx.req.headers.get('content-length') ?? '0');
    if (!size || size > 12 * 1024 * 1024 + 64 * 1024) return ctx.fail('The photo is larger than 12 MB.', 'bad_request', 413);
    if (!(ctx.req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return ctx.fail('That could not be read. Try again.', 'bad_request', 400);
    const form = await ctx.req.formData().catch(() => null);
    if (!form) return ctx.fail('That could not be read. Try again.', 'bad_request', 400);
    const get = (k: string) => { const v = form.get(k); return typeof v === 'string' ? v : ''; };
    const photo = form.get('photo');
    const r = await printJobAct(readPartnerToken({ token: get('token') }) ?? '', get, photo instanceof File ? photo : null, ctx.req.headers);
    return r.ok ? ctx.ok({}) : ctx.fail(r.message, r.status === 404 ? 'not_found' : r.status === 429 ? 'rate' : 'refused', r.status);
  }
  // photos and files: the link comes in a header, so it is checked before any byte of the body is read
  const held = ctx.req.headers.get('x-partner-link') ?? '';
  if (key === 'POST /partner/routes/photo') {
    const r = await takeRoutePhoto(held, ctx.url.searchParams.get('route') ?? '', ctx.url.searchParams.get('id') ?? '', ctx.req);
    return r.ok ? ctx.ok({}) : ctx.fail(r.message, r.status === 429 ? 'rate' : r.status === 404 ? 'not_found' : 'refused', r.status);
  }
  if (key === 'POST /partner/distributor/document') {
    const r = await takeDocument(held, ctx.url.searchParams, ctx.req);
    return r.ok ? ctx.ok({}) : ctx.fail(r.message, r.status === 429 ? 'rate' : r.status === 404 ? 'not_found' : 'refused', r.status);
  }
  if (key === 'GET /partner/distributor/statement/:month/file') return (await statementFile({ token: held, month: ctx.params.month ?? '' })) ?? ctx.fail('That statement was not found.', 'not_found', 404);
  if (key === 'GET /partner/distributor/document/:id/file') return myDocumentFile(held, ctx.id ?? '');
  if (key === 'GET /partner/routes/photo/:id/file') return myRouteFile(held, 'photo', ctx.id ?? '', ctx.url.searchParams.has('s'));
  if (key === 'GET /partner/routes/:id/map') return myRouteFile(held, 'map', ctx.id ?? '');
  const body = ctx.route.method === 'POST' ? await readJson(ctx.req) : null;
  switch (key) {
    case 'POST /investor/link': {
      const email = readInvestorEmail(body);
      if (!email) return ctx.fail('Enter the email address your invitation went to.', 'bad_request', 400);
      if (!(await allowed(`m:investor:e:${createHash('sha256').update(email.toLowerCase()).digest('hex').slice(0, 24)}`, 3, '15 minutes'))) return ctx.fail('That is a lot of tries in a short time. Wait a few minutes and try again.', 'rate', 429);
      const form = new FormData(); form.set('email', email);
      await signInPost(investorDeps(), new Request(new URL('/investor/send-link', ctx.origin), { method: 'POST', body: form }));
      return ctx.ok({ sent: true });
    }
    case 'POST /investor/session': {
      const link = readInvestorLink(body);
      if (!link) return ctx.fail(LINK_BAD, 'bad_request', 400);
      const r = await linkGet(investorDeps(), link);
      const m = /-investor=([A-Za-z0-9_-]{43});/.exec(r.headers.get('set-cookie') ?? '');
      return m ? ctx.ok({ token: m[1]!, expires_in_days: 14 }) : ctx.fail(LINK_BAD, 'auth', 401);
    }
    case 'POST /investor/sign-out': {
      const cookie = bearerToken(ctx.req.headers.get('authorization'));
      if (cookie) await signOutPost(investorDeps(), asCookie(ctx, cookie, { method: 'POST' }));
      return ctx.ok({});
    }
    case 'GET /investor/home': {
      const s = await investor(ctx);
      if (!s) return ctx.fail(NO_ONE, 'auth', 401);
      return ctx.ok(investorHome(BUSINESS, s.me, await investorLibrary(investorDeps(), s.cookie), investorFeedItems()));
    }
    case 'GET /investor/documents': {
      const s = await investor(ctx);
      if (!s) return ctx.fail(NO_ONE, 'auth', 401);
      return ctx.ok(investorDocuments(await investorLibrary(investorDeps(), s.cookie)));
    }
    case 'GET /investor/updates': {
      const s = await investor(ctx);
      if (!s) return ctx.fail(NO_ONE, 'auth', 401);
      await investorNoticesRead(investorDeps(), s.cookie);
      return ctx.ok(investorUpdates(BUSINESS, s.me, investorFeedItems()));
    }
    case 'POST /investor/open': {
      const s = await investor(ctx);
      if (!s) return ctx.fail(NO_ONE, 'auth', 401);
      const item = readDocumentId(body);
      if (!item) return ctx.fail('That document was not found.', 'not_found', 404);
      const r = await documentGet(investorDeps(), asCookie(ctx, s.cookie), item);
      const to = location(r);
      if (r.status !== 303 || !to || to.includes('/sign-in')) return ctx.fail('That document was not found.', 'not_found', 404);
      const url = new URL(to, ctx.origin).toString();
      // a PDF is a signed address on this site (5 minutes); a deck is the https link an Admin gave
      return ctx.ok({ url, pdf: new URL(url).pathname.startsWith('/investor/file/'), filename: new URL(url).searchParams.get('fn') });
    }
    case 'POST /partner/who': {
      const token = readPartnerToken(body);
      if (!token) return ctx.fail(TOKEN_BAD, 'not_found', 404);
      if (await rpc('referral_portal', { p_token: token })) return ctx.ok({ kind: 'referral' });
      if (await rpc('distributor_portal', { p_token: token })) return ctx.ok({ kind: 'distributor' });
      if (await printJob(token)) return ctx.ok({ kind: 'printer' });
      return ctx.fail(TOKEN_BAD, 'not_found', 404);
    }
    case 'POST /partner/referral': {
      const token = readPartnerToken(body);
      const d = token ? await rpc<ReferralData | null>('referral_portal', { p_token: token }) : null;
      return d ? ctx.ok(referralView(d, ownAddress(await siteData()))) : ctx.fail(TOKEN_BAD, 'not_found', 404);
    }
    case 'POST /partner/print': {
      const token = readPartnerToken(body);
      const j = token ? await printJob(token) : null;
      return j ? ctx.ok(printView(j)) : ctx.fail(TOKEN_BAD, 'not_found', 404);
    }
    case 'POST /partner/distributor': {
      const token = readPartnerToken(body);
      const d = token ? await rpc<DistributorData | null>('distributor_portal', { p_token: token }) : null;
      if (!token || !d) return ctx.fail(TOKEN_BAD, 'not_found', 404);
      return ctx.ok(distributorView(d, await rpc<BankData | null>('distributor_bank', { p_token: token })));
    }
    case 'POST /partner/distributor/bank': {
      const token = readPartnerToken(body);
      const f = readBank(body);
      if (!token || !PARTNER_TOKEN.test(token)) return ctx.fail(TOKEN_BAD, 'not_found', 404);
      if (!f) return ctx.fail('Fill in every bank detail.', 'bad_request', 400);
      const r = await saveDistributorBank(token, f, ctx.req.headers);
      return r.ok ? ctx.ok({}) : ctx.fail(r.error, 'refused', 422);
    }
    case 'POST /partner/routes': {
      const token = readPartnerToken(body);
      const d = token ? await myRoutes(token) : null;
      return d ? ctx.ok(routesView(d)) : ctx.fail(TOKEN_BAD, 'not_found', 404);
    }
    case 'POST /partner/routes/do': {
      const r = await routeStep(readPartnerToken(body) ?? '', body);
      if (!r.ok) return ctx.fail(r.message, r.status === 429 ? 'rate' : 'refused', r.status);
      return r.page ? ctx.ok(routesView(r.page)) : ctx.fail(TOKEN_BAD, 'not_found', 404);
    }
    case 'POST /partner/routes/terms': {
      const path = await programTermsLink(readPartnerToken(body) ?? '');
      return path ? ctx.ok({ path }) : ctx.fail('There is nothing to sign right now.', 'not_found', 404);
    }
    case 'POST /partner/push': {
      const token = readPartnerToken(body), p = readPush(body);
      if (!token) return ctx.fail(TOKEN_BAD, 'not_found', 404);
      if (!p) return ctx.fail('This phone could not be registered. Try again.', 'bad_request', 400);
      if (!(await allowed(`push-reg:${createHash('sha256').update(token).digest('hex').slice(0, 24)}`, 30, '1 day'))) return ctx.fail('That is a lot of tries. Try again tomorrow.', 'rate', 429);
      return (await rpc<boolean>('distributor_device_save', { p_token: token, p_push: p.push, p_platform: p.platform, p_device: p.device })) ? ctx.ok({}) : ctx.fail(TOKEN_BAD, 'not_found', 404);
    }
    default: return null;
  }
};
