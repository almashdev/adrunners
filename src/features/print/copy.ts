import { amountText } from '@almash/kit/native-app/typing'
import { dollarsCents } from '@/lib/money'

// The words of the printer's page (/print-job/[token]), shared by the site and the native app's view. Pure.
export interface PrintJob { number: string; status: string; printer: string; area: string; paper: string | null; due_on: string; deliver_to: string | null; note: string | null; cost_cents: number | null; agreed: boolean
  ready_on: string | null; printer_note: string | null; tracking: string | null; photo: boolean; cancel_reason: string | null; total: number; charges_hst: boolean
  lines: Array<{ label: string; size: string | null; sides: string | null; colour: string | null; paper: string | null; quantity: number; file: string | null; file_type: string | null; file_bytes: number | null }> }
export type PrintStep = 'accept' | 'wait' | 'print' | 'ship' | 'done' | 'cancelled'

/** What the printer does next. */
export const printStep = (j: Pick<PrintJob, 'status' | 'agreed'>): PrintStep =>
  j.status === 'cancelled' ? 'cancelled' : j.status === 'sent' ? 'accept' : j.status === 'accepted' ? (j.agreed ? 'print' : 'wait') : j.status === 'printed' ? 'ship' : 'done'

export const PRINT_COPY = {
  tag: 'Print order',
  filesHeading: 'What to print', deliverHeading: 'Where it goes',
  accept: 'Send your price', acceptHelp: 'Your price for the whole order before tax. We answer by email. Please do not print before we agree.',
  wait: 'We have your price and answer by email. You can change it until then.',
  print: 'We agree your price. Please print, then mark it here.',
  ship: 'Printed. When it leaves your shop, add a tracking number or a photo of the boxes.',
  done: 'Thank you. This order is on its way or delivered, and nothing is left to do here.',
  late: 'Need more time? Send a new date.'
} as const
export const printStatus = (j: PrintJob): string => {
  const s = printStep(j)
  if (s === 'cancelled') return `This order is cancelled.${j.cancel_reason ? ` ${j.cancel_reason}` : ''} Please do not print it.`
  return { accept: 'Waiting for your price', wait: PRINT_COPY.wait, print: PRINT_COPY.print, ship: PRINT_COPY.ship, done: j.status === 'received' ? 'We received the prints. Thank you.' : PRINT_COPY.done }[s]
}
export const printPrice = (j: PrintJob): string | null => (j.cost_cents ? `${dollarsCents(j.cost_cents)} before tax${j.agreed ? ', agreed' : ', waiting for our answer'}` : null)
export const lineSpec = (l: { size: string | null; sides: string | null; colour: string | null; paper: string | null }): string => [l.size, l.sides, l.colour, l.paper].filter(Boolean).join(', ')
/** "850", "850.50" or "$1,850.50" as whole cents; null when it is not a price. */
export function priceCents(raw: string): number | null {
  const t = amountText(raw)
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(t)) return null
  const c = Math.round(Number(t) * 100)
  return c > 0 ? c : null
}
