// 0186 (almash REQ-150): what a quote still needs, who writes in the chat, where the new notices lead, and the words for a problem.
import { describe, expect, it, vi } from 'vitest';
import { buildEmail } from '@/emails/catalogue';
import { PROBLEM_KINDS, PROBLEMS } from '@/features/pay/problem-words';
import { quoteMissing } from '@/features/staff/booking-next';
import { readFileSync } from 'node:fs';

const rpc = vi.fn();
vi.mock('@/server/db', () => ({ rpc, Refusal: class extends Error {} }));
const { noticeUrl, noticeVars } = await import('@/server/notices');
const { fromAdvertiser } = await import('@/server/chat');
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
  const me = { name: 'Nora North', email: 'nora@example.test' };
  it('takes the name of a signed-in advertiser from the session, never what the browser sent', () => {
    expect(fromAdvertiser({ action: 'open', vid: 'v', name: 'Someone', email: 'other@example.test' }, me)).toEqual({ action: 'open', vid: 'v', ...me });
  });
  it('leaves a visitor and every other step alone', () => {
    expect(fromAdvertiser({ action: 'open', vid: 'v' }, null)).toEqual({ action: 'open', vid: 'v' });
    expect(fromAdvertiser({ action: 'send', body: 'Hi' }, me)).toEqual({ action: 'send', body: 'Hi' });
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

describe('a new device', () => {
  it('that cannot be noted never stops a sign-in', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    rpc.mockRejectedValueOnce(new Error('down'));
    await expect(noteDevice('a', 'Chrome')).resolves.toBeUndefined();
    rpc.mockResolvedValueOnce(null);
    await noteDevice('a', 'Chrome');
    expect(rpc).toHaveBeenCalledTimes(2);   // no email when it is known already
    quiet.mockRestore();
  });
});
