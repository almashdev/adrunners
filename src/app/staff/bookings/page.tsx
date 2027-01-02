import Link from 'next/link'
import { ExportLink } from '@/features/staff/ExportLink'
import { Live } from '@/features/staff/Live'
import { spick } from '@/features/staff/styles'
import { Badge, day, dollars, Empty, STATUS_WORD, Table, td, Title, when } from '@/features/staff/ui'
import { TestBadge } from '@/features/staff/TestMark'
import { door, requireStaff } from '@/server/staff'

interface Row { is_test?: boolean; money?: string | null; id: string; number: string; status: string; created_at: string; business_name: string | null; contact_name: string | null; area: string | null; run_date: string | null; slot_type: string; quantity: number | null; estimate_cents: number | null; artwork_status: string; own_prints: boolean; industry: string | null }
const STATUSES = ['requested', 'quoted', 'booked', 'artwork_ok', 'printed', 'delivered', 'cancelled']

export default async function Bookings({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const staff = await requireStaff('/staff/bookings')
  const status = STATUSES.includes((await searchParams).status ?? '') ? (await searchParams).status : undefined
  const rows = await door<Row[]>(staff, 'staff_read', 'bookings', status ? { status } : {})
  return (
    <>
      <Live topics={['bookings']} />
      <Title sub="Newest first. This list updates on its own.">Slot requests and bookings</Title>
      <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2 text-sm font-semibold">
        <Link href="/staff/bookings" className={spick(!status)}>All</Link>
        {STATUSES.map((s) => <Link key={s} href={`/staff/bookings?status=${s}`} className={spick(status === s)}>{STATUS_WORD[s]}</Link>)}
      </nav>
      {rows.length > 0 && <ExportLink kind="bookings" role={staff.role} />}
      {rows.length === 0 ? <Empty>Nothing here yet. New slot requests appear at the top.</Empty> : (
        <Table head={['Request', 'Business', 'Area and run', 'Slot', 'Estimate', 'Artwork', 'Status', 'Sent']} label="Slot requests" list={{ filters: ['Artwork'], cap: 200 }}>
          {rows.map((r) => (
            <tr key={r.id} data-testid="booking-row">
              <td className={td}><Link href={`/staff/bookings/${r.id}`} className="font-semibold text-brand-dark underline underline-offset-2" data-guide="booking-open">{r.number}</Link></td>
              <td className={td}>{r.business_name ?? r.contact_name}<span className="block text-xs text-mid">{r.industry}</span></td>
              <td className={td}>{r.area ?? 'To confirm'}<span className="block text-xs text-mid">{r.run_date ? day(r.run_date) : 'No run yet'}</span></td>
              <td className={td}>{r.slot_type}<span className="block text-xs text-mid">{r.quantity ? `${r.quantity.toLocaleString('en-CA')} doors` : ''}</span></td>
              <td className={td}>{dollars(r.estimate_cents)}</td>
              <td className={td}>{r.own_prints ? 'Brings pieces' : <Badge status={r.artwork_status} />}</td>
              <td className={td}><Badge status={r.status} /> {r.is_test && <TestBadge />}{r.money && <span className="mt-1 block text-xs font-semibold text-amber-900">{r.money}</span>}</td>
              <td className={td}>{when(r.created_at)}</td>
            </tr>
          ))}
        </Table>)}
    </>
  )
}
