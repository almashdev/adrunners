import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { addressKey } from '@almash/kit/security';
import { auth, WORDS } from '@/integrations/auth';
import { MOBILE_API_VERSION, MOBILE_MIN_BUILD, bearerToken, matchRoute, readChoices, readFix, readPush, readSignIn, type MobileAnswer, type MobileRoute } from '@/features/mobile/contract';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/identity';
import { setting } from '@/lib/site-types';
import type { Account, AccountBooking } from './account';
import { noteDevice } from './account';
import { Refusal, rpc } from './db';
import { readJson } from './request';
import { siteData } from './site';
import { MODULES } from './mobile/registry';
import { resolveStaffToken } from './mobile/staff-auth';
import type { MobileCtx } from './mobile/ctx';

// The native app's API handler (contract: src/features/mobile/contract.ts). Bearer tokens only; no cookie is read. Every
// route has its own limit per minute, per address (public routes) or per token (member routes), and a limit that cannot be
// checked refuses the call. Answers are JSON { ok, data } or { ok: false, error, code }; the words are plain.

const reply = <T>(a: MobileAnswer<T>, status = 200): Response =>
  new Response(JSON.stringify(a), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
const bad = (error: string, code: Extract<MobileAnswer<never>, { ok: false }>['code'], status: number, doc?: unknown) => reply({ ok: false, error, code, ...(doc ? { doc } : {}) }, status);
const sha = (v: string) => createHash('sha256').update(v).digest('hex');

async function allowed(key: string, max: number, window = '1 minute'): Promise<boolean> {
  return (await rpc<boolean>('rate_check', { p_key: key, p_max: max, p_window: window }).catch(() => false)) === true;
}

const money = (c: number | null) => (typeof c === 'number' ? c : null);
const bookingView = (b: AccountBooking, origin: string) => ({
  number: b.number, status: b.status, area: b.area, run_date: b.run_date, slot_type: b.slot_type, quantity: b.quantity, artwork_status: b.artwork_status, own_prints: b.own_prints, proof_status: b.proof_status,
  quote_cents: money(b.quote_cents), tax_cents: money(b.tax_cents), total_cents: b.quote_cents === null ? null : b.quote_cents + (b.tax_cents ?? 0), paid: !!b.paid_at, balance_cents: b.balance_cents ?? 0,
  quote_open: b.status === 'quoted' && !b.paid_at, files: b.files.length, campaign: b.campaign, created_at: b.created_at, url: `${origin}/my-request/${b.token}`
});

async function account(authId: string): Promise<Account | null> {
  const data = await rpc<Omit<Account, 'authId'> | null>('account_data', { p_auth: authId });
  return data ? { ...data, authId } : null;
}

export async function handleMobile(req: Request, path: string[]): Promise<Response> {
  const hit = matchRoute(req.method, `/${path.join('/')}`);
  if (!hit) return bad('That is not available.', 'not_found', 404);
  const { route, id, params } = hit;
  const build = Number(req.headers.get('x-adrunners-build') ?? '0');
  if (route.path !== '/meta' && Number.isFinite(build) && build > 0 && build < MOBILE_MIN_BUILD) return bad('Update AdRunners to keep using the app.', 'update_app', 426);
  const ip = await addressKey(clientIp(req.headers), env.visitorSalt);
  let authId: string | null = null, token: string | null = null, staff: MobileCtx['staff'] = null;
  if (route.auth === 'staff') {
    token = bearerToken(req.headers.get('authorization'));
    staff = token ? await resolveStaffToken(token).catch(() => null) : null;
    if (!staff) return bad('Sign in to continue.', 'auth', 401);
  }
  if (route.auth === 'member') {
    token = bearerToken(req.headers.get('authorization'));
    if (!token) return bad('Sign in to continue.', 'auth', 401);
    authId = await rpc<string | null>('mobile_session_auth', { p_hash: sha(token) }).catch(() => null);
    if (!authId) return bad('Your session ended. Sign in again.', 'auth', 401);
  }
  if (!(await allowed(`m:${route.method}${route.path}:${authId ?? staff?.id ?? ip ?? 'none'}`, route.perMinute))) return bad('That is a lot of tries in a short time. Wait a moment and try again.', 'rate', 429);
  try { return await run(req, route, id, authId, token, { params, staff }); }
  catch (e) { return e instanceof Refusal ? bad(e.message, 'refused', 422) : bad('Something went wrong on our side. Try again in a moment.', 'refused', 500); }
}

async function run(req: Request, route: MobileRoute, id: string | null, authId: string | null, token: string | null, more: { params: Record<string, string>; staff: MobileCtx['staff'] }): Promise<Response> {
  const site = await siteData();
  const origin = setting(site, 'site_origin');
  switch (`${route.method} ${route.path}`) {
    case 'GET /meta':
      return reply({ ok: true, data: { version: MOBILE_API_VERSION, min_build: MOBILE_MIN_BUILD, site: origin, help: `${origin}/guide`, privacy: `${origin}/privacy`, terms: `${origin}/terms`, delete_account: `${origin}/account#delete` } });
    case 'POST /auth/sign-in': {
      const body = readSignIn(await readJson(req));
      if (!body.ok) return bad(body.message, 'bad_request', 400);
      // a second limit per address of the person, so one account cannot be tried from many phones at once
      if (!(await allowed(`m:in:e:${sha(body.v.email).slice(0, 24)}`, 8, '15 minutes'))) return bad('That is a lot of tries in a short time. Wait a few minutes and try again.', 'rate', 429);
      const a = await auth();
      if (!a) return bad(WORDS.down, 'refused', 503);
      const r = await a.password(body.v.email, body.v.password);
      if (!r.ok) return bad(r.reason === 'down' ? r.message : WORDS.invalid, r.reason === 'down' ? 'refused' : 'auth', r.reason === 'down' ? 503 : 401);
      const linked = await rpc<{ auth: string }>('advertiser_link', { p_auth: r.value.user.id, p_email: r.value.user.email, p_name: r.value.user.name ?? null });
      const t = randomBytes(32).toString('base64url');
      await rpc('mobile_session_create', { p_auth: linked.auth, p_hash: sha(t), p_platform: body.v.platform, p_device: body.v.device });
      await noteDevice(linked.auth, body.v.device, body.v.platform);
      return reply({ ok: true, data: { token: t, expires_in_days: 90 } });
    }
    case 'POST /auth/sign-out':
      await rpc('mobile_session_end', { p_hash: sha(token!) });
      await rpc('push_device_remove', { p_auth: authId!, p_token: null }).catch(() => undefined);
      return reply({ ok: true, data: {} });
    case 'GET /me': {
      const a = await account(authId!);
      if (!a) return bad('Your session ended. Sign in again.', 'auth', 401);
      const open = a.bookings.filter((b) => b.status === 'quoted' && !b.paid_at).length;
      const artwork = a.bookings.filter((b) => ['booked', 'quoted'].includes(b.status) && b.artwork_status === 'missing' && !b.own_prints).length;
      return reply({ ok: true, data: { id: a.id, name: a.name, email: a.email, business_name: a.business_name, quotes_open: open, artwork_missing: artwork, bookings: a.bookings.length } });
    }
    case 'GET /bookings': {
      const a = await account(authId!);
      if (!a) return bad('Your session ended. Sign in again.', 'auth', 401);
      return reply({ ok: true, data: { rows: a.bookings.slice(0, 100).map((b) => bookingView(b, origin)) } });
    }
    case 'GET /bookings/:id': {
      const a = await account(authId!);
      if (!a) return bad('Your session ended. Sign in again.', 'auth', 401);
      const b = a.bookings.find((x) => x.number === id || x.id === id);
      return b ? reply({ ok: true, data: bookingView(b, origin) }) : bad('That slot booking was not found.', 'not_found', 404);
    }
    case 'GET /updates': {
      const a = await account(authId!);
      if (!a) return bad('Your session ended. Sign in again.', 'auth', 401);
      const { NOTICE_TITLE, isEmailCode } = await import('@/emails/catalogue');
      return reply({ ok: true, data: { rows: a.notices.slice(0, 50).map((n) => ({ code: n.code, title: isEmailCode(n.code) ? (NOTICE_TITLE[n.code] ?? 'An update on your slot') : 'An update on your slot', number: n.number, at: n.at })) } });
    }
    case 'POST /push': {
      const b = readPush(await readJson(req));
      if (!b) return bad('That phone could not be registered.', 'bad_request', 400);
      await rpc('push_device_save', { p_auth: authId!, p_token: b.token, p_platform: b.platform, p_device: b.device });
      return reply({ ok: true, data: {} });
    }
    case 'POST /push/test': {
      const n = await rpc<number>('push_test', { p_auth: authId! });
      return n > 0 ? reply({ ok: true, data: {} }) : bad('Turn alerts on for this phone first.', 'bad_request', 400);
    }
    case 'POST /push/remove': {
      const b = readPush(await readJson(req));
      await rpc('push_device_remove', { p_auth: authId!, p_token: b?.token ?? null });
      return reply({ ok: true, data: {} });
    }
    case 'GET /choices': {
      const { token: _link, ...view } = await rpc<Record<string, unknown>>('advertiser_notify', { p_auth: authId! });
      return reply({ ok: true, data: view });
    }
    case 'POST /choices': {
      const p = readChoices(await readJson(req));
      if (!p) return bad('Those choices could not be read.', 'bad_request', 400);
      await rpc('advertiser_notify', { p_auth: authId!, p });
      return reply({ ok: true, data: {} });
    }
    case 'GET /terms': return reply({ ok: true, data: { pending: await rpc('advertiser_terms', { p_auth: authId! }) } });
    case 'POST /terms/accept': {
      const v = Number(((await readJson(req)) ?? {}).version);
      if (!Number.isInteger(v) || v < 1) return bad('Those terms were not found.', 'bad_request', 400);
      await rpc('advertiser_terms', { p_auth: authId!, p_accept: { version: v } });
      return reply({ ok: true, data: {} });
    }
    case 'GET /checks': return reply({ ok: true, data: { rows: await rpc('advertiser_data_checks', { p_auth: authId! }) } });
    case 'POST /checks/fix': {
      const f = readFix(await readJson(req));
      if (!f) return bad('That detail could not be read.', 'bad_request', 400);
      await rpc('advertiser_data_fix', { p_auth: authId!, p: f });
      return reply({ ok: true, data: {} });
    }
    case 'GET /rewards': return reply({ ok: true, data: await rpc('advertiser_rewards', { p_auth: authId! }) });
    default: {
      const ctx: MobileCtx = { req, url: new URL(req.url), route, id, params: more.params, authId, token, staff: more.staff, origin,
        ok: (data) => reply({ ok: true, data }), fail: (error, code, status, doc) => bad(error, code, status, doc) };
      for (const m of MODULES) { const r = await m(ctx); if (r) return r; }
      return bad('That is not available.', 'not_found', 404);
    }
  }
}
