import 'server-only';
import { addressKey } from '@almash/kit/security';
import { adminArchive, adminRead, adminSaveDocument, adminSaveInvestor, adminSendLink, adminVersionGet } from '@almash/kit/investor';
import { changeRows, deskAction } from '@almash/kit/agents';
import { ledgerPdf } from '@almash/kit/ledger/pdf';
import type { HealStatus } from '@almash/kit/heal';
import type { LensOverview } from '@/features/mobile/lens-overview';
import type { ReplyChannelRow } from '@almash/kit/reply-watch/model';
import { investorUpdates } from '@/content/investor-updates';
import { deck } from '@/content/deck';
import { VIEWS, isDay, isView, ledgerCsv, ledgerTables } from '@/features/staff/ledger';
import { agentForm, healBody, investorForm, readLedgerQuery } from '@/features/mobile/routes-staff-ops';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/identity';
import { ADDRESS_SOON } from '@/lib/site-types';
import { agentsAct, agentsOverview } from '../agents';
import { saveArtwork, sentLabel, artworkResponse } from '../artwork';
import { uploadKey } from '@almash/kit/uploads/server';
import { once } from '../uploads';
import { clearAreaMap, saveAreaMap } from '../area-map';
import { publishTermsAs, remindDetailsAs, termsFor } from '../choices';
import { Refusal, rpc } from '../db';
import { emailRules } from '../email-rules';
import { documentResponse } from '../documents';
import { receiptFile, RECEIPT_MAX, saveReceipt } from '../expenses';
import { statementFile } from '../statement';
import { staffDocumentFile } from '../distributor-documents';
import { investorDeps } from '../investor';
import { disputeKitPdf, type Kit } from '../pdf';
import { storedDownload } from '../print-job';
import { readJson } from '../request';
import { addRunPhoto, dropRunPhoto, MAP_MAX, RUN_PHOTO_MAX, saveRouteMap, staffRouteFile } from '../routes';
import { door } from '../staff';
import type { MobileCtx, MobileModule } from './ctx';
import { BUG_SEVERITY_LABEL, BUG_STATUS_LABEL } from '@almash/kit/bug-report';
import { saveBugReport } from '@/server/bug-report';
import { bugPicture } from '@/server/bug-picture';
import { doorStaff } from './staff-auth';

// REQ-094 native app, staff operations. Routes: src/features/mobile/routes-staff-ops.ts. Everything here calls the same
// server function the site page or action calls; the database (door) still decides who may do what. The three pages built
// from kit components (self-healing, investors, deck) and the Admin email rules are Admin only, as on the site.

const said = (e: unknown, fallback = 'That did not save. Try again in a moment.') => (e instanceof Refusal ? e.message : fallback);
const NOT_ADMIN = 'This is for administrators.';
const UUID = /^[0-9a-f-]{36}$/;
const MB = 1024 * 1024;

/** A multipart upload: the declared size first (before any byte is read), then the rate limit, then the form. */
async function readUpload(ctx: MobileCtx, maxBytes: number, scope: string, most = 60): Promise<{ form: FormData } | { fail: Response }> {
  const declared = Number(ctx.req.headers.get('content-length') ?? '0');
  const mb = Math.round(maxBytes / MB);
  if (!declared || declared > maxBytes + 64 * 1024) return { fail: ctx.fail(`The file is larger than ${mb} MB.`, 'bad_request', 413) };
  if (!(ctx.req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return { fail: ctx.fail('The file could not be read. Try again.', 'bad_request', 400) };
  const key = await addressKey(clientIp(ctx.req.headers), env.visitorSalt);
  if ((await rpc<boolean>('rate_check', { p_key: `${scope}:${ctx.staff!.id}:${key ?? 'x'}`, p_max: most, p_window: '1 hour' }).catch(() => false)) === false)
    return { fail: ctx.fail('That is a lot of uploads in a short time. Wait a little and try again.', 'rate', 429) };
  try { return { form: await ctx.req.formData() }; } catch { return { fail: ctx.fail('The file could not be read. Try again.', 'bad_request', 400) }; }
}

const file = (name: string, type: string, body: BodyInit) => new Response(body, { headers: { 'content-type': type, 'content-disposition': `attachment; filename="${name}"`, 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });

export const staffOpsModule: MobileModule = async (ctx) => {
  if (!ctx.route.path.startsWith('/staff/ops/')) return null;
  const s = ctx.staff;
  if (!s) return ctx.fail('Sign in to continue.', 'auth', 401);
  const ds = doorStaff(s);
  const admin = s.role === 'admin';
  const key = `${ctx.route.method} ${ctx.route.path}`;
  const adminOnly = /\/(area-map|terms-publish|email-rules?|heal|heal-act|reply-channels|lens|deck|investors|investors-act|investors-file|investor-version\/:id)$/.test(ctx.route.path);
  if (adminOnly && !admin) return ctx.fail(NOT_ADMIN, 'refused', 403);
  switch (key) {
    case 'GET /staff/ops/ledger': {
      const q = readLedgerQuery(ctx.url.searchParams, isView, isDay);
      if (!q) return ctx.fail('Choose a view.', 'bad_request', 400);
      try {
        const d = await door<Record<string, unknown>>(ds, 'staff_read', 'accounting', q);
        return ctx.ok({ view: q.view, views: VIEWS, from: d.from, to: d.to, currency: d.currency, problems: Number(d.problems) || 0, accounts: Array.isArray(d.accounts) ? d.accounts : [],
          periods: Array.isArray(d.periods) ? d.periods : [], tables: ledgerTables(d) });
      } catch (e) { return ctx.fail(said(e, 'The books could not be read.'), 'refused', 422); }
    }
    case 'GET /staff/ops/ledger-export': {
      const q = readLedgerQuery(ctx.url.searchParams, isView, isDay);
      if (!q) return ctx.fail('Choose a view.', 'bad_request', 400);
      try {
        const d = await door<Record<string, unknown>>(ds, 'staff_read', 'accounting', q);
        const view = q.view as keyof typeof VIEWS;
        const name = `adrunners-${VIEWS[view].toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${String(d.from)}-to-${String(d.to)}`;
        if (ctx.url.searchParams.get('format') === 'pdf') {
          const body = await ledgerPdf(`AdRunners: ${VIEWS[view]}`, `${view === 'tb' || view === 'bs' ? `As of ${String(d.to)}` : `${String(d.from)} to ${String(d.to)}`}, in ${String(d.currency)}`, ledgerTables(d));
          return file(`${name}.pdf`, 'application/pdf', Buffer.from(body));
        }
        return file(`${name}.csv`, 'text/csv; charset=utf-8', ledgerCsv(ledgerTables(d, true)));
      } catch (e) { return ctx.fail(said(e, 'The books could not be read.'), 'refused', 422); }
    }
    case 'GET /staff/ops/dispute/:did/kit': {
      const id = ctx.params.did ?? '';
      if (!/^[A-Za-z0-9_]{3,100}$/.test(id)) return ctx.fail('Not found.', 'not_found', 404);
      const kit = await door<Kit>(ds, 'staff_read', 'dispute_kit', { id }).catch(() => null);
      if (!kit) return ctx.fail('Not found.', 'not_found', 404);
      return file(`dispute-kit-${id}.pdf`, 'application/pdf', Buffer.from(await disputeKitPdf(kit)));
    }
    case 'GET /staff/ops/partner/:id/flyer': {
      const id = ctx.id ?? '';
      if (!UUID.test(id)) return ctx.fail('Not found.', 'not_found', 404);
      try {
        const { flyerPdf } = await import('@/features/partners/flyer');
        const v = await door<{ partner: { business_name: string; code: string; status: string; link: string | null } }>(ds, 'staff_read', 'referral_partner', { id });
        if (v.partner.status !== 'active') return ctx.fail('The flyer is ready once the partner is active.', 'refused', 422);
        if (!v.partner.link) return ctx.fail(ADDRESS_SOON, 'refused', 409);
        const body = await flyerPdf({ business: v.partner.business_name, code: v.partner.code, link: v.partner.link });
        return file(`adrunners-flyer-${v.partner.code.toLowerCase()}.pdf`, 'application/pdf', Buffer.from(body));
      } catch (e) { return ctx.fail(said(e, 'The flyer could not be made.'), 'refused', 422); }
    }
    case 'GET /staff/ops/artwork/:id/file': return artworkResponse({ staffId: s.id }, ctx.id ?? '');
    case 'GET /staff/ops/document/:id/file': return documentResponse({ staffId: s.id }, ctx.id ?? '');
    case 'GET /staff/ops/statement/:id/file': return (await statementFile({ staff: s.id, id: ctx.id ?? '' })) ?? ctx.fail('That statement was not found.', 'not_found', 404);
    case 'GET /staff/ops/distributor-document/:id/file': return staffDocumentFile(ds, ctx.id ?? '');
    case 'GET /staff/ops/print/:id/photo': {
      const f = UUID.test(ctx.id ?? '') ? await door<{ storage_key: string; number: string } | null>(ds, 'staff_read', 'print_photo', { id: ctx.id }).catch(() => null) : null;
      return storedDownload(f, `${f?.number ?? 'order'}-delivery`);
    }
    case 'GET /staff/ops/route-photo/:id/file': return staffRouteFile(ds, 'photo', ctx.id ?? '', ctx.url.searchParams.has('s'));
    case 'GET /staff/ops/route/:id/map': return staffRouteFile(ds, 'map', ctx.id ?? '');
    case 'GET /staff/ops/run-photo/:id/file': return staffRouteFile(ds, 'run', ctx.id ?? '', ctx.url.searchParams.has('s'));
    case 'POST /staff/ops/run-photo': {
      const up = await readUpload(ctx, RUN_PHOTO_MAX, 'runphoto', 240);
      if ('fail' in up) return up.fail;
      if (up.form.get('remove') === '1') {
        const off = await dropRunPhoto(ds, String(up.form.get('id') ?? ''));
        return off.ok ? ctx.ok({ message: 'Photo removed.' }) : ctx.fail(off.message, 'refused', off.status);
      }
      const f = up.form.get('file');
      if (!(f instanceof File)) return ctx.fail('Pick a photo to add.', 'bad_request', 400);
      const out = await once(`staff:${s.id}`, 'run-photo', uploadKey(ctx.req.headers), () => addRunPhoto(ds, String(up.form.get('run_id') ?? ''), f));
      return out.ok ? ctx.ok({ id: out.id }) : ctx.fail(out.message, 'refused', out.status);
    }
    case 'GET /staff/ops/expense/:id/receipt': return receiptFile(ds, ctx.id ?? '');
    case 'POST /staff/ops/expense-receipt': {
      const up = await readUpload(ctx, RECEIPT_MAX, 'receipt', 120);
      if ('fail' in up) return up.fail;
      const f = up.form.get('file');
      if (!(f instanceof File)) return ctx.fail('Pick a file to upload.', 'bad_request', 400);
      const out = await saveReceipt(ds, String(up.form.get('id') ?? ''), f);
      return out.ok ? ctx.ok({ message: 'Receipt saved.' }) : ctx.fail(out.message, 'refused', out.status);
    }
    case 'POST /staff/ops/route-map': {
      const up = await readUpload(ctx, MAP_MAX, 'routemap');
      if ('fail' in up) return up.fail;
      const f = up.form.get('file'), remove = up.form.get('remove') === '1';
      if (!remove && !(f instanceof File)) return ctx.fail('Pick a file to upload.', 'bad_request', 400);
      const out = await saveRouteMap(ds, String(up.form.get('id') ?? ''), remove ? null : (f as File));
      return out.ok ? ctx.ok({ message: remove ? 'Map taken off.' : 'Map saved.' }) : ctx.fail(out.message, 'refused', out.status);
    }
    case 'POST /staff/ops/artwork': {
      const maxMb = Math.min(Number(await rpc<number>('setting_int', { p_key: 'artwork_max_mb', p_default: 25 })) || 25, 25);
      const up = await readUpload(ctx, maxMb * MB, 'artwork');
      if ('fail' in up) return up.fail;
      const f = up.form.get('file');
      if (!(f instanceof File)) return ctx.fail('Pick a file to upload.', 'bad_request', 400);
      const out = await once(`staff:${s.id}`, 'artwork', uploadKey(ctx.req.headers), () => saveArtwork({ staffId: s.id }, String(up.form.get('booking_id') ?? ''), f, maxMb, sentLabel(up.form)));
      return out.ok ? ctx.ok({ id: out.id }) : ctx.fail(out.message, 'refused', out.status);
    }
    case 'POST /staff/ops/area-map': {
      const up = await readUpload(ctx, 15 * MB, 'areamap');
      if ('fail' in up) return up.fail;
      const areaId = String(up.form.get('area_id') ?? '');
      if (up.form.get('remove') === '1') {
        try { await clearAreaMap(ds, areaId); return ctx.ok({ message: 'Map taken off the area page.' }); }
        catch (e) { return ctx.fail(said(e, 'We could not do that just now. Try again in a moment.'), 'refused', 409); }
      }
      const f = up.form.get('file');
      if (!(f instanceof File)) return ctx.fail('Pick a file to upload.', 'bad_request', 400);
      const out = await once(`staff:${s.id}`, 'area-map', uploadKey(ctx.req.headers), () => saveAreaMap(ds, areaId, f, String(up.form.get('label') ?? '')));
      return out.ok ? ctx.ok({ message: 'Map saved. It shows on the area page now.' }) : ctx.fail(out.message, 'refused', out.status);
    }
    case 'POST /staff/ops/terms-publish': {
      const b = await readJson(ctx.req);
      const r = await publishTermsAs(ds, termsFor(b?.audience), typeof b?.summary === 'string' ? b.summary : '');
      return r.ok ? ctx.ok({ message: r.message }) : ctx.fail(r.message, 'refused', 422);
    }
    case 'POST /staff/ops/data-check-remind': {
      const b = await readJson(ctx.req);
      const id = typeof b?.id === 'string' ? b.id : '';
      if (!UUID.test(id)) return ctx.fail('That record was not found.', 'bad_request', 400);
      const r = await remindDetailsAs(ds, id, b?.subject === 'distributor' ? 'distributor' : 'advertiser');
      return r.ok ? ctx.ok({ message: r.message }) : ctx.fail(r.message, 'refused', 422);
    }
    case 'GET /staff/ops/email-rules': {
      try { return ctx.ok({ rows: await emailRules(s.id) }); } catch (e) { return ctx.fail(said(e, 'That did not load. Try again in a moment.'), 'refused', 422); }
    }
    case 'POST /staff/ops/email-rule': {
      const b = await readJson(ctx.req);
      const mode = typeof b?.mode === 'string' && ['now', 'digest', 'off'].includes(b.mode) ? b.mode : null;
      const template = typeof b?.template === 'string' ? b.template.slice(0, 80) : '';
      if (!/^[a-z][a-z0-9_]{1,79}$/.test(template)) return ctx.fail('That email was not found.', 'bad_request', 400);
      try { await rpc('admin_email_rule_set', { p_by: s.id, p: { template, mode } }); return ctx.ok({ message: 'Saved.' }); } catch (e) { return ctx.fail(said(e, 'Not saved. Try again.'), 'refused', 422); }
    }
    case 'GET /staff/ops/agents': {
      try { const d = await agentsOverview(s.id); return ctx.ok({ ...d, changes: d.admin ? changeRows(d) : [] }); } catch (e) { return ctx.fail(said(e, 'That did not load. Try again in a moment.'), 'refused', 422); }
    }
    case 'POST /staff/ops/agents-act': {
      const r = await agentsAct({ id: s.id, aal: ds.session.aal }, deskAction(agentForm(await readJson(ctx.req))));
      return r.ok ? ctx.ok({ message: r.message }) : ctx.fail(r.message, 'refused', 422);
    }
    case 'GET /staff/ops/reply-channels': {
      try { return ctx.ok(await rpc<ReplyChannelRow[]>('reply_channel_matrix', {})); } catch (e) { return ctx.fail(said(e, 'That did not load. Try again in a moment.'), 'refused', 422); }
    }
    case 'GET /staff/ops/lens': {
      try { return ctx.ok(await rpc<LensOverview>('lens_read', { p_by: s.id, p_aal: ds.session.aal, p_name: 'lens_overview', p: { days: 7 } })); } catch (e) { return ctx.fail(said(e, 'That did not load. Try again in a moment.'), 'refused', 422); }
    }
    case 'GET /staff/ops/heal': {
      try { return ctx.ok(await rpc<HealStatus>('heal_status', { p_by: s.id, p: {} })); } catch (e) { return ctx.fail(said(e, 'That did not load. Try again in a moment.'), 'refused', 422); }
    }
    case 'POST /staff/ops/heal-act': {
      const b = healBody(await readJson(ctx.req));
      if (!b) return ctx.fail('That could not be read.', 'bad_request', 400);
      try { await rpc(b.fn, { p_by: s.id, p: b.p }); return ctx.ok({ message: b.done }); } catch (e) { return ctx.fail(said(e, 'Not saved. Try again.'), 'refused', 422); }
    }
    case 'GET /staff/ops/bug-reports': {
      const id = ctx.url.searchParams.get('id') ?? '';
      if (id && !UUID.test(id)) return ctx.fail('That report was not found.', 'not_found', 404);
      try {
        const [d, me] = await Promise.all([rpc<object>('bug_reports_read', { p_by: s.id, p: id ? { id } : {} }), door<{ owner?: boolean }>(ds, 'staff_read', 'whoami')]);
        return ctx.ok({ ...d, can_triage: admin || me.owner === true, statuses: BUG_STATUS_LABEL, severities: BUG_SEVERITY_LABEL });
      } catch (e) { return ctx.fail(said(e, 'That did not load. Try again in a moment.'), 'refused', 422); }
    }
    case 'GET /staff/ops/bug-report/:id/picture': {
      const n = Number(ctx.url.searchParams.get('n') ?? 0);
      if (!UUID.test(ctx.id ?? '') || !Number.isInteger(n) || n < 0 || n > 5) return ctx.fail('Unknown picture.', 'bad_request', 400);
      return bugPicture(s.id, ctx.id!, n);
    }
    case 'POST /staff/ops/bug-report': {
      const b = await readJson(ctx.req);
      const text = (k: string, max: number) => (typeof b?.[k] === 'string' ? (b[k] as string).slice(0, max) : '');
      if (!UUID.test(text('id', 36))) return ctx.fail('That report was not found.', 'bad_request', 400);
      try { await rpc('bug_report_update', { p_by: s.id, p: { id: text('id', 36), status: text('status', 20), note: text('note', 8000), fixed_in: text('fixed_in', 40) } }); return ctx.ok({ message: 'Saved.' }); }
      catch (e) { return ctx.fail(said(e, 'Not saved. Try again.'), 'refused', 422); }
    }
    case 'POST /staff/ops/bug-report-new': {
      const b = await readJson(ctx.req);
      const text = (k: string, max: number) => (typeof b?.[k] === 'string' ? (b[k] as string).trim().slice(0, max) : '');
      try {
        const out = await rpc<{ number: string }>('bug_report_create', { p_by: s.id, p: { portal: 'staff', page_path: '/staff', happened: text('happened', 4000), expected: text('expected', 2000), steps: text('steps', 2000), severity: text('severity', 20),
          context: { app: text('platform', 10) || 'phone', screen: text('screen', 80), build: ctx.req.headers.get('x-adrunners-build')?.slice(0, 10) ?? '' } } });
        return ctx.ok({ message: `Sent as ${out.number}. An Admin looks at it next.` });
      } catch (e) { return ctx.fail(said(e, 'The report was not sent. Try again.'), 'refused', 422); }
    }
    case 'POST /staff/ops/bug-report-form': return saveBugReport(ctx.req, s.id);
    case 'GET /staff/ops/deck': return ctx.ok({ deck, updates: investorUpdates });
    case 'GET /staff/ops/investors': {
      try { return ctx.ok(await adminRead(investorDeps(), s.id)); } catch (e) { return ctx.fail(said(e, 'That did not load. Try again in a moment.'), 'refused', 422); }
    }
    case 'POST /staff/ops/investors-act': {
      const r = investorForm(await readJson(ctx.req));
      if (!r) return ctx.fail('That could not be read.', 'bad_request', 400);
      const d = investorDeps();
      const out = r.what === 'save_investor' ? await adminSaveInvestor(d, s.id, r.form) : r.what === 'send_link' ? await adminSendLink(d, s.id, r.form) : await adminArchive(d, s.id, r.form);
      return out.ok ? ctx.ok({ message: out.message }) : ctx.fail(out.message, 'refused', 422);
    }
    case 'POST /staff/ops/investors-file': {
      const up = await readUpload(ctx, 20 * MB, 'investor-doc');
      if ('fail' in up) return up.fail;
      const out = await adminSaveDocument(investorDeps(), s.id, up.form);
      return out.ok ? ctx.ok({ message: out.message }) : ctx.fail(out.message, 'refused', 422);
    }
    case 'GET /staff/ops/investor-version/:id': {
      const r = await adminVersionGet(investorDeps(), s.id, ctx.id ?? '');
      const to = r.headers.get('location') ?? '';
      if (!to) return ctx.fail('That document was not found.', 'not_found', 404);
      const url = new URL(to, ctx.origin);
      return ctx.ok({ url: url.toString(), pdf: url.pathname.startsWith('/investor/file/'), filename: url.searchParams.get('fn') });
    }
    default: return null;
  }
};
