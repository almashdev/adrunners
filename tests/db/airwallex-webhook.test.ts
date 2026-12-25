import { execFileSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it, vi } from 'vitest';

// A refund and a dispute made at Airwallex, from the signed message to the stored row: the real route, the real database
// calls, and only Airwallex's own answers made up. Run by scripts/smoke.ts on its database.
const SECRET = 'whsec-test', INTENT = `int_${randomUUID().slice(0, 8)}`, RF = `rf_${randomUUID().slice(0, 8)}`, DP = `dp_${randomUUID().slice(0, 8)}`;
Object.assign(process.env, { PAYMENTS_PROVIDER: 'airwallex', AIRWALLEX_ENV: 'demo', AIRWALLEX_CLIENT_ID: 'id', AIRWALLEX_API_KEY: 'key', AIRWALLEX_WEBHOOK_SECRET: SECRET });
const sql = (q: string) => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', process.env.TEST_DB_ADMIN!, '-c', q], { encoding: 'utf8' }).trim();
let disputeStatus = 'REQUIRES_RESPONSE';

vi.stubGlobal('fetch', async (url: string | URL) => {
  const u = String(url);
  if (u.includes('/authentication/login')) return Response.json({ token: 't', expires_at: new Date(Date.now() + 1_800_000).toISOString() });
  if (/\/refunds\b/.test(u)) return Response.json({ items: [{ id: RF, amount: 12.5, currency: 'CAD', status: 'SETTLED', payment_intent_id: INTENT }], has_more: false });
  if (/disputes\b/.test(u)) return Response.json({ items: [{ id: DP, amount: 40, currency: 'CAD', status: disputeStatus, reason: { type: 'FRAUD' }, due_at: '2027-01-20T00:00:00Z', payment_intent_id: INTENT }], has_more: false });
  throw new Error(`unexpected call: ${u}`);
});
async function send(name: string, id: string, secret = SECRET, event = randomUUID(), intent = INTENT): Promise<Response> {
  const { POST } = await import('@/app/api/webhooks/airwallex/route');
  const raw = JSON.stringify({ id: event, name, data: { object: { id, payment_intent_id: intent } } }), at = String(Date.now());
  return POST(new Request('http://site.test/api/webhooks/airwallex', { method: 'POST', body: raw, headers: { 'x-timestamp': at, 'x-signature': createHmac('sha256', secret).update(at + raw).digest('hex') } }));
}

describe('Airwallex messages reach the books', () => {
  beforeAll(() => { sql(`insert into app.payment (reference, kind, status, amount_cents, captured_cents, currency, intent_id) values ('AR-WEBHOOK', 'charge', 'succeeded', 5000, 5000, 'cad', '${INTENT}')`); });

  it('a refund is stored once, against its payment', async () => {
    const event = randomUUID();
    expect((await send('refund.settled', RF, SECRET, event)).status).toBe(200);
    expect(await (await send('refund.settled', RF, SECRET, event)).json()).toMatchObject({ repeat: true });
    expect(sql(`select kind, status, amount_cents from app.payment where refund_id = '${RF}'`)).toBe('refund|succeeded|1250');
    expect(sql(`select refunded_cents from app.payment where intent_id = '${INTENT}'`)).toBe('1250');
  });
  it('a dispute is stored, marks the payment, and follows its result', async () => {
    expect((await send('payment_dispute.requires_response', DP)).status).toBe(200);
    expect(sql(`select d.status, d.amount_cents, d.reason, p.disputed from app.payment_dispute d join app.payment p on p.id = d.payment_id where d.dispute_id = '${DP}'`)).toBe('needs_response|4000|FRAUD|t');
    disputeStatus = 'WON';
    expect((await send('payment_dispute.won', DP)).status).toBe(200);
    expect(sql(`select d.status, p.disputed from app.payment_dispute d join app.payment p on p.id = d.payment_id where d.dispute_id = '${DP}'`)).toBe('won|f');
  });
  it('a refund or dispute of a payment made on another site of the same Airwallex account is ignored', async () => {
    sql(`delete from app.payment_dispute where dispute_id = '${DP}'; delete from app.payment where refund_id = '${RF}'`);
    expect((await send('payment_dispute.requires_response', DP, SECRET, randomUUID(), 'int_elsewhere')).status).toBe(200);
    expect((await send('refund.settled', RF, SECRET, randomUUID(), 'int_elsewhere')).status).toBe(200);
    expect(sql(`select (select count(*) from app.payment_dispute where dispute_id = '${DP}') + (select count(*) from app.payment where refund_id = '${RF}')`)).toBe('0');
  });
  it('a message with a wrong signature stores nothing', async () => {
    expect((await send('refund.settled', RF, 'someone-else')).status).toBe(400);
  });
});
