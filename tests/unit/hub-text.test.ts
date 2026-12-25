// What the hub answers to a text (0108): STOP ends it, quiet hours wait, no answer is tried again.
import { beforeEach, expect, it, vi } from 'vitest';
const hubAsk = vi.hoisted(() => vi.fn());
vi.mock('server-only', () => ({}));
vi.mock('@/server/staff', () => ({ hubAsk, hubPost: vi.fn() }));
import { hubComms } from '@/integrations/hub-comms';

const send = async (status: number | null, body: unknown = null) => { hubAsk.mockResolvedValue(status === null ? null : { status, body }); return (await hubComms()).text({ id: '1', to: '+15550100', body: 'x', kind: 'service' }); };
beforeEach(() => hubAsk.mockReset());
it('reads the hub\'s answer to a text', async () => {
  expect(await send(200, { data: { id: 'q1' } })).toEqual({ ok: true, providerId: 'q1' });
  expect(await send(409, { code: 'held', message: 'This number opted out with STOP' })).toEqual({ ok: false, final: true, error: 'The hub refused the text: This number opted out with STOP' });
  expect(await send(409, { code: 'held', message: 'Held for quiet hours' })).toEqual({ ok: false, final: false, error: 'The hub refused the text: quiet_hours' });
  expect(await send(422, { error: { message: 'Not a phone number' } })).toMatchObject({ ok: false, final: true });
  for (const s of [null, 403, 500, 503]) expect(await send(s)).toMatchObject({ ok: false, final: false });
});
