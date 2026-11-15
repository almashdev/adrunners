'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { addressKey } from '@almash/kit/security';
import { ensureCustomer, linkTokenHash, newLinkToken, payLinkFacts, settlePayLink, type FakePayments } from '@almash/kit/payments';
import { env } from '@/lib/env';
import { payDb, payments } from '@/integrations/payments';
import { Refusal, rpc } from '../db';

// Paying a quote and answering a proof, from the advertiser's request page (the long request link is the key, as in
// R1). The card goes to the payment provider's own frame, never to this server; paying books the slot at once.

export interface PayState { ok: boolean; message: string; go?: string }
const TOKEN = /^[0-9a-f]{64}$/;

async function busy(scope: string, max: number): Promise<boolean> {
  const h = await headers();
  const ip = h.get('cf-connecting-ip') ?? h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  const key = await addressKey(ip, env.visitorSalt);
  return !!key && (await rpc<boolean>('rate_check', { p_key: `${scope}:${key}`, p_max: max, p_window: '1 hour' }).catch(() => false)) === false;
}
const said = (e: unknown, fallback: string) => (e instanceof Refusal ? e.message : fallback);

interface Begin { payreq_id: string; reference: string; amount_cents: number; currency: string; party: { id: string; email: string; name: string }; customer_id: string | null }

/** Start paying: one pay link for the quote, then the pay page. */
export async function startPayment(_p: PayState, f: FormData): Promise<PayState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That request was not found.' };
  if (f.get('terms') !== 'on') return { ok: false, message: 'Tick the box to accept the advertising terms.' };
  if (await busy('pay', 20)) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  try {
    const { adapter } = payments();
    const link = newLinkToken();
    const b = await rpc<Begin>('pay_begin', { p: { token, token_sha256: await linkTokenHash(link), terms: true } });
    const customerId = await ensureCustomer(adapter, payDb, b.party, b.customer_id);
    const intent = await adapter.createIntent({ amountCents: b.amount_cents, currency: b.currency, customerId, capture: 'manual', description: `AdRunners slot ${b.reference}`,
      metadata: { reference: b.reference, payment_request_id: b.payreq_id, purpose: 'link_charge' }, idempotencyKey: `payreq:${b.payreq_id}` });
    await rpc('payreq_attach', { p_id: b.payreq_id, p_intent: intent.id });
    return { ok: true, message: '', go: `/pay/${link}` };
  } catch (e) { return { ok: false, message: said(e, 'Card payments are not available right now. Try again in a moment, or reply to your quote email.') }; }
}

/** After the card was confirmed in the provider's frame (and on the pay page's return): read the payment from the provider and book. */
export async function settlePayment(link: string): Promise<PayState> {
  if (await busy('pay-settle', 60)) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  try {
    const f = await payLinkFacts(payDb, link);
    if (!f) return { ok: false, message: 'This payment link is not valid.' };
    if (f.status === 'paid') return { ok: true, message: '' };
    if (f.status !== 'open') return { ok: false, message: 'This payment link has expired. Start again from your request.' };
    const r = await settlePayLink(payments().adapter, payDb, f);
    return r.ok ? { ok: true, message: '' } : { ok: false, message: r.message };
  } catch (e) { return { ok: false, message: said(e, 'The payment could not be confirmed. Nothing was charged twice: try again.') }; }
}

/** Tests and local work only: the fake provider plays the card frame. Refused when the provider is real. */
export async function payWithTestCard(_p: PayState, f: FormData): Promise<PayState> {
  const { adapter, mode } = payments();
  if (mode !== 'fake') return { ok: false, message: 'That action is not available.' };
  const link = String(f.get('link') ?? '');
  const facts = await payLinkFacts(payDb, link);
  if (!facts?.intent_id || facts.status !== 'open') return { ok: false, message: 'This payment link is not open.' };
  await (adapter as FakePayments).confirm(facts.intent_id, { number: String(f.get('card') ?? '4242424242424242') });
  const r = await settlePayment(link);
  revalidatePath(`/pay/${link}`);
  return r;
}

/** The advertiser approves the proof, or says what to change. */
export async function answerProof(_p: PayState, f: FormData): Promise<PayState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That request was not found.' };
  if (await busy('proof', 20)) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  const approve = f.get('answer') === 'approve';
  try {
    await rpc('proof_answer', { p_token: token, p: { approve, note: String(f.get('note') ?? '').slice(0, 1000) } });
    revalidatePath(`/my-request/${token}`);
    revalidatePath('/account');
    return { ok: true, message: approve ? 'Thank you. Your proof is approved and goes to print.' : 'Thank you. We are making the changes and send you a new proof.' };
  } catch (e) { return { ok: false, message: said(e, 'That did not save. Try again in a moment.') }; }
}
