import Link from 'next/link'
import { Live } from '@/features/staff/Live'
import { RefundForm } from '@/features/staff/Refund'
import { Empty, Panel, Title, when } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

interface Ask { id: string; booking_id: string; number: string; business_name: string | null; amount_cents: number; reason: string; status: string; asked_by: string | null; asked_by_id: string; decided_by: string | null; created_at: string; error: string | null }
const WORD: Record<string, string> = { waiting: 'Waiting for an Admin', approved: 'Approved, sending', declined: 'Declined', done: 'Refunded', failed: 'The provider refused it' }

// Refunds above the Finance limit wait here for an Admin who did not ask for them. Admin and Finance see the list;
// only an Admin decides (the database refuses anyone else, and anyone deciding their own ask).
export default async function Approvals() {
  const staff = await requireStaff('/staff/approvals')
  const rows = await door<Ask[]>(staff, 'staff_read', 'approvals')
  const waiting = rows.filter((a) => a.status === 'waiting'), past = rows.filter((a) => a.status !== 'waiting')
  return (
    <>
      <Live topics={['bookings']} />
      <Title sub="Refunds above the Finance limit. An Admin other than the person who asked approves each one.">Approvals</Title>
      <div className="space-y-5">
        {waiting.length === 0 ? <Empty>No refund is waiting. New ones appear here on their own.</Empty> : (
          <ul className="space-y-2" data-testid="approvals">
            {waiting.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-white p-4">
                <div><p className="font-semibold text-black"><Link className="underline underline-offset-2" href={`/staff/bookings/${a.booking_id}`}>{a.number}</Link>{a.business_name ? `, ${a.business_name}` : ''}: refund {dollarsCents(a.amount_cents)}</p>
                  <p className="text-xs text-mid">{a.reason}. Asked by {a.asked_by ?? 'staff'}, {when(a.created_at)}</p></div>
                {staff.role === 'admin' && a.asked_by_id !== staff.id ? (
                  <div className="flex gap-2">
                    <RefundForm action="refund_decide" hidden={{ id: a.id, approve: 'true' }} label="Approve and refund" />
                    <RefundForm action="refund_decide" hidden={{ id: a.id, approve: 'false' }} label="Decline" quiet />
                  </div>) : <p className="text-xs text-mid">{a.asked_by_id === staff.id ? 'You asked: another Admin approves it.' : 'An Admin decides.'}</p>}
              </li>))}
          </ul>)}
        {past.length > 0 && <Panel title="Decided"><ul className="space-y-1 text-sm text-mid">{past.map((a) => <li key={a.id}>{a.number}: {dollarsCents(a.amount_cents)}, {WORD[a.status] ?? a.status}{a.decided_by ? ` by ${a.decided_by}` : ''}{a.error ? ` (${a.error})` : ''}</li>)}</ul></Panel>}
      </div>
    </>
  )
}
