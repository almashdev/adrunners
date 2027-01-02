import Link from 'next/link'
import { Live } from '@/features/staff/Live'
import { RefundForm } from '@/features/staff/Refund'
import { Empty, Panel, Records, Title, when } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

interface Ask { id: string; booking_id: string; number: string; business_name: string | null; amount_cents: number; reason: string; status: string; asked_by: string | null; asked_by_id: string | null; changed_price?: boolean; refunded_cents?: number; decided_by: string | null; created_at: string; error: string | null; by_hand: boolean }
interface Change { id: string; booking_id: string; number: string; business_name: string | null; what: string; run_date: string | null; note: string | null; refund_cents: number | null; created_at: string }
const WORD: Record<string, string> = { waiting: 'Waiting for an Admin', approved: 'Approved, sending', declined: 'Declined', done: 'Refunded', failed: 'The provider refused it' }

// Refunds above the Finance limit wait here for an Admin who did not ask for them. Admin and Finance see the list;
// only an Admin decides (the database refuses anyone else, and anyone deciding their own ask).
export default async function Approvals() {
  const staff = await requireStaff('/staff/approvals')
  const [rows, changes] = await Promise.all([door<Ask[]>(staff, 'staff_read', 'approvals'), door<Change[]>(staff, 'staff_read', 'changes')])
  const waiting = rows.filter((a) => a.status === 'waiting'), past = rows.filter((a) => a.status !== 'waiting')
  return (
    <>
      <Live topics={['bookings']} />
      <Title sub="What advertisers asked to change, and refunds above the Finance limit, for another Admin.">Approvals</Title>
      <div className="space-y-5">
        <Panel title="Changes asked by advertisers">
          {changes.length === 0 ? <p className="text-sm text-mid">Nothing is waiting. New requests appear here on their own.</p> : (
            <Records id="changes" className="divide-y divide-border text-sm" testId="changes-waiting">{changes.map((c) => <li key={c.id} className="py-2">
              <p className="font-semibold text-black"><Link className="underline underline-offset-2" href={`/staff/bookings/${c.booking_id}`}>{c.number}</Link>{c.business_name ? `, ${c.business_name}` : ''}: {c.what}{c.run_date ? `, ${new Date(`${c.run_date}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', timeZone: 'UTC' })}` : ''}</p>
              <p className="text-xs text-mid">{c.note ? `${c.note.replace(/[.\s]+$/, '')}. ` : ''}{c.refund_cents !== null ? `Refund by tier ${dollarsCents(c.refund_cents)}. ` : ''}Asked {when(c.created_at).replace(/\.$/, '')}. Answer it on the slot booking.</p></li>)}</Records>)}
        </Panel>
        {waiting.length === 0 ? <Empty>No refund is waiting. New ones appear here on their own.</Empty> : (
          <Records id="approvals" className="space-y-2" testId="approvals">
            {waiting.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-white p-4">
                <div><p className="font-semibold text-black"><Link className="underline underline-offset-2" href={`/staff/bookings/${a.booking_id}`}>{a.number}</Link>{a.business_name ? `, ${a.business_name}` : ''}: refund {dollarsCents(a.amount_cents)}</p>
                  <p className="text-xs text-mid">{a.reason}. Asked by {a.asked_by ?? 'staff'}, {when(a.created_at)}</p>
                  {a.refunded_cents ? <p className="text-sm font-semibold text-black">Already refunded on this slot: {dollarsCents(a.refunded_cents)}. Check that this is not the same money.</p> : null}</div>
                {staff.role === 'admin' && a.asked_by_id !== staff.id && !a.changed_price ? (
                  <div className="flex gap-2">
                    <RefundForm action="refund_decide" hidden={{ id: a.id, approve: 'true', amount_cents: String(a.amount_cents) }} label={a.by_hand ? 'Approve' : 'Approve and refund'} />
                    <RefundForm action="refund_decide" hidden={{ id: a.id, approve: 'false' }} label="Decline" quiet />
                  </div>) : <p className="text-xs text-mid">{a.changed_price ? 'You changed this price: another Admin approves the refund.' : a.asked_by_id === staff.id ? 'You asked: another Admin approves it.' : 'An Admin decides.'}</p>}
              </li>))}
          </Records>)}
        {past.length > 0 && <Panel title="Decided"><Records id="decided" className="space-y-1 text-sm text-mid">{past.map((a) => <li key={a.id}><Link className="underline underline-offset-2" href={`/staff/bookings/${a.booking_id}`}>{a.number}</Link>: {dollarsCents(a.amount_cents)}, {a.by_hand && a.status === 'approved' ? 'Approved, an Admin sends it by hand and records it on the booking' : WORD[a.status] ?? a.status}{a.decided_by ? ` by ${a.decided_by}` : ''}{a.error ? ` (${a.error})` : ''}</li>)}</Records></Panel>}
      </div>
    </>
  )
}
