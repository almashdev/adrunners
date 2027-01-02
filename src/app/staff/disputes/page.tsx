import Link from 'next/link'
import { NotForRole } from '@/features/staff/NotForRole'
import { Live } from '@/features/staff/Live'
import { Empty, Table, td, Title, when } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'
import { sbtn2 } from '@/features/staff/styles'

interface Row { id: string; status: string; amount_cents: number | null; reason: string | null; evidence_due_at: string | null; updated_at: string; number: string | null; booking_id: string | null }

// Card disputes from the payment provider. The kit is everything that answers one in a single PDF, ready to send.
export default async function Disputes() {
  const staff = await requireStaff('/staff/disputes')
  if (staff.role !== 'admin' && staff.role !== 'finance') return <NotForRole title="Card disputes" who="Finance" />
  const { rows } = await door<{ rows: Row[] }>(staff, 'staff_read', 'disputes')
  return (
    <>
      <Live topics={['todos']} />
      <Title sub="A To-do comes 7, 3 and 1 day before an answer is due. Send the kit to the provider.">Card disputes</Title>
      {rows.length === 0 ? <Empty>No card disputes. Keep the proof ready under <Link href="/staff/evidence" className="font-semibold text-brand-dark underline underline-offset-2">Fee evidence</Link>.</Empty> : (
        <Table head={['Slot request', 'Amount', 'Reason', 'Status', 'Answer due', 'Kit']}>
          {rows.map((d) => (
            <tr key={d.id} data-testid="dispute-row">
              <td className={td}>{d.booking_id ? <Link className="font-semibold underline" href={`/staff/bookings/${d.booking_id}`}>{d.number}</Link> : <span className="text-mid">Not matched</span>}</td>
              <td className={td}>{dollarsCents(d.amount_cents ?? 0)}</td><td className={td}>{d.reason ?? ''}</td><td className={td}>{d.status.replace(/_/g, ' ')}</td><td className={td}>{when(d.evidence_due_at)}</td>
              <td className={td}><a className={sbtn2} href={`/staff/disputes/${encodeURIComponent(d.id)}/kit`}>Download the kit (PDF)</a></td>
            </tr>))}
        </Table>)}
    </>
  )
}
