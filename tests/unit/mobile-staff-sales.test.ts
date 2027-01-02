import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAdminChange, parseQuiz, pct, scenesText } from '@almash/kit/learn';
import { matchRoute, MOBILE_ROUTES } from '@/features/mobile/contract';
import { readCallBody, readChatBody, readFormBody, readInboxBody, readQuizBody, STAFF_SALES_ROUTES } from '@/features/mobile/routes-staff-sales';
import { STAFF_EXTRA_WRITES, STAFF_READS } from '@/features/mobile/routes-staff';
import { navFor } from '@/features/staff/nav';
import { ACTIONS } from '@/server/staff-act';

const UUID = '0b0c9d6e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
const app = (f: string) => readFileSync(`apps/adrunners-native/src/screens/staff/sales/${f}`, 'utf8');

describe('native staff sales API (REQ-094)', () => {
  it('every route needs a staff token, has a limit and is in the contract', () => {
    for (const r of STAFF_SALES_ROUTES) { expect(r.auth).toBe('staff'); expect(r.perMinute).toBeGreaterThan(0); expect(MOBILE_ROUTES).toContain(r); }
    expect(matchRoute('GET', '/staff/academy/intro')?.params.slug).toBe('intro');
    expect(matchRoute('POST', '/staff/chat')?.route.auth).toBe('staff');
  });
  it('the chat body is a known action, a uuid and a capped text', () => {
    expect(readChatBody({ action: 'inbox', status: 'open' })).toEqual({ action: 'inbox', status: 'open' });
    expect(readChatBody({ action: 'reply', id: UUID, body: 'x'.repeat(3000) })!.body).toHaveLength(2000);
    expect(readChatBody({ action: 'reply', id: UUID, body: '  ' })).toBeNull();
    expect(readChatBody({ action: 'reply', body: 'hi' })).toBeNull();
    expect(readChatBody({ action: 'delete', id: UUID })).toBeNull();
    expect(readChatBody({ action: 'inbox', status: 'all' })).toBeNull();
    expect(readChatBody({ action: 'thread', id: 'not-a-uuid' })).toBeNull();
    expect(readChatBody({ action: 'inbox', limit: 9999 })!.limit).toBe(100);
  });
  it('the inbox body reads, acts or emails, and the app opens what an alert points at', () => {
    expect(readInboxBody({ action: 'read', what: 'list' })).toEqual({ action: 'read', what: 'list' });
    for (const b of [null, [], 'read', {}, { action: 'delete' }]) expect(readInboxBody(b)).toBeNull();
    expect(matchRoute('POST', '/staff/inbox')?.route.auth).toBe('staff');
    for (const r of ['admin', 'sales', 'ops', 'finance']) expect(navFor(r).some((n) => n.href === '/staff/inbox'), r).toBe(true);
    expect(JSON.parse(readFileSync('apps/adrunners-native/parity.json', 'utf8'))['/staff/inbox']).toBe('StaffInbox');
    // the addresses of the alerts: /staff/leads?lead=, /staff/chat?c=, /staff/inbox?c=
    expect(app('StaffLeads.tsx')).toContain('q.id ?? q.lead');
    for (const f of ['StaffChat.tsx', 'StaffInbox.tsx']) expect(app(f)).toContain('queryOf(path).c');
  });
  it('the call body names a lead or a request, never a phone number', () => {
    expect(readCallBody({ kind: 'lead', id: UUID })).toEqual({ kind: 'lead', id: UUID });
    expect(readCallBody({ kind: 'phone', id: UUID })).toBeNull();
    expect(readCallBody({ kind: 'lead', id: UUID, phone: '+1 555 0100' })).toEqual({ kind: 'lead', id: UUID });
  });
  it('quiz and setup bodies become the form fields the kit parses', () => {
    const q = parseQuiz(((f) => { for (const [k, v] of Object.entries(readQuizBody({ slug: 'intro', answers: [1, 0, 2] })!)) f.set(k, v); return f; })(new FormData()));
    expect(q).toEqual({ slug: 'intro', answers: [1, 0, 2] });
    expect(readQuizBody({ slug: 'intro', answers: [1, 'x'] })).toBeNull();
    const body = readFormBody({ op: 'settings', pass_pct: '80', gate: true })!;
    const f = new FormData(); for (const [k, v] of Object.entries(body)) f.set(k, v);
    expect(parseAdminChange(f)).toEqual({ op: 'settings', pass_bps: 8000, gate: true });
    expect(readFormBody({ 'Bad Key': 'x' })).toBeNull();
    expect(readFormBody({ a: { b: 1 } })).toBeNull();
  });
  it('every read and write the screens make is on the allowlist and the site action list', () => {
    const files = ['StaffLeads', 'StaffUnanswered', 'StaffReviews', 'StaffIncidents', 'StaffSocial', 'StaffPhone', 'StaffVisitors', 'StaffAlerts', 'StaffSeo', 'StaffLogs', 'StaffNotifications'].map((n) => app(`${n}.tsx`)).join('\n');
    for (const m of files.matchAll(/(?:useRead|staffApi\.read)(?:<[^(]*>)?\(\s*'([a-z_]+)'/g)) expect(STAFF_READS[m[1]!], `read ${m[1]}`).toBeDefined();
    for (const m of files.matchAll(/(?:name|action)="([a-z_]+)"/g)) expect(Object.hasOwn(ACTIONS, m[1]!) || (STAFF_EXTRA_WRITES as readonly string[]).includes(m[1]!), `write ${m[1]}`).toBe(true);
    expect((STAFF_EXTRA_WRITES as readonly string[]).includes('notify_save')).toBe(true);
  });
  it('the role menu has every page the area opens', () => {
    const all = new Set(['admin', 'sales', 'ops', 'finance'].flatMap((r) => navFor(r).map((n) => n.href)));
    for (const p of ['/staff/leads', '/staff/unanswered', '/staff/chat', '/staff/reviews', '/staff/incidents', '/staff/social', '/staff/phone', '/staff/visitors', '/staff/alerts', '/staff/seo', '/staff/logs', '/staff/guide', '/staff/academy', '/staff/academy-setup', '/staff/notifications']) expect(all.has(p), p).toBe(true);
  });
  it('the app copies of the kit helpers give the kit answers', async () => {
    const { bpsPct, scenesText: mine } = await import('../../apps/adrunners-native/src/screens/staff/sales/sales.ts');
    const scenes = [{ caption: 'One', points: ['a', 'b'], say: 'Hi' }, { caption: 'Two' }];
    expect(mine(scenes)).toBe(scenesText(scenes));
    expect(bpsPct(8000)).toBe(pct(8000));
    expect(bpsPct(null)).toBe(pct(null));
  });
});
