import Link from 'next/link'
import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { Empty, Panel, Table, td, Title, when } from '@/features/staff/ui'
import { NotForRole } from '@/features/staff/NotForRole'
import { door, requireStaff } from '@/server/staff'

interface Row { id: string; rating: number; body: string | null; status: 'published' | 'private' | 'hidden'; created_at: string; number: string; booking_id: string; business: string | null }
export const dynamic = 'force-dynamic'
const WORD = { published: 'Published', private: 'Private (3 stars or less)', hidden: 'Hidden' } as const

// Every review, newest first. Low ones raise an alert on their own; Admin can publish or hide any of them.
export default async function Reviews() {
  const staff = await requireStaff('/staff/reviews')
  if (staff.role === 'finance') return <NotForRole title="Reviews" who="Sales and Operations" />
  const d = await door<{ average: number | null; count: number; rows: Row[] }>(staff, 'staff_read', 'reviews')
  const admin = staff.role === 'admin'
  return (
    <>
      <Live topics={['reviews']} />
      <Title sub={d.count ? `${d.count} reviews, ${d.average} out of 5 on average.` : 'Reviews arrive after a slot is delivered.'}>Reviews</Title>
      <Panel title="Newest first">
        {d.rows.length === 0 ? <Empty>No reviews yet. Mark a slot as delivered and the advertiser gets a link to rate it. See the <Link href="/staff/runs" className="font-semibold text-brand-dark underline underline-offset-2">runs</Link>.</Empty> : (
          <Table head={['When', 'Request', 'Who', 'Stars', 'Said', 'State', '']} label="Reviews">
            {d.rows.map((r) => (
              <tr key={r.id} data-testid="review-row" className="border-t border-border">
                <td className={td}>{when(r.created_at)}</td>
                <td className={td}><Link className="underline underline-offset-2" href={`/staff/bookings/${r.booking_id}`}>{r.number}</Link></td>
                <td className={td}>{r.business ?? ''}</td><td className={`${td} ${r.rating <= 3 ? 'font-semibold text-red-700' : ''}`}>{r.rating}</td>
                <td className={td}>{r.body ?? ''}</td><td className={td}>{WORD[r.status]}</td>
                <td className={td}>{admin ? <Act action="review_set" hidden={{ id: r.id, status: r.status === 'published' ? 'hidden' : 'published' }} label={r.status === 'published' ? 'Hide' : 'Publish'} quiet /> : null}</td>
              </tr>))}
          </Table>)}
      </Panel>
    </>
  )
}
