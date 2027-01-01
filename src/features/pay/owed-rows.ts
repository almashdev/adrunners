import type { OwedRow } from '@almash/kit/payments/owed'
import { dollarsCents } from '../../lib/money.ts'
import { runDate } from '../request/run-date.ts'
import { transferWords, type Told } from './transfer-words.ts'

/** One open amount as the database gives it (app.owed_rows). `quote`: an open quote, `rest`: a quote paid in part, `balance`: a booked slot. */
export interface Owed { key: string; token: string; kind: 'quote' | 'rest' | 'balance'; cents: number; due_on: string | null; overdue: boolean; area: string | null; run_date: string | null
  transfer: Told | null; what: string | null; checking: boolean }
export type SlotOwed = OwedRow & { token: string; kind: Owed['kind'] }

/** The rows of "Still to pay" in our words. Cards off: how to send an e-Transfer with the slot number, and the button still opens the page
 *  where they tell us it was sent. A payment on its way shows words in place of the button. */
export function owedList(rows: readonly Owed[] | null | undefined, o: { cardsOff: boolean; etransferEmail: string }): SlotOwed[] {
  return (rows ?? []).map((r) => {
    const told = transferWords(r.transfer)
    const how = r.checking ? 'Your payment is being checked. Please do not pay again. We email you when it is done.'
      : told?.waiting ? told.message : null
    const why = r.kind === 'quote' ? 'Your quote. Paying it books the slot.' : r.kind === 'rest' ? 'The rest of your quote. The slot is booked when it is paid.' : r.what ? `What is left after a change: ${/[.!?]$/.test(r.what) ? r.what : r.what + '.'}` : 'What is open on your booked slot.'
    const transfer = !o.cardsOff || how ? null : o.etransferEmail ? `Send ${dollarsCents(r.cents)} by Interac e-Transfer to ${o.etransferEmail} with ${r.key} as the message, then press Pay to tell us.` : `Card payments are paused. Press Pay to see how to send it with ${r.key} as the message.`
    return { key: r.key, token: r.token, kind: r.kind, cents: r.cents, dueOn: r.due_on, overdue: r.overdue, how,
      title: ['Slot ' + r.key, r.area, r.run_date ? `run of ${runDate(r.run_date)}` : null].filter(Boolean).join(', '), note: [why, told && !told.waiting ? told.message : null, transfer].filter(Boolean).join(' ') }
  })
}

/** Why a quote cannot be paid now, and whether one tap asks for a fresh one. Null while it can be paid, or when there is none. */
export function quoteStop(r: { status: string; quote_cents: number | null; paid_at: string | null; quote_open: boolean; quote_expires_at: string | null; quote_problem?: string | null; paid_cents: number; balance_cents: number; changes: Array<{ status: string }> }, now = Date.now()): { text: string; ask: boolean } | null {
  if (!r.quote_cents || r.paid_at || !['requested', 'quoted'].includes(r.status) || (r.paid_cents > 0 && r.balance_cents === 0)) return null
  const waiting = r.changes.some((c) => c.status === 'waiting')
  const next = waiting ? ' Your request is with our team. We answer within 1 business day.' : ''
  const kept = r.paid_cents > 0 ? ` The ${dollarsCents(r.paid_cents)} you paid is safe with us.` : ''
  if (r.status === 'quoted' && r.quote_problem) return { text: `${r.quote_problem}${kept}${next || ' Pick one under Change, or ask us for a fresh quote.'}`, ask: !waiting }
  if (r.status === 'quoted' && (r.quote_open || r.paid_cents > 0)) return null
  const past = !!r.quote_expires_at && Date.parse(r.quote_expires_at) <= now
  return { text: `${past ? 'This quote passed its pay-by date' : 'We took this quote back'}, so there is nothing to pay now.${kept}${next || ' Ask for a fresh one: it takes one tap.'}`, ask: !waiting }
}
