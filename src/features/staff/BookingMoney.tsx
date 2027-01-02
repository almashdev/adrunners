import { dollarsCents } from '@/lib/money'
import { Act } from './Act'
import { sinput } from './styles'
import { Anyway, PutRight } from './PutRight'
import { RefundForm } from './Refund'
import { day, Panel, when } from './ui'

// The money parts of a slot booking (0097, 0098): money that came in on a closed payment link, the refund of any one
// payment, a refund that a person sends by hand, and tips.
export interface MoneyPayment { id: string; kind: string; method: string; status: string; amount_cents: number; captured_cents: number; refunded_cents: number; card: string | null; created_at: string; from_bank?: boolean; can_fix?: boolean }
export interface Held { payment_id: string; cents: number; at: string; booked: boolean; balance: boolean }
export interface HandRefund { id: string; amount_cents: number; status: string; by_hand: boolean; at_bank?: boolean }
export interface Tips { can: boolean; rows: Array<{ id: string; reference: string; status: string; amount_cents: number; refunded_cents: number; paid_at: string | null; waits: boolean; sales: boolean; payment: { id: string; left_cents: number; can_fix?: boolean } | null; shares: Array<{ name: string; cents: number }> }> }
export const METHODS: Array<[string, string]> = [['etransfer', 'e-Transfer'], ['cheque', 'Cheque'], ['cash', 'Cash'], ['bank', 'Bank transfer'], ['other', 'Another way']]
/** `gift_card` is never typed in by hand: it is used by its code on the pay page (0195). */
export const HOW: Record<string, string> = { ...Object.fromEntries(METHODS), gift_card: 'Gift card' }
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'
const field = (id: string, label: string, el: React.ReactNode) => <div><label className={lbl} htmlFor={id}>{label}</label>{el}</div>

export function HeldMoney({ id, held, can }: { id: string; held: Held[]; can: boolean }) {
  if (!held.length) return null
  return (
    <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-black" data-testid="held-money">
      {held.map((h) => <p key={h.payment_id}><b>{dollarsCents(h.cents)}</b> came in {when(h.at)} on a payment link that was already closed. {h.booked ? 'The slot is booked with other money, so this goes back.' : h.balance ? 'A part of the slot is still to pay.' : 'The slot is not booked.'}</p>)}
      {held.some((h) => h.balance && !h.booked) ? can ? <><p className="mt-1 text-mid">Count it toward what is left to pay, or refund it below.</p><Act action="held_payment_book" hidden={{ id }} label="Count it toward the slot" className="mt-2" /></> : <p className="mt-1 text-mid">Finance counts it toward the slot or sends it back.</p>
        : held.every((h) => h.booked) ? <p className="mt-1 text-mid">{can ? 'Refund it below.' : 'Finance sends it back.'}</p> : can ? <><p className="mt-1 text-mid">Book the slot with it when it is paid in full, or refund it below.</p><Act action="held_payment_book" hidden={{ id }} label="Book the slot with this money" className="mt-2" /></> : <p className="mt-1 text-mid">Finance books the slot with it or sends it back.</p>}
    </div>
  )
}

/** Refund one payment. With several, the form asks which. */
export function RefundPayment({ id, payments, limit, tipId, tag = 'refund' }: { id: string; payments: Array<{ id: string; label: string }>; limit: number; tipId?: string; tag?: string }) {
  if (!payments.length) return null
  return (
    <RefundForm action="refund_ask" hidden={{ id, ...(tipId ? { tip_id: tipId } : {}), ...(payments.length === 1 ? { payment_id: payments[0]!.id } : {}) }} label={tipId ? 'Refund the tip' : 'Refund'} quiet={!!tipId} className="mt-4 space-y-2">
      {payments.length > 1 && field(`${tag}_payment`, 'Payment', <select id={`${tag}_payment`} name="payment_id" className={sinput}>{payments.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}</select>)}
      {field(`${tag}_amount`, 'Refund, dollars', <input id={`${tag}_amount`} name="amount" inputMode="decimal" required className={sinput} />)}
      {field(`${tag}_reason`, 'Why', <input id={`${tag}_reason`} name="reason" required maxLength={500} className={sinput} />)}
      <p className="text-xs text-mid">Up to {dollarsCents(limit)} needs no approval. Above that, another Admin approves it under Approvals. A card refund goes at once; an e-Transfer, cheque or cash payment is sent back by an Admin and recorded here.</p>
    </RefundForm>
  )
}
export const refundable = (list: MoneyPayment[]) => list.filter((y) => ['charge', 'manual'].includes(y.kind) && y.status === 'succeeded' && y.captured_cents > y.refunded_cents)
  .map((y) => ({ id: y.id, label: `${dollarsCents(y.captured_cents - y.refunded_cents)} left, ${y.kind === 'manual' ? HOW[y.method] ?? 'by hand' : y.card ?? 'card'}, ${when(y.created_at)}` }))

/** Refunds a person sends by hand: an Admin records each one once it is sent. */
export function HandRefunds({ refunds, admin }: { refunds: HandRefund[]; admin: boolean }) {
  const open = refunds.filter((a) => a.by_hand && a.status === 'approved')
  return (
    <>{open.map((a) => (
      <div key={a.id} className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3" data-testid="hand-refund">
        <p className="text-sm text-black">Send <b>{dollarsCents(a.amount_cents)}</b> back by hand.</p>
        {admin ? (
          <Act action="refund_sent" hidden={{ id: a.id }} label="Record it as sent" className="mt-2 space-y-2">
            {field(`sent_how_${a.id}`, 'How it was sent', <select id={`sent_how_${a.id}`} name="method" className={sinput}>{METHODS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>)}
            {field(`sent_ref_${a.id}`, 'Reference', <input id={`sent_ref_${a.id}`} name="reference" maxLength={120} className={sinput} />)}
          </Act>) : <p className="mt-1 text-xs text-mid">An Admin sends it and records it here.</p>}
      </div>))}</>
  )
}

/** A card refund the provider did not answer: sent again with the same key, so it is made once at most. */
export function OpenRefunds({ refunds }: { refunds: HandRefund[] }) {
  return (
    <>{refunds.filter((a) => !a.by_hand && a.status === 'approved').map((a) => (
      <div key={a.id} className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3" data-testid="open-refund">
        {a.at_bank ? <p className="text-sm text-black">The refund of <b>{dollarsCents(a.amount_cents)}</b> is sent. We are waiting for the bank to confirm it.</p> : <>
          <p className="text-sm text-black">The payment provider has not confirmed the refund of <b>{dollarsCents(a.amount_cents)}</b>.</p>
          <RefundForm action="refund_retry" hidden={{ id: a.id }} label="Try the refund again" quiet className="mt-2" /></>}
      </div>))}</>
  )
}

/** Who sold the slot: the salesperson who sent the first quote, unless an Admin changes it. Half of a tip goes to them. */
export function Salesperson({ id, now, sellers }: { id: string; now: string | null; sellers: Array<{ id: string; name: string }> }) {
  return (
    <Panel title="Salesperson">
      <Act action="booking_set" hidden={{ id }} label="Save the salesperson" quiet className="space-y-2">
        {field('assignee_staff_id', 'Who sold this slot', <select id="assignee_staff_id" name="assignee_staff_id" defaultValue={now ?? ''} className={sinput}><option value="">Nobody</option>{sellers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>)}
        <p className="text-xs text-mid">Their half of a tip goes to this person. A tip already paid stays as it was shared.</p>
      </Act>
    </Panel>
  )
}

export function TipsPanel({ id, tips, limit, money }: { id: string; tips: Tips; limit: number; money: boolean }) {
  const rows = tips.rows.filter((t) => t.status === 'paid')
  if (!rows.length && !(tips.can && money)) return null
  return (
    <Panel title="Tips">
      {rows.map((t) => (
        <div key={t.id} className="border-b border-border py-3 text-sm first:pt-0 last:border-0" data-testid="tip-row">
          <p className="font-semibold text-black">{dollarsCents(t.amount_cents)}{t.refunded_cents ? `, refunded ${dollarsCents(t.refunded_cents)}` : ''}</p>
          <p className="text-xs text-mid">{t.paid_at ? day(t.paid_at) : ''}{t.shares.length ? `: ${t.shares.map((s) => `${s.name} ${dollarsCents(s.cents)}`).join(', ')}` : ''}</p>
          {t.waits && <p className="mt-1 text-sm text-black">The distributor&apos;s share waits until Operations confirms who delivered this run.</p>}
          {t.waits && t.sales && money && <Act action="tip_no_distributor" hidden={{ id: t.id }} label="No distributor: all to the salesperson" quiet className="mt-2" />}
          {money && t.payment && <details className="mt-2"><summary className="cursor-pointer py-2 text-sm font-semibold text-mid">Refund this tip</summary><RefundPayment id={id} tipId={t.id} tag={`tip_${t.id}`} limit={limit} payments={[{ id: t.payment.id, label: dollarsCents(t.payment.left_cents) }]} /></details>}
          {money && t.payment?.can_fix && <PutRight id={t.payment.id} tip />}
        </div>))}
      {tips.can && money && (
        <Act action="tip_manual" hidden={{ id }} label="Record the tip" quiet className="mt-3 space-y-2">
          <p className="text-sm text-mid">A tip that came by e-Transfer, cheque or cash:</p>
          {field('tip_amount', 'Amount received, dollars', <input id="tip_amount" name="amount" inputMode="decimal" required className={sinput} />)}
          {field('tip_method', 'How', <select id="tip_method" name="method" className={sinput}>{METHODS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>)}
          {field('tip_note', 'Reference', <input id="tip_note" name="note" maxLength={500} className={sinput} />)}
          <Anyway id="tip_anyway" />
        </Act>)}
    </Panel>
  )
}
