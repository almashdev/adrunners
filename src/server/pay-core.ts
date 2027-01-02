import 'server-only';
import { completeSignature, createSignRequest, signPage, type EsignDb } from '@almash/kit/esign';
import { ensureCustomer, linkTokenHash, newLinkToken, payLinkFacts, settlePayLink } from '@almash/kit/payments';
import { planPaid } from '@almash/kit/plans/run';
import type { FnName } from '@/lib/db/types';
import { payDb, payments } from '@/integrations/payments';
import { dollarsCents } from '@/lib/money';
import { setting } from '@/lib/site-types';
import { Refusal, rpc } from './db';
import { siteData } from './site';

// Signing the advertising terms and paying a quote: the one implementation, used by the site's server actions
// (src/server/actions/pay.ts) and by the native app's API (src/server/mobile/account.ts). Callers check the rate limit
// and read their own input; every rule below is the same for both.

/** `paid`: nothing is owed any more (it was paid in another tab), so the caller shows the page that says so. */
export interface PayCore { ok: boolean; message: string; link?: string; paid?: boolean }
export interface Who { ip: string | null; ua: string | null }
export const PAID_ALREADY = 'This is paid already. Nothing more was charged.';
export const said = (e: unknown, fallback: string) => (e instanceof Refusal ? e.message : fallback);

interface Begin { payreq_id: string; reference: string; amount_cents: number; currency: string; party: { id: string; email: string; name: string }; customer_id: string | null; keep_card: boolean; method_id: string | null }

const esign: EsignDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn as FnName, args ?? {}) };

/** Sign the advertising terms for this slot (typed name, consent), on the same page as paying. Returns the request id. */
async function signTerms(token: string, signer: string, who: Who): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const r = await rpc<{ number: string } | null>('my_request', { p_token: token });
  if (!r) return { ok: false, message: 'That request was not found.' };
  const req = await createSignRequest(esign, { kind: 'advertising_terms', subject: r.number, signerName: signer, footer: `Advertising terms signed for slot ${r.number}`, expiresIn: '1 hour' });
  const facts = await signPage(esign, req.token);
  if (!facts) return { ok: false, message: 'The terms could not be opened for signing. Try again.' };
  const done = await completeSignature(esign, req.token, facts, { method: 'typed', signedName: signer, consent: true, contentSha256: req.contentSha256, ip: who.ip, userAgent: who.ua });
  return done.ok ? { ok: true, id: req.id } : { ok: false, message: done.message };
}

/** Sign the terms and start paying: one pay link for the balance (`link`), or a charge of the saved card. */
export async function beginPayment(a: { token: string; signer: string; saved: boolean; keepCard: boolean }, who: Who): Promise<PayCore> {
  const { token, signer, saved } = a;
  try {
    const signed = await signTerms(token, signer, who);
    if (!signed.ok) return { ok: false, message: signed.message };
    const { adapter, provider } = payments();
    const link = newLinkToken();
    const b = await rpc<Begin>('pay_begin', { p: { token, token_sha256: await linkTokenHash(link), terms: true, sign_id: signed.id, ...(saved ? {} : { keep_card: a.keepCard }) } });
    // cards off: the link opens with the Interac e-Transfer steps instead of a card (no intent is made)
    if (provider === 'off') return { ok: true, message: '', link };
    const customerId = await ensureCustomer(adapter, payDb, b.party, b.customer_id);
    if (saved) {
      if (!b.method_id) return { ok: false, message: 'There is no saved card on your account. Pay by card instead.' };
      const intent = await adapter.chargeOffSession({ amountCents: b.amount_cents, currency: b.currency, customerId, paymentMethodId: b.method_id, description: `AdRunners slot ${b.reference}`,
        metadata: { reference: b.reference, payment_request_id: b.payreq_id, purpose: 'link_charge' }, idempotencyKey: `payreq:${b.payreq_id}:saved` }).catch(() => null);
      if (!intent) return { ok: false, message: 'Your saved card was declined. Nothing was charged: pay by card instead.' };
      await rpc('payreq_attach', { p_id: b.payreq_id, p_intent: intent.id });
      const r = await settlePayLink(adapter, payDb, { id: b.payreq_id, kind: 'charge', intent_id: intent.id });
      if (!r.ok) return { ok: false, message: intent.status === 'requires_action' ? 'Your bank wants to confirm this payment. Pay by card instead and approve it there.' : r.message };
      return { ok: true, message: 'Paid with your saved card. Your slot is booked on the run and your receipt is on its way.' };
    }
    const intent = await adapter.createIntent({ amountCents: b.amount_cents, currency: b.currency, customerId, capture: 'manual', saveCard: b.keep_card, description: `AdRunners slot ${b.reference}`,
      metadata: { reference: b.reference, payment_request_id: b.payreq_id, purpose: 'link_charge' }, idempotencyKey: `payreq:${b.payreq_id}` });
    await rpc('payreq_attach', { p_id: b.payreq_id, p_intent: intent.id });
    return { ok: true, message: '', link };
  } catch (e) {
    if (e instanceof Refusal && e.message === 'This slot is already paid.') return { ok: true, message: PAID_ALREADY, paid: true };
    return { ok: false, message: said(e, 'Card payments are not available right now. Try again in a moment, or reply to your quote email.') };
  }
}

interface LinkBegin { payreq_id: string; reference: string; amount_cents: number; currency: string; party: { id: string; email: string; name: string }; customer_id: string | null }

/** One pay link for the amount the database gives. With cards off the link shows the e-Transfer steps. */
async function openLink(begin: (sha: string) => Promise<LinkBegin | { nothing_due: true }>, what: string): Promise<PayCore> {
  try {
    const { adapter, provider } = payments();
    const link = newLinkToken();
    const b = await begin(await linkTokenHash(link));
    if ('nothing_due' in b) return { ok: true, message: PAID_ALREADY, paid: true };
    if (provider === 'off') return { ok: true, message: '', link };
    const customerId = await ensureCustomer(adapter, payDb, b.party, b.customer_id);
    const intent = await adapter.createIntent({ amountCents: b.amount_cents, currency: b.currency, customerId, capture: 'manual', saveCard: false, description: `AdRunners ${what} ${b.reference}`,
      metadata: { reference: b.reference, payment_request_id: b.payreq_id, purpose: 'link_charge' }, idempotencyKey: `payreq:${b.payreq_id}` });
    await rpc('payreq_attach', { p_id: b.payreq_id, p_intent: intent.id });
    return { ok: true, message: '', link };
  } catch (e) { return { ok: false, message: said(e, 'Card payments are not available right now. Try again in a moment.') }; }
}

/** Leave a tip on a delivered run (0098). */
export const beginTip = (a: { token: string; amountCents: number; percentBp: number | null }): Promise<PayCore> =>
  openLink((sha) => rpc<LinkBegin>('tip_begin', { p: { token: a.token, amount_cents: String(a.amountCents), percent_bp: a.percentBp === null ? null : String(a.percentBp), token_sha256: sha } }), 'tip');

/** Pay what is left on a booked slot (REQ-112). The terms were signed when it was booked. An earlier open link of this slot closes. */
export const beginBalance = (token: string): Promise<PayCore> =>
  openLink((sha) => rpc<LinkBegin | { nothing_due: true }>('balance_begin', { p: { token, token_sha256: sha } }), 'balance');

/** Pay what is open on an invoice (0204). */
export const beginInvoice = (token: string): Promise<PayCore> =>
  openLink((sha) => rpc<LinkBegin | { nothing_due: true }>('invoice_begin', { p: { token, token_sha256: sha } }), 'invoice');

/** Buy a gift card, or pay for one that waits for its money (`token`). The card works once all of it is in (0204). */
export const beginGift = (p: Record<string, string>): Promise<PayCore> =>
  openLink((sha) => rpc<LinkBegin | { nothing_due: true }>('gift_begin', { p: { ...p, token_sha256: sha } }), 'gift card');

/** Use a gift card on the slot of an open pay link. What the card does not cover goes on a new link; `go` is the page to show next. */
export async function spendGift(link: string, code: string): Promise<{ ok: boolean; message: string; go?: string; token?: string; link?: string; used_cents?: number; card_left_cents?: number }> {
  let used: { token: string; used_cents: number; card_left_cents: number } | null = null;
  const current = await linkTokenHash(link);
  const r = await openLink(async (sha) => {
    const u = await rpc<(LinkBegin | { nothing_due: true }) & { token: string; used_cents: number; card_left_cents: number }>('gift_use', { p: { token_sha256: current, code, next_sha256: sha } });
    used = { token: u.token, used_cents: u.used_cents, card_left_cents: u.card_left_cents };
    return u;
  }, 'slot');
  const u = used as { token: string; used_cents: number; card_left_cents: number } | null;
  if (!u) return { ok: false, message: r.message };
  // the card is used; when the next link did not open, the request page shows what is left to pay
  return { ok: true, message: '', ...u, link: r.link, go: r.link ? `/pay/${r.link}?gift=${u.used_cents}` : `/my-request/${u.token}?gift=${u.used_cents}` };
}

/** What is left on a card, for the person who types its code. */
export async function giftLeft(code: string): Promise<{ ok: boolean; message: string }> {
  try {
    const b = await rpc<{ balance_cents: number; held: boolean }>('gift_balance', { p_code: code });
    return { ok: true, message: b.held ? `This card has ${dollarsCents(b.balance_cents)} on it. It is on hold while its payment is looked at.` : b.balance_cents ? `This card has ${dollarsCents(b.balance_cents)} left.` : 'This card is used up.' };
  } catch (e) { return { ok: false, message: said(e, 'That did not work. Try again in a moment.') }; }
}

/** After the card was confirmed in the provider's form (and on the pay page's return): read the payment from the provider and book. */
export async function settleLink(link: string): Promise<PayCore> {
  try {
    const f = await payLinkFacts(payDb, link);
    if (!f) return { ok: false, message: 'This payment link is not valid.' };
    if (f.status === 'paid') return { ok: true, message: '' };
    if (f.status !== 'open') {
      const v = await rpc<{ paid_up?: boolean } | null>('pay_view', { p_token_sha256: await linkTokenHash(link) });
      return v?.paid_up ? { ok: true, message: PAID_ALREADY, paid: true } : { ok: false, message: 'This payment link has expired. Start again from your request.' };
    }
    const r = await settlePayLink(payments().adapter, payDb, f);
    if (r.ok) await planPaid(payDb, f.reference); // a staff page plan (0088): the month is on as soon as it is paid
    return r.ok ? { ok: true, message: '' } : { ok: false, message: r.reason === 'held' ? 'Your payment came in after this link closed. It is safe with us: a person checks it and writes to you today.' : r.message };
  } catch (e) { return { ok: false, message: said(e, 'The payment could not be confirmed. Nothing was charged twice: try again.') }; }
}

/** Cards are off, so the pay page asks for an Interac e-Transfer. */
export function cardsOff(): boolean {
  try { return payments().provider === 'off'; } catch { return true; }
}

/** "I sent an e-Transfer" (0108): what the advertiser says, kept once for Finance to check. It never counts as paid. */
export async function tellTransfer(link: string, t: { amount: string; bankReference: string }): Promise<PayCore> {
  if (!cardsOff() && !setting(await siteData(), 'etransfer_email')) return { ok: false, message: 'Card payments are on. Pay by card on this page.' };
  try {
    await rpc('etransfer_sent', { p: { token_sha256: await linkTokenHash(link), amount: t.amount, bank_reference: t.bankReference } });
    return { ok: true, message: 'Thank you. We check the bank and write to you as soon as your money is in.' };
  } catch (e) { return { ok: false, message: said(e, 'That did not send. Try again in a moment.') }; }
}
