'use server';

import { clientIp } from '@/lib/identity';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { addressKey } from '@almash/kit/security';
import { payLinkFacts, payLinkTrouble, type FakePayments } from '@almash/kit/payments';
import { env } from '@/lib/env';
import { cardRefused, payDb, payments } from '@/integrations/payments';
import { Refusal, rpc } from '../db';
import { INFO_THANKS, offerThanks, PAY_TOKEN, readGift, readGiftCode, readTip, readTransfer } from '@/features/mobile/account-input';
import { isProblemKind, PROBLEM_THANKS } from '@/features/pay/problem-words';
import { beginBalance, beginGift, beginInvoice, beginPayment, beginTip, giftLeft, settleLink, tellTransfer, spendGift, type Who } from '../pay-core';
import { isPerson } from '../person';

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

async function who(): Promise<Who> {
  const h = await headers();
  return { ip: clientIp(h) === 'unknown' ? null : clientIp(h), ua: h.get('user-agent')?.slice(0, 400) ?? null };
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
  const r = await beginPayment({ token, signer, saved, keepCard: f.get('keep_card') === 'on' }, await who());
  if (r.ok && !r.link) revalidatePath(`/my-request/${token}`);
  if (r.paid) return { ok: true, message: '', go: `/my-request/${token}?paid=1` };
  return r.link ? { ok: true, message: '', go: `/pay/${r.link}` } : { ok: r.ok, message: r.message };
}

/** Pay what is left on a booked slot. Paid in another tab meanwhile: the request page, which shows it as paid. */
export async function payBalance(_p: PayState, f: FormData): Promise<PayState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That request was not found.' };
  if (await busy('pay', 20)) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  const r = await beginBalance(token);
  return r.ok ? { ok: true, message: '', go: r.link ? `/pay/${r.link}` : `/my-request/${token}?paid=1` } : { ok: false, message: r.message };
}

/** Leave a tip on a delivered run: a pay link for the amount picked, then the pay page. */
export async function startTip(_p: PayState, f: FormData): Promise<PayState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That request was not found.' };
  const t = readTip({ pick: f.get('pick'), amount: f.get('amount') });
  if (!t) return { ok: false, message: 'Pick an amount, or type one in dollars.' };
  if (await busy('pay', 20)) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  const r = await beginTip({ token, ...t });
  return r.link ? { ok: true, message: '', go: `/pay/${r.link}` } : { ok: false, message: r.message };
}

const SLOW = 'That is a lot of tries in a short time. Wait a little and try again.';
/** Pay an invoice, by the long link of its page. */
export async function payInvoice(_p: PayState, f: FormData): Promise<PayState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That invoice was not found.' };
  if (await busy('pay', 20)) return { ok: false, message: SLOW };
  const r = await beginInvoice(token);
  if (r.paid) revalidatePath(`/invoice/${token}`);
  return r.link ? { ok: true, message: '', go: `/pay/${r.link}` } : { ok: r.ok, message: r.message };
}

/** Buy a gift card: the bot check, then a card that waits for its money and a pay link for it. */
export async function buyGift(_p: PayState, f: FormData): Promise<PayState> {
  const g = readGift(Object.fromEntries(f));
  if (g.trap) return { ok: true, message: 'Thank you.' };
  if (!(await isPerson(await headers(), String(f.get('cf-turnstile-response') ?? '').slice(0, 2048)))) return { ok: false, message: 'We could not confirm you are a person. Tick the check again and send once more.' };
  if (await busy('gift-buy', 10)) return { ok: false, message: SLOW };
  const r = await beginGift(g.p);
  return r.link ? { ok: true, message: '', go: `/pay/${r.link}` } : { ok: false, message: r.message };
}

/** Pay for a gift card that waits for its money, from its own page. */
export async function payGift(_p: PayState, f: FormData): Promise<PayState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That gift card was not found.' };
  if (await busy('pay', 20)) return { ok: false, message: SLOW };
  const r = await beginGift({ token });
  if (r.paid) revalidatePath(`/gift-cards/${token}`);
  return r.link ? { ok: true, message: '', go: `/pay/${r.link}` } : { ok: r.ok, message: r.message };
}

/** Use a gift card on the pay page of a slot. A code is long and the tries are few, so it is not guessed. */
export async function spendGiftCard(_p: PayState, f: FormData): Promise<PayState> {
  const link = String(f.get('link') ?? '');
  if (!PAY_TOKEN.test(link)) return { ok: false, message: 'That payment link was not found.' };
  if (await busy('gift-code', 10)) return { ok: false, message: SLOW };
  const r = await spendGift(link, readGiftCode(Object.fromEntries(f)));
  if (r.token) revalidatePath(`/my-request/${r.token}`);
  if (r.go) redirect(r.go); // from here, not in the form: this link is closed now, so the form is gone before it could go on
  return { ok: r.ok, message: r.message };
}

/** What is left on a gift card. */
export async function checkGift(_p: PayState, f: FormData): Promise<PayState> {
  if (await busy('gift-code', 10)) return { ok: false, message: SLOW };
  return giftLeft(readGiftCode(Object.fromEntries(f)));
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

/** Report a problem on a booked slot (0189): our team, the distributor of the run, and an email with what to do now. */
export async function reportProblem(_p: PayState, f: FormData): Promise<PayState> {
  const token = String(f.get('token') ?? ''), kind = f.get('kind');
  if (!TOKEN.test(token)) return { ok: false, message: 'That request was not found.' };
  if (!isProblemKind(kind)) return { ok: false, message: 'Pick what it is about.' };
  if (await busy('change', 10)) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  try {
    await rpc('incident_report', { p_token: token, p: { kind, body: String(f.get('body') ?? '').slice(0, 4000) } });
    revalidatePath(`/my-request/${token}`);
    return { ok: true, message: PROBLEM_THANKS };
  } catch (e) { return { ok: false, message: said(e, 'That did not send. Try again in a moment.') }; }
}

/** The answer to a question of our team on an open request (0176). */
export async function answerQuestion(_p: PayState, f: FormData): Promise<PayState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That request was not found.' };
  if (await busy('change', 10)) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  try {
    await rpc('booking_info_answer', { p_token: token, p: { answer: String(f.get('answer') ?? '').slice(0, 2000) } });
    revalidatePath(`/my-request/${token}`);
    return { ok: true, message: INFO_THANKS };
  } catch (e) { return { ok: false, message: said(e, 'That did not send. Try again in a moment.') }; }
}

/** Yes or no to a new run date we proposed (0176). */
export async function answerOffer(_p: PayState, f: FormData): Promise<PayState> {
  const token = String(f.get('token') ?? ''), accept = f.get('accept') === '1';
  if (!TOKEN.test(token)) return { ok: false, message: 'That request was not found.' };
  if (await busy('change', 10)) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  try {
    await rpc('change_offer_answer', { p_token: token, p: { accept } });
    revalidatePath(`/my-request/${token}`);
    return { ok: true, message: offerThanks(accept) };
  } catch (e) { return { ok: false, message: said(e, 'That did not save. Try again in a moment.') }; }
}

/** After the card was confirmed in the provider's frame (and on the pay page's return): read the payment from the provider and book. */
export async function settlePayment(link: string): Promise<PayState> {
  if (await busy('pay-settle', 60)) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  return settleLink(link);
}

/** The advertiser says they sent an e-Transfer for this pay link. Finance checks the bank; nothing is paid by this. */
export async function transferSent(_p: PayState, f: FormData): Promise<PayState> {
  const link = String(f.get('link') ?? '');
  if (!PAY_TOKEN.test(link)) return { ok: false, message: 'That payment link was not found.' };
  const t = readTransfer({ amount: f.get('amount'), bank_reference: f.get('bank_reference') });
  if (!t) return { ok: false, message: 'Enter the amount you sent, in dollars.' };
  if (await busy('etransfer', 10)) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  const r = await tellTransfer(link, t);
  if (r.ok) revalidatePath(`/pay/${link}`);
  return { ok: r.ok, message: r.message };
}

/** The card form did not open in the payer's browser: staff hear of it once for each payment, while its link is open. */
export async function cardFormTrouble(link: string, what: string): Promise<void> {
  if (!(await busy('card-trouble', 10))) await payLinkTrouble(payDb, link, what, cardRefused);
}

/** Tests and local work only: the fake provider plays the card frame. Refused when the provider is real. */
export async function payWithTestCard(_p: PayState, f: FormData): Promise<PayState> {
  const { adapter, mode } = payments();
  if (mode !== 'fake') return { ok: false, message: 'That action is not available.' };
  const link = String(f.get('link') ?? '');
  const facts = await payLinkFacts(payDb, link);
  if (!facts?.intent_id || facts.status !== 'open') return { ok: false, message: 'This is paid already or the link is closed. Nothing more was charged.' };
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
