// 0186 (almash REQ-150): what a quote still needs, who writes in the chat, where the new notices lead, and the words for a problem.
import { describe, expect, it, vi } from 'vitest';
import { buildEmail } from '@/emails/catalogue';
import { PROBLEM_KINDS, PROBLEMS } from '@/features/pay/problem-words';
import { quoteMissing } from '@/features/staff/booking-next';
import { readFileSync } from 'node:fs';

const rpc = vi.fn();
vi.mock('@/server/db', () => ({ rpc, Refusal: class extends Error {} }));
const sent: unknown[] = [];
let mailUp = true;
vi.mock('@/server/mail', async (orig) => ({ ...(await orig<object>()), mailFrom: async (l: unknown[]) => { if (!mailUp) throw new Error('down'); sent.push(...l); } }));
const { noticeUrl, noticeVars, sendNotices } = await import('@/server/notices');
const { visitorStep } = await import('@/server/chat');
const { noteDevice } = await import('@/server/account');
const site = { name: 'AdRunners', origin: 'https://adrunners.ca', supportEmail: 'help@example.test' } as never;

describe('the quote', () => {
  const whole = { run_id: 'r', industry_id: 'i', quantity: 2500, email: 'sam@example.test' };
  it('needs nothing when all is there', () => { expect(quoteMissing(whole)).toEqual([]); });
  it('lists what is missing, the run first', () => {
    expect(quoteMissing({ run_id: null, industry_id: null, quantity: null, email: null, info_ask: 'Which side?', info_answer: null }).map((x) => x.split(/[.:]/)[0])).toEqual(
      ['No run date yet', 'No industry yet', 'No number of doors on the request', 'No email address', 'You asked them a question and they did not answer yet']);
    expect(quoteMissing({ ...whole, no_room: 'full' })).toEqual(['The run is full. Pick another date under Run.']);
  });
});

describe('the chat', () => {
  const T = 'a'.repeat(64), NEW = 'b'.repeat(64), ME = 'auth-1';
  const run = async (body: Record<string, unknown>, auth: string | null, mine: boolean) => {
    rpc.mockReset(); rpc.mockResolvedValue(mine);
    const open = vi.fn(async (p: Record<string, unknown>) => ({ ok: true, token: p.token || NEW })), poll = vi.fn(async () => ({ ok: true, messages: [] })), contact = vi.fn(async () => ({ ok: true }));
    const out = await visitorStep(body, auth, async () => ({ db: { open, poll, contact } }) as never);
    return { out, open, poll, contact };
  };
  it('a key of somebody else opens nothing: no line is read, and the first words start a new chat', async () => {
    const p = await run({ action: 'poll', token: T }, null, false);
    expect(p.out).toEqual({ ok: false, error: 'not_found' }); expect(p.poll).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith('chat_mine', { p_token: T, p_auth: null });
    const o = await run({ action: 'open', token: T, vid: 'v' }, ME, false);
    expect(o.out.token).toBe(NEW); expect(o.open.mock.calls[0]![0]).toMatchObject({ token: '' });
  });
  it('a new chat of a signed-in advertiser is theirs at once, and what the browser says about them is left out', async () => {
    const o = await run({ action: 'open', vid: 'v', name: 'Someone', email: 'other@example.test' }, ME, true);
    expect(o.open.mock.calls[0]![0]).toMatchObject({ name: undefined, email: undefined });
    expect(rpc).toHaveBeenLastCalledWith('chat_mine', { p_token: NEW, p_auth: ME });
    expect((await run({ action: 'contact', token: T, name: 'Someone', email: 'other@example.test' }, ME, true)).contact).not.toHaveBeenCalled();
  });
  it('a visitor goes on as before, and a check that fails shows nothing', async () => {
    expect((await run({ action: 'poll', token: T }, null, true)).out).toEqual({ ok: true, messages: [] });
    rpc.mockReset(); rpc.mockRejectedValue(new Error('down'));
    expect(await visitorStep({ action: 'poll', token: T }, null, async () => ({ db: {} }) as never)).toEqual({ ok: false, error: 'server' });
  });
});

describe('the new notices', () => {
  const o = 'https://adrunners.ca', v = noticeVars({ code: 'advertiser_problem_settled', audience: 'advertiser', vars: { token: 'tok', what: 'Doors we missed', answer: 'We went back.' } }, o);
  it('open the exact place', () => {
    expect(noticeUrl('advertiser_problem_settled', v, o)).toBe(`${o}/my-request/tok#problem`);
    expect(noticeUrl('staff_problem_reported', v, o)).toBe(`${o}/staff/incidents`);
    expect(noticeUrl('account_joined', v, o)).toBe(`${o}/account`);
  });
  it('a safety report says to call 911 first, and a missed door does not', () => {
    const mail = (kind: string) => buildEmail('advertiser_problem_received', { number: 'AR-1', what: 'x', kind, url: o }, site).text;
    expect(mail('safety')).toContain('Call 911 first.'); expect(mail('safety')).not.toContain('Then write here');
    expect(mail('missed_doors')).not.toContain('911');
  });
  it('name a problem as the database does', () => {
    const sql = readFileSync('db/migrations/0186_gaps_jan1.sql', 'utf8');
    for (const k of PROBLEM_KINDS) expect(sql).toContain(k === 'other' ? `else '${PROBLEMS[k].label}'` : `when '${k}' then '${PROBLEMS[k].label}'`);
  });
});

describe('the email to a distributor', () => {
  const due = { id: 'n1', code: 'distributor_route_problem', audience: 'distributor', urgent: false, to: null, vars: { mail: { to: 'dee@example.test', code: 'distributor_route_problem' } }, attempts: 0 };
  const go = async () => { rpc.mockReset(); rpc.mockImplementation(async (fn: string) => fn === 'notices_due' ? [due] : fn === 'notices_sent' ? 1 : { settings: {}, areas: [], slot_types: [] }); await sendNotices().catch(() => undefined); return rpc.mock.calls.find((c) => c[0] === 'notices_sent')?.[1]; };
  it('goes out as the database wrote it, and waits when the queue is down', async () => {
    expect(JSON.stringify(await go())).not.toContain('error'); expect(sent).toEqual([due.vars.mail]);
    mailUp = false; expect(await go()).toBeUndefined(); mailUp = true;   // not marked as sent: the next minute tries again
  });
});

describe('a new device', () => {
  it('is told to every address that signs in, with both named', async () => {
    rpc.mockReset(); rpc.mockImplementation(async (fn: string) => fn === 'account_device_seen' ? { id: 'adv', device: 'Firefox on Linux', at: '2027-01-01T15:00:00Z' } : fn === 'account_proven' ? ['new@example.test', 'old@example.test'] : fn === 'site_data' ? { settings: {}, areas: [], slot_types: [] } : null);
    await noteDevice('a', 'x');
    const q = rpc.mock.calls.filter((c) => c[0] === 'email_queue').map((c) => JSON.stringify(c[1]));
    expect(q).toHaveLength(2); expect(q[0]).toContain('new@example.test'); expect(q[1]).toContain('old@example.test');
    for (const m of q) expect(m).toContain('new@example.test and old@example.test');
  });
  it('that cannot be noted never stops a sign-in', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    rpc.mockReset(); rpc.mockRejectedValueOnce(new Error('down'));
    await expect(noteDevice('a', 'Chrome')).resolves.toBeUndefined();
    rpc.mockResolvedValueOnce(null);
    await noteDevice('a', 'Chrome');
    expect(rpc).toHaveBeenCalledTimes(2);   // no email when it is known already
    quiet.mockRestore();
  });
});
