import { dollarsCents } from '@/lib/money'
import { calendarDay } from '@/lib/clock'

// A print order for staff: what to do next and how far it is. Pure, shared with the native app through the server read.
export interface PrintOrder { id: string; number: string; status: string; run_id: string; area: string; run_date: string; supplier_id: string; supplier: string; supplier_email: string; supplier_phone: string | null; charges_hst: boolean; paper: string | null; due_on: string; deliver_to: string | null; note: string | null
  cost_cents: number | null; agreed_at: string | null; ready_on: string | null; printer_note: string | null; tracking: string | null; photo: boolean; sent_at: string | null; accepted_at: string | null; printed_at: string | null; shipped_at: string | null; received_at: string | null; cancelled_at: string | null; cancel_reason: string | null
  late: boolean; total: number; unready: string[]; lines: Array<{ id: string; booking_id: string; number: string; label: string; size: string | null; sides: string | null; colour: string | null; paper: string | null; quantity: number; file_id: string | null }>
  bill: { id: string; status: string; amount_cents: number; tax_cents: number; due_on: string; paid_on: string | null } | null }
export interface OrderNext { title: string; detail: string; what?: 'send' | 'agree' | 'receive' }

export function orderNext(o: PrintOrder): OrderNext {
  if (o.status === 'cancelled') return { title: 'This order is cancelled', detail: o.cancel_reason ?? 'Make a new one from the run.' }
  if (o.status === 'received') return { title: 'The prints are here', detail: 'Nothing is left to do on this order.' }
  if (o.status === 'draft') return { title: 'Check it, then send it', detail: o.deliver_to ? 'The printer gets an email with a private link. The run moves to printing.' : 'Add the delivery address below first.', what: 'send' }
  if (o.status === 'sent') return { title: 'Waiting for the printer', detail: `${o.supplier} sends a price and a date. You get an alert.` }
  const ready = o.ready_on ? `Ready ${calendarDay(o.ready_on)}${o.ready_on > o.due_on ? ', after the due date' : ''}.` : ''
  if (!o.agreed_at) return { title: `Agree ${dollarsCents(o.cost_cents)} before tax`, detail: `${ready} Agreeing makes a bill for an Admin to pay.`.trim(), what: 'agree' }
  if (o.status === 'accepted') return { title: o.late ? 'Late: call the printer' : 'Printing', detail: ready, what: o.late ? 'receive' : undefined }
  if (o.status === 'printed') return { title: o.late ? 'Late: call the printer' : 'Printed, not shipped yet', detail: ready, what: 'receive' }
  return { title: 'On its way', detail: o.tracking ? `Tracking ${o.tracking}.` : 'The printer added a photo.', what: 'receive' }
}
export const orderSteps = (o: PrintOrder): Array<{ label: string; at: string | null }> => [{ label: 'Sent to the printer', at: o.sent_at }, { label: 'Price sent', at: o.accepted_at }, { label: 'Price agreed', at: o.agreed_at }, { label: 'Printed', at: o.printed_at }, { label: 'Shipped', at: o.shipped_at },
  { label: 'Received', at: o.received_at }, ...(o.cancelled_at ? [{ label: 'Cancelled', at: o.cancelled_at }] : [])]
