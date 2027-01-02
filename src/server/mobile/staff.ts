import 'server-only';
import { addressKey } from '@almash/kit/security';
import { readDoorBody, readStaffSignIn, STAFF_EXTRA_WRITES, STAFF_READS, type Prim } from '@/features/mobile/routes-staff';
import { staffView } from '@/features/mobile/staff-view';
import { groupsFor, NAV, navFor } from '@/features/staff/nav';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/identity';
import { rateCard } from '@/lib/pricing';
import { Refusal, rpc } from '../db';
import { promoCalendar } from '../greetings';
import { readJson } from '../request';
import { NO_PREVIEW, quotePreview } from '../quote-preview';
import { siteData } from '../site';
import { door, ROLE_LABEL, type Role } from '../staff';
import { signDocs } from '../sign-docs';
import { ACTIONS, runAct, runBankPaste, runRefund, type ActState, type Fields } from '../staff-act';
import { answerBatch, writeEmail } from '../staff-email';
import type { MobileModule } from './ctx';
import { doorStaff, endStaffToken, exchangeStaffCode } from './staff-auth';

// REQ-094 native app, staff area. Routes: src/features/mobile/routes-staff.ts. Sign-in and the token: staff-auth.ts.
// Every read and write goes through app.door with the token's staff id and assurance level, as the site does; the app
// only names an allowlisted door read or a write from the site's own action list.

const fields = (p: Record<string, Prim>, extra: Record<string, string> = {}): Fields => {
  const all: Record<string, Prim> = { ...p, ...extra };
  return { has: (k) => k in all && all[k] !== null, get: (k) => (all[k] === null || all[k] === undefined ? null : String(all[k])) };
};
const said = (e: unknown) => (e instanceof Refusal ? e.message : null);

export const staffModule: MobileModule = async (ctx) => {
  const key = `${ctx.route.method} ${ctx.route.path}`;
  if (key === 'POST /staff/sign-in') {
    const b = readStaffSignIn(await readJson(ctx.req));
    if (!b) return ctx.fail('That sign-in did not finish. Start again.', 'bad_request', 400);
    // a second limit per address over 15 minutes: codes are 256 bits, so this only slows a broken or hostile app
    const ip = await addressKey(clientIp(ctx.req.headers), env.visitorSalt);
    if (!ip || (await rpc<boolean>('rate_check', { p_key: `m:staff-in:${ip}`, p_max: 20, p_window: '15 minutes' }).catch(() => false)) !== true) return ctx.fail('That is a lot of tries in a short time. Wait a few minutes and try again.', 'rate', 429);
    const r = await exchangeStaffCode(b.code, b.verifier, b.platform, b.device).catch(() => null);
    return r ? ctx.ok({ token: r.token, expires_in_hours: 12 }) : ctx.fail('That sign-in did not finish. Start again.', 'auth', 401);
  }
  if (!key.startsWith('POST /staff/') && !key.startsWith('GET /staff/')) return null;
  const s = ctx.staff;
  if (!s) return ctx.fail('Sign in to continue.', 'auth', 401);
  const ds = doorStaff(s);
  switch (key) {
    case 'POST /staff/sign-out': {
      if (ctx.token) await endStaffToken(ctx.token, 'signed out');
      return ctx.ok({});
    }
    case 'GET /staff/me': {
      const [who, counts] = await Promise.all([door<{ id: string; role: string; owner: boolean }>(ds, 'staff_read', 'whoami'), door<Record<string, number>>(ds, 'staff_read', 'nav_counts').catch(() => ({} as Record<string, number>))]);
      const role = s.role as Role;
      return ctx.ok({ id: s.id, role, role_label: ROLE_LABEL[role], owner: who.owner === true, nav: navFor(role).map((n) => ({ href: n.href, label: n.label })), groups: groupsFor(role, counts),
        admin_paths: NAV.filter((n) => n.admin).map((n) => n.href) });
    }
    case 'GET /staff/overview': {
      // the same reads as the site's /staff page and layout, plus the numbers the hub reads (internal_counts); each one
      // that fails is null, so the screen stays up and says so, as the site does
      const [overview, todos, alerts, hub] = await Promise.all([
        door(ds, 'staff_read', 'overview').catch(() => null), door(ds, 'staff_read', 'todos').catch(() => null),
        door(ds, 'staff_read', 'alerts').catch(() => null), rpc('internal_counts').catch(() => null)]);
      return ctx.ok({ overview, todos, alerts, hub });
    }
    case 'GET /staff/live':
      return ctx.ok({ versions: await door<Record<string, number>>(ds, 'staff_read', 'versions') });
    case 'POST /staff/seen': {
      const path = (await readJson(ctx.req))?.path;
      if (typeof path !== 'string' || !path.startsWith('/staff')) return ctx.fail('That could not be read.', 'bad_request', 400);
      return ctx.ok({ read: await rpc<number>('alert_seen', { p_staff: s.id, p_ids: [], p_path: path.slice(0, 400) }).catch(() => 0) });
    }
    case 'POST /staff/read': {
      const b = readDoorBody(await readJson(ctx.req));
      const call = b && Object.hasOwn(STAFF_READS, b.name) ? STAFF_READS[b.name] : undefined;
      if (!b || !call) return ctx.fail('That is not available.', 'not_found', 404);
      if (b.name === 'quote_preview') {
        const t = (k: string, max: number) => String(b.p[k] ?? '').slice(0, max);
        try { const r = await quotePreview(ds, { id: t('id', 36), amount: t('amount', 20), note: t('note', 1000) }); return r ? ctx.ok(r) : ctx.fail(NO_PREVIEW, 'refused', 422); }
        catch (e) { return ctx.fail(said(e) ?? 'That did not load. Try again in a moment.', 'refused', 422); }
      }
      if (b.name === 'promo_calendar') {
        try { return ctx.ok(await promoCalendar(ds)); } catch (e) { const m = said(e); return m ? ctx.fail(m, 'refused', 403) : ctx.fail('That did not load. Try again in a moment.', 'refused', 500); }
      }
      try { return ctx.ok(await staffView(b.name, await door(ds, call, b.name, b.p), async () => rateCard(await siteData()),
        async () => ({ role: s.role, counts: await door<Record<string, number>>(ds, 'staff_read', 'nav_counts').catch(() => ({})) }))); }
      catch (e) { const m = said(e); return m ? ctx.fail(m, 'refused', 403) : ctx.fail('That did not load. Try again in a moment.', 'refused', 500); }
    }
    case 'POST /staff/do': {
      const b = readDoorBody(await readJson(ctx.req, 120_000), 100_000);
      if (!b) return ctx.fail('That could not be read.', 'bad_request', 400);
      // every string but a bank paste is cut as the site's forms cut it
      const p = b.name === 'bank_lines_add' ? b.p : Object.fromEntries(Object.entries(b.p).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, k === 'lines' ? 12_000 : 4000) : v]));
      let r: ActState;
      // setting_set: the site's form sends the setting's type as _kind; the app sends it as kind
      if (Object.hasOwn(ACTIONS, b.name)) r = await runAct(ds, b.name, fields(p, b.name === 'setting_set' ? { _kind: String(p.kind ?? 'string') } : {}));
      else if (b.name === 'refund_ask' || b.name === 'refund_decide' || b.name === 'refund_retry' || b.name === 'side_refund_ask') r = await runRefund(ds, fields(p, { _action: b.name }));
      else if (b.name === 'sign_doc_act') {
        const a = await signDocs.act(ds, String(p.id ?? ''), p);
        r = a.ok ? { ok: !a.lost?.length, message: a.lost?.length ? `The email did not go out to ${a.lost.join(', ')}. Check the address or call them.` : p.what === 'withdraw' ? 'Withdrawn.' : 'Sent.' } : { ok: false, message: a.message };
      } else if (b.name === 'bank_lines_add') r = await runBankPaste(ds, typeof p.lines === 'string' ? p.lines : '');
      else if (b.name === 'lead_email') r = await writeEmail(ds, { id: String(p.id ?? ''), booking: p.booking ? String(p.booking) : undefined, subject: String(p.subject ?? ''), body: String(p.body ?? '') });
      else if (b.name === 'answer_batch') r = await answerBatch(ds, { subject: String(p.subject ?? ''), body: String(p.body ?? ''), keys: String(p.keys ?? '').split(',').filter(Boolean) });
      else if ((STAFF_EXTRA_WRITES as readonly string[]).includes(b.name)) {
        // the site's own calls: notify_save (src/server/actions/choices.ts), terms_accept (same), release_seen_mark (whats-new.ts)
        const q = b.name === 'terms_accept' ? { version: Number(p.version) } : b.name === 'release_seen_mark' ? { release: String(p.release ?? '') } : Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v === null ? '' : String(v).slice(0, 500)]));
        if (b.name === 'terms_accept' && (!Number.isInteger(q.version) || (q.version as number) < 1)) return ctx.fail('Those terms were not found.', 'bad_request', 400);
        try { await door(ds, 'staff_do', b.name, q); r = { ok: true, message: 'Saved.' }; }
        catch (e) { r = { ok: false, message: said(e) ?? 'That did not save. Try again in a moment.' }; }
      } else return ctx.fail('That action is not available.', 'not_found', 404);
      return r.ok ? ctx.ok({ message: r.message }) : r.stepUp ? ctx.fail(r.message, 'step_up', 403) : ctx.fail(r.message, 'refused', 422);
    }
    default: return null;
  }
};
