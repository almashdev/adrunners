import 'server-only';
import { CALLER_POLL_MS, greeting } from '@almash/kit/comms';
import { staffAction } from '@almash/kit/chat';
import { learnError, parseAdminChange, parseQuiz } from '@almash/kit/learn';
import { learn } from '@/features/learn/server';
import { readCallBody, readChatBody, readFormBody, readInboxBody, readQuizBody } from '@/features/mobile/routes-staff-sales';
import { staffDb } from '../chat';
import { staffInbox } from '../inbox';
import { readJson } from '../request';
import { liveMapForApp } from '../live-map';
import { door } from '../staff';
import { lineCall } from '../staff-call';
import type { MobileModule } from './ctx';
import { doorStaff } from './staff-auth';

// REQ-094 native app, staff sales area: live chat, the phone line, the guide and the academy. Routes:
// src/features/mobile/routes-staff-sales.ts. Each one calls what the site's own page or action calls (kit chat staffAction,
// the shared line call, kit learn), as the token's staff member; the database decides who may do what.
const form = (f: Record<string, string>) => { const d = new FormData(); for (const [k, v] of Object.entries(f)) d.set(k, v); return d; };

export const staffSalesModule: MobileModule = async (ctx) => {
  const key = `${ctx.route.method} ${ctx.route.path}`;
  if (!ctx.route.path.startsWith('/staff/')) return null;
  const s = ctx.staff;
  if (!s) return null;
  const refused = (e: unknown) => ctx.fail(learnError(e), 'refused', 422);
  switch (key) {
    case 'POST /staff/chat': {
      const b = readChatBody(await readJson(ctx.req, 8000));
      if (!b) return ctx.fail('That could not be read.', 'bad_request', 400);
      const r = await staffAction(staffDb, s.id, b);
      return ctx.ok(r);
    }
    case 'POST /staff/inbox': {
      const b = readInboxBody(await readJson(ctx.req, 90_000));
      if (!b) return ctx.fail('That could not be read.', 'bad_request', 400);
      return ctx.ok(await staffInbox(doorStaff(s), b));
    }
    case 'POST /staff/call': {
      const b = readCallBody(await readJson(ctx.req, 1000));
      if (!b) return ctx.fail('Nothing to call.', 'bad_request', 400);
      const r = await lineCall(doorStaff(s), b.kind, b.id);
      return r.ok ? ctx.ok({ url: r.url }) : ctx.fail(r.message, 'refused', 422);
    }
    case 'GET /staff/calls': {
      // the same answer as the site's /api/staff/calls: the greeting is the staff member's own first name, never a business name
      try {
        const d = await door<{ me: string | null; line: string; calls: Array<{ person: { name: string | null } }> }>(doorStaff(s), 'staff_read', 'calls');
        return ctx.ok({ ...d, poll_ms: CALLER_POLL_MS, calls: d.calls.map((c) => ({ ...c, say: greeting(d.me ?? 'the team', c.person.name?.split(' ')[0] ?? null) })) });
      } catch { return ctx.fail('The calls did not load. Try again in a moment.', 'refused', 500); }
    }
    case 'GET /staff/live-map': {
      const r = await liveMapForApp(ctx.req, { id: s.id, aal: `aal${s.aal}`, role: s.role }), b = await r.json() as { error?: string };
      return r.ok ? ctx.ok(b) : ctx.fail(b.error ?? 'The map could not be read.', 'refused', r.status);
    }
    case 'GET /staff/gate': return ctx.ok(await learn.gate(s.id).catch(() => ({ gate: false, blocked: false })));
    case 'GET /staff/guide':
      try { return ctx.ok(await learn.guides(s.id)); } catch (e) { return refused(e); }
    case 'GET /staff/academy':
      try { return ctx.ok(await learn.home(s.id)); } catch (e) { return refused(e); }
    case 'GET /staff/academy/:slug':
      try { return ctx.ok(await learn.section(s.id, ctx.params.slug ?? '')); } catch (e) { return refused(e); }
    case 'POST /staff/academy/quiz': {
      const f = readQuizBody(await readJson(ctx.req, 4000));
      const q = f ? parseQuiz(form(f)) : null;
      if (!q) return ctx.fail('Answer every question, then send your answers.', 'bad_request', 400);
      try { return ctx.ok(await learn.attempt(s.id, q.slug, q.answers)); } catch (e) { return refused(e); }
    }
    case 'POST /staff/academy/seen': {
      const b = await readJson(ctx.req, 1000) as { lesson?: unknown } | null;
      if (!b || typeof b.lesson !== 'string' || !/^[0-9a-f-]{36}$/i.test(b.lesson)) return ctx.fail('That lesson was not found.', 'bad_request', 400);
      try { return ctx.ok(await learn.seen(s.id, b.lesson)); } catch (e) { return refused(e); }
    }
    case 'GET /staff/academy-setup':
    case 'POST /staff/academy-setup': {
      // Admin only, as the site's page (requireLearnAdmin); the database checks it again
      if (s.role !== 'admin') return ctx.fail('This is for administrators.', 'refused', 403);
      if (ctx.route.method === 'GET') { try { return ctx.ok(await learn.admin(s.id)); } catch (e) { return refused(e); } }
      const f = readFormBody(await readJson(ctx.req, 40_000));
      const change = f ? parseAdminChange(form(f)) : null;
      if (!change) return ctx.fail('That change was not understood.', 'bad_request', 400);
      try { return ctx.ok(await learn.save(s.id, change)); } catch (e) { return refused(e); }
    }
    default: return null;
  }
};
