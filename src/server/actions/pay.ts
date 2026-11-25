'use server';

import { clientIp } from '@/lib/identity';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { addressKey } from '@almash/kit/security';
import { completeSignature, createSignRequest, signPage, type EsignDb } from '@almash/kit/esign';
import { ensureCustomer, linkTokenHash, newLinkToken, payLinkFacts, settlePayLink, type FakePayments } from '@almash/kit/payments';
import type { FnName } from '@/lib/db/types';
import { env } from '@/lib/env';
import { payDb, payments } from '@/integrations/payments';
import { Refusal, rpc } from '../db';

// Signing the advertising terms and paying a quote, adding a promo code, asking for a change and answering a proof,
// all from the advertiser's request page (the long request link is the key, as in
// R1). The card goes to the payment provider's own frame, never to this server; paying books the slot at once.

export interface PayState { ok: boolean; message: string; go?: string }
const TOKEN = /^[0-9a-f]{64}$/;

async function busy(scope: string, max: number): Promise<boolean> {
  const h = await headers();
  const ip = clientIp(h);
  const key = await addressKey(ip, env.visitorSalt);
  return !!key && (await rpc<boolean>('rate_check', { p_key: `${scope}:${key}`, p_max: max, p_window: '1 hour' }).catch(() => false)) === false;
}
const said = (e: unknown, fallback: string) => (e instanceof Refusal ? e.message : fallback);

interface Begin { payreq_id: string; reference: string; amount_cents: number; currency: string; party: { id: string; email: string; name: string }; customer_id: string | null; keep_card: boolean; method_id: string | null }

const esign: EsignDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn as FnName, args ?? {}) };
async function who(): Promise<{ ip: string | null; ua: string | null }> {
  const h = await headers();
  return { ip: clientIp(h) === 'unknown' ? null : clientIp(h), ua: h.get('user-agent')?.slice(0, 400) ?? null };
}

/** Sign the advertising terms for this slot (typed name, consent), on the same page as paying. Returns the request id. */
async function signTerms(token: string, signer: string): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const r = await rpc<{ number: string } | null>('my_request', { p_token: token });
  if (!r) return { ok: false, message: 'That request was not found.' };
  const req = await createSignRequest(esign, { kind: 'advertising_terms', subject: r.number, signerName: signer, footer: `Advertising terms signed for slot ${r.number}`, expiresIn: '1 hour' });
  const facts = await signPage(esign, req.token);
  if (!facts) return { ok: false, message: 'The terms could not be opened for signing. Try again.' };
  const { ip, ua } = await who();
  const done = await completeSignature(esign, req.token, facts, { method: 'typed', signedName: signer, consent: true, contentSha256: req.contentSha256, ip, userAgent: ua });
  return done.ok ? { ok: true, id: req.id } : { ok: false, message: done.message };
}

/** Sign the terms and start paying: one pay link for the balance, then the pay page, or a charge of the saved card. */
export async function startPayment(_p: PayState, f: FormData): Promise<PayState> {
  const token = String(f.get('token') ?? '');
  const signer = String(f.get('signer') ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!TOKEN.test(token)) return { ok: false, message: 'That request was not found.' };
  if (signer.length < 2) return { ok: false, message: 'Type your full name to sign the advertising terms.' };
  if (f.get('consent') !== 'on') return { ok: false, message: 'Tick the box to sign the advertising terms electronically.' };
  if (await busy('pay', 20)) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  const saved = f.get('saved') === '1';
  try {
    const signed = await signTerms(token, signer);
    if (!signed.ok) return { ok: false, message: signed.message };
    const { adapter, provider } = payments();
    const link = newLinkToken();
    const b = await rpc<Begin>('pay_begin', { p: { token, token_sha256: await linkTokenHash(link), terms: true, sign_id: signed.id, ...(saved ? {} : { keep_card: f.get('keep_card') === 'on' }) } });
    // cards off: the link opens with the Interac e-Transfer steps instead of a card (no intent is made)
    if (provider === 'off') return { ok: true, message: '', go: `/pay/${link}` };
    const customerId = await ensureCustomer(adapter, payDb, b.party, b.customer_id);
    if (saved) {
      if (!b.method_id) return { ok: false, message: 'There is no saved card on your account. Pay by card instead.' };
      const intent = await adapter.chargeOffSession({ amountCents: b.amount_cents, currency: b.currency, customerId, paymentMethodId: b.method_id, description: `AdRunners slot ${b.reference}`,
        metadata: { reference: b.reference, payment_request_id: b.payreq_id, purpose: 'link_charge' }, idempotencyKey: `payreq:${b.payreq_id}:saved` }).catch(() => null);
      if (!intent) return { ok: false, message: 'Your saved card was declined. Nothing was charged: pay by card instead.' };
      await rpc('payreq_attach', { p_id: b.payreq_id, p_intent: intent.id });
      const r = await settlePayLink(adapter, payDb, { id: b.payreq_id, kind: 'charge', intent_id: intent.id });
      if (!r.ok) return { ok: false, message: intent.status === 'requires_action' ? 'Your bank wants to confirm this payment. Pay by card instead and approve it there.' : r.message };
      revalidatePath(`/my-request/${token}`);
      return { ok: true, message: 'Paid with your saved card. Your slot is booked on the run and your receipt is on its way.' };
    }
    const intent = await adapter.createIntent({ amountCents: b.amount_cents, currency: b.currency, customerId, capture: 'manual', saveCard: b.keep_card, description: `AdRunners slot ${b.reference}`,
      metadata: { reference: b.reference, payment_request_id: b.payreq_id, purpose: 'link_charge' }, idempotencyKey: `payreq:${b.payreq_id}` });
    await rpc('payreq_attach', { p_id: b.payreq_id, p_intent: intent.id });
    return { ok: true, message: '', go: `/pay/${link}` };
  } catch (e) { return { ok: false, message: said(e, 'Card payments are not available right now. Try again in a moment, or reply to your quote email.') }; }
}

/** Add a promo code to an unpaid quote, or take it off. */
export async function applyPromo(_p: PayState, f: FormData): Promise<PayState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That request was not found.' };
  if (await busy('promo', 15)) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  const remove = f.get('remove') === '1';
  try {
    await rpc('promo_apply', { p_token: token, p: { code: String(f.get('code') ?? '').slice(0, 30), remove } });
    revalidatePath(`/my-request/${token}`);
    return { ok: true, message: remove ? 'The code is off. Your total is updated.' : 'Code added. Your total is updated.' };
  } catch (e) { return { ok: false, message: said(e, 'That did not save. Try again in a moment.') }; }
}

/** Ask to move the slot, add an extra run, cancel, or change something else. */
export async function askChange(_p: PayState, f: FormData): Promise<PayState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That request was not found.' };
  if (await busy('change', 10)) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  try {
    const r = await rpc<{ cancelled?: boolean }>('change_ask_create', { p_token: token, p: { kind: String(f.get('kind') ?? ''), run_id: String(f.get('run_id') ?? '') || null, note: String(f.get('note') ?? '').slice(0, 1000) } });
    revalidatePath(`/my-request/${token}`);
    revalidatePath('/account');
    return { ok: true, message: r.cancelled ? 'Your request is cancelled. Nothing was charged.' : 'Thank you. Your request is with our team and we answer within 1 business day.' };
  } catch (e) { return { ok: false, message: said(e, 'That did not send. Try again in a moment.') }; }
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
