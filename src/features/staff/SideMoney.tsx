import { centsInput, dollarsCents } from '@/lib/money'
import { Act } from './Act'
import { HandRefunds, HOW, METHODS, OpenRefunds, type HandRefund } from './BookingMoney'
import { Anyway } from './PutRight'
import { RefundForm } from './Refund'
import { sinput } from './styles'
import { when } from './ui'

// The money of one invoice or gift card (0196). `number` (INV-1001, GIFT-1001) is the reference every payment carries.
export interface SidePay { payments: Array<{ id: string; kind: string; method: string; status: string; cents: number; refunded_cents: number; card: string | null; note: string | null; at: string; can_take_back: boolean }>; refunds: Array<HandRefund & { reason: string; at: string }>; extra_cents: number }
const REFUND: Record<string, string> = { waiting: 'waits for an Admin under Approvals', approved: 'approved', declined: 'declined', done: 'sent', failed: 'refused by the payment provider' }
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'
const field = (id: string, label: string, el: React.ReactNode) => <div><label className={lbl} htmlFor={id}>{label}</label>{el}</div>

export function SideMoney({ s, number, owed, admin, refund }: { s: SidePay; number: string; owed: number; admin: boolean; /** what may go back in one go: a card is given back whole */ refund: { cents: number; whole: boolean; what: string } | null }) {
  const live = s.payments.filter((y) => y.status === 'succeeded' && y.cents > y.refunded_cents)
  return (
    <div className="space-y-3">
      {s.extra_cents > 0 && <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-black" data-testid="side-extra"><b>{dollarsCents(s.extra_cents)}</b> came in that nothing asked for. Send it back below.</p>}
      {s.payments.length > 0 && <ul className="divide-y divide-border text-sm" data-testid="side-payments">{s.payments.map((y) => (
        <li key={y.id} className="py-2"><p className="text-black">{dollarsCents(y.cents)}, {y.kind === 'manual' ? HOW[y.method] ?? 'by hand' : y.card ?? 'card'}{y.status === 'canceled' ? ', taken back' : ''}{y.refunded_cents ? `, refunded ${dollarsCents(y.refunded_cents)}` : ''}</p><p className="break-words text-xs text-mid">{when(y.at)}{y.note ? `: ${y.note}` : ''}</p>
          {y.can_take_back && <details><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">Recorded by mistake</summary><Act action="side_take_back" hidden={{ payment_id: y.id }} label="Take it back" quiet className="space-y-2"><p className="text-xs text-mid">No money moves. It stays in the history and they get one email.</p>{field(`tb_${y.id}`, 'Why', <input id={`tb_${y.id}`} name="reason" required minLength={5} maxLength={300} className={sinput} />)}</Act></details>}</li>))}</ul>}
      {s.refunds.length > 0 && <ul className="space-y-1 text-sm text-mid">{s.refunds.map((a) => <li key={a.id}>Refund {dollarsCents(a.amount_cents)}: {REFUND[a.status] ?? a.status} ({a.reason})</li>)}</ul>}
      <HandRefunds refunds={s.refunds} admin={admin} /><OpenRefunds refunds={s.refunds} />
      {owed > 0 && (
        <details><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">Record a payment</summary>
          <Act action="side_payment" hidden={{ ref: number }} label="Record the payment" className="space-y-2">
            {field(`sp_a_${number}`, 'Amount received, dollars', <input id={`sp_a_${number}`} name="amount" inputMode="decimal" required maxLength={12} defaultValue={centsInput(owed)} className={sinput} />)}
            {field(`sp_m_${number}`, 'How', <select id={`sp_m_${number}`} name="method" className={sinput}>{METHODS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>)}
            {field(`sp_n_${number}`, 'Reference', <input id={`sp_n_${number}`} name="note" maxLength={500} className={sinput} />)}
            <Anyway id={`sp_y_${number}`} />
          </Act></details>)}
      {refund && live.length > 0 && (
        <details><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">{refund.what}</summary>
          <RefundForm action="side_refund_ask" hidden={{ ref: number, ...(refund.whole ? { amount: centsInput(refund.cents) } : {}), ...(live.length === 1 ? { payment_id: live[0]!.id } : {}) }} label={admin ? 'Refund' : 'Ask for the refund'} quiet className="space-y-2">
            {live.length > 1 && field(`sr_p_${number}`, 'Payment', <select id={`sr_p_${number}`} name="payment_id" className={sinput}>{live.map((y) => <option key={y.id} value={y.id}>{dollarsCents(y.cents - y.refunded_cents)} left, {y.kind === 'manual' ? HOW[y.method] ?? 'by hand' : y.card ?? 'card'}, {when(y.at)}</option>)}</select>)}
            {refund.whole ? <p className="text-sm text-black">{dollarsCents(refund.cents)} goes back the way it was paid, and the card closes.</p> : field(`sr_a_${number}`, 'Refund, dollars', <input id={`sr_a_${number}`} name="amount" inputMode="decimal" required maxLength={12} defaultValue={s.extra_cents > 0 ? centsInput(s.extra_cents) : undefined} className={sinput} />)}
            {field(`sr_r_${number}`, 'Why', <input id={`sr_r_${number}`} name="reason" required minLength={3} maxLength={500} className={sinput} />)}
          </RefundForm></details>)}
    </div>
  )
}
