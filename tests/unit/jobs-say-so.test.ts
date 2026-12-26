import { beforeEach, describe, expect, it, vi } from 'vitest';

// A scheduled job that could not do its work fails, so the Admins hear of it (REQ-135).
const { rpc, queue } = vi.hoisted(() => ({ rpc: vi.fn(), queue: vi.fn() }));
vi.mock('@/server/db', () => ({ rpc, rpcRows: rpc, Refusal: class extends Error {} }));
vi.mock('@/server/capture', () => ({ queue, longDate: (v: string) => v, prefsLink: async () => undefined }));
vi.mock('@/server/site', () => ({ siteData: async () => ({ settings: { site_origin: 'https://ads.example.test' }, areas: [] }) }));
vi.mock('@/lib/site-types', async (real) => ({ ...(await real<object>()), setting: () => 'https://ads.example.test', ownAddress: () => 'https://ads.example.test', emailSite: () => ({ origin: 'https://ads.example.test' }) }));
vi.mock('@/emails/catalogue', () => ({ isEmailCode: () => true, URGENT_TEXT: {}, buildEmail: (code: string) => { if (code === 'broken') throw new Error('no such words'); return { subject: 's', html: 'h', text: 't', category: 'transactional' }; } }));
import { mailFrom } from '@/server/mail';
import { sendNotices } from '@/server/notices';
import { openTopics } from '@/server/notes';
import { outboxTrouble } from '@/server/outbox';

beforeEach(() => { rpc.mockReset(); queue.mockReset(); vi.spyOn(console, 'error').mockImplementation(() => undefined); });

describe('the email job', () => {
  const retry = (error: string) => ({ id: 'a', status: 'retry' as const, retryAt: 1, error });
  it('fails on the first refusal when nothing has gone out today, with the reason', () => expect(outboxTrouble([retry('Account is paused')], 0, 200)).toBe('No email went out: Account is paused'));
  it('one refused address on a day with sent mail is that address', () => expect(outboxTrouble([retry('bad address')], 12, 200)).toBeNull());
  it('two refused and none sent is the sender', () => expect(outboxTrouble([retry('x'), retry('x')], 12, 200)).toMatch(/No email went out/));
  it('is quiet when one went out, and when mail only waits for the morning', () => {
    expect(outboxTrouble([retry('x'), retry('x'), { id: 'b', status: 'sent', provider: 'ses', messageId: 'm' }], 0, 200)).toBeNull();
    expect(outboxTrouble([{ id: 'b', status: 'held', reason: 'quiet_hours' }], 0, 200)).toBeNull();
  });
  it('says that no sender is connected, or that the day is full', () => {
    const held = { id: 'b', status: 'held' as const, reason: 'no_provider' as const };
    expect(outboxTrouble([held], 0, 200)).toMatch(/No email sender is connected/);
    expect(outboxTrouble([held], 200, 200)).toMatch(/daily limit of 200/);
  });
});

it('a job whose emails were not queued fails', async () => {
  const mail = [{ code: 'x', to: 'a@example.test', dedupe: 'd', vars: {} }];
  queue.mockRejectedValueOnce(new Error('down'));
  await expect(mailFrom(mail)).rejects.toThrow('not queued');
  await expect(mailFrom([])).resolves.toBeUndefined();
});

it('one broken notice does not hold up the others, and the job still says so', async () => {
  const n = (id: string, code: string) => ({ id, code, audience: 'staff', urgent: false, to: 'a@example.test', phone: null, vars: {} });
  rpc.mockImplementation(async (fn: string) => (fn === 'notices_due' ? [n('1', 'broken'), n('2', 'fine')] : null));
  await expect(sendNotices()).rejects.toThrow('1 of 2 notices');
  expect(rpc).toHaveBeenCalledWith('notices_sent', { p: [{ id: '2', text: null }] });
});

it('a note topic that failed rests for 30 days, and three tries end the day', () => {
  const t = [{ id: 'a' }, { id: 'b' }], now = 100 * 86_400_000;
  expect(openTopics(t, new Map([['a', now - 86_400_000]]), [], now)).toEqual([{ id: 'b' }]);
  expect(openTopics(t, new Map([['a', now - 31 * 86_400_000]]), [], now)).toHaveLength(2);
  expect(openTopics(t, new Map(), [now, now, now], now)).toEqual([]);
});
