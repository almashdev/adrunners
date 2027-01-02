import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { BankData } from '@/features/staff/BankBox'
import { Act } from '@/features/staff/Act'
import { BankBox } from '@/features/staff/BankBox'
import { Anyway, TransferFailed } from '@/features/staff/PutRight'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { PasteLines } from '@/features/recon/Paste'
import { day, Empty, Panel, Records, Table, td, Title } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

interface Candidate { kind: string; id: string; label: string; on: string; days: number }
interface Line { id: string; line_on: string; amount_cents: number; description: string; status: string; match_kind: string | null; note: string | null; candidates: Candidate[]; matched: string | null }
/** `url`: an invoice or a gift card (0195); without one it is a slot */
interface Slot { id: string; number: string; status: string; url?: string }
const at = (b: { id: string; url?: string }) => b.url ?? `/staff/bookings/${b.id}`
interface Told { id: string; number: string; booking_id: string; url?: string; amount_cents: number; bank_reference: string | null; at: string; cancelled: boolean; owed_cents: number }
interface View { open_lines: number; bank_to: string | null; lines: Line[]; etransfers: Told[]
  owing: Array<Slot & { total_cents: number; paid_cents: number; owed_cents: number; run_date: string | null; name?: string; due_on?: string | null }>
  overpaid: Array<Slot & { total_cents: number; paid_cents: number; extra_cents: number }>
  cancelled_kept: Array<{ id: string; number: string; kept_cents: number }>
  unclaimed: Array<{ id: string; reference: string; kind: string; cents: number; on: string }>
  unlinked: number; ledger_on: boolean; not_posted: number; ledger_failed: number
  not_on_bank: Array<{ kind: string; label: string; cents: number; on: string }>
  distributors_owed: { drops_cents: number; books_cents: number } }
export const dynamic = 'force-dynamic'
const sub = 'text-xs text-mid'

// Reconciliation (0057): the bank lines against the payments and payouts the site recorded, and every place money and
// the records disagree. Finance and Admin only. Nothing here moves money.
export default async function Reconciliation() {
  const staff = await requireStaff('/staff/reconciliation')
  if (staff.role !== 'admin' && staff.role !== 'finance') redirect('/staff')
  const [v, bank] = await Promise.all([door<View>(staff, 'staff_read', 'reconciliation'), door<BankData>(staff, 'staff_read', 'bank_receipts')])
  const gap = v.distributors_owed.drops_cents - v.distributors_owed.books_cents
  const sum = (a: Array<{ owed_cents?: number }>) => a.reduce((s, x) => s + (x.owed_cents ?? 0), 0)
  return (
    <>
      <Live topics={['money']} />
      <Title sub={`${v.open_lines} bank ${v.open_lines === 1 ? 'line' : 'lines'} to match.${v.bank_to ? ` Bank lines pasted up to ${day(v.bank_to)}.` : ' No bank lines pasted yet.'}`}>Reconciliation</Title>
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <div id="bank" className="scroll-mt-20" data-guide="bank-etransfers"><Panel title="e-Transfers from the bank"><BankBox data={bank} /></Panel></div>
          {v.etransfers.length > 0 && (
            <Panel title="e-Transfers to check">
              <p className={sub}>The advertiser says they sent these. Look for the money at the bank first: nothing counts as paid until you confirm it.</p>
              <Records id="etransfers" className="divide-y divide-border">
                {v.etransfers.map((e) => (
                  <li key={e.id} data-testid="etransfer-row" className="space-y-2 py-3 text-sm text-black">
                    <p><Link className="font-semibold underline" href={at({ id: e.booking_id, url: e.url })}>{e.number}</Link>: {dollarsCents(e.amount_cents)} sent, {dollarsCents(e.owed_cents)} {e.cancelled ? 'on the quote. This request is cancelled' : 'owed'}. Told us on {day(e.at)}{e.bank_reference ? `, bank reference ${e.bank_reference}` : ''}.</p>
                    <div className="flex flex-wrap items-end gap-3">
                      {!e.cancelled && <Act action="etransfer_act" hidden={{ id: e.id, what: 'confirm' }} label="It is in the bank" className="space-y-1"><label className={sub} htmlFor={`et-${e.id}`}>Amount that came in, dollars</label><input id={`et-${e.id}`} name="amount" inputMode="decimal" required maxLength={12} defaultValue={(e.amount_cents / 100).toFixed(2)} className={sinput} /><Anyway id={`ea-${e.id}`} /></Act>}
                    </div>
                    {!e.cancelled && <TransferFailed id={e.id} hidden={{ id: e.id }} />}
                    <details><summary className="cursor-pointer py-3.5 text-xs font-semibold text-mid">Something else</summary>
                      <Act action="etransfer_act" hidden={{ id: e.id, what: 'other' }} label="Close without a payment" quiet className="mt-1 space-y-1"><label className={sub} htmlFor={`eo-${e.id}`}>Why it is closed (the advertiser is not told)</label><input id={`eo-${e.id}`} name="note" maxLength={500} required className={sinput} /></Act></details>
                  </li>))}
              </Records>
            </Panel>)}
          <Panel title="Bank lines">
            {v.lines.length === 0 ? <Empty>Paste the bank&apos;s lines to start.</Empty> : (
              <Table head={['Date', 'Amount', 'Line', 'Match']} label="Bank lines">
                {v.lines.map((l) => (
                  <tr key={l.id} data-testid="bank-line" className="border-t border-border align-top">
                    <td className={td}>{day(l.line_on)}</td>
                    <td className={`${td} whitespace-nowrap ${l.amount_cents < 0 ? 'text-red-700' : ''}`}>{dollarsCents(l.amount_cents)}</td>
                    <td className={td}><span className="break-words">{l.description}</span></td>
                    <td className={td}>
                      {l.status === 'open' ? (
                        <div className="space-y-2">
                          {l.candidates.length > 0 ? (
                            <Act action="bank_line_act" hidden={{ id: l.id, what: 'match' }} guide="bank-line-match" label="Match" quiet className="space-y-1">
                              <label className="sr-only" htmlFor={`pick-${l.id}`}>Match to</label>
                              <select id={`pick-${l.id}`} name="pick" className={sinput}>{l.candidates.map((c) => <option key={`${c.kind}:${c.id}`} value={`${c.kind}:${c.id}`}>{c.label}, {day(c.on)}</option>)}</select>
                            </Act>) : <p className={sub}>No payment or payout with this amount within 10 days.</p>}
                          <details><summary className="cursor-pointer text-xs font-semibold text-mid">Something else</summary>
                            <div className="mt-1 space-y-2">
                              <Act action="bank_line_act" hidden={{ id: l.id, what: 'card_deposit' }} label="Card deposit" quiet className="space-y-1"><label className="sr-only" htmlFor={`cd-${l.id}`}>Note</label><input id={`cd-${l.id}`} name="note" maxLength={500} required placeholder="Which card payout this is" className={sinput} /></Act>
                              <Act action="bank_line_act" hidden={{ id: l.id, what: 'other' }} label="Not platform money" quiet className="space-y-1"><label className="sr-only" htmlFor={`ot-${l.id}`}>Note</label><input id={`ot-${l.id}`} name="note" maxLength={500} required placeholder="What this money is" className={sinput} /></Act>
                            </div></details>
                        </div>
                      ) : (
                        <div>{l.matched ?? l.match_kind}{l.note ? <span className={`block ${sub}`}>{l.note}</span> : null}
                          <Act action="bank_line_act" hidden={{ id: l.id, what: 'reopen' }} label="Reopen" quiet className="mt-1" /></div>)}
                    </td>
                  </tr>))}
              </Table>)}
          </Panel>
          <div id="owing" className="scroll-mt-20"><Panel title="Still owed to us">
            {v.owing.length === 0 ? <Empty>Every booked slot and every invoice is paid.</Empty> : (
              <>
                <p className={`mb-2 ${sub}`}>{v.owing.length} {v.owing.length === 1 ? 'slot or invoice owes' : 'slots and invoices owe'} {dollarsCents(sum(v.owing))} in all.</p>
                <Table head={['Slot or invoice', 'Run or due day', 'Total', 'Paid', 'Owed']} label="Still owed to us">
                  {v.owing.map((b) => <tr key={b.id} className="border-t border-border"><td className={td}><Link className="underline" href={at(b)}>{b.number}</Link>{b.name ? <span className="block text-mid">{b.name}</span> : null}</td><td className={td}>{b.due_on ? `Due ${day(b.due_on)}` : b.run_date ? day(b.run_date) : 'Not set'}</td><td className={td}>{dollarsCents(b.total_cents)}</td><td className={td}>{dollarsCents(b.paid_cents)}</td><td className={td}>{dollarsCents(b.owed_cents)}</td></tr>)}
                </Table>
              </>)}
          </Panel></div>
          <Panel title="Exceptions">
            <Records id="exceptions" className="space-y-3 text-sm text-black">
              {v.overpaid.map((b) => <li key={`o-${b.id}`}><Link className="underline" href={at(b)}>{b.number}</Link> was paid {dollarsCents(b.extra_cents)} more than its total. Prepare a refund or note why.</li>)}
              {v.cancelled_kept.map((b) => <li key={`c-${b.id}`}><Link className="underline" href={`/staff/bookings/${b.id}`}>{b.number}</Link> is cancelled and {dollarsCents(b.kept_cents)} was kept. Check that the cancellation terms allow it.</li>)}
              {v.unclaimed.map((p) => <li key={`u-${p.id}`} data-row={p.id}>A {p.kind === 'manual' ? 'payment taken by hand' : 'card payment'} of {dollarsCents(p.cents)} on {day(p.on)} names {p.reference}, which is not a slot request, an invoice or a gift card.</li>)}
              {v.not_on_bank.map((m, k) => <li key={`n-${k}`}>{m.label} of {dollarsCents(Math.abs(m.cents))} on {day(m.on)} is not on the bank lines yet.</li>)}
              {v.unlinked > 0 && <li>{v.unlinked} card payments are not linked to a slot request. See <Link className="underline" href="/staff/accounting">Accounting</Link>.</li>}
              {v.ledger_on && v.not_posted > 0 && <li>{v.not_posted} payments are not in the books yet after an hour.</li>}
              {v.ledger_failed > 0 && <li>{v.ledger_failed} books entries failed. See <Link className="underline" href="/staff/todos">To do</Link>.</li>}
              {v.ledger_on && gap !== 0 && <li>Confirmed distributor drops come to {dollarsCents(v.distributors_owed.drops_cents)} but the books owe distributors {dollarsCents(v.distributors_owed.books_cents)}. The books catch up within a few minutes; if it stays, check the ledger.</li>}
              {!v.overpaid.length && !v.cancelled_kept.length && !v.unclaimed.length && !v.not_on_bank.length && !v.unlinked && !(v.ledger_on && v.not_posted) && !v.ledger_failed && !(v.ledger_on && gap !== 0) && <li className="text-mid">No exceptions. Money and records agree.</li>}
            </Records>
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title="Paste bank lines"><PasteLines /></Panel>
        </div>
      </div>
    </>
  )
}
