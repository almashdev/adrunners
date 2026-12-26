import '@almash/kit/sign-docs/sign-docs.css'
import '@almash/kit/supplier-quotes/supplier-quotes.css'
import type { QuoteBoard, QuoteStart, QuoteWords } from '@almash/kit/supplier-quotes'
import { SupplierQuotes } from '@almash/kit/supplier-quotes/SupplierQuotes'
import { Live } from '@/features/staff/Live'
import { NotForRole } from '@/features/staff/NotForRole'
import { day, Title } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

export const dynamic = 'force-dynamic'
const WORDS: QuoteWords = { api: '/api/staff/supplier-quotes', kinds: [['printer', 'Print partner'], ['other', 'Other']], buys: 'both', currencies: ['CAD', 'USD'] }
const SOLD = ['booked', 'artwork_ok', 'printed']   // what a print order counts (0095)
interface RunFacts { id: string; area: string; run_date: string; bookings: Array<{ status: string; quantity: number | null; own_prints: boolean }> }

// Prices of suppliers side by side (REQ-112): the print work of a run, and what else is bought. A run opens it with ?run=.
export default async function SupplierPrices({ searchParams }: { searchParams: Promise<{ run?: string }> }) {
  const staff = await requireStaff('/staff/supplier-prices'), run = String((await searchParams).run ?? '')
  if (staff.role === 'sales') return <NotForRole title="Supplier prices" who="Operations and Finance" />
  const board = await door<QuoteBoard>(staff, 'staff_read', 'sourcing')
  const r = /^[0-9a-f-]{36}$/.test(run) ? await door<RunFacts | null>(staff, 'staff_read', 'run', { id: run }) : null
  // a run that is compared already is in the list below: the form opens for a run we have no prices for yet
  const known = r && board.items.some((i) => !i.closed && i.about?.href === `/staff/runs/${r.id}`)
  const start: QuoteStart | undefined = r && !known ? { about_kind: 'run', about_ref: r.id, title: `Print for ${r.area}, ${day(r.run_date)}`, quantity: r.bookings.filter((b) => !b.own_prints && SOLD.includes(b.status)).reduce((s, b) => s + (b.quantity ?? 0), 0) || null } : undefined
  return (
    <>
      <Live topics={['supplier_prices']} />
      <Title sub="Add each supplier's price for the same thing and see them side by side.">Supplier prices</Title>
      <SupplierQuotes board={board} words={WORDS} start={start} />
    </>
  )
}
