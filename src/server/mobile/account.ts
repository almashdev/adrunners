import { tipWords, type TipOffer } from '@/features/pay/tip-words';
import { kindLine } from '@almash/kit/by-category';
import { KINDS_WORDS, requestKinds } from '@/features/request/pick';
import { rewardLines } from '@/features/site/pages-copy';
import 'server-only';
import { searchAccount } from '../account-search';
import { createHash, randomBytes } from 'node:crypto';
import { customerSignInNotice } from '@almash/kit/customer-login';
import { toBlocks } from '@almash/kit/esign';
import { eTransferSteps, isLinkToken, linkTokenHash, payLinkFacts, payLinkNow, readDropInToken } from '@almash/kit/payments';
import { addressKey } from '@almash/kit/security';
import { NOTICE_TITLE, isEmailCode } from '@/emails/catalogue';
import { auth, WORDS, type AuthSession } from '@/integrations/auth';
import { payDb, payments } from '@/integrations/payments';
import { addressHelp } from '@/lib/address/lookup';
import { env } from '@/lib/env';
import { estimate, printNudge, rateCard } from '@/lib/pricing';
import { setting, writeTo } from '@/lib/site-types';
import { owedList, quoteStop, type Owed } from '@/features/pay/owed-rows';
import { isProblemKind, PROBLEM_KINDS, PROBLEM_THANKS, PROBLEMS } from '@/features/pay/problem-words';
import { transferWords, type Told } from '@/features/pay/transfer-words';
import { INFO_THANKS, offerThanks, PAY_TOKEN, REQUEST_TOKEN, readAlmash, readChange, readConfirm, readDelete, readEmail, readExtras, readGift, readGiftCode, readNewPassword, readPayStart, readProfile, readPromo, readProof, readReview, readSignUp, readTip, readTransfer, readUnsub } from '@/features/mobile/account-input';
import { readChoices } from '@/features/mobile/contract';
import { artworkResponse, saveArtwork, sentLabel } from '../artwork';
import { uploadKey } from '@almash/kit/uploads/server';
import { once } from '../uploads';
import { noteDevice, queueAccountEmail, securityNotice, type Account } from '../account';
import { almashApp, provenSession } from '../almash-login';
import { captureBody, cleanConfig } from '../capture';
import { Refusal, rpc } from '../db';
import { receiptPdf } from '../pdf';
import { documentResponse } from '../documents';
import { readUnsubscribe } from '../links';
import { beginBalance, beginGift, beginInvoice, beginPayment, beginTip, cardsOff, giftLeft, settleLink, tellTransfer, spendGift } from '../pay-core';
import { giftAmounts, giftBy, giftState, invoiceBy, invoiceFile } from '../invoice';
import { GIFT_MOVE, giftLine } from '@/features/pay/gift-words';
import { clientIp, readJson } from '../request';
import { deliveryPhoto, deliveryProof, deliveryReport } from '../routes';
import { siteData, siteDataFresh } from '../site';
import type { MobileCtx, MobileModule } from './ctx';
import { unsentFromApp } from '@/server/unsent';

// REQ-094 native app, account area. Routes: src/features/mobile/routes-account.ts. Every write calls the same database
// function the website's page calls (account_update, pay_begin, proof_answer ...), so no rule lives twice.
//
// Bot check: the website uses Cloudflare Turnstile, which needs a browser page. The app has no page, and the kit has no
// app attestation, so the public routes use: the honeypot field, a tight limit per address (route table), a second limit
// per address and per email for sign-up, link and reset (the website's own buckets), and the website's own per-address
// bucket for the forms. Attestation (App Attest, Play Integrity) is the stronger step and is an owner decision.

const sha = (v: string) => createHash('sha256').update(v).digest('hex');
const BUSY = 'That is a lot of tries in a short time. Wait a few minutes and try again.';
const SENT = 'If that address can sign in, a link is on its way. Check your email.';
const RESET_SENT = 'If that address has an account, a link to choose a new password is on its way.';
const CONFIRM_SENT = 'Check your email for the link that confirms your address.';
const BAD_LINK = 'That link has expired or was already used. Ask for a new one.';
const ALMASH_AGAIN = customerSignInNotice('expired')!;
const NO_PAGE = 'This link is not valid any more. Open the link in a newer email from us.';
const money = (c: number | null | undefined) => (typeof c === 'number' ? c : null);

/** True when this address (or this email) has made too many tries in 15 minutes. Fails closed. */
async function tooMany(ctx: MobileCtx, scope: string, email: string, max: number): Promise<boolean> {
  const key = await addressKey(clientIp(ctx.req), env.visitorSalt);
  const keys = [key ? `auth:${scope}:${key}` : null, email ? `auth:${scope}:e:${sha(email).slice(0, 24)}` : null].filter((k): k is string => !!k);
  for (const k of keys) if ((await rpc<boolean>('rate_check', { p_key: k, p_max: max, p_window: '15 minutes' }).catch(() => false)) === false) return true;
  return keys.length === 0;
}
const owedWords = (site: Awaited<ReturnType<typeof siteData>>) => ({ cardsOff: cardsOff(), etransferEmail: setting(site, 'etransfer_email') });
/** The hourly buckets of the website's actions (pay, promo, change, proof, review): same names, same limits. */
async function busy(ctx: MobileCtx, scope: string, max: number): Promise<boolean> {
  const key = await addressKey(clientIp(ctx.req), env.visitorSalt);
  return !!key && (await rpc<boolean>('rate_check', { p_key: `${scope}:${key}`, p_max: max, p_window: '1 hour' }).catch(() => false)) === false;
}
const slow = (ctx: MobileCtx) => ctx.fail('That is a lot of tries in a short time. Wait a little and try again.', 'rate', 429);
const said = (e: unknown, fallback: string) => (e instanceof Refusal ? e.message : fallback);

async function account(authId: string): Promise<Account | null> {
  const data = await rpc<Omit<Account, 'authId'> | null>('account_data', { p_auth: authId });
  return data ? { ...data, authId } : null;
}

/** After the auth service proved the person: link or make the account, mint a phone session. */
async function startSession({ user, firstProof }: AuthSession, platform: 'ios' | 'android', device: string): Promise<string> {
  const a = await rpc<{ id: string; new: boolean; name: string | null; auth: string }>('advertiser_link', { p_auth: user.id, p_email: user.email, p_name: user.name ?? null });
  if (a.new) await queueAccountEmail('advertiser_account_created', user.email, { name: a.name ?? user.name ?? '', url: `${setting(await siteData(), 'site_origin')}/account` }, `acct:${a.id}`).catch(() => undefined);
  if (firstProof) await rpc('mobile_sessions_end_all', { p_auth: a.auth });
  const t = randomBytes(32).toString('base64url');
  await rpc('mobile_session_create', { p_auth: a.auth, p_hash: sha(t), p_platform: platform, p_device: device });
  await noteDevice(a.auth, device, platform);
  return t;
}

const pdfResponse = (pdf: unknown, name: string) => new Response(pdf as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${name}"`,
  'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
type Receipt = Parameters<typeof receiptPdf>[0];
const receiptName = (r: Receipt & { status?: string; number?: string }) => `adrunners-${r.status === 'paid' ? 'receipt' : 'invoice'}-${r.number}.pdf`;

interface Mine { id: string; number: string; status: string; [k: string]: unknown }

export const accountModule: MobileModule = async (ctx) => {
  const { req, params, authId } = ctx;
  const key = `${ctx.route.method} ${ctx.route.path}`;
  switch (key) {
    // ---------- sign-in steps ----------
    case 'GET /address': return ctx.ok(addressHelp(ctx.url.searchParams));
    case 'GET /auth/options': {
      const [site, a] = await Promise.all([siteData(), auth()]);
      const on = (k: string) => site.settings[k] !== false;
      // Google sign-in needs the platform's own Google SDK (no browser page is allowed in the app): not offered until that is built.
      return ctx.ok({ open: !!a, password: !!a && on('signin_password'), link: !!a && on('signin_email_link'), google: false, almash: !!a });
    }
    case 'POST /auth/sign-up': {
      const r = readSignUp(await readJson(req));
      if (!r.ok) return ctx.fail(r.message, 'bad_request', 400);
      if (r.v.trap) return ctx.ok({ message: CONFIRM_SENT });
      const [a, site] = await Promise.all([auth(), siteData()]);
      if (!a || site.settings.signin_password === false) return ctx.fail(WORDS.down, 'refused', 503);
      if (await tooMany(ctx, 'up', r.v.email, 5)) return ctx.fail(BUSY, 'rate', 429);
      const s = await a.signUp(r.v.email, r.v.name);
      if (!s.ok && s.reason !== 'exists') return ctx.fail(s.message, 'refused', 422);
      // one confirmation email per sign-up; an address that already has an account gets a sign-in link instead, and the answer is the same
      const base = setting(site, 'site_origin');
      if (s.ok) await queueAccountEmail('account_confirm_email', r.v.email, { name: r.v.name, url: `${base}/auth/confirm?t=${s.value.tokenHash}&k=signup&next=/account/password`, minutes: '60' }, `confirm:${s.value.tokenHash.slice(0, 24)}`);
      else { const m = await a.magicLink(r.v.email); if (m.ok) await queueAccountEmail('account_sign_in_link', r.v.email, { url: `${base}/auth/confirm?t=${m.value.tokenHash}&k=${m.value.kind}`, minutes: '60' }, `magic:${m.value.tokenHash.slice(0, 24)}`); }
      return ctx.ok({ message: CONFIRM_SENT });
    }
    case 'POST /auth/email-link': {
      const r = readEmail(await readJson(req));
      if (!r.ok) return ctx.fail(r.message, 'bad_request', 400);
      const [a, site] = await Promise.all([auth(), siteData()]);
      if (!a || site.settings.signin_email_link === false) return ctx.fail(WORDS.down, 'refused', 503);
      if (r.v.trap) return ctx.ok({ message: SENT });
      if (await tooMany(ctx, 'link', r.v.email, 5)) return ctx.fail(BUSY, 'rate', 429);
      const m = await a.magicLink(r.v.email);
      if (!m.ok && m.reason === 'down') return ctx.fail(m.message, 'refused', 503);
      if (m.ok) await queueAccountEmail('account_sign_in_link', r.v.email, { url: `${setting(site, 'site_origin')}/auth/confirm?t=${m.value.tokenHash}&k=${m.value.kind}`, minutes: '60' }, `magic:${m.value.tokenHash.slice(0, 24)}`);
      return ctx.ok({ message: SENT });
    }
    case 'POST /auth/reset': {
      const r = readEmail(await readJson(req));
      if (!r.ok) return ctx.fail(r.message, 'bad_request', 400);
      const a = await auth();
      if (!a) return ctx.fail(WORDS.down, 'refused', 503);
      if (r.v.trap) return ctx.ok({ message: RESET_SENT });
      if (await tooMany(ctx, 'reset', r.v.email, 5)) return ctx.fail(BUSY, 'rate', 429);
      const m = await a.recovery(r.v.email);
      if (!m.ok) return ctx.fail(m.message, 'refused', 503);
      if (m.value) await queueAccountEmail('account_password_reset', r.v.email, { url: `${setting(await siteData(), 'site_origin')}/auth/confirm?t=${m.value.tokenHash}&k=recovery`, minutes: '60' }, `reset:${m.value.tokenHash.slice(0, 24)}`);
      return ctx.ok({ message: RESET_SENT });
    }
    case 'POST /auth/confirm': {
      // The one-time token is used only when the person presses the button on the confirm screen (a mail scanner never spends it).
      const c = readConfirm(await readJson(req));
      if (!c) return ctx.fail(BAD_LINK, 'bad_request', 400);
      const a = await auth();
      if (!a) return ctx.fail(WORDS.down, 'refused', 503);
      const v = await a.verify(c.t, c.k);
      if (!v.ok) return ctx.fail(BAD_LINK, 'refused', 422);
      const token = await startSession(v.value, c.platform, c.device);
      // a recovery link and the link of a sign-up go on to the password step, which needs the auth service's short-lived token (kept in memory in the app)
      return ctx.ok({ token, expires_in_days: 90, reset: c.k !== 'magiclink' ? v.value.accessToken : null });
    }

    case 'POST /auth/almash': {
      // the Almash login (REQ-114): the phone's browser went to the hub; the app trades its one-time code and verifier here
      const c = readAlmash(await readJson(req));
      if (!c) return ctx.fail(ALMASH_AGAIN, 'bad_request', 400);
      if (await tooMany(ctx, 'almash', '', 20)) return ctx.fail(BUSY, 'rate', 429);
      const who = await almashApp(c);
      if (!who) return ctx.fail(ALMASH_AGAIN, 'auth', 401);
      const s = await provenSession(who.email);
      if (!s.ok) return ctx.fail(customerSignInNotice(s.reason)!, 'refused', 503);
      try { return ctx.ok({ token: await startSession(s.session, c.platform, c.device), expires_in_days: 90 }); }
      catch (e) { if (e instanceof Refusal) return ctx.fail(customerSignInNotice('closed')!, 'refused', 403); throw e; }
    }

    // ---------- my account ----------
    case 'GET /account': {
      const [a, site] = await Promise.all([account(authId!), siteData()]);
      if (!a) return ctx.fail('Your session ended. Sign in again.', 'auth', 401);
      const { authId: _a, ...rest } = a;
      return ctx.ok({ ...rest, gift_cards: a.gift_cards.map((g) => ({ ...g, line: giftLine(g) })), owed: owedList(a.owed, owedWords(site)),
        bookings: a.bookings.map((b) => ({ ...b, quote_cents: money(b.quote_cents), tax_cents: money(b.tax_cents), total_cents: b.quote_cents === null ? null : b.quote_cents + (b.tax_cents ?? 0) })),
        notices: a.notices.slice(0, 50).map((n) => ({ ...n, title: (isEmailCode(n.code) && NOTICE_TITLE[n.code]) || 'Update' })),
        reward_lines: a.rewards ? rewardLines(a.rewards) : [],
        max_mb: Math.min(Number(site.settings.artwork_max_mb) || 25, 25), support_email: writeTo(setting(site, 'support_email')).text });
    }
    case 'POST /account/profile': {
      try { await rpc('account_update', { p_auth: authId!, p: readProfile(await readJson(req)) }); return ctx.ok({ message: 'Saved.' }); }
      catch (e) { return ctx.fail(said(e, 'That did not save. Try again in a moment.'), 'refused', 422); }
    }
    case 'POST /account/card/forget': {
      await rpc('card_forget', { p_auth: authId! });
      return ctx.ok({});
    }
    case 'POST /account/sign-out-everywhere': {
      await rpc('mobile_sessions_end_all', { p_auth: authId! });
      await rpc('push_device_remove', { p_auth: authId!, p_token: null }).catch(() => undefined);
      return ctx.ok({});
    }
    case 'POST /account/extras': {
      try { await rpc('account_extras', { p_auth: authId!, p: readExtras(await readJson(req)) }); return ctx.ok({ message: 'Saved.' }); }
      catch (e) { return ctx.fail(said(e, 'That did not save. Try again in a moment.'), 'refused', 422); }
    }
    case 'GET /account/search': {
      try { return ctx.ok({ groups: await searchAccount(authId!, ctx.url.searchParams.get('q') ?? '') }); }
      catch { return ctx.fail('Your records did not load. Try again in a moment.', 'refused', 500); }
    }
    case 'GET /account/export': {
      const data = await rpc('advertiser_export', { p_auth: authId! }).catch(() => null);
      return data ? new Response(JSON.stringify(data, null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': 'attachment; filename="adrunners-my-data.json"', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } }) : ctx.fail('That could not be made. Try again.', 'not_found', 404);
    }
    case 'POST /account/delete': {
      // Refused in plain words while a paid run is not delivered; otherwise the details are erased and every phone is signed out.
      const a = await account(authId!);
      if (!a) return ctx.fail('Your session ended. Sign in again.', 'auth', 401);
      if (await tooMany(ctx, 'delete', a.email, 5)) return ctx.fail(BUSY, 'rate', 429);
      let gone: { email: string | null; name: string | null; also: string[] };
      try { gone = await rpc<typeof gone>('account_delete', { p_auth: a.authId, p: { confirm: readDelete(await readJson(req)) } }); }
      catch (e) { return ctx.fail(said(e, 'That did not work. Try again in a moment.'), 'refused', 422); }
      for (const id of [a.authId, ...gone.also]) await (await auth())?.deleteUser(id).catch(() => false);
      if (gone.email) await queueAccountEmail('account_deleted', gone.email, { name: gone.name ?? '' }, `deleted:${a.id}`).catch(() => undefined);
      await rpc('mobile_sessions_end_all', { p_auth: a.authId }).catch(() => undefined);
      await rpc('push_device_remove', { p_auth: a.authId, p_token: null }).catch(() => undefined);
      return ctx.ok({});
    }
    case 'POST /account/password': {
      const r = readNewPassword(await readJson(req));
      if (!r.ok) return ctx.fail(r.message, 'bad_request', 400);
      const [a, ad] = await Promise.all([account(authId!), auth()]);
      if (!a || !ad || !r.v.reset) return ctx.fail(WORDS.expired, 'refused', 422);
      const s = await ad.setPassword(r.v.reset, r.v.password);
      if (!s.ok) return ctx.fail(s.message, 'refused', 422);
      // a new password ends every phone session of this person, then this phone gets a fresh one
      await rpc('mobile_sessions_end_all', { p_auth: a.authId });
      const t = randomBytes(32).toString('base64url');
      await rpc('mobile_session_create', { p_auth: a.authId, p_hash: sha(t), p_platform: r.v.platform, p_device: r.v.device });
      await securityNotice(a.authId, { what: 'Your password was changed', when: new Date().toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'long', timeStyle: 'short' }) }, `pw:${a.id}:${Math.floor(Date.now() / 60_000)}`);
      return ctx.ok({ token: t, expires_in_days: 90 });
    }
    case 'POST /artwork': {
      // The same checks as the website (size from the request first, the type from the file's own bytes, the minimum size).
      const maxMb = Math.min(Number(await rpc<number>('setting_int', { p_key: 'artwork_max_mb', p_default: 25 })) || 25, 25);
      const declared = Number(req.headers.get('content-length') ?? '0');
      if (!declared || declared > maxMb * 1024 * 1024 + 64 * 1024) return ctx.fail(`The file is larger than ${maxMb} MB.`, 'bad_request', 413);
      if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return ctx.fail('The file could not be read. Try again.', 'bad_request', 400);
      const key = await addressKey(clientIp(req), env.visitorSalt);
      if ((await rpc<boolean>('rate_check', { p_key: `artwork:${authId}:${key ?? 'x'}`, p_max: 60, p_window: '1 hour' }).catch(() => false)) === false) return ctx.fail('That is a lot of uploads in a short time. Wait a little and try again.', 'rate', 429);
      let form: FormData;
      try { form = await req.formData(); } catch { return ctx.fail('The file could not be read. Try again.', 'bad_request', 400); }
      const file = form.get('file');
      if (!(file instanceof File)) return ctx.fail('Pick a file to upload.', 'bad_request', 400);
      const out = await once(authId!, 'artwork', uploadKey(req.headers), () => saveArtwork({ authId: authId! }, String(form.get('booking_id') ?? ''), file, maxMb, sentLabel(form)));
      return out.ok ? ctx.ok({ id: out.id }) : ctx.fail(out.message, 'refused', out.status);
    }
    case 'GET /artwork/:id/file': return artworkResponse({ authId: authId! }, ctx.id ?? '');
    case 'GET /documents/:id/file': return documentResponse({ authId: authId! }, ctx.id ?? '');
    case 'GET /receipt/:number/file': {
      const n = params.number ?? '';
      if (!/^AR-[0-9]{3,8}$/.test(n)) return ctx.fail('That receipt was not found.', 'not_found', 404);
      const r = await rpc<(Receipt & { status?: string; number?: string }) | null>('receipt_for', { p_auth: authId!, p_token: null as unknown as string, p_number: n }).catch(() => null);
      return r ? pdfResponse(await receiptPdf(r), receiptName(r)) : ctx.fail('That receipt was not found.', 'not_found', 404);
    }
    case 'GET /my-request/:token/receipt': {
      const t = params.token ?? '';
      if (!REQUEST_TOKEN.test(t)) return ctx.fail(NO_PAGE, 'not_found', 404);
      const r = await rpc<(Receipt & { status?: string; number?: string }) | null>('receipt_for', { p_auth: null as unknown as string, p_token: t }).catch(() => null);
      return r ? pdfResponse(await receiptPdf(r), receiptName(r)) : ctx.fail(NO_PAGE, 'not_found', 404);
    }

    case 'GET /my-request/:token/delivery': return ctx.ok(await deliveryProof(params.token ?? ''));
    case 'GET /my-request/:token/delivery/report': return deliveryReport(params.token ?? '');
    case 'GET /my-request/:token/delivery/photo/:photo': return deliveryPhoto(params.token ?? '', params.photo ?? '', ctx.url.searchParams.has('s'));

    // ---------- the slot request and the public forms ----------
    case 'GET /request/options': {
      const site = await siteDataFresh();
      const card = rateCard(site);
      return ctx.ok({
        areas: site.areas.map((a) => ({ slug: a.slug, name: a.name, runs: a.runs, near: a.near })), slot_types: site.slot_types, industries: site.industries, card, kinds: requestKinds(site).map((k) => ({ code: k.code, label: k.label, detail: `${k.line}. ${kindLine(k, KINDS_WORDS)}`, open: k.open })), waitlist: site.settings.waitlist_on !== false,
        bundle_tiers: Array.isArray(site.settings.bundle_tiers) ? site.settings.bundle_tiers : [], months_max: Number(site.settings.campaign_months_max) || 12,
        reply_promise: setting(site, 'reply_promise'), estimate_note: setting(site, 'estimate_note'), support_email: writeTo(setting(site, 'support_email')).text, phone: setting(site, 'phone') });
    }
    case 'POST /request/estimate': {
      const site = await siteData();
      const config = cleanConfig(((await readJson(req)) ?? {}).config, site);
      return config ? ctx.ok({ ...estimate(rateCard(site), config), nudge: printNudge(rateCard(site), config) }) : ctx.fail('That estimate could not be read.', 'bad_request', 400);
    }
    case 'POST /request/draft': {
      const body = (await readJson(req, 2_000)) ?? {};
      const s = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
      if (s(body.website, 200)) return ctx.ok({});
      await rpc('request_draft_save', { p: { email: s(body.email, 254), name: s(body.name, 120), area: s(body.area, 60), run_id: s(body.run_id, 36), promo: s(body.promo, 24) } }).catch(() => undefined);
      return ctx.ok({});
    }
    case 'POST /forms/lead': {
      const body = await readJson(req);
      if (!body || !['contact', 'estimate', 'slot_request', 'place_lead', 'partner_signup'].includes(String(body.kind))) return ctx.fail('The form could not be read. Try again.', 'bad_request', 400);
      if (typeof body.website === 'string' && body.website.trim()) return ctx.ok({});
      // the website's own per-address bucket, shared with the web forms
      const key = await addressKey(clientIp(req), env.visitorSalt);
      const { LIMITS } = await import('@almash/kit/security');
      if (key && (await rpc<boolean>('rate_check', { p_key: `capture:${key}`, p_max: LIMITS.visitorWrite.limit, p_window: LIMITS.visitorWrite.window }).catch(() => false)) === false) return ctx.fail('That is a lot of requests in a short time. Wait a little and try again, or email us.', 'rate', 429);
      const res = await captureBody({ ...body, path: '/app' }, key);
      const j = (await res.json().catch(() => null)) as { ok?: boolean; message?: string; number?: string | null; token?: string | null } | null;
      return j?.ok ? ctx.ok({ number: j.number ?? null, token: j.token ?? null }) : ctx.fail(j?.message ?? 'We could not send that just now. Try again in a moment, or email us.', res.status === 429 ? 'rate' : 'refused', res.status || 503);
    }

    case 'POST /forms/typed': { await unsentFromApp((await readJson(req, 2_000)) ?? {}); return ctx.ok({}); }

    // ---------- token pages ----------
    case 'GET /my-request/:token': {
      const t = params.token ?? '';
      if (!REQUEST_TOKEN.test(t)) return ctx.fail(NO_PAGE, 'not_found', 404);
      const [r, tip, agreement, site] = await Promise.all([rpc<Mine | null>('my_request', { p_token: t }), rpc<TipOffer | null>('my_tip', { p_token: t }), rpc<{ body: string } | null>('agreement_current', { p_kind: 'advertising_terms' }), siteData()]);
      if (!r) return ctx.fail(NO_PAGE, 'not_found', 404);
      const terms = toBlocks(agreement?.body ?? '').filter((b) => b.t !== 'title').map((b) => ({ t: b.t, text: b.text }));
      const notices = ((r.notices as Array<{ code: string; at: string }>) ?? []).map((n) => ({ at: n.at, title: isEmailCode(n.code) ? NOTICE_TITLE[n.code] ?? 'Update' : 'Update' }));
      return ctx.ok({ ...r, problem_kinds: PROBLEM_KINDS.map((id) => ({ id, ...PROBLEMS[id] })), owed: owedList(r.owed as Owed[], owedWords(site)), stop: quoteStop(r as never), told: Number(r.balance_cents) > 0 ? transferWords(r.etransfer as Told | null) : null, tip: tip ? { ...tip, ...tipWords(tip) } : null, notices, terms, reply_promise: setting(site, 'reply_promise'), estimate_note: setting(site, 'estimate_note'), support_email: writeTo(setting(site, 'support_email')).text });
    }
    case 'POST /my-request/:token/pay': {
      const t = params.token ?? '';
      const p = readPayStart(await readJson(req));
      if (!REQUEST_TOKEN.test(t)) return ctx.fail('That request was not found.', 'not_found', 404);
      if (!p.ok) return ctx.fail(p.message, 'bad_request', 400);
      if (await busy(ctx, 'pay', 20)) return slow(ctx);
      const ip = clientIp(req);
      const r = await beginPayment({ token: t, signer: p.v.signer, saved: p.v.saved, keepCard: p.v.keepCard }, { ip: ip === 'unknown' ? null : ip, ua: req.headers.get('user-agent')?.slice(0, 400) ?? null });
      return r.ok ? ctx.ok({ message: r.message, link: r.link ?? null }) : ctx.fail(r.message, 'refused', 422);
    }
    case 'POST /my-request/:token/balance': {
      const t = params.token ?? '';
      if (!REQUEST_TOKEN.test(t)) return ctx.fail('That request was not found.', 'not_found', 404);
      if (await busy(ctx, 'pay', 20)) return slow(ctx);
      const r = await beginBalance(t);
      return r.ok ? ctx.ok({ message: r.message, link: r.link ?? null }) : ctx.fail(r.message, 'refused', 422);
    }
    case 'POST /my-request/:token/tip': {
      const t = params.token ?? '';
      const p = readTip((await readJson(req)) ?? {});
      if (!REQUEST_TOKEN.test(t)) return ctx.fail('That request was not found.', 'not_found', 404);
      if (!p) return ctx.fail('Pick an amount, or type one in dollars.', 'bad_request', 400);
      if (await busy(ctx, 'pay', 20)) return slow(ctx);
      const r = await beginTip({ token: t, ...p });
      return r.link ? ctx.ok({ link: r.link }) : ctx.fail(r.message, 'refused', 422);
    }
    case 'POST /my-request/:token/promo': {
      const t = params.token ?? '';
      if (!REQUEST_TOKEN.test(t)) return ctx.fail('That request was not found.', 'not_found', 404);
      if (await busy(ctx, 'promo', 15)) return slow(ctx);
      const p = readPromo(await readJson(req));
      try { await rpc('promo_apply', { p_token: t, p }); return ctx.ok({ message: p.remove ? 'The code is off. Your total is updated.' : 'Code added. Your total is updated.' }); }
      catch (e) { return ctx.fail(said(e, 'That did not save. Try again in a moment.'), 'refused', 422); }
    }
    case 'POST /my-request/:token/change': {
      const t = params.token ?? '';
      const c = readChange(await readJson(req));
      if (!REQUEST_TOKEN.test(t)) return ctx.fail('That request was not found.', 'not_found', 404);
      if (!c) return ctx.fail('Pick what you would like.', 'bad_request', 400);
      if (await busy(ctx, 'change', 10)) return slow(ctx);
      try {
        const r = await rpc<{ cancelled?: boolean }>('change_ask_create', { p_token: t, p: c });
        return ctx.ok({ message: r.cancelled ? 'Your request is cancelled. Nothing was charged.' : 'Thank you. Your request is with our team and we answer within 1 business day.' });
      } catch (e) { return ctx.fail(said(e, 'That did not send. Try again in a moment.'), 'refused', 422); }
    }
    case 'POST /my-request/:token/problem': {
      const t = params.token ?? '';
      if (!REQUEST_TOKEN.test(t)) return ctx.fail('That request was not found.', 'not_found', 404);
      const b = ((await readJson(req)) ?? {}) as Record<string, unknown>;
      if (!isProblemKind(b.kind)) return ctx.fail('Pick what it is about.', 'bad_request', 400);
      if (await busy(ctx, 'change', 10)) return slow(ctx);
      try {
        await rpc('incident_report', { p_token: t, p: { kind: b.kind, body: String(b.body ?? '').slice(0, 4000) } });
        return ctx.ok({ message: PROBLEM_THANKS });
      } catch (e) { return ctx.fail(said(e, 'That did not send. Try again in a moment.'), 'refused', 422); }
    }
    case 'POST /my-request/:token/answer':
    case 'POST /my-request/:token/offer': {
      const t = params.token ?? '', offer = key.endsWith('/offer');
      if (!REQUEST_TOKEN.test(t)) return ctx.fail('That request was not found.', 'not_found', 404);
      if (await busy(ctx, 'change', 10)) return slow(ctx);
      const b = ((await readJson(req)) ?? {}) as Record<string, unknown>;
      try {
        if (offer) await rpc('change_offer_answer', { p_token: t, p: { accept: b.accept === true } });
        else await rpc('booking_info_answer', { p_token: t, p: { answer: String(b.answer ?? '').slice(0, 2000) } });
        return ctx.ok({ message: offer ? offerThanks(b.accept === true) : INFO_THANKS });
      } catch (e) { return ctx.fail(said(e, 'That did not save. Try again in a moment.'), 'refused', 422); }
    }
    case 'POST /my-request/:token/proof': {
      const t = params.token ?? '';
      if (!REQUEST_TOKEN.test(t)) return ctx.fail('That request was not found.', 'not_found', 404);
      if (await busy(ctx, 'proof', 20)) return slow(ctx);
      const p = readProof(await readJson(req));
      try {
        await rpc('proof_answer', { p_token: t, p });
        return ctx.ok({ message: p.approve ? 'Thank you. Your proof is approved and goes to print.' : 'Thank you. We are making the changes and send you a new proof.' });
      } catch (e) { return ctx.fail(said(e, 'That did not save. Try again in a moment.'), 'refused', 422); }
    }
    case 'GET /pay/:token': {
      const t = params.token ?? '';
      if (!isLinkToken(t) || !PAY_TOKEN.test(t)) return ctx.fail(NO_PAGE, 'not_found', 404);
      let f = await payLinkFacts(payDb, t);
      if (!f) return ctx.fail(NO_PAGE, 'not_found', 404);
      let setup: ReturnType<typeof payments> | null = null;
      try { setup = payments(); } catch { setup = null; }
      // the same as the pay page: the card form opened again when it was over, and never a form while a payment is checked
      const now = setup ? await payLinkNow(setup.adapter, payDb, t, f, () => settleLink(t)) : null;
      if (now?.checking) return ctx.fail('Your payment is being checked. Please do not pay again. We email you when it is done.', 'refused', 409);
      f = now?.facts ?? f;
      const v = await rpc<{ number: string; plan?: boolean; title?: string; reference?: string; tip?: boolean; held?: boolean; extra?: boolean; paid_up?: boolean; paid_before_cents?: number; etransfer?: Told | null; token: string; status: string; area: string | null; run_date: string | null; slot_type?: string; quantity?: number | null; quote_cents?: number; tax_cents?: number; total_cents: number; side?: 'invoice' | 'gift'; name?: string } | null>('pay_view', { p_token_sha256: await linkTokenHash(t) }) ?? await rpc<never>('plan_pay_view', { p_token_sha256: await linkTokenHash(t) });
      if (!v) return ctx.fail(NO_PAGE, 'not_found', 404);
      const intent = now?.intent;
      const site = await siteData();
      let mode: 'paid' | 'held' | 'closed' | 'card' | 'etransfer' | 'unavailable' = f.status === 'paid' || (f.status !== 'open' && !v.held && v.paid_up) ? 'paid' : v.held ? 'held' : f.status !== 'open' ? 'closed' : 'unavailable';
      let card: ReturnType<typeof readDropInToken> = null;
      let transfer: { steps: string[] | null; email: string; reference: string } | null = null;
      const cards = !!setup && setup.provider !== 'off';
      const steps = v.plan ? null : eTransferSteps({ email: setting(site, 'etransfer_email'), reference: v.reference ?? v.number, amountCents: v.total_cents });
      const ways = { steps: steps ? steps.steps : null, email: writeTo(setting(site, 'support_email')).text, reference: v.reference ?? v.number };
      if (mode === 'unavailable') {
        if (setup?.provider === 'airwallex' && intent?.clientSecret) { card = readDropInToken(intent.clientSecret); if (card) mode = 'card'; }
        else if (!v.plan && !cards) { mode = 'etransfer'; transfer = ways; }
        // beside the card, when Settings has the address
        if (cards && steps) transfer = ways;
      }
      const tell = !v.plan && v.status !== 'cancelled' && (mode === 'etransfer' || !!transfer || (mode === 'closed' && (!cards || !!steps)));
      const told = transferWords(v.etransfer);
      const gifts = !v.side && !v.plan && !v.tip && f.status === 'open' && !told?.waiting && (await giftState()) !== 'off';
      return ctx.ok({ ...v, mode, card, etransfer: transfer, tell, told, gifts });
    }
    case 'POST /pay/:token/transfer': {
      const t = params.token ?? '';
      if (!PAY_TOKEN.test(t)) return ctx.fail(NO_PAGE, 'not_found', 404);
      if (await busy(ctx, 'etransfer', 10)) return slow(ctx);
      const p = readTransfer((await readJson(req)) ?? {});
      if (!p) return ctx.fail('Enter the amount you sent, in dollars.', 'refused', 422);
      const r = await tellTransfer(t, p);
      return r.ok ? ctx.ok({ message: r.message }) : ctx.fail(r.message, 'refused', 422);
    }
    case 'POST /pay/:token/settle': {
      const t = params.token ?? '';
      if (!PAY_TOKEN.test(t)) return ctx.fail(NO_PAGE, 'not_found', 404);
      if (await busy(ctx, 'pay-settle', 60)) return slow(ctx);
      const r = await settleLink(t);
      return r.ok ? ctx.ok({ message: r.message }) : ctx.fail(r.message || 'The payment could not be confirmed.', 'refused', 422);
    }
    case 'POST /pay/:token/gift': {
      const t = params.token ?? '';
      if (!PAY_TOKEN.test(t)) return ctx.fail(NO_PAGE, 'not_found', 404);
      if (await busy(ctx, 'gift-code', 10)) return slow(ctx);
      const r = await spendGift(t, readGiftCode(((await readJson(req)) ?? {}) as Record<string, unknown>));
      return r.ok ? ctx.ok({ go: r.go }) : ctx.fail(r.message, 'refused', 422);
    }
    // an invoice and a gift card (0195), by the long link of their page
    case 'GET /invoice/:token': {
      const i = await invoiceBy(params.token ?? '');
      return i ? ctx.ok({ ...i, told: transferWords(i.etransfer) }) : ctx.fail(NO_PAGE, 'not_found', 404);
    }
    case 'GET /invoice/:token/file': return (await invoiceFile(params.token ?? '')) ?? ctx.fail(NO_PAGE, 'not_found', 404);
    case 'GET /gift-cards/:token': {
      const g = await giftBy(params.token ?? '');
      return g ? ctx.ok({ ...g, line: giftLine(g), told: transferWords(g.etransfer), moves: g.moves.map((m) => ({ ...m, what: GIFT_MOVE[m.kind] ?? m.kind })) }) : ctx.fail(NO_PAGE, 'not_found', 404);
    }
    case 'POST /invoice/:token/pay':
    case 'POST /gift-cards/:token/pay': {
      const t = params.token ?? '';
      if (!REQUEST_TOKEN.test(t)) return ctx.fail(NO_PAGE, 'not_found', 404);
      if (await busy(ctx, 'pay', 20)) return slow(ctx);
      const r = key.startsWith('POST /invoice') ? await beginInvoice(t) : await beginGift({ token: t });
      return r.ok ? ctx.ok({ message: r.message, link: r.link ?? null }) : ctx.fail(r.message, 'refused', 422);
    }
    case 'GET /gift-cards': {
      const state = await giftState();
      return state === 'off' ? ctx.fail('Gift cards are not on sale right now.', 'not_found', 404) : ctx.ok({ on: state === 'on', ...giftAmounts(await siteData()) });
    }
    case 'POST /gift-cards': {
      const g = readGift(((await readJson(req)) ?? {}) as Record<string, unknown>);
      if (g.trap) return ctx.ok({ link: null });
      if (await busy(ctx, 'gift-buy', 10)) return slow(ctx);
      const r = await beginGift(g.p);
      return r.link ? ctx.ok({ link: r.link }) : ctx.fail(r.message, 'refused', 422);
    }
    case 'POST /gift-cards/balance': {
      if (await busy(ctx, 'gift-code', 10)) return slow(ctx);
      const r = await giftLeft(readGiftCode(((await readJson(req)) ?? {}) as Record<string, unknown>));
      return r.ok ? ctx.ok({ message: r.message }) : ctx.fail(r.message, 'refused', 422);
    }
    case 'GET /review/:token': {
      const t = params.token ?? '';
      const r = REQUEST_TOKEN.test(t) ? await rpc<{ number: string; area: string | null; run_date: string | null; delivered: boolean; rating: number | null; body: string | null; public_url: string | null } | null>('review_get', { p_token: t }) : null;
      return r ? ctx.ok(r) : ctx.fail(NO_PAGE, 'not_found', 404);
    }
    case 'POST /review/:token': {
      const t = params.token ?? '';
      const p = readReview(await readJson(req));
      if (!REQUEST_TOKEN.test(t)) return ctx.fail('That request was not found.', 'not_found', 404);
      if (!p) return ctx.fail('Pick how many stars.', 'bad_request', 400);
      if (await busy(ctx, 'review', 10)) return slow(ctx);
      try {
        const r = await rpc<{ rating: number; public_url: string | null }>('review_submit', { p_token: t, p });
        return ctx.ok({ message: r.rating >= 4 ? 'Thank you. We are glad it went well.' : 'Thank you. A person on our team reads every review and will be in touch.', public_url: r.public_url });
      } catch (e) { return ctx.fail(said(e, 'That did not save. Try again in a moment.'), 'refused', 422); }
    }
    case 'GET /notifications/:token': {
      const t = params.token ?? '';
      const v = REQUEST_TOKEN.test(t) ? await rpc<Record<string, unknown> | null>('notify_by_token', { p_token: t }).catch(() => null) : null;
      if (!v) return ctx.fail('This link is not valid any more. Open the link in a newer email from us, or sign in and open your email choices in your account.', 'not_found', 404);
      const { token: _link, ...view } = v;
      return ctx.ok(view);
    }
    case 'POST /notifications/:token': {
      const t = params.token ?? '';
      const p = readChoices(await readJson(req));
      if (!REQUEST_TOKEN.test(t)) return ctx.fail('This link is not valid any more.', 'not_found', 404);
      if (!p) return ctx.fail('Those choices could not be read.', 'bad_request', 400);
      const key = await addressKey(clientIp(req), env.visitorSalt);
      if (!key || (await rpc<boolean>('rate_check', { p_key: `notify:${key}`, p_max: 20, p_window: '15 minutes' }).catch(() => false)) === false) return slow(ctx);
      try { return (await rpc('notify_by_token', { p_token: t, p })) === null ? ctx.fail('This link is not valid any more.', 'not_found', 404) : ctx.ok({ message: 'Saved.' }); }
      catch (e) { return ctx.fail(said(e, 'That did not save. Try again in a moment.'), 'refused', 422); }
    }
    case 'POST /unsubscribe': {
      const q = readUnsub(await readJson(req));
      const email = q ? readUnsubscribe(q.e, q.s) : null;
      if (!email) return ctx.fail('The unsubscribe link is incomplete. Open it again from the email, or write to us and we will take you off the list.', 'bad_request', 400);
      await rpc('unsubscribe', { p_email: email });
      return ctx.ok({ message: 'We will not send you AdRunners tips and offers again. Emails about a campaign you booked still reach you.' });
    }
    default: return null;
  }
};
